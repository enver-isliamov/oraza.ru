import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  CityOption,
  DEFAULT_CITY_ID,
  GEO_SNAP_RADIUS_KM,
  ResolvedCity,
  SelectedLocation,
  findNearestCity,
  formatCoordinates,
  getCityById,
  resolveCity,
} from '../data/cities'
import { reachGoal } from '../lib/analytics'

const STORAGE_KEY = 'oraza_selected_city'
const CITY_CHANGED_EVENT = 'oraza:city-changed'

export type GeolocationErrorCode = 'unsupported' | 'denied' | 'unavailable' | 'timeout'

export interface GeolocationResult {
  ok: boolean
  error?: GeolocationErrorCode
  snappedCity?: CityOption
  coords?: string
}

const DEFAULT_LOCATION: SelectedLocation = {
  type: 'preset',
  cityId: DEFAULT_CITY_ID,
}

function isValidLocation(value: unknown): value is SelectedLocation {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Record<string, unknown>

  if (candidate.type === 'preset' && typeof candidate.cityId === 'string') {
    return Boolean(getCityById(candidate.cityId))
  }

  if (
    candidate.type === 'geolocation' &&
    typeof candidate.lat === 'number' &&
    typeof candidate.lng === 'number' &&
    Number.isFinite(candidate.lat) &&
    Number.isFinite(candidate.lng) &&
    candidate.lat >= -90 &&
    candidate.lat <= 90 &&
    candidate.lng >= -180 &&
    candidate.lng <= 180
  ) {
    return true
  }

  return false
}

function readStoredLocation(): SelectedLocation {
  if (typeof window === 'undefined') return DEFAULT_LOCATION
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_LOCATION
    const parsed: unknown = JSON.parse(raw)
    return isValidLocation(parsed) ? parsed : DEFAULT_LOCATION
  } catch {
    return DEFAULT_LOCATION
  }
}

function writeStoredLocation(location: SelectedLocation): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(location))
    window.dispatchEvent(new CustomEvent<SelectedLocation>(CITY_CHANGED_EVENT, { detail: location }))
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function useSelectedCity() {
  const [location, setLocation] = useState<SelectedLocation>(() => readStoredLocation())
  const [detecting, setDetecting] = useState(false)

  useEffect(() => {
    const handleCustomEvent = (event: Event) => {
      const detail = (event as CustomEvent<SelectedLocation>).detail
      if (isValidLocation(detail)) {
        setLocation(detail)
      }
    }

    const handleStorageEvent = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) {
        setLocation(readStoredLocation())
      }
    }

    window.addEventListener(CITY_CHANGED_EVENT, handleCustomEvent)
    window.addEventListener('storage', handleStorageEvent)
    return () => {
      window.removeEventListener(CITY_CHANGED_EVENT, handleCustomEvent)
      window.removeEventListener('storage', handleStorageEvent)
    }
  }, [])

  const city: ResolvedCity = useMemo(() => resolveCity(location), [location])

  const selectPresetCity = useCallback((cityId: string) => {
    if (!getCityById(cityId)) return
    const next: SelectedLocation = { type: 'preset', cityId }
    setLocation(next)
    writeStoredLocation(next)
    reachGoal('prayer_city_changed', { city: cityId })
  }, [])

  const detectGeolocation = useCallback((): Promise<GeolocationResult> => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      return Promise.resolve({ ok: false, error: 'unsupported' })
    }

    setDetecting(true)
    return new Promise<GeolocationResult>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const { latitude: lat, longitude: lng } = position.coords
          const { city: nearest, distanceKm } = findNearestCity(lat, lng)

          if (distanceKm <= GEO_SNAP_RADIUS_KM) {
            const next: SelectedLocation = { type: 'preset', cityId: nearest.id }
            setLocation(next)
            writeStoredLocation(next)
            reachGoal('prayer_city_changed', { city: nearest.id, method: 'geolocation' })
            setDetecting(false)
            resolve({ ok: true, snappedCity: nearest })
            return
          }

          const next: SelectedLocation = {
            type: 'geolocation',
            lat: Number(lat.toFixed(4)),
            lng: Number(lng.toFixed(4)),
          }
          setLocation(next)
          writeStoredLocation(next)
          reachGoal('prayer_city_changed', { city: 'geolocation', method: 'geolocation' })
          setDetecting(false)
          resolve({ ok: true, coords: formatCoordinates(next.lat, next.lng) })
        },
        (error) => {
          setDetecting(false)
          let code: GeolocationErrorCode = 'unavailable'
          if (error.code === error.PERMISSION_DENIED) code = 'denied'
          else if (error.code === error.TIMEOUT) code = 'timeout'
          resolve({ ok: false, error: code })
        },
        { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
      )
    })
  }, [])

  return { location, city, selectPresetCity, detectGeolocation, detecting }
}
