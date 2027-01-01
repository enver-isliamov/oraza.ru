import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  MapPin,
  Users,
  Calendar,
  ExternalLink,
  Plus,
  Check,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Navigation,
  Filter,
  ImageDown,
  Flag,
} from 'lucide-react'
import {
  CRIMEA_DISTRICT_DRAW_ORDER,
  CRIMEA_DISTRICT_POLYGONS,
  CRIMEA_SVG_HEIGHT,
  CRIMEA_SVG_WIDTH,
  CRIMEAN_VILLAGES,
  CrimeaDistrictId,
  CrimeanVillage,
  MAP_REFERENCE_CITIES,
  formatDistrictName,
  formatVillageDisplayName,
  formatVillagePrimaryName,
  formatVillageSubtitle,
  getCrimeaCoastlinePath,
  getDistrictBounds,
  getDistrictById,
  getDistrictSvgPath,
  getYandexMapsVillageUrl,
  projectCrimeaCoords,
} from '../data/villages'
import { pickLocalizedText } from '../lib/crhTranslit'
import { reachGoal } from '../lib/analytics'
import ReportIssueDialog from './ReportIssueDialog'

type MapFilterMode = 'all' | 'meetings' | 'members'

interface Viewport {
  zoom: number
  cx: number
  cy: number
}

interface ProjectedVillage {
  village: CrimeanVillage
  x: number
  y: number
}

interface ClusterNode {
  id: string
  x: number
  y: number
  villages: ProjectedVillage[]
  membersSum: number
  meetingsSum: number
}

const MIN_ZOOM = 1
const MAX_ZOOM = 4.5
// At ~45.3°N: 1° lng ≈ 78.3 km; 4.4° span maps to (620 - 48) = 572 SVG units (~0.602 km/unit)
const KM_PER_SVG_UNIT = (4.4 * 78.3) / (CRIMEA_SVG_WIDTH - 48)
const DEFAULT_VIEWPORT: Viewport = {
  zoom: 1,
  cx: CRIMEA_SVG_WIDTH / 2,
  cy: CRIMEA_SVG_HEIGHT / 2,
}

function clampViewport(next: Viewport): Viewport {
  const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, next.zoom))
  const vw = CRIMEA_SVG_WIDTH / zoom
  const vh = CRIMEA_SVG_HEIGHT / zoom
  const minCx = vw / 2
  const maxCx = CRIMEA_SVG_WIDTH - vw / 2
  const minCy = vh / 2
  const maxCy = CRIMEA_SVG_HEIGHT - vh / 2
  return {
    zoom,
    cx: minCx >= maxCx ? CRIMEA_SVG_WIDTH / 2 : Math.max(minCx, Math.min(maxCx, next.cx)),
    cy: minCy >= maxCy ? CRIMEA_SVG_HEIGHT / 2 : Math.max(minCy, Math.min(maxCy, next.cy)),
  }
}

interface CrimeaVillagesMapProps {
  selectedDistrict: CrimeaDistrictId | 'all'
  selectedVillageId: string | null
  homeVillageId?: string | null
  villageCounts: Record<string, number>
  meetingCounts: Record<string, number>
  canSetHomeVillage?: boolean
  onSelectVillage: (village: CrimeanVillage) => void
  onSelectDistrict?: (districtId: CrimeaDistrictId | 'all') => void
  onFilterMeetings: (village: CrimeanVillage) => void
  onCreateMeeting: (village: CrimeanVillage) => void
  onSetHomeVillage?: (village: CrimeanVillage) => void
}

export default function CrimeaVillagesMap({
  selectedDistrict,
  selectedVillageId,
  homeVillageId,
  villageCounts,
  meetingCounts,
  canSetHomeVillage = false,
  onSelectVillage,
  onSelectDistrict,
  onFilterMeetings,
  onCreateMeeting,
  onSetHomeVillage,
}: CrimeaVillagesMapProps) {
  const { t, i18n } = useTranslation()
  const svgRef = useRef<SVGSVGElement | null>(null)
  const activePointersRef = useRef<Set<number>>(new Set())
  const didDragRef = useRef(false)
  const dragRef = useRef<{
    pointerId: number
    startX: number
    startY: number
    startCx: number
    startCy: number
    moved: boolean
  } | null>(null)

  const [viewport, setViewport] = useState<Viewport>(DEFAULT_VIEWPORT)
  const [mapFilter, setMapFilter] = useState<MapFilterMode>('all')
  const [hoveredVillageId, setHoveredVillageId] = useState<string | null>(null)
  const [hoveredDistrictId, setHoveredDistrictId] = useState<CrimeaDistrictId | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [svgWidthPx, setSvgWidthPx] = useState<number>(CRIMEA_SVG_WIDTH)
  const [reportVillageOpen, setReportVillageOpen] = useState(false)

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const updateWidth = () => {
      const rect = svg.getBoundingClientRect()
      if (rect.width > 0) setSvgWidthPx(rect.width)
    }
    updateWidth()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => updateWidth())
    ro.observe(svg)
    return () => ro.disconnect()
  }, [])

  const coastlinePath = useMemo(() => getCrimeaCoastlinePath(), [])
  const districtPaths = useMemo(
    () =>
      CRIMEA_DISTRICT_DRAW_ORDER.map((id) => ({
        id,
        d: getDistrictSvgPath(id),
        poly: CRIMEA_DISTRICT_POLYGONS[id],
        district: getDistrictById(id),
      })),
    []
  )

  const projectedVillages = useMemo<ProjectedVillage[]>(
    () =>
      CRIMEAN_VILLAGES.map((village) => {
        const point = projectCrimeaCoords(village.lat, village.lng)
        return { village, x: point.x, y: point.y }
      }),
    []
  )

  const homeProjected = useMemo(
    () => (homeVillageId ? projectedVillages.find((p) => p.village.id === homeVillageId) ?? null : null),
    [homeVillageId, projectedVillages]
  )

  const totalMembers = useMemo(
    () => Object.values(villageCounts).reduce((acc, val) => acc + (Number(val) || 0), 0),
    [villageCounts]
  )
  const totalMeetings = useMemo(
    () => Object.values(meetingCounts).reduce((acc, val) => acc + (Number(val) || 0), 0),
    [meetingCounts]
  )
  const withMeetingsCount = useMemo(
    () => projectedVillages.filter((p) => (meetingCounts[p.village.id] ?? 0) > 0).length,
    [projectedVillages, meetingCounts]
  )
  const withMembersCount = useMemo(
    () => projectedVillages.filter((p) => (villageCounts[p.village.id] ?? 0) > 0).length,
    [projectedVillages, villageCounts]
  )

  // Auto-zoom to real district polygon bounds when district filter changes
  useEffect(() => {
    if (selectedDistrict === 'all') {
      setViewport(DEFAULT_VIEWPORT)
      return
    }
    const bounds = getDistrictBounds(selectedDistrict)
    if (bounds) {
      const spanX = Math.max(76, (bounds.maxX - bounds.minX) * 1.32 + 28)
      const spanY = Math.max(54, (bounds.maxY - bounds.minY) * 1.32 + 22)
      const zoom = Math.min(3.8, Math.max(1.35, Math.min(CRIMEA_SVG_WIDTH / spanX, CRIMEA_SVG_HEIGHT / spanY)))
      setViewport(clampViewport({ zoom, cx: (bounds.minX + bounds.maxX) / 2, cy: (bounds.minY + bounds.maxY) / 2 }))
      return
    }
    const items = projectedVillages.filter((p) => p.village.districtId === selectedDistrict)
    if (items.length === 0) {
      setViewport(DEFAULT_VIEWPORT)
      return
    }
    const xs = items.map((i) => i.x)
    const ys = items.map((i) => i.y)
    const minX = Math.min(...xs)
    const maxX = Math.max(...xs)
    const minY = Math.min(...ys)
    const maxY = Math.max(...ys)
    const spanX = Math.max(70, maxX - minX + 70)
    const spanY = Math.max(60, maxY - minY + 60)
    const zoom = Math.min(3.2, Math.max(1.4, Math.min(CRIMEA_SVG_WIDTH / spanX, CRIMEA_SVG_HEIGHT / spanY)))
    setViewport(clampViewport({ zoom, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 }))
  }, [selectedDistrict, projectedVillages])

  const focusPoint = useCallback((x: number, y: number, targetZoom = 2.4) => {
    setViewport((prev) => clampViewport({ zoom: Math.max(prev.zoom, targetZoom), cx: x, cy: y }))
  }, [])

  // Gently center when a village is selected from outside while zoomed in
  const prevSelectedRef = useRef<string | null>(null)
  useEffect(() => {
    if (!selectedVillageId || selectedVillageId === prevSelectedRef.current) return
    prevSelectedRef.current = selectedVillageId
    const found = projectedVillages.find((p) => p.village.id === selectedVillageId)
    if (!found) return
    setViewport((prev) => {
      if (prev.zoom <= 1.05) return prev
      return clampViewport({ zoom: prev.zoom, cx: found.x, cy: found.y })
    })
  }, [selectedVillageId, projectedVillages])

  const filteredVillages = useMemo(() => {
    return projectedVillages.filter(({ village }) => {
      const isSelected = village.id === selectedVillageId
      const isHome = village.id === homeVillageId
      if (isSelected || isHome) return true
      if (mapFilter === 'meetings' && (meetingCounts[village.id] ?? 0) <= 0) return false
      if (mapFilter === 'members' && (villageCounts[village.id] ?? 0) <= 0) return false
      return true
    })
  }, [projectedVillages, mapFilter, meetingCounts, villageCounts, selectedVillageId, homeVillageId])

  // Smart clustering for regular villages when zoomed out; keeps home, selected, and active-meeting villages unclustered
  const { singles, clusters } = useMemo(() => {
    const pinned: ProjectedVillage[] = []
    const regular: ProjectedVillage[] = []

    for (const item of filteredVillages) {
      const isSelected = item.village.id === selectedVillageId
      const isHome = item.village.id === homeVillageId
      const hasMeetings = (meetingCounts[item.village.id] ?? 0) > 0
      const inDistrict = selectedDistrict === 'all' || item.village.districtId === selectedDistrict
      if (isSelected || isHome || hasMeetings) {
        pinned.push(item)
      } else if (inDistrict) {
        regular.push(item)
      }
    }

    if (viewport.zoom >= 1.85 || mapFilter !== 'all') {
      return { singles: [...regular, ...pinned], clusters: [] as ClusterNode[] }
    }

    const radius = 24 / viewport.zoom
    const radiusSq = radius * radius
    const used = new Set<string>()
    const nextClusters: ClusterNode[] = []
    const nextSingles: ProjectedVillage[] = []

    for (let i = 0; i < regular.length; i++) {
      const seed = regular[i]
      if (used.has(seed.village.id)) continue
      used.add(seed.village.id)
      const group: ProjectedVillage[] = [seed]
      for (let j = i + 1; j < regular.length; j++) {
        const cand = regular[j]
        if (used.has(cand.village.id)) continue
        const dx = cand.x - seed.x
        const dy = cand.y - seed.y
        if (dx * dx + dy * dy <= radiusSq) {
          used.add(cand.village.id)
          group.push(cand)
        }
      }
      if (group.length === 1) {
        nextSingles.push(seed)
      } else {
        const avgX = group.reduce((s, g) => s + g.x, 0) / group.length
        const avgY = group.reduce((s, g) => s + g.y, 0) / group.length
        const membersSum = group.reduce((s, g) => s + (villageCounts[g.village.id] ?? 0), 0)
        const meetingsSum = group.reduce((s, g) => s + (meetingCounts[g.village.id] ?? 0), 0)
        nextClusters.push({
          id: `cluster_${seed.village.id}_${group.length}`,
          x: avgX,
          y: avgY,
          villages: group,
          membersSum,
          meetingsSum,
        })
      }
    }

    return { singles: [...nextSingles, ...pinned], clusters: nextClusters }
  }, [filteredVillages, selectedDistrict, selectedVillageId, homeVillageId, meetingCounts, villageCounts, viewport.zoom, mapFilter])

  const vw = CRIMEA_SVG_WIDTH / viewport.zoom
  const vh = CRIMEA_SVG_HEIGHT / viewport.zoom
  const vbX = viewport.cx - vw / 2
  const vbY = viewport.cy - vh / 2
  const invScale = 1 / viewport.zoom

  // Progressive collision-free village labels when zoomed in
  const visibleLabels = useMemo(() => {
    if (viewport.zoom < 1.85) return [] as Array<{ village: CrimeanVillage; x: number; y: number; text: string }>
    const placed: Array<{ x1: number; y1: number; x2: number; y2: number }> = MAP_REFERENCE_CITIES.map((city) => {
      const p = projectCrimeaCoords(city.lat, city.lng)
      const cityText = pickLocalizedText(city.nameRu, city.nameCrh, i18n.language)
      const cityW = cityText.length * 10 * invScale * 0.62
      return {
        x1: p.x - 4 * invScale,
        x2: p.x + cityW + 10 * invScale,
        y1: p.y - 12 * invScale,
        y2: p.y + 8 * invScale,
      }
    })
    const result: Array<{ village: CrimeanVillage; x: number; y: number; text: string }> = []
    const fontSize = 10 * invScale

    const ordered = [...singles].sort((a, b) => {
      const score = (item: ProjectedVillage) =>
        (item.village.id === selectedVillageId ? 100 : 0) +
        (item.village.id === homeVillageId ? 50 : 0) +
        (meetingCounts[item.village.id] ?? 0) * 10 +
        (villageCounts[item.village.id] ?? 0)
      return score(b) - score(a)
    })

    for (const item of ordered) {
      if (item.village.id === selectedVillageId) continue
      if (item.x < vbX || item.x > vbX + vw || item.y < vbY || item.y > vbY + vh) continue
      const text = formatVillagePrimaryName(item.village, i18n.language)
      const estW = text.length * fontSize * 0.56
      const box = {
        x1: item.x - estW / 2 - 2 * invScale,
        x2: item.x + estW / 2 + 2 * invScale,
        y1: item.y - 16 * invScale,
        y2: item.y - 4 * invScale,
      }
      const collides = placed.some(
        (p) => !(box.x2 < p.x1 || box.x1 > p.x2 || box.y2 < p.y1 || box.y1 > p.y2)
      )
      if (!collides && result.length < 18) {
        placed.push(box)
        result.push({ village: item.village, x: item.x, y: item.y, text })
      }
    }
    return result
  }, [viewport.zoom, singles, selectedVillageId, homeVillageId, meetingCounts, villageCounts, vbX, vbY, vw, vh, invScale, i18n.language])

  const selectedVillage = useMemo(
    () => CRIMEAN_VILLAGES.find((v) => v.id === selectedVillageId) ?? null,
    [selectedVillageId]
  )
  const hoveredItem = useMemo(
    () => (hoveredVillageId && hoveredVillageId !== selectedVillageId
      ? projectedVillages.find((p) => p.village.id === hoveredVillageId) ?? null
      : null),
    [hoveredVillageId, selectedVillageId, projectedVillages]
  )
  const activeDistrictObj = selectedDistrict !== 'all' ? getDistrictById(selectedDistrict) ?? null : null
  const activeDistrictPoly = selectedDistrict !== 'all' ? CRIMEA_DISTRICT_POLYGONS[selectedDistrict] ?? null : null
  const isHomeSelected = Boolean(selectedVillage && homeVillageId && selectedVillage.id === homeVillageId)

  const handleZoom = (delta: number) => {
    setViewport((prev) => clampViewport({ ...prev, zoom: prev.zoom * delta }))
  }

  const handleReset = () => {
    setViewport(DEFAULT_VIEWPORT)
  }

  const zoomRef = useRef(viewport.zoom)
  zoomRef.current = viewport.zoom

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const onNativeWheel = (e: WheelEvent) => {
      // Do not hijack normal page scrolling when fully zoomed out unless Ctrl/Meta is held
      if (!e.ctrlKey && !e.metaKey && zoomRef.current <= 1.01) return
      e.preventDefault()
      const factor = e.deltaY < 0 ? 1.25 : 0.8
      setViewport((prev) => clampViewport({ ...prev, zoom: prev.zoom * factor }))
    }
    svg.addEventListener('wheel', onNativeWheel, { passive: false })
    return () => svg.removeEventListener('wheel', onNativeWheel)
  }, [])

  const handlePointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    activePointersRef.current.add(e.pointerId)
    if (activePointersRef.current.size > 1) {
      dragRef.current = null
      setIsDragging(false)
      return
    }
    didDragRef.current = false
    if (viewport.zoom <= 1.01 || e.button !== 0) return
    const target = e.target as Element
    if (target.closest('[data-map-marker="true"]')) return
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startCx: viewport.cx,
      startCy: viewport.cy,
      moved: false,
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    setIsDragging(true)
  }

  const handlePointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (activePointersRef.current.size > 1) return
    const drag = dragRef.current
    const svg = svgRef.current
    if (!drag || !svg || drag.pointerId !== e.pointerId) return
    const rect = svg.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    const dx = e.clientX - drag.startX
    const dy = e.clientY - drag.startY
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      drag.moved = true
      didDragRef.current = true
    }
    const svgDx = (dx / rect.width) * vw
    const svgDy = (dy / rect.height) * vh
    setViewport((prev) => clampViewport({ ...prev, cx: drag.startCx - svgDx, cy: drag.startCy - svgDy }))
  }

  const handlePointerEnd = (e: ReactPointerEvent<SVGSVGElement>) => {
    activePointersRef.current.delete(e.pointerId)
    if (dragRef.current?.pointerId === e.pointerId) {
      dragRef.current = null
      setIsDragging(false)
    }
  }

  const handleDistrictToggle = (id: CrimeaDistrictId) => {
    if (didDragRef.current) {
      didDragRef.current = false
      return
    }
    if (!onSelectDistrict) return
    onSelectDistrict(selectedDistrict === id ? 'all' : id)
  }

  // Dynamic scale bar tied to rendered SVG width and zoom level
  const pxPerKm = svgWidthPx / (vw * KM_PER_SVG_UNIT)
  const scaleStepKm = ([50, 25, 10, 5] as const).find((km) => km * pxPerKm <= 96) ?? 5
  const scaleBarPx = Math.max(24, Math.min(96, Math.round(scaleStepKm * pxPerKm)))

  const filterButtons: Array<{ id: MapFilterMode; label: string; count: number }> = [
    { id: 'all', label: t('meetings.map_filter_all'), count: CRIMEAN_VILLAGES.length },
    { id: 'meetings', label: t('meetings.map_filter_meetings'), count: withMeetingsCount },
    { id: 'members', label: t('meetings.map_filter_members'), count: withMembersCount },
  ]

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
      {/* Compact stats + quick filters */}
      <div className="px-3 pt-3 pb-2 border-b border-gray-100 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-600">
          <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-800">
            <Filter className="w-3.5 h-3.5 text-emerald-600" />
            {t('meetings.map_stats_summary', {
              villages: CRIMEAN_VILLAGES.length,
              members: totalMembers,
              meetings: totalMeetings,
            })}
          </span>
          <span className="text-gray-400 tabular-nums">{Math.round(viewport.zoom * 100)}%</span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {filterButtons.map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => setMapFilter(btn.id)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${
                mapFilter === btn.id
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-emerald-50 hover:text-emerald-700'
              }`}
            >
              {btn.label} ({btn.count})
            </button>
          ))}
        </div>
      </div>

      {/* Interactive SVG Map */}
      <div className="relative bg-gradient-to-b from-sky-100/80 via-cyan-50/70 to-sky-100/90 p-2 sm:p-3">
        {/* Map controls */}
        <div className="absolute right-3 top-3 z-10 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => handleZoom(1.4)}
            disabled={viewport.zoom >= MAX_ZOOM - 0.01}
            aria-label={t('meetings.map_zoom_in')}
            title={t('meetings.map_zoom_in')}
            className="w-8 h-8 rounded-lg bg-white/95 border border-gray-200 shadow-sm flex items-center justify-center text-gray-700 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-40 transition-colors"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => handleZoom(1 / 1.4)}
            disabled={viewport.zoom <= MIN_ZOOM + 0.01}
            aria-label={t('meetings.map_zoom_out')}
            title={t('meetings.map_zoom_out')}
            className="w-8 h-8 rounded-lg bg-white/95 border border-gray-200 shadow-sm flex items-center justify-center text-gray-700 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-40 transition-colors"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          {homeProjected && (
            <button
              type="button"
              onClick={() => {
                onSelectVillage(homeProjected.village)
                focusPoint(homeProjected.x, homeProjected.y, 2.6)
              }}
              aria-label={t('meetings.map_focus_home')}
              title={t('meetings.map_focus_home')}
              className="w-8 h-8 rounded-lg bg-amber-50/95 border border-amber-300 shadow-sm flex items-center justify-center text-amber-700 hover:bg-amber-100 transition-colors"
            >
              <Navigation className="w-4 h-4" />
            </button>
          )}
          {viewport.zoom > 1.05 && (
            <button
              type="button"
              onClick={handleReset}
              aria-label={t('meetings.map_reset_zoom')}
              title={t('meetings.map_reset_zoom')}
              className="w-8 h-8 rounded-lg bg-white/95 border border-gray-200 shadow-sm flex items-center justify-center text-gray-700 hover:bg-emerald-50 hover:text-emerald-700 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Mini compass */}
        <div
          aria-hidden="true"
          className="absolute left-3 top-3 z-10 w-8 h-8 rounded-full bg-white/90 border border-sky-200 shadow-sm flex flex-col items-center justify-center text-[9px] font-bold text-emerald-800 pointer-events-none"
        >
          <span className="leading-none">▲</span>
          <span className="leading-none">{t('namaz.cardinals.N')}</span>
        </div>

        {/* Scale bar */}
        <div
          aria-hidden="true"
          className="absolute left-12 top-3 z-10 bg-white/85 px-1.5 py-0.5 rounded border border-sky-200/80 text-[9px] font-medium text-gray-600 pointer-events-none flex flex-col items-center gap-0.5"
        >
          <span>~{scaleStepKm} {t('meetings.map_km')}</span>
          <span
            className="block h-1 border-x border-b border-emerald-700"
            style={{ width: `${scaleBarPx}px` }}
          />
        </div>

        {/* Selected district reset pill */}
        {activeDistrictObj && (
          <div className="absolute left-3 bottom-10 z-10 flex items-center gap-1.5 bg-emerald-700/95 text-white px-2.5 py-1 rounded-full shadow-md text-[11px] font-semibold max-w-[75%]">
            <span className="truncate">{formatDistrictName(activeDistrictObj, i18n.language)}</span>
            {onSelectDistrict && (
              <button
                type="button"
                onClick={() => onSelectDistrict('all')}
                aria-label={t('meetings.map_reset_district')}
                title={t('meetings.map_reset_district')}
                className="w-4 h-4 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center flex-shrink-0 text-[10px] leading-none transition-colors"
              >
                ×
              </button>
            )}
          </div>
        )}

        {/* OSM attribution */}
        <div
          aria-hidden="true"
          className="absolute right-3 bottom-10 z-10 bg-white/75 px-1.5 py-0.5 rounded text-[9px] text-slate-500 pointer-events-none"
        >
          © OpenStreetMap
        </div>

        <svg
          ref={svgRef}
          data-testid="crimea-map-svg"
          width={CRIMEA_SVG_WIDTH}
          height={CRIMEA_SVG_HEIGHT}
          viewBox={`${vbX} ${vbY} ${vw} ${vh}`}
          preserveAspectRatio="xMidYMid meet"
          style={{ aspectRatio: `${CRIMEA_SVG_WIDTH} / ${CRIMEA_SVG_HEIGHT}` }}
          className={`w-full h-auto min-h-[200px] block select-none ${
            viewport.zoom > 1.01 ? (isDragging ? 'cursor-grabbing touch-none' : 'cursor-grab touch-none') : ''
          }`}
          role="img"
          aria-label={t('meetings.map_aria_label')}
          onDoubleClick={(e) => {
            const svg = svgRef.current
            if (!svg) return
            const rect = svg.getBoundingClientRect()
            const targetX = vbX + ((e.clientX - rect.left) / rect.width) * vw
            const targetY = vbY + ((e.clientY - rect.top) / rect.height) * vh
            focusPoint(targetX, targetY, viewport.zoom < 2 ? 2.4 : Math.min(MAX_ZOOM, viewport.zoom * 1.5))
          }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
        >
          {/* Coordinate grid */}
          <g stroke="#bae6fd" strokeWidth={0.6 * invScale} strokeDasharray={`${3 * invScale} ${4 * invScale}`} opacity="0.65">
            <line x1="0" y1="100" x2={CRIMEA_SVG_WIDTH} y2="100" />
            <line x1="0" y1="200" x2={CRIMEA_SVG_WIDTH} y2="200" />
            <line x1="0" y1="300" x2={CRIMEA_SVG_WIDTH} y2="300" />
            <line x1="155" y1="0" x2="155" y2={CRIMEA_SVG_HEIGHT} />
            <line x1="310" y1="0" x2="310" y2={CRIMEA_SVG_HEIGHT} />
            <line x1="465" y1="0" x2="465" y2={CRIMEA_SVG_HEIGHT} />
          </g>

          {/* Sea labels */}
          <g pointerEvents="none" opacity="0.55">
            <text
              x="120"
              y="338"
              textAnchor="middle"
              fontSize={11 * invScale}
              fontStyle="italic"
              fontWeight="600"
              fill="#0369a1"
            >
              {t('meetings.map_black_sea')}
            </text>
            <text
              x="445"
              y="72"
              textAnchor="middle"
              fontSize={10 * invScale}
              fontStyle="italic"
              fontWeight="600"
              fill="#0369a1"
            >
              {t('meetings.map_azov_sea')}
            </text>
          </g>

          {/* Layer 1: Real OSM peninsula base fill */}
          <path
            d={coastlinePath}
            fill="#e2f3ea"
            stroke="#059669"
            strokeWidth={1.6 * invScale}
            strokeLinejoin="round"
          />

          {/* Layer 2: Clickable district boundaries (20 regions) */}
          <g>
            {districtPaths.map(({ id, d, district }) => {
              const isSelected = selectedDistrict === id
              const isHovered = hoveredDistrictId === id
              const hasSelection = selectedDistrict !== 'all'
              const label = district ? formatDistrictName(district, i18n.language) : id
              const fill = isSelected
                ? '#a7f3d0'
                : isHovered
                  ? '#d1fae5'
                  : hasSelection
                    ? '#f1f5f9'
                    : '#f0fdf4'
              const stroke = isSelected
                ? '#047857'
                : isHovered
                  ? '#10b981'
                  : hasSelection
                    ? '#cbd5e1'
                    : '#6ee7b7'
              return (
                <path
                  key={id}
                  d={d}
                  fill={fill}
                  fillOpacity={hasSelection && !isSelected && !isHovered ? 0.85 : 1}
                  stroke={stroke}
                  strokeWidth={(isHovered ? 1.3 : 0.75) * invScale}
                  strokeLinejoin="round"
                  role={onSelectDistrict ? 'button' : undefined}
                  tabIndex={onSelectDistrict ? 0 : undefined}
                  aria-label={label}
                  aria-pressed={onSelectDistrict ? isSelected : undefined}
                  onMouseEnter={() => setHoveredDistrictId(id)}
                  onMouseLeave={() => setHoveredDistrictId((prev) => (prev === id ? null : prev))}
                  onClick={() => handleDistrictToggle(id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      handleDistrictToggle(id)
                    }
                  }}
                  className={onSelectDistrict ? 'cursor-pointer transition-colors focus:outline-none' : 'transition-colors'}
                >
                  <title>{label}</title>
                </path>
              )
            })}
          </g>

          {/* Layer 3: Selected district glowing outline & label rendered above neighbors */}
          {activeDistrictObj && activeDistrictPoly && (() => {
            const activePath = getDistrictSvgPath(activeDistrictObj.id)
            const center = projectCrimeaCoords(activeDistrictPoly.labelLat, activeDistrictPoly.labelLng)
            const label = formatDistrictName(activeDistrictObj, i18n.language)
            return (
              <g pointerEvents="none">
                <path
                  d={activePath}
                  fill="none"
                  stroke="#10b981"
                  strokeOpacity="0.3"
                  strokeWidth={6 * invScale}
                  strokeLinejoin="round"
                />
                <path
                  d={activePath}
                  fill="#6ee7b7"
                  fillOpacity="0.28"
                  stroke="#047857"
                  strokeWidth={2.2 * invScale}
                  strokeLinejoin="round"
                />
                <text
                  x={center.x}
                  y={center.y}
                  textAnchor="middle"
                  fontSize={10.5 * invScale}
                  fontWeight="700"
                  fill="#065f46"
                  stroke="#ffffff"
                  strokeWidth={3.2 * invScale}
                  paintOrder="stroke"
                  opacity="0.92"
                >
                  {label}
                </text>
              </g>
            )
          })()}

          {/* Outer coastline reinforcement */}
          <path
            d={coastlinePath}
            fill="none"
            stroke="#059669"
            strokeOpacity="0.55"
            strokeWidth={1.1 * invScale}
            strokeLinejoin="round"
            pointerEvents="none"
          />

          {/* Reference city landmarks */}
          {MAP_REFERENCE_CITIES.map((city) => {
            const p = projectCrimeaCoords(city.lat, city.lng)
            const label = pickLocalizedText(city.nameRu, city.nameCrh, i18n.language)
            return (
              <g key={city.id} pointerEvents="none">
                <circle cx={p.x} cy={p.y} r={2.2 * invScale} fill="#065f46" opacity="0.38" />
                <text
                  x={p.x + (city.dx ?? 0) * invScale}
                  y={p.y + (city.dy ?? -7) * invScale}
                  textAnchor="middle"
                  fontSize={9 * invScale}
                  fontWeight="600"
                  fill="#065f46"
                  opacity="0.62"
                >
                  {label}
                </text>
              </g>
            )
          })}

          {/* Clusters */}
          {clusters.map((cluster) => {
            const r = (cluster.villages.length >= 10 ? 11 : 9) * invScale
            const hasActivity = cluster.meetingsSum > 0 || cluster.membersSum > 0
            return (
              <g
                key={cluster.id}
                data-map-marker="true"
                transform={`translate(${cluster.x}, ${cluster.y})`}
                onClick={() => focusPoint(cluster.x, cluster.y, Math.min(MAX_ZOOM, Math.max(2.1, viewport.zoom * 1.9)))}
                role="button"
                tabIndex={0}
                aria-label={`${cluster.villages.length}`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    focusPoint(cluster.x, cluster.y, Math.min(MAX_ZOOM, Math.max(2.1, viewport.zoom * 1.9)))
                  }
                }}
                className="cursor-pointer focus:outline-none"
              >
                <circle r={r + 2.5 * invScale} fill={hasActivity ? '#10b981' : '#64748b'} opacity="0.2" />
                <circle
                  r={r}
                  fill={hasActivity ? '#059669' : '#475569'}
                  stroke="#ffffff"
                  strokeWidth={1.6 * invScale}
                />
                <text
                  y={3.2 * invScale}
                  textAnchor="middle"
                  fontSize={8.5 * invScale}
                  fontWeight="700"
                  fill="#ffffff"
                  pointerEvents="none"
                >
                  {cluster.villages.length}
                </text>
              </g>
            )
          })}

          {/* Individual village markers */}
          {singles.map(({ village, x, y }) => {
            const inDistrict = selectedDistrict === 'all' || village.districtId === selectedDistrict
            const isSelected = village.id === selectedVillageId
            const isHome = village.id === homeVillageId
            const hasMeetings = (meetingCounts[village.id] ?? 0) > 0
            const hasMembers = (villageCounts[village.id] ?? 0) > 0

            const baseRadius = isSelected ? 7 : isHome ? 6 : hasMeetings ? 5.2 : hasMembers ? 4.2 : 3.4
            const radius = baseRadius * invScale
            const fill = isSelected
              ? '#047857'
              : isHome
                ? '#f59e0b'
                : hasMeetings
                  ? '#10b981'
                  : hasMembers
                    ? '#0284c7'
                    : '#64748b'
            const opacity = isSelected || isHome || hasMeetings || hasMembers ? 1 : inDistrict ? 0.72 : 0.18

            return (
              <g
                key={village.id}
                data-map-marker="true"
                transform={`translate(${x}, ${y})`}
                onClick={() => onSelectVillage(village)}
                onMouseEnter={() => setHoveredVillageId(village.id)}
                onMouseLeave={() => setHoveredVillageId((prev) => (prev === village.id ? null : prev))}
                role="button"
                tabIndex={0}
                aria-label={formatVillageDisplayName(village, i18n.language)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onSelectVillage(village)
                  }
                }}
                className="cursor-pointer focus:outline-none"
                opacity={opacity}
              >
                {hasMeetings && !isSelected && (
                  <circle r={radius + 4 * invScale} fill="#10b981" opacity="0.24" />
                )}
                {isSelected && (
                  <circle r={radius + 5 * invScale} fill="#10b981" opacity="0.32" />
                )}
                <circle
                  r={radius}
                  fill={fill}
                  stroke="#ffffff"
                  strokeWidth={(isSelected || isHome || hasMeetings ? 1.8 : 1) * invScale}
                />
                <circle r={11 * invScale} fill="transparent" />
              </g>
            )
          })}

          {/* Collision-free progressive labels when zoomed in */}
          {visibleLabels.map(({ village, x, y, text }) => (
            <text
              key={`lbl_${village.id}`}
              x={x}
              y={y - 7 * invScale}
              textAnchor="middle"
              fontSize={9.5 * invScale}
              fontWeight="600"
              fill="#065f46"
              stroke="#ffffff"
              strokeWidth={2.5 * invScale}
              paintOrder="stroke"
              pointerEvents="none"
              opacity="0.92"
            >
              {text}
            </text>
          ))}

          {/* Desktop hover tooltip */}
          {hoveredItem && (() => {
            const text = formatVillagePrimaryName(hoveredItem.village, i18n.language)
            const flipLeft = hoveredItem.x > vbX + vw - 110 * invScale
            const lx = flipLeft ? hoveredItem.x - 9 * invScale : hoveredItem.x + 9 * invScale
            const ly = hoveredItem.y < vbY + 26 * invScale ? hoveredItem.y + 16 * invScale : hoveredItem.y - 8 * invScale
            return (
              <text
                x={lx}
                y={ly}
                textAnchor={flipLeft ? 'end' : 'start'}
                fontSize={10 * invScale}
                fontWeight="600"
                fill="#0f172a"
                stroke="#ffffff"
                strokeWidth={3 * invScale}
                paintOrder="stroke"
                pointerEvents="none"
              >
                {text}
              </text>
            )
          })()}

          {/* Selected village floating label */}
          {selectedVillage && (() => {
            const p = projectCrimeaCoords(selectedVillage.lat, selectedVillage.lng)
            const text = formatVillagePrimaryName(selectedVillage, i18n.language)
            const flipLeft = p.x > vbX + vw - 140 * invScale
            const labelX = flipLeft ? p.x - 10 * invScale : p.x + 10 * invScale
            const labelY = p.y < vbY + 34 * invScale ? p.y + 18 * invScale : p.y - 10 * invScale
            return (
              <text
                x={labelX}
                y={labelY}
                textAnchor={flipLeft ? 'end' : 'start'}
                fontSize={11.5 * invScale}
                fontWeight="700"
                fill="#064e3b"
                stroke="#ffffff"
                strokeWidth={3.5 * invScale}
                paintOrder="stroke"
                pointerEvents="none"
              >
                {text}
              </text>
            )
          })()}
        </svg>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 px-2 pt-2 text-[11px] text-gray-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-500 inline-block" />
            {t('meetings.map_legend_village')}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-sky-600 inline-block" />
            {t('meetings.map_legend_members')}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-emerald-200 inline-block" />
            {t('meetings.map_legend_meetings')}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" />
            {t('meetings.map_legend_home')}
          </span>
        </div>
      </div>

      {/* Selected village detail card */}
      <div className="p-4 border-t border-gray-100">
        {selectedVillage ? (
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <MapPin className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                  <h3 className="font-bold text-gray-900">
                    {formatVillageDisplayName(selectedVillage, i18n.language)}
                  </h3>
                  {isHomeSelected && (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                      {t('meetings.my_village_badge')}
                    </span>
                  )}
                </div>
                <p className="text-xs text-gray-500 mt-0.5">
                  {formatVillageSubtitle(selectedVillage, i18n.language)}
                </p>
              </div>
              <a
                href={getYandexMapsVillageUrl(selectedVillage)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline flex-shrink-0"
              >
                {t('meetings.yandex_maps_short')}
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-gray-600">
              <span className="inline-flex items-center gap-1.5 bg-gray-50 border border-gray-100 px-2.5 py-1 rounded-lg">
                <Users className="w-3.5 h-3.5 text-emerald-600" />
                {t('meetings.villagers_count', { count: villageCounts[selectedVillage.id] ?? 0 })}
              </span>
              <span className="inline-flex items-center gap-1.5 bg-gray-50 border border-gray-100 px-2.5 py-1 rounded-lg">
                <Calendar className="w-3.5 h-3.5 text-amber-600" />
                {t('meetings.village_meetings_count', { count: meetingCounts[selectedVillage.id] ?? 0 })}
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onFilterMeetings(selectedVillage)}
                className="px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-colors"
              >
                {t('meetings.show_village_meetings')}
              </button>
              <button
                type="button"
                onClick={() => onCreateMeeting(selectedVillage)}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold hover:bg-emerald-100 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                {t('meetings.create_for_village')}
              </button>
              {canSetHomeVillage && onSetHomeVillage && !isHomeSelected && (
                <button
                  type="button"
                  onClick={() => onSetHomeVillage(selectedVillage)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold hover:bg-amber-100 transition-colors"
                >
                  <Check className="w-3.5 h-3.5" />
                  {t('meetings.make_my_village')}
                </button>
              )}
              <a
                href={`/api/og?type=village&id=${encodeURIComponent(selectedVillage.id)}&download=1`}
                download={`oraza-village-${selectedVillage.id}.png`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => reachGoal('village_card_shared', { village_id: selectedVillage.id })}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white text-emerald-700 border border-emerald-200 text-xs font-semibold hover:bg-emerald-50 transition-colors"
              >
                <ImageDown className="w-3.5 h-3.5" />
                {t('villages.download_card_btn')}
              </a>
              <button
                type="button"
                onClick={() => setReportVillageOpen(true)}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-gray-50 text-gray-600 border border-gray-200 text-xs font-medium hover:bg-amber-50 hover:text-amber-800 hover:border-amber-200 transition-colors"
              >
                <Flag className="w-3.5 h-3.5" />
                {t('villages.report_inaccuracy_btn')}
              </button>
            </div>
          </div>
        ) : (
          <p className="text-xs text-gray-500 text-center py-1">
            {t('meetings.map_tap_hint_v2')} {onSelectDistrict ? t('meetings.map_district_hint') : ''}
          </p>
        )}
      </div>

      {selectedVillage && (
        <ReportIssueDialog
          open={reportVillageOpen}
          onOpenChange={setReportVillageOpen}
          targetType="village_data"
          targetId={selectedVillage.id}
          targetLabel={formatVillageDisplayName(selectedVillage, i18n.language)}
        />
      )}
    </div>
  )
}
