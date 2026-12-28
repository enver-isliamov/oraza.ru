import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MapPin, Search, Users, X } from 'lucide-react'
import {
  CRIMEA_DISTRICTS,
  CrimeaDistrictId,
  formatDistrictName,
  formatVillageDisplayName,
  formatVillageSubtitle,
  searchVillages,
} from '../data/villages'
import { toCrhScript } from '../lib/crhTranslit'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog'
import { Input } from './ui/input'
import { Button } from './ui/button'

export interface VillageSelection {
  villageId: string | null
  villageRu: string
  villageCrh: string
}

interface VillagePickerDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  selectedVillageId?: string | null
  villageCounts?: Record<string, number>
  allowClear?: boolean
  title?: string
  onSelect: (selection: VillageSelection) => void
  onClear?: () => void
}

export default function VillagePickerDialog({
  open,
  onOpenChange,
  selectedVillageId,
  villageCounts = {},
  allowClear = false,
  title,
  onSelect,
  onClear,
}: VillagePickerDialogProps) {
  const { t, i18n } = useTranslation()
  const [query, setQuery] = useState('')
  const [district, setDistrict] = useState<CrimeaDistrictId | 'all'>('all')
  const [showManual, setShowManual] = useState(false)
  const [manualName, setManualName] = useState('')

  const matches = useMemo(() => searchVillages(query, district), [query, district])

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen) {
      setShowManual(false)
      setManualName('')
    }
    onOpenChange(nextOpen)
  }

  const handleManualSubmit = () => {
    const clean = manualName.trim()
    if (!clean) return
    onSelect({
      villageId: null,
      villageRu: clean,
      villageCrh: toCrhScript(clean, 'latn'),
    })
    handleClose(false)
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-lg max-h-[88vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="px-4 pt-4 pb-3 border-b border-gray-100">
          <DialogTitle>{title || t('villages.picker_title')}</DialogTitle>
          <div className="relative mt-2">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('villages.search_placeholder')}
              className="pl-9 pr-8"
              autoFocus
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                aria-label={t('common.close')}
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <div className="flex gap-1.5 overflow-x-auto pt-2 pb-1 hide-scrollbar">
            <button
              type="button"
              onClick={() => setDistrict('all')}
              className={`px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap border transition-colors ${
                district === 'all'
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
              }`}
            >
              {t('villages.all_districts')}
            </button>
            {CRIMEA_DISTRICTS.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setDistrict(d.id)}
                className={`px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap border transition-colors ${
                  district === d.id
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
                }`}
              >
                {formatDistrictName(d, i18n.language)}
              </button>
            ))}
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto px-4 py-2 space-y-1.5 min-h-[200px]">
          {matches.length === 0 ? (
            <div className="text-center py-8 text-sm text-gray-500">
              <p>{t('villages.no_results')}</p>
            </div>
          ) : (
            matches.map((village) => {
              const active = selectedVillageId === village.id
              const count = villageCounts[village.id] ?? 0
              return (
                <button
                  key={village.id}
                  type="button"
                  onClick={() => {
                    onSelect({
                      villageId: village.id,
                      villageRu: formatVillageDisplayName(village, 'ru'),
                      villageCrh: village.historicalCrh,
                    })
                    handleClose(false)
                  }}
                  className={`w-full text-left px-3 py-2.5 rounded-xl border transition-colors flex items-center justify-between gap-2 ${
                    active
                      ? 'bg-emerald-50 border-emerald-300'
                      : 'bg-white border-gray-100 hover:bg-gray-50'
                  }`}
                >
                  <div className="min-w-0 flex items-start gap-2.5">
                    <MapPin
                      className={`w-4 h-4 mt-0.5 flex-shrink-0 ${
                        active ? 'text-emerald-600' : 'text-gray-400'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-gray-900 truncate">
                        {formatVillageDisplayName(village, i18n.language)}
                      </p>
                      <p className="text-xs text-gray-500 truncate">
                        {formatVillageSubtitle(village, i18n.language)}
                      </p>
                    </div>
                  </div>
                  {count > 0 && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-100 px-2 py-0.5 rounded-full flex-shrink-0">
                      <Users className="w-3 h-3" />
                      {count}
                    </span>
                  )}
                </button>
              )
            })
          )}
        </div>

        <div className="px-4 py-3 border-t border-gray-100 bg-gray-50 space-y-2">
          {showManual ? (
            <div className="space-y-2">
              <Input
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder={t('villages.manual_placeholder')}
                maxLength={120}
              />
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowManual(false)}
                  className="flex-1"
                >
                  {t('common.cancel')}
                </Button>
                <Button
                  type="button"
                  onClick={handleManualSubmit}
                  disabled={!manualName.trim()}
                  className="flex-1"
                >
                  {t('villages.manual_confirm')}
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setManualName(query.trim())
                  setShowManual(true)
                }}
                className="flex-1 text-xs"
              >
                {t('villages.manual_option')}
              </Button>
              {allowClear && onClear && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    onClear()
                    handleClose(false)
                  }}
                  className="text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                >
                  {t('villages.clear')}
                </Button>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
