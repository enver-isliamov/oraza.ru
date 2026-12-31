import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Loader2, LocateFixed, MapPin, Search } from 'lucide-react'
import { toast } from 'sonner'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from './ui/dialog'
import { Input } from './ui/input'
import { Button } from './ui/button'
import { CRIMEAN_CITIES, ResolvedCity } from '../data/cities'
import { normalizeSearchText } from '../data/villages'
import { GeolocationResult } from '../hooks/useSelectedCity'
import { isCrhLanguage, pickLocalizedText } from '../lib/crhTranslit'

interface CityPickerDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  selectedCity: ResolvedCity
  onSelectCity: (cityId: string) => void
  onDetectGeolocation: () => Promise<GeolocationResult>
  detecting: boolean
}

export default function CityPickerDialog({
  open,
  onOpenChange,
  selectedCity,
  onSelectCity,
  onDetectGeolocation,
  detecting,
}: CityPickerDialogProps) {
  const { t, i18n } = useTranslation()
  const isCrh = isCrhLanguage(i18n.language)
  const [query, setQuery] = useState('')

  const filteredCities = useMemo(() => {
    const trimmed = normalizeSearchText(query)
    if (!trimmed) return CRIMEAN_CITIES
    return CRIMEAN_CITIES.filter(
      (city) =>
        normalizeSearchText(city.nameRu).includes(trimmed) ||
        normalizeSearchText(city.nameCrh).includes(trimmed) ||
        normalizeSearchText(pickLocalizedText(city.nameRu, city.nameCrh, 'crh-Cyrl')).includes(trimmed)
    )
  }, [query])

  const handleSelect = (cityId: string) => {
    onSelectCity(cityId)
    setQuery('')
    onOpenChange(false)
  }

  const handleDetect = async () => {
    const result = await onDetectGeolocation()
    if (result.ok) {
      if (result.snappedCity) {
        const cityName = pickLocalizedText(
          result.snappedCity.nameRu,
          result.snappedCity.nameCrh,
          i18n.language
        )
        toast.success(t('namaz.geo_detected_city', { city: cityName }))
      } else {
        toast.success(t('namaz.geo_detected_coords', { coords: result.coords || 'GPS' }))
      }
      setQuery('')
      onOpenChange(false)
      return
    }

    switch (result.error) {
      case 'unsupported':
        toast.error(t('namaz.geo_unsupported'))
        break
      case 'denied':
        toast.error(t('namaz.geo_denied'))
        break
      case 'timeout':
        toast.error(t('namaz.geo_timeout'))
        break
      default:
        toast.error(t('namaz.geo_unavailable'))
        break
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md max-h-[85vh] flex flex-col gap-3">
        <DialogHeader>
          <DialogTitle>{t('namaz.city_picker_title')}</DialogTitle>
          <DialogDescription>{t('namaz.city_picker_desc')}</DialogDescription>
        </DialogHeader>

        <Button
          type="button"
          variant="outline"
          onClick={handleDetect}
          disabled={detecting}
          className="w-full justify-center gap-2 border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 hover:text-emerald-800"
        >
          {detecting ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <LocateFixed className="w-4 h-4" />
          )}
          <span>{detecting ? t('namaz.detecting_location') : t('namaz.detect_location')}</span>
        </Button>

        <div className="relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('namaz.city_search_placeholder')}
            className="pl-9"
          />
        </div>

        <div className="overflow-y-auto max-h-[45vh] -mx-1 px-1 space-y-1">
          {filteredCities.length === 0 ? (
            <div className="py-8 text-center text-sm text-gray-500">
              {t('namaz.city_not_found')}
            </div>
          ) : (
            filteredCities.map((city) => {
              const isSelected = !selectedCity.isGeolocation && selectedCity.id === city.id
              const crhName = pickLocalizedText(city.nameRu, city.nameCrh, isCrh ? i18n.language : 'crh-Latn')
              const primaryName = isCrh ? crhName : city.nameRu
              const secondaryName = isCrh ? city.nameRu : city.nameCrh

              return (
                <button
                  key={city.id}
                  type="button"
                  onClick={() => handleSelect(city.id)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left transition-colors ${
                    isSelected
                      ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
                      : 'hover:bg-gray-50 border border-transparent text-gray-800'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <MapPin
                      className={`w-4 h-4 flex-shrink-0 ${
                        isSelected ? 'text-emerald-600' : 'text-gray-400'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate">{primaryName}</div>
                      <div className="text-xs text-gray-500 truncate">{secondaryName}</div>
                    </div>
                  </div>
                  {isSelected && (
                    <span className="w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center flex-shrink-0">
                      <Check className="w-3.5 h-3.5" />
                    </span>
                  )}
                </button>
              )
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
