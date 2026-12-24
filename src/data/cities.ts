export interface CityOption {
  id: string
  nameRu: string
  nameCrh: string
  lat: number
  lng: number
  timeZone: 'Europe/Simferopol'
}

export type SelectedLocation =
  | { type: 'preset'; cityId: string }
  | { type: 'geolocation'; lat: number; lng: number }

export interface ResolvedCity {
  id: string
  isGeolocation: boolean
  isSimferopol: boolean
  nameRu: string
  nameCrh: string
  lat: number
  lng: number
  timeZone?: string
}

export const DEFAULT_CITY_ID = 'simferopol'
export const GEO_SNAP_RADIUS_KM = 25

export const CRIMEAN_CITIES: readonly CityOption[] = [
  { id: 'simferopol', nameRu: 'Симферополь', nameCrh: 'Aqmescit', lat: 44.9521, lng: 34.1024, timeZone: 'Europe/Simferopol' },
  { id: 'bakhchysarai', nameRu: 'Бахчисарай', nameCrh: 'Bağçasaray', lat: 44.7528, lng: 33.8608, timeZone: 'Europe/Simferopol' },
  { id: 'sevastopol', nameRu: 'Севастополь', nameCrh: 'Aqyar', lat: 44.6167, lng: 33.5254, timeZone: 'Europe/Simferopol' },
  { id: 'yalta', nameRu: 'Ялта', nameCrh: 'Yalta', lat: 44.4952, lng: 34.1663, timeZone: 'Europe/Simferopol' },
  { id: 'yevpatoria', nameRu: 'Евпатория', nameCrh: 'Kezlev', lat: 45.1904, lng: 33.3669, timeZone: 'Europe/Simferopol' },
  { id: 'feodosia', nameRu: 'Феодосия', nameCrh: 'Kefe', lat: 45.0319, lng: 35.3824, timeZone: 'Europe/Simferopol' },
  { id: 'kerch', nameRu: 'Керчь', nameCrh: 'Keriç', lat: 45.3562, lng: 36.4674, timeZone: 'Europe/Simferopol' },
  { id: 'dzhankoi', nameRu: 'Джанкой', nameCrh: 'Canköy', lat: 45.7086, lng: 34.3933, timeZone: 'Europe/Simferopol' },
  { id: 'alushta', nameRu: 'Алушта', nameCrh: 'Aluşta', lat: 44.6764, lng: 34.4100, timeZone: 'Europe/Simferopol' },
  { id: 'sudak', nameRu: 'Судак', nameCrh: 'Sudaq', lat: 44.8505, lng: 34.9762, timeZone: 'Europe/Simferopol' },
  { id: 'bilohirsk', nameRu: 'Белогорск', nameCrh: 'Qarasuvbazar', lat: 45.0545, lng: 34.6020, timeZone: 'Europe/Simferopol' },
  { id: 'saky', nameRu: 'Саки', nameCrh: 'Saq', lat: 45.1336, lng: 33.6000, timeZone: 'Europe/Simferopol' },
] as const

export function getCityById(cityId: string): CityOption | undefined {
  return CRIMEAN_CITIES.find((c) => c.id === cityId)
}

export function formatCoordinates(lat: number, lng: number): string {
  const latSuffix = lat >= 0 ? 'N' : 'S'
  const lngSuffix = lng >= 0 ? 'E' : 'W'
  return `${Math.abs(lat).toFixed(2)}° ${latSuffix}, ${Math.abs(lng).toFixed(2)}° ${lngSuffix}`
}

export function resolveCity(location: SelectedLocation): ResolvedCity {
  if (location.type === 'geolocation') {
    const coordsLabel = formatCoordinates(location.lat, location.lng)
    return {
      id: 'geolocation',
      isGeolocation: true,
      isSimferopol: false,
      nameRu: coordsLabel,
      nameCrh: coordsLabel,
      lat: location.lat,
      lng: location.lng,
      timeZone: undefined,
    }
  }

  const preset = getCityById(location.cityId) ?? CRIMEAN_CITIES[0]
  return {
    id: preset.id,
    isGeolocation: false,
    isSimferopol: preset.id === DEFAULT_CITY_ID,
    nameRu: preset.nameRu,
    nameCrh: preset.nameCrh,
    lat: preset.lat,
    lng: preset.lng,
    timeZone: preset.timeZone,
  }
}

export const DEFAULT_RESOLVED_CITY: ResolvedCity = resolveCity({
  type: 'preset',
  cityId: DEFAULT_CITY_ID,
})

function toRad(deg: number): number {
  return (deg * Math.PI) / 180
}

export function calculateDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const earthRadiusKm = 6371
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return earthRadiusKm * c
}

export function findNearestCity(
  lat: number,
  lng: number
): { city: CityOption; distanceKm: number } {
  let nearest = CRIMEAN_CITIES[0]
  let minDistance = Infinity

  for (const city of CRIMEAN_CITIES) {
    const distance = calculateDistanceKm(lat, lng, city.lat, city.lng)
    if (distance < minDistance) {
      minDistance = distance
      nearest = city
    }
  }

  return { city: nearest, distanceKm: minDistance }
}
