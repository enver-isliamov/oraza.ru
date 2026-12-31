import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Compass, MapPin, Navigation } from 'lucide-react'
import { ResolvedCity } from '../data/cities'
import { getCardinalDirectionKey, getQiblaDirection } from '../lib/prayerEngine'
import { pickLocalizedText } from '../lib/crhTranslit'
import { Button } from './ui/button'

interface QiblaCompassProps {
  city: ResolvedCity
  onOpenCityPicker: () => void
}

interface DeviceOrientationEventWithCompass extends DeviceOrientationEvent {
  webkitCompassHeading?: number
}

interface DeviceOrientationConstructorWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>
}

type CompassMode = 'static' | 'needs_permission' | 'active' | 'denied'

function getShortestAngleDiff(a: number, b: number): number {
  return Math.abs(((a - b + 540) % 360) - 180)
}

function needsOrientationPermission(): boolean {
  if (typeof window === 'undefined' || typeof DeviceOrientationEvent === 'undefined') {
    return false
  }
  const ctor = DeviceOrientationEvent as unknown as DeviceOrientationConstructorWithPermission
  return typeof ctor.requestPermission === 'function'
}

export default function QiblaCompass({ city, onOpenCityPicker }: QiblaCompassProps) {
  const { t, i18n } = useTranslation()

  const qiblaDeg = getQiblaDirection(city.lat, city.lng)
  const roundedDeg = Math.round(qiblaDeg)
  const cardinalKey = getCardinalDirectionKey(qiblaDeg)
  const cityDisplayName = pickLocalizedText(city.nameRu, city.nameCrh, i18n.language)

  const [mode, setMode] = useState<CompassMode>(() =>
    needsOrientationPermission() ? 'needs_permission' : 'static'
  )
  const [heading, setHeading] = useState<number | null>(null)
  const hasAbsoluteRef = useRef(false)
  const listeningRef = useRef(false)
  const mountedRef = useRef(true)
  const prevDialRef = useRef<number>(0)
  const prevNeedleRef = useRef<number>(qiblaDeg)

  const handleOrientation = useCallback((event: Event) => {
    const orientEvent = event as DeviceOrientationEventWithCompass
    const isAbsoluteEvent = event.type === 'deviceorientationabsolute'

    let nextHeading: number | null = null
    if (
      typeof orientEvent.webkitCompassHeading === 'number' &&
      Number.isFinite(orientEvent.webkitCompassHeading) &&
      orientEvent.webkitCompassHeading >= 0
    ) {
      nextHeading = orientEvent.webkitCompassHeading
    } else if (typeof orientEvent.alpha === 'number' && Number.isFinite(orientEvent.alpha)) {
      if (isAbsoluteEvent) {
        hasAbsoluteRef.current = true
        nextHeading = (360 - orientEvent.alpha) % 360
      } else if (!hasAbsoluteRef.current && orientEvent.absolute) {
        nextHeading = (360 - orientEvent.alpha) % 360
      }
    }

    if (nextHeading !== null) {
      setHeading(nextHeading)
      setMode('active')
    }
  }, [])

  const attachListeners = useCallback(() => {
    if (typeof window === 'undefined' || listeningRef.current) return
    if (typeof DeviceOrientationEvent === 'undefined') return
    listeningRef.current = true
    window.addEventListener('deviceorientationabsolute', handleOrientation, true)
    window.addEventListener('deviceorientation', handleOrientation, true)
  }, [handleOrientation])

  useEffect(() => {
    mountedRef.current = true
    if (!needsOrientationPermission()) {
      attachListeners()
    }
    return () => {
      mountedRef.current = false
      if (listeningRef.current) {
        window.removeEventListener('deviceorientationabsolute', handleOrientation, true)
        window.removeEventListener('deviceorientation', handleOrientation, true)
        listeningRef.current = false
      }
    }
  }, [attachListeners, handleOrientation])

  const handleRequestPermission = async () => {
    const ctor = DeviceOrientationEvent as unknown as DeviceOrientationConstructorWithPermission
    if (typeof ctor.requestPermission !== 'function') {
      attachListeners()
      return
    }
    try {
      const response = await ctor.requestPermission()
      if (!mountedRef.current) return
      if (response === 'granted') {
        attachListeners()
      } else {
        setMode('denied')
      }
    } catch {
      if (mountedRef.current) {
        setMode('denied')
      }
    }
  }

  const unwrapAngle = (prev: number, next: number) => {
    const delta = ((next - prev + 540) % 360 + 360) % 360 - 180
    return prev + delta
  }

  const isLive = mode === 'active' && heading !== null
  const rawDialRotation = isLive ? -heading : 0
  const rawNeedleRotation = isLive ? qiblaDeg - heading : qiblaDeg
  const dialRotation = unwrapAngle(prevDialRef.current, rawDialRotation)
  const needleRotation = unwrapAngle(prevNeedleRef.current, rawNeedleRotation)
  prevDialRef.current = dialRotation
  prevNeedleRef.current = needleRotation
  const isAligned = isLive && getShortestAngleDiff(heading, qiblaDeg) <= 5

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm text-center">
        <div className="flex items-center justify-center gap-2 text-emerald-700 mb-1">
          <Compass className="w-5 h-5" />
          <h2 className="text-lg font-bold text-gray-900">{t('namaz.qibla_title')}</h2>
        </div>
        <p className="text-xs text-gray-500 mb-4">{t('namaz.qibla_subtitle')}</p>

        {/* City pill */}
        <button
          type="button"
          onClick={onOpenCityPicker}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gray-50 hover:bg-gray-100 border border-gray-200 text-xs font-medium text-gray-700 transition-colors mb-6"
        >
          <MapPin className="w-3.5 h-3.5 text-emerald-600" />
          <span>{cityDisplayName}</span>
          <span className="text-emerald-600 ml-1">{t('namaz.qibla_change_city')}</span>
        </button>

        {/* Compass SVG */}
        <div className="relative mx-auto w-64 h-64 max-w-full flex items-center justify-center">
          {/* Top device reference notch */}
          <div
            className={`absolute -top-2 left-1/2 -translate-x-1/2 w-3 h-3 rounded-full z-10 transition-colors ${
              isAligned ? 'bg-emerald-500 ring-4 ring-emerald-200' : 'bg-gray-300'
            }`}
          />

          <div
            className={`w-full h-full rounded-full border-4 transition-colors relative flex items-center justify-center ${
              isAligned
                ? 'border-emerald-500 bg-emerald-50/40 shadow-lg shadow-emerald-100'
                : 'border-gray-100 bg-gradient-to-b from-gray-50 to-white'
            }`}
          >
            {/* Rotating compass rose */}
            <svg
              viewBox="0 0 240 240"
              className="w-full h-full transition-transform duration-150 ease-out"
              style={{ transform: `rotate(${dialRotation}deg)` }}
              aria-hidden="true"
            >
              <circle
                cx="120"
                cy="120"
                r="102"
                fill="none"
                stroke="#e5e7eb"
                strokeWidth="1.5"
              />
              {Array.from({ length: 36 }).map((_, idx) => {
                const angle = idx * 10
                const isMajor = idx % 9 === 0
                const isMedium = idx % 3 === 0
                const y1 = isMajor ? 22 : isMedium ? 26 : 30
                return (
                  <line
                    key={angle}
                    x1="120"
                    y1={y1}
                    x2="120"
                    y2="34"
                    stroke={isMajor ? '#059669' : '#cbd5e1'}
                    strokeWidth={isMajor ? 2.5 : 1.5}
                    transform={`rotate(${angle} 120 120)`}
                  />
                )
              })}

              <text
                x="120"
                y="54"
                textAnchor="middle"
                className="fill-rose-500 font-bold text-[14px]"
              >
                {t('namaz.cardinals.N')}
              </text>
              <text
                x="188"
                y="125"
                textAnchor="middle"
                className="fill-gray-500 font-semibold text-[13px]"
              >
                {t('namaz.cardinals.E')}
              </text>
              <text
                x="120"
                y="196"
                textAnchor="middle"
                className="fill-gray-500 font-semibold text-[13px]"
              >
                {t('namaz.cardinals.S')}
              </text>
              <text
                x="52"
                y="125"
                textAnchor="middle"
                className="fill-gray-500 font-semibold text-[13px]"
              >
                {t('namaz.cardinals.W')}
              </text>
            </svg>

            {/* Qibla needle overlay */}
            <div
              className="absolute inset-0 flex items-center justify-center transition-transform duration-150 ease-out pointer-events-none"
              style={{ transform: `rotate(${needleRotation}deg)` }}
            >
              <div className="flex flex-col items-center justify-start h-[176px]">
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shadow-md ${
                    isAligned ? 'bg-emerald-600 text-white' : 'bg-gray-900 text-amber-400'
                  }`}
                >
                  <Navigation className="w-4 h-4 fill-current -rotate-45" />
                </div>
                <div
                  className={`w-1 flex-1 rounded-full ${
                    isAligned ? 'bg-emerald-500' : 'bg-emerald-600/80'
                  }`}
                />
              </div>
            </div>

            {/* Center readout */}
            <div className="absolute w-16 h-16 rounded-full bg-white border border-gray-200 shadow-sm flex flex-col items-center justify-center">
              <span className="text-base font-black text-gray-900 tabular-nums leading-none">
                {roundedDeg}°
              </span>
              <span className="text-[10px] font-bold text-emerald-600 uppercase mt-0.5">
                {t(`namaz.cardinals.${cardinalKey}`)}
              </span>
            </div>
          </div>
        </div>

        <div className="mt-5">
          <div className="text-sm font-semibold text-gray-900 tabular-nums">
            {t('namaz.qibla_degrees', { deg: roundedDeg })} ({t(`namaz.cardinals.${cardinalKey}`)})
          </div>
          {isAligned && (
            <div className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
              {t('namaz.qibla_compass_aligned')}
            </div>
          )}
        </div>

        {mode === 'needs_permission' && (
          <Button
            type="button"
            onClick={handleRequestPermission}
            className="mt-4 w-full sm:w-auto gap-2 bg-emerald-600 hover:bg-emerald-700"
          >
            <Compass className="w-4 h-4" />
            <span>{t('namaz.qibla_enable_compass')}</span>
          </Button>
        )}

        <div className="mt-4 rounded-xl bg-emerald-50 border border-emerald-100 p-3 text-xs text-emerald-800 leading-relaxed">
          {mode === 'active'
            ? t('namaz.qibla_compass_active')
            : mode === 'denied'
              ? t('namaz.qibla_compass_denied')
              : t('namaz.qibla_compass_fallback', { deg: roundedDeg })}
        </div>

        <p className="mt-3 text-[11px] text-gray-400">{t('namaz.qibla_hint')}</p>
      </div>
    </div>
  )
}
