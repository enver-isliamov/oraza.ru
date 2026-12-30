import { useState, useEffect, useMemo, useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  Bell,
  BellOff,
  BellRing,
  CheckCheck,
  ChevronRight,
  Clock,
  Loader2,
  Send,
  Share,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { format } from 'date-fns'
import { getDateFnsLocale } from '../lib/dateLocales'
import { pickLocalizedText } from '../lib/crhTranslit'
import { useTranslation, Trans } from 'react-i18next'
import { useNotifications, AppNotification } from '../hooks/useNotifications'
import { useAuth } from '../hooks/useAuth'
import { useSelectedCity } from '../hooks/useSelectedCity'
import { CRIMEAN_CITIES } from '../data/cities'
import { LEAD_MINUTE_OPTIONS, usePrayerReminders } from '../hooks/usePrayerReminders'
import { supabase } from '../lib/supabase'
import { reachGoal } from '../lib/analytics'

const VAPID_PUBLIC_KEY =
  import.meta.env.VITE_VAPID_PUBLIC_KEY ||
  'BD6HcwhDmsVV41he4vOhZ9L6MI8qGQR5ZDRxTJpJN_cogqm0VFeMH0pekjQw24AHXZGYpV1U9dA-mzydQXxgznA'

type PushStatus =
  | 'loading'
  | 'unsupported'
  | 'ios_needs_pwa'
  | 'denied'
  | 'unsubscribed'
  | 'subscribed'

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')

  const rawData = window.atob(base64)
  const outputArray = new Uint8Array(rawData.length)

  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i)
  }
  return outputArray
}

async function getReadyServiceWorker(timeoutMs = 4000): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null
  return Promise.race([
    navigator.serviceWorker.ready.catch(() => null),
    new Promise<null>((resolve) => window.setTimeout(() => resolve(null), timeoutMs)),
  ])
}

const typeIcon: Record<string, string> = {
  meeting_update: '📅',
  meeting_date_set: '🔔',
  help_response: '🤝',
  help_request_new: '🆘',
  system: 'ℹ️',
  comment_reply: '💬',
  mention: '👤',
  prayer_reminder: '🕌',
  admin_alert: '🛡️',
}

export default function Notifications() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const { user } = useAuth()
  const { city: selectedCity } = useSelectedCity()
  const { notifications, unreadCount, markRead, markAllRead, clearRead } = useNotifications(
    user?.id ?? null
  )
  const defaultCityId = selectedCity.isGeolocation ? 'simferopol' : selectedCity.id
  const {
    settings: reminderSettings,
    setSettings: setReminderSettings,
    saving: savingReminders,
    tableUnavailable: remindersTableUnavailable,
    saveSettings: saveReminderSettings,
  } = usePrayerReminders(user?.id ?? null, defaultCityId, i18n.language)
  const [pushStatus, setPushStatus] = useState<PushStatus>('loading')
  const [isUpdatingPush, setIsUpdatingPush] = useState(false)
  const [telegramLinked, setTelegramLinked] = useState<boolean | null>(null)

  useEffect(() => {
    if (location.hash === '#reminders' && user) {
      const el = document.getElementById('reminders')
      if (el) {
        window.setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150)
      }
    }
  }, [location.hash, user])

  const handleSaveReminders = async () => {
    if (!reminderSettings) return
    const result = await saveReminderSettings({
      ...reminderSettings,
      language: (i18n.language === 'crh-Cyrl' || i18n.language === 'crh-Latn'
        ? i18n.language
        : 'ru'),
    })
    if (result.ok) {
      reachGoal('prayer_reminder_saved', { city: reminderSettings.city_id })
      toast.success(t('notifications.reminder_saved'))
    } else if (result.error === 'MIGRATION_PENDING') {
      toast.info(t('notifications.reminder_migration_pending'))
    } else {
      toast.error(result.error || t('common.error'))
    }
  }

  const dateLocale = getDateFnsLocale(i18n.language)

  const refreshPushStatus = useCallback(async () => {
    const userAgent = window.navigator.userAgent.toLowerCase()
    const isApple = /iphone|ipad|ipod/.test(userAgent)
    const standalone =
      Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone) ||
      window.matchMedia('(display-mode: standalone)').matches

    if (isApple && !standalone) {
      setPushStatus('ios_needs_pwa')
      return
    }

    if (
      !('serviceWorker' in navigator) ||
      !('PushManager' in window) ||
      !('Notification' in window)
    ) {
      setPushStatus('unsupported')
      return
    }

    const perm = Notification.permission
    if (perm === 'denied') {
      setPushStatus('denied')
      return
    }

    if (perm !== 'granted') {
      setPushStatus('unsubscribed')
      return
    }

    const registration = await getReadyServiceWorker(4000)
    if (!registration?.pushManager) {
      setPushStatus('unsubscribed')
      return
    }

    try {
      const subscription = await registration.pushManager.getSubscription()
      setPushStatus(subscription ? 'subscribed' : 'unsubscribed')
    } catch {
      setPushStatus('unsubscribed')
    }
  }, [])

  useEffect(() => {
    refreshPushStatus()
  }, [refreshPushStatus])

  useEffect(() => {
    if (!user) {
      setTelegramLinked(null)
      return
    }
    let cancelled = false
    supabase
      .from('telegram_users')
      .select('telegram_id')
      .eq('user_id', user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) {
          setTelegramLinked(Boolean(data?.telegram_id))
        }
      })
    return () => {
      cancelled = true
    }
  }, [user])

  const groupedNotifications = useMemo(() => {
    const groups: Record<string, AppNotification[]> = {}
    notifications.forEach((n) => {
      const key = n.link || n.id
      if (!groups[key]) groups[key] = []
      groups[key].push(n)
    })

    return Object.entries(groups)
      .map(([key, items]) => ({
        key,
        items: items.sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        ),
        latestDate: new Date(items[0].created_at),
        hasUnread: items.some((i) => !i.is_read),
        link: items[0].link,
        type: items[0].type,
      }))
      .sort((a, b) => b.latestDate.getTime() - a.latestDate.getTime())
  }, [notifications])

  const requestPushPermission = async () => {
    if (!user) return

    if (pushStatus === 'ios_needs_pwa') {
      toast.error(t('notifications.toast.iphone_pwa_needed'))
      return
    }

    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
      toast.error(t('notifications.toast.push_api_not_supported'))
      setPushStatus('unsupported')
      return
    }

    try {
      setIsUpdatingPush(true)

      const perm = await Notification.requestPermission()
      if (perm === 'denied') {
        setPushStatus('denied')
        toast.error(t('notifications.toast.push_denied'))
        return
      }

      if (perm !== 'granted') {
        setPushStatus('unsubscribed')
        toast.error(t('notifications.toast.push_denied'))
        return
      }

      const registration = await getReadyServiceWorker(6000)
      if (!registration?.pushManager) {
        throw new Error('PushManager_Not_Supported')
      }

      let subscription = await registration.pushManager.getSubscription()
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
        })
      }

      const { error } = await supabase
        .from('push_subscriptions')
        .upsert(
          {
            user_id: user.id,
            subscription: subscription.toJSON(),
          },
          { onConflict: 'user_id, subscription' }
        )

      if (error) throw error

      setPushStatus('subscribed')
      reachGoal('push_subscribed')
      toast.success(t('notifications.toast.push_enabled'))
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : ''
      console.error('Error requesting push permission:', message)
      if (message === 'PushManager_Not_Supported') {
        setPushStatus('unsupported')
        toast.error(t('notifications.toast.push_api_not_supported'))
      } else {
        toast.error(
          `${t('notifications.toast.error_prefix')}${message || t('notifications.toast.error_default')}`
        )
      }
    } finally {
      setIsUpdatingPush(false)
    }
  }

  const unsubscribePush = async () => {
    if (!user) return
    try {
      setIsUpdatingPush(true)
      const registration = await getReadyServiceWorker(4000)
      const subscription = await registration?.pushManager?.getSubscription()

      if (subscription) {
        const endpoint = subscription.endpoint
        await subscription.unsubscribe().catch(() => false)
        const { error } = await supabase
          .from('push_subscriptions')
          .delete()
          .eq('user_id', user.id)
          .eq('subscription->>endpoint', endpoint)
        if (error) throw error
      }

      setPushStatus('unsubscribed')
      toast.success(t('notifications.toast.push_disabled'))
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : ''
      console.error('Error unsubscribing push:', message)
      toast.error(
        `${t('notifications.toast.error_prefix')}${message || t('notifications.toast.error_disable')}`
      )
    } finally {
      setIsUpdatingPush(false)
    }
  }

  const handleGroupClick = (group: (typeof groupedNotifications)[number]) => {
    group.items.forEach((n) => {
      if (!n.is_read) markRead(n.id)
    })

    if (group.link) navigate(group.link)
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center px-4">
          <Bell className="w-12 h-12 text-gray-200 mx-auto mb-3" />
          <p className="text-gray-500 mb-4">{t('notifications.login_prompt')}</p>
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="bg-emerald-500 text-white px-6 py-2.5 rounded-xl font-medium"
          >
            {t('notifications.login_button')}
          </button>
        </div>
      </div>
    )
  }

  const readCount = notifications.filter((n) => n.is_read).length

  return (
    <div className="animate-fade-in min-h-screen bg-gray-50">
      <div className="bg-white px-4 py-4 border-b border-gray-200 sticky top-0 z-10">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-gray-800">{t('notifications.title')}</h1>
            {unreadCount > 0 && (
              <p className="text-sm text-emerald-600">
                {t('notifications.unread_count', { count: unreadCount })}
              </p>
            )}
          </div>
          <div className="flex items-center gap-3">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="p-2 text-gray-400 hover:text-emerald-600 transition-colors"
                title={t('notifications.mark_all_read')}
              >
                <CheckCheck className="w-5 h-5" />
              </button>
            )}
            {readCount > 0 && (
              <button
                type="button"
                onClick={clearRead}
                className="p-2 text-gray-400 hover:text-rose-600 transition-colors"
                title={t('notifications.clear_read')}
              >
                <Trash2 className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="p-4 pb-24 space-y-4">
        {/* Push status card */}
        {pushStatus === 'subscribed' && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <BellRing className="w-5 h-5 text-emerald-600 flex-shrink-0" />
              <span className="text-sm font-medium text-emerald-900 truncate">
                {t('notifications.push_active')}
              </span>
            </div>
            <button
              type="button"
              onClick={unsubscribePush}
              disabled={isUpdatingPush}
              className="text-xs font-semibold text-emerald-700 hover:text-rose-600 transition-colors flex-shrink-0 disabled:opacity-50"
            >
              {isUpdatingPush ? t('notifications.disabling') : t('notifications.disable_button')}
            </button>
          </div>
        )}

        {pushStatus === 'unsubscribed' && (
          <div className="bg-white border border-blue-100 rounded-2xl p-5 shadow-sm">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 bg-blue-50 rounded-2xl flex items-center justify-center flex-shrink-0">
                <BellRing className="w-6 h-6 text-blue-600" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-bold text-gray-900">{t('notifications.stay_informed_title')}</h3>
                <p className="text-sm text-gray-500 mt-1 leading-relaxed">
                  {t('notifications.stay_informed_desc')}
                </p>
                <button
                  type="button"
                  onClick={requestPushPermission}
                  disabled={isUpdatingPush}
                  className="mt-4 w-full bg-blue-600 text-white font-semibold py-3 rounded-xl hover:bg-blue-700 transition-colors flex items-center justify-center gap-2 disabled:opacity-50 shadow-md shadow-blue-100"
                >
                  {isUpdatingPush ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>{t('notifications.enabling')}</span>
                    </>
                  ) : (
                    <span>{t('notifications.enable_button')}</span>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {pushStatus === 'ios_needs_pwa' && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-3">
            <Share className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-amber-900">{t('notifications.stay_informed_title')}</h3>
              <p className="text-xs text-amber-800 leading-normal">
                <Trans
                  i18nKey="notifications.iphone_instruction"
                  components={{ strong: <strong /> }}
                />
              </p>
            </div>
          </div>
        )}

        {pushStatus === 'denied' && (
          <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-start gap-3">
            <BellOff className="w-5 h-5 text-rose-500 flex-shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-rose-900">{t('notifications.push_denied_title')}</h3>
              <p className="text-xs text-rose-800 leading-relaxed">
                {t('notifications.push_denied_desc')}
              </p>
            </div>
          </div>
        )}

        {pushStatus === 'unsupported' && (
          <div className="bg-gray-100 border border-gray-200 rounded-2xl p-4 flex items-start gap-3">
            <BellOff className="w-5 h-5 text-gray-500 flex-shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-gray-800">
                {t('notifications.push_unsupported_title')}
              </h3>
              <p className="text-xs text-gray-600 leading-relaxed">
                {t('notifications.push_unsupported_desc')}
              </p>
            </div>
          </div>
        )}

        {/* Telegram alternative / linked status card */}
        {telegramLinked === true ? (
          <div className="bg-blue-50/70 border border-blue-100 rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Send className="w-4 h-4 text-blue-600 flex-shrink-0" />
              <span className="text-xs font-medium text-blue-900 truncate">
                {t('notifications.telegram_linked_badge')}
              </span>
            </div>
            <button
              type="button"
              onClick={() => navigate('/profile')}
              className="text-xs font-semibold text-blue-600 hover:underline flex-shrink-0"
            >
              {t('notifications.telegram_manage')}
            </button>
          </div>
        ) : telegramLinked === false ? (
          <div className="bg-white border border-blue-100 rounded-2xl p-4 flex items-center justify-between gap-3 shadow-sm">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center flex-shrink-0">
                <Send className="w-5 h-5 text-blue-600" />
              </div>
              <div className="min-w-0">
                <h4 className="text-sm font-bold text-gray-900 truncate">
                  {t('notifications.telegram_fallback_title')}
                </h4>
                <p className="text-xs text-gray-500 leading-snug">
                  {t('notifications.telegram_fallback_desc')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('/profile')}
              className="bg-blue-500 hover:bg-blue-600 text-white text-xs font-semibold px-3.5 py-2 rounded-xl flex-shrink-0 transition-colors"
            >
              {t('notifications.telegram_connect')}
            </button>
          </div>
        ) : null}

        {/* Prayer, Suhur & Iftar reminders settings */}
        {reminderSettings && (
          <section
            id="reminders"
            className="bg-white border border-emerald-100 rounded-2xl p-4 shadow-sm space-y-3.5 scroll-mt-20"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 bg-emerald-50 rounded-xl flex items-center justify-center flex-shrink-0">
                <Clock className="w-5 h-5 text-emerald-600" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-gray-900">
                  {t('notifications.reminders_title')}
                </h3>
                <p className="text-xs text-gray-500 mt-0.5 leading-snug">
                  {t('notifications.reminders_desc')}
                </p>
              </div>
            </div>

            {remindersTableUnavailable && (
              <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                {t('notifications.reminder_migration_pending')}
              </div>
            )}

            <div className="space-y-2">
              {([
                ['suhur_enabled', 'notifications.reminder_suhur'],
                ['iftar_enabled', 'notifications.reminder_iftar'],
                ['prayers_enabled', 'notifications.reminder_prayers'],
                ['only_during_ramadan', 'notifications.reminder_ramadan_only'],
              ] as const).map(([key, labelKey]) => (
                <label
                  key={key}
                  className="flex items-center justify-between gap-3 py-1.5 border-b border-gray-50 last:border-0 cursor-pointer"
                >
                  <span className="text-sm text-gray-800">{t(labelKey)}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(reminderSettings[key])}
                    onChange={(e) =>
                      setReminderSettings((prev) =>
                        prev ? { ...prev, [key]: e.target.checked } : prev
                      )
                    }
                    className="h-4 w-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
                  />
                </label>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-gray-600">
                  {t('notifications.reminder_city_label')}
                </span>
                <select
                  value={reminderSettings.city_id}
                  onChange={(e) =>
                    setReminderSettings((prev) =>
                      prev ? { ...prev, city_id: e.target.value } : prev
                    )
                  }
                  className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  {CRIMEAN_CITIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {pickLocalizedText(c.nameRu, c.nameCrh, i18n.language)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-gray-600">
                  {t('notifications.reminder_lead_label')}
                </span>
                <select
                  value={reminderSettings.lead_minutes}
                  onChange={(e) =>
                    setReminderSettings((prev) =>
                      prev ? { ...prev, lead_minutes: Number(e.target.value) } : prev
                    )
                  }
                  className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  {LEAD_MINUTE_OPTIONS.map((min) => (
                    <option key={min} value={min}>
                      {t('notifications.reminder_lead_min', { count: min })}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {pushStatus !== 'subscribed' && telegramLinked !== true && (
              <p className="text-[11px] text-amber-800 bg-amber-50/70 rounded-xl px-3 py-2 leading-snug">
                {t('notifications.reminder_channel_hint')}
              </p>
            )}

            <button
              type="button"
              onClick={handleSaveReminders}
              disabled={savingReminders}
              className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-semibold py-2.5 rounded-xl transition-colors flex items-center justify-center gap-2"
            >
              {savingReminders && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{t('notifications.reminder_save')}</span>
            </button>
          </section>
        )}

        {notifications.length === 0 ? (
          <div className="text-center py-12">
            <div className="w-20 h-20 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <Bell className="w-10 h-10 text-gray-300" />
            </div>
            <h3 className="text-lg font-semibold text-gray-800">
              {t('notifications.no_notifications_title')}
            </h3>
            <p className="text-sm text-gray-500 mt-1 max-w-[240px] mx-auto">
              {t('notifications.no_notifications_desc')}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {groupedNotifications.map((group) => (
              <div
                key={group.key}
                className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => handleGroupClick(group)}
                  className={`w-full text-left p-4 transition-colors hover:bg-gray-50 flex items-start gap-3 ${
                    group.hasUnread ? 'bg-emerald-50/30' : ''
                  }`}
                >
                  <div className="w-12 h-12 rounded-xl bg-gray-50 flex items-center justify-center text-2xl flex-shrink-0 border border-gray-100">
                    {typeIcon[group.type] ?? '🔔'}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-col">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-0.5">
                          {t(`notifications.type_labels.${group.type}`, {
                            defaultValue: t('notifications.default_label'),
                          })}
                        </span>
                        <h4
                          className={`font-bold text-sm leading-tight ${
                            group.hasUnread ? 'text-gray-900' : 'text-gray-600'
                          }`}
                        >
                          {group.items[0].title}
                        </h4>
                      </div>
                      {group.hasUnread && (
                        <div className="w-2.5 h-2.5 bg-emerald-500 rounded-full flex-shrink-0 mt-1 shadow-sm shadow-emerald-200" />
                      )}
                    </div>

                    {group.items.length > 1 ? (
                      <div className="mt-2 space-y-2">
                        {group.items.slice(0, 3).map((item) => (
                          <div key={item.id} className="flex items-start gap-2">
                            <div className="w-1 h-1 bg-gray-300 rounded-full mt-1.5 flex-shrink-0" />
                            <p className="text-xs text-gray-500 line-clamp-1">
                              {item.body || t('notifications.no_description')}
                            </p>
                          </div>
                        ))}
                        {group.items.length > 3 && (
                          <p className="text-[10px] font-medium text-emerald-600">
                            {t('notifications.more_messages', { count: group.items.length - 3 })}
                          </p>
                        )}
                      </div>
                    ) : (
                      group.items[0].body && (
                        <p className="text-xs text-gray-500 mt-1 line-clamp-2 leading-relaxed">
                          {group.items[0].body}
                        </p>
                      )
                    )}

                    <div className="mt-3 flex items-center justify-between">
                      <span className="text-[10px] text-gray-400 font-medium">
                        {format(group.latestDate, 'd MMMM, HH:mm', { locale: dateLocale })}
                      </span>
                      {group.link && (
                        <div className="flex items-center gap-1 text-[10px] font-bold text-emerald-600 uppercase tracking-tight">
                          <span>{t('notifications.more_details')}</span>
                          <ChevronRight className="w-3 h-3" />
                        </div>
                      )}
                    </div>
                  </div>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
