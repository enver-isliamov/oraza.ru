import { useTranslation } from 'react-i18next'
import { ShieldCheck, BadgeCheck, Camera, AlertTriangle } from 'lucide-react'
import { formatShortDate } from '../lib/dateLocales'

export function VerifiedFundBadge({
  verified,
  hasPaymentUrl = false,
  verifiedAt,
  note,
  variant = 'compact',
}: {
  verified?: boolean
  hasPaymentUrl?: boolean
  verifiedAt?: string | null
  note?: string | null
  variant?: 'compact' | 'detail'
}) {
  const { t, i18n } = useTranslation()

  if (variant === 'compact') {
    if (!verified) return null
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
        <ShieldCheck className="w-3 h-3 flex-shrink-0" />
        <span>{t('trust.verified_fund')}</span>
      </span>
    )
  }

  if (verified) {
    return (
      <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 flex items-start gap-2.5">
        <ShieldCheck className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
        <div className="min-w-0 text-xs">
          <p className="font-semibold text-emerald-900">{t('trust.verified_fund_title')}</p>
          <p className="text-emerald-800 mt-0.5">{t('trust.verified_fund_desc')}</p>
          {note && <p className="text-emerald-900 font-medium mt-1">{note}</p>}
          {verifiedAt && (
            <p className="text-emerald-700/80 mt-1">
              {t('trust.verified_at', { date: formatShortDate(verifiedAt, i18n.language) })}
            </p>
          )}
        </div>
      </div>
    )
  }

  if (!hasPaymentUrl) return null

  return (
    <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 flex items-start gap-2.5">
      <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
      <div className="min-w-0 text-xs">
        <p className="font-semibold text-amber-900">{t('trust.unverified_fund_title')}</p>
        <p className="text-amber-800 mt-0.5">{t('trust.unverified_fund_desc')}</p>
      </div>
    </div>
  )
}

export function VerifiedOrganizerBadge({
  verified,
  compact = true,
}: {
  verified?: boolean
  compact?: boolean
}) {
  const { t } = useTranslation()
  if (!verified) return null
  return (
    <span
      className={`inline-flex items-center gap-1 font-semibold text-sky-700 bg-sky-50 border border-sky-200 rounded-full ${
        compact ? 'text-[10px] px-2 py-0.5' : 'text-xs px-2.5 py-0.5'
      }`}
    >
      <BadgeCheck className={compact ? 'w-3 h-3 flex-shrink-0' : 'w-3.5 h-3.5 flex-shrink-0'} />
      <span>{t('trust.verified_organizer')}</span>
    </span>
  )
}

export function PhotoReportBadge({ count }: { count?: number | null }) {
  const { t } = useTranslation()
  if (!count || count <= 0) return null
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-full">
      <Camera className="w-3 h-3 flex-shrink-0" />
      <span>{t('trust.photo_report_badge', { count })}</span>
    </span>
  )
}
