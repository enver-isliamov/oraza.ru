import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { MapPin, Users, Calendar, ExternalLink, Plus, Check } from 'lucide-react'
import {
  CRIMEA_SVG_HEIGHT,
  CRIMEA_SVG_WIDTH,
  CRIMEAN_VILLAGES,
  CrimeaDistrictId,
  CrimeanVillage,
  MAP_REFERENCE_CITIES,
  formatDistrictName,
  formatVillageDisplayName,
  formatVillagePrimaryName,
  getCrimeaCoastlinePath,
  getDistrictById,
  getYandexMapsVillageUrl,
  projectCrimeaCoords,
} from '../data/villages'
import { pickLocalizedText } from '../lib/crhTranslit'

interface CrimeaVillagesMapProps {
  selectedDistrict: CrimeaDistrictId | 'all'
  selectedVillageId: string | null
  homeVillageId?: string | null
  villageCounts: Record<string, number>
  meetingCounts: Record<string, number>
  canSetHomeVillage?: boolean
  onSelectVillage: (village: CrimeanVillage) => void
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
  onFilterMeetings,
  onCreateMeeting,
  onSetHomeVillage,
}: CrimeaVillagesMapProps) {
  const { t, i18n } = useTranslation()

  const coastlinePath = useMemo(() => getCrimeaCoastlinePath(), [])

  const projectedVillages = useMemo(
    () =>
      CRIMEAN_VILLAGES.map((village) => ({
        village,
        point: projectCrimeaCoords(village.lat, village.lng),
      })),
    []
  )

  const selectedVillage = useMemo(
    () => CRIMEAN_VILLAGES.find((v) => v.id === selectedVillageId) ?? null,
    [selectedVillageId]
  )

  const selectedDistrictObj = selectedVillage ? getDistrictById(selectedVillage.districtId) : null
  const isHomeSelected = Boolean(selectedVillage && homeVillageId && selectedVillage.id === homeVillageId)

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
      <div className="relative bg-gradient-to-b from-sky-50 to-cyan-50/70 p-2 sm:p-3">
        <svg
          viewBox={`0 0 ${CRIMEA_SVG_WIDTH} ${CRIMEA_SVG_HEIGHT}`}
          className="w-full h-auto block select-none"
          role="img"
          aria-label={t('meetings.map_aria_label')}
        >
          {/* Subtle gridlines */}
          <g stroke="#bae6fd" strokeWidth="0.6" strokeDasharray="3 4" opacity="0.6">
            <line x1="0" y1="100" x2={CRIMEA_SVG_WIDTH} y2="100" />
            <line x1="0" y1="200" x2={CRIMEA_SVG_WIDTH} y2="200" />
            <line x1="0" y1="300" x2={CRIMEA_SVG_WIDTH} y2="300" />
            <line x1="155" y1="0" x2="155" y2={CRIMEA_SVG_HEIGHT} />
            <line x1="310" y1="0" x2="310" y2={CRIMEA_SVG_HEIGHT} />
            <line x1="465" y1="0" x2="465" y2={CRIMEA_SVG_HEIGHT} />
          </g>

          {/* Crimea peninsula outline */}
          <path
            d={coastlinePath}
            fill="#f0fdf4"
            stroke="#10b981"
            strokeWidth="2"
            strokeLinejoin="round"
            className="drop-shadow-sm"
          />

          {/* Subtle landmark labels */}
          {MAP_REFERENCE_CITIES.map((city) => {
            const p = projectCrimeaCoords(city.lat, city.lng)
            const label = pickLocalizedText(city.nameRu, city.nameCrh, i18n.language)
            return (
              <g key={city.id} pointerEvents="none">
                <circle cx={p.x} cy={p.y} r="2.2" fill="#065f46" opacity="0.35" />
                <text
                  x={p.x + (city.dx ?? 0)}
                  y={p.y + (city.dy ?? -7)}
                  textAnchor="middle"
                  fontSize="9"
                  fontWeight="600"
                  fill="#065f46"
                  opacity="0.58"
                >
                  {label}
                </text>
              </g>
            )
          })}

          {/* Village markers */}
          {projectedVillages.map(({ village, point }) => {
            const inDistrict = selectedDistrict === 'all' || village.districtId === selectedDistrict
            const isSelected = village.id === selectedVillageId
            const isHome = village.id === homeVillageId
            const hasMeetings = (meetingCounts[village.id] ?? 0) > 0

            const radius = isSelected ? 6.5 : isHome ? 5.5 : hasMeetings ? 5 : 3.2
            const fill = isSelected
              ? '#047857'
              : isHome
                ? '#f59e0b'
                : hasMeetings
                  ? '#10b981'
                  : '#64748b'
            const opacity = isSelected || isHome || hasMeetings ? 1 : inDistrict ? 0.65 : 0.16

            return (
              <g
                key={village.id}
                transform={`translate(${point.x}, ${point.y})`}
                onClick={() => onSelectVillage(village)}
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
                  <circle r={radius + 3.5} fill="#10b981" opacity="0.22" />
                )}
                {isSelected && (
                  <circle r={radius + 4} fill="#10b981" opacity="0.3" />
                )}
                <circle
                  r={radius}
                  fill={fill}
                  stroke="#ffffff"
                  strokeWidth={isSelected || isHome || hasMeetings ? 1.6 : 0.9}
                />
                {/* Larger invisible touch target for mobile taps */}
                <circle r="10" fill="transparent" />
              </g>
            )
          })}

          {/* Selected village floating label */}
          {selectedVillage && (() => {
            const p = projectCrimeaCoords(selectedVillage.lat, selectedVillage.lng)
            const text = formatVillagePrimaryName(selectedVillage, i18n.language)
            const flipLeft = p.x > CRIMEA_SVG_WIDTH - 140
            const labelX = flipLeft ? p.x - 10 : p.x + 10
            const labelY = p.y < 36 ? p.y + 18 : p.y - 10
            return (
              <text
                x={labelX}
                y={labelY}
                textAnchor={flipLeft ? 'end' : 'start'}
                fontSize="11"
                fontWeight="700"
                fill="#064e3b"
                stroke="#ffffff"
                strokeWidth="3"
                paintOrder="stroke"
                pointerEvents="none"
              >
                {text}
              </text>
            )
          })()}
        </svg>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-2 pt-2 text-[11px] text-gray-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-500 inline-block" />
            {t('meetings.map_legend_village')}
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
                {selectedDistrictObj && (
                  <p className="text-xs text-gray-500 mt-0.5">
                    {formatDistrictName(selectedDistrictObj, i18n.language)}
                  </p>
                )}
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

            <div className="flex flex-wrap items-center gap-3 text-xs text-gray-600">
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
            </div>
          </div>
        ) : (
          <p className="text-xs text-gray-500 text-center py-1">
            {t('meetings.map_tap_hint')}
          </p>
        )}
      </div>
    </div>
  )
}
