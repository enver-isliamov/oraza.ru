import { useCallback, useEffect, useRef, useState } from 'react'
import useSWR, { mutate } from 'swr'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { supabase } from '../lib/supabase'
import { reachGoal } from '../lib/analytics'

export type FastingStatus = 'fasted' | 'missed' | 'made_up' | 'exempt'
export type FastingLogsMap = Record<number, FastingStatus>

export type QazaKey = 'fasting_days' | 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha'

export interface QazaCounters {
  fasting_days: number
  fajr: number
  dhuhr: number
  asr: number
  maghrib: number
  isha: number
}

export const DEFAULT_QAZA_COUNTERS: QazaCounters = {
  fasting_days: 0,
  fajr: 0,
  dhuhr: 0,
  asr: 0,
  maghrib: 0,
  isha: 0,
}

const VALID_FASTING_STATUSES: readonly FastingStatus[] = ['fasted', 'missed', 'made_up', 'exempt']
const QAZA_KEYS: readonly QazaKey[] = ['fasting_days', 'fajr', 'dhuhr', 'asr', 'maghrib', 'isha']
const MAX_QAZA_VALUE = 36500

const getLogsStorageKey = (hijriYear: number) => `oraza_ramadan_logs_${hijriYear}`
const QAZA_STORAGE_KEY = 'oraza_qaza_counters'

function clampQaza(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.min(MAX_QAZA_VALUE, Math.round(value)))
}

function readLocalLogs(hijriYear: number): FastingLogsMap {
  if (typeof window === 'undefined') return {}
  try {
    const raw = window.localStorage.getItem(getLogsStorageKey(hijriYear))
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, unknown>
    if (!parsed || typeof parsed !== 'object') return {}
    const result: FastingLogsMap = {}
    for (const [k, v] of Object.entries(parsed)) {
      const day = Number(k)
      if (
        Number.isInteger(day) &&
        day >= 1 &&
        day <= 30 &&
        typeof v === 'string' &&
        (VALID_FASTING_STATUSES as readonly string[]).includes(v)
      ) {
        result[day] = v as FastingStatus
      }
    }
    return result
  } catch {
    return {}
  }
}

function writeLocalLogs(hijriYear: number, logs: FastingLogsMap): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(getLogsStorageKey(hijriYear), JSON.stringify(logs))
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function readLocalQaza(): QazaCounters {
  if (typeof window === 'undefined') return { ...DEFAULT_QAZA_COUNTERS }
  try {
    const raw = window.localStorage.getItem(QAZA_STORAGE_KEY)
    if (!raw) return { ...DEFAULT_QAZA_COUNTERS }
    const parsed = JSON.parse(raw) as Record<string, unknown>
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_QAZA_COUNTERS }
    return {
      fasting_days: clampQaza(Number(parsed.fasting_days ?? 0)),
      fajr: clampQaza(Number(parsed.fajr ?? 0)),
      dhuhr: clampQaza(Number(parsed.dhuhr ?? 0)),
      asr: clampQaza(Number(parsed.asr ?? 0)),
      maghrib: clampQaza(Number(parsed.maghrib ?? 0)),
      isha: clampQaza(Number(parsed.isha ?? 0)),
    }
  } catch {
    return { ...DEFAULT_QAZA_COUNTERS }
  }
}

function writeLocalQaza(counters: QazaCounters): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(QAZA_STORAGE_KEY, JSON.stringify(counters))
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function hasAnyQazaValue(counters: QazaCounters): boolean {
  return QAZA_KEYS.some((key) => counters[key] > 0)
}

interface UserQazaQueue {
  latest: QazaCounters
  committed: QazaCounters
  dirty: boolean
  inFlight: boolean
  version: number
  lastKey: QazaKey | null
  timer: ReturnType<typeof setTimeout> | null
}

export function useRamadanTracker(userId: string | null, hijriYear: number) {
  const { t } = useTranslation()
  const syncedRef = useRef<string | null>(null)

  const [localLogs, setLocalLogs] = useState<FastingLogsMap>(() => readLocalLogs(hijriYear))
  const [localQaza, setLocalQaza] = useState<QazaCounters>(() => readLocalQaza())

  useEffect(() => {
    setLocalLogs(readLocalLogs(hijriYear))
  }, [hijriYear])

  const logsSwrKey = userId ? `ramadan_logs_${userId}_${hijriYear}` : null
  const qazaSwrKey = userId ? `qaza_counters_${userId}` : null

  const { data: remoteLogs, isLoading: logsLoading } = useSWR<FastingLogsMap>(
    logsSwrKey,
    async () => {
      const { data, error } = await supabase
        .from('ramadan_fasting_logs')
        .select('ramadan_day, status')
        .eq('user_id', userId!)
        .eq('hijri_year', hijriYear)

      if (error) throw error
      const map: FastingLogsMap = {}
      for (const row of data ?? []) {
        const day = Number(row.ramadan_day)
        if (
          Number.isInteger(day) &&
          day >= 1 &&
          day <= 30 &&
          (VALID_FASTING_STATUSES as readonly string[]).includes(String(row.status))
        ) {
          map[day] = row.status as FastingStatus
        }
      }
      return map
    },
    { revalidateOnFocus: false }
  )

  const { data: remoteQaza, isLoading: qazaLoading } = useSWR<QazaCounters>(
    qazaSwrKey,
    async () => {
      const { data, error } = await supabase
        .from('qaza_counters')
        .select('fasting_days, fajr, dhuhr, asr, maghrib, isha')
        .eq('user_id', userId!)
        .maybeSingle()

      if (error) throw error
      if (!data) return { ...DEFAULT_QAZA_COUNTERS }
      return {
        fasting_days: clampQaza(Number(data.fasting_days ?? 0)),
        fajr: clampQaza(Number(data.fajr ?? 0)),
        dhuhr: clampQaza(Number(data.dhuhr ?? 0)),
        asr: clampQaza(Number(data.asr ?? 0)),
        maghrib: clampQaza(Number(data.maghrib ?? 0)),
        isha: clampQaza(Number(data.isha ?? 0)),
      }
    },
    { revalidateOnFocus: false }
  )

  // One-time merge of guest localStorage data into Supabase after sign-in
  useEffect(() => {
    if (!userId) {
      syncedRef.current = null
      return
    }
    const syncToken = `${userId}_${hijriYear}`
    if (syncedRef.current === syncToken) return

    const guestLogs = readLocalLogs(hijriYear)
    const guestQaza = readLocalQaza()
    const guestDays = Object.keys(guestLogs).map(Number)
    const hasGuestLogs = guestDays.length > 0
    const hasGuestQaza = hasAnyQazaValue(guestQaza)

    if (!hasGuestLogs && !hasGuestQaza) {
      syncedRef.current = syncToken
      return
    }

    syncedRef.current = syncToken

    ;(async () => {
      let migrated = false
      let logsFailed = false
      let qazaFailed = false

      if (hasGuestLogs) {
        const { data: existingRows, error: fetchErr } = await supabase
          .from('ramadan_fasting_logs')
          .select('ramadan_day')
          .eq('user_id', userId)
          .eq('hijri_year', hijriYear)

        if (fetchErr) {
          logsFailed = true
        } else {
          const existingDays = new Set((existingRows ?? []).map((r) => Number(r.ramadan_day)))
          const toInsert = guestDays
            .filter((day) => !existingDays.has(day))
            .map((day) => ({
              user_id: userId,
              hijri_year: hijriYear,
              ramadan_day: day,
              status: guestLogs[day],
              updated_at: new Date().toISOString(),
            }))

          if (toInsert.length > 0) {
            const { error: upsertErr } = await supabase
              .from('ramadan_fasting_logs')
              .upsert(toInsert, { onConflict: 'user_id,hijri_year,ramadan_day' })
            if (upsertErr) {
              logsFailed = true
            } else {
              migrated = true
            }
          }
          if (!logsFailed) {
            try {
              window.localStorage.removeItem(getLogsStorageKey(hijriYear))
            } catch {
              // ignore
            }
            setLocalLogs({})
          }
        }
      }

      if (hasGuestQaza) {
        const { data: existingQaza, error: fetchErr } = await supabase
          .from('qaza_counters')
          .select('fasting_days, fajr, dhuhr, asr, maghrib, isha')
          .eq('user_id', userId)
          .maybeSingle()

        if (fetchErr) {
          qazaFailed = true
        } else {
          const serverHasData =
            existingQaza != null &&
            QAZA_KEYS.some((key) => Number((existingQaza as Record<string, unknown>)[key] ?? 0) > 0)

          if (!serverHasData) {
            const { error: upsertErr } = await supabase.from('qaza_counters').upsert(
              {
                user_id: userId,
                ...guestQaza,
                updated_at: new Date().toISOString(),
              },
              { onConflict: 'user_id' }
            )
            if (upsertErr) {
              qazaFailed = true
            } else {
              migrated = true
            }
          }
          if (!qazaFailed) {
            try {
              window.localStorage.removeItem(QAZA_STORAGE_KEY)
            } catch {
              // ignore
            }
            setLocalQaza({ ...DEFAULT_QAZA_COUNTERS })
          }
        }
      }

      if (migrated) {
        if (logsSwrKey) mutate(logsSwrKey)
        if (qazaSwrKey) mutate(qazaSwrKey)
        toast.success(t('ramadan.synced_guest_data'))
      }
    })()
  }, [userId, hijriYear, logsSwrKey, qazaSwrKey, t])

  const logs: FastingLogsMap = userId ? remoteLogs ?? {} : localLogs
  const qaza: QazaCounters = userId ? remoteQaza ?? DEFAULT_QAZA_COUNTERS : localQaza

  const qazaQueuesRef = useRef<Map<string, UserQazaQueue>>(new Map())
  const activeUserIdRef = useRef<string | null>(userId)
  activeUserIdRef.current = userId

  if (userId) {
    const existingQueue = qazaQueuesRef.current.get(userId)
    if (existingQueue && !existingQueue.dirty && !existingQueue.inFlight) {
      existingQueue.latest = qaza
      existingQueue.committed = qaza
    }
  }

  const flushQaza = useCallback(
    async (targetUserId: string, targetSwrKey: string) => {
      const queue = qazaQueuesRef.current.get(targetUserId)
      if (!queue || queue.inFlight || !queue.dirty) return
      queue.inFlight = true
      try {
        while (queue.dirty) {
          if (queue.timer) {
            clearTimeout(queue.timer)
            queue.timer = null
          }
          const versionToSend = queue.version
          const payloadSnapshot: QazaCounters = { ...queue.latest }
          const keySnapshot = queue.lastKey
          queue.dirty = false

          const { error } = await supabase.from('qaza_counters').upsert(
            {
              user_id: targetUserId,
              ...payloadSnapshot,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'user_id' }
          )

          const isSameUser = activeUserIdRef.current === targetUserId
          if (error) {
            if (queue.dirty) {
              continue
            }
            if (queue.version === versionToSend) {
              queue.latest = queue.committed
              await mutate(targetSwrKey, queue.committed, false)
              if (isSameUser) {
                toast.error(t('common.error'))
              }
            } else if (isSameUser) {
              toast.error(t('common.error'))
            }
            break
          }

          queue.committed = payloadSnapshot
          if (keySnapshot) {
            reachGoal('qaza_updated', { type: keySnapshot })
          }
        }
      } finally {
        queue.inFlight = false
        if (!queue.dirty && !queue.timer && activeUserIdRef.current !== targetUserId) {
          qazaQueuesRef.current.delete(targetUserId)
        }
      }
    },
    [t]
  )

  useEffect(() => {
    const effectUserId = userId
    const effectSwrKey = qazaSwrKey
    return () => {
      if (!effectUserId) return
      const queue = qazaQueuesRef.current.get(effectUserId)
      if (!queue) return
      if (queue.timer) {
        clearTimeout(queue.timer)
        queue.timer = null
        if (effectSwrKey && queue.dirty) {
          void flushQaza(effectUserId, effectSwrKey)
        }
      }
      if (!queue.dirty && !queue.inFlight && !queue.timer) {
        qazaQueuesRef.current.delete(effectUserId)
      }
    }
  }, [userId, qazaSwrKey, flushQaza])

  const setDayStatus = useCallback(
    async (day: number, status: FastingStatus | null) => {
      if (day < 1 || day > 30) return
      const next: FastingLogsMap = { ...logs }
      if (status === null) {
        delete next[day]
      } else {
        next[day] = status
      }

      if (!userId) {
        setLocalLogs(next)
        writeLocalLogs(hijriYear, next)
        if (status) reachGoal('ramadan_fast_logged', { status })
        return
      }

      const prev = logs
      await mutate(logsSwrKey!, next, false)

      if (status === null) {
        const { error } = await supabase
          .from('ramadan_fasting_logs')
          .delete()
          .eq('user_id', userId)
          .eq('hijri_year', hijriYear)
          .eq('ramadan_day', day)
        if (error) {
          await mutate(logsSwrKey!, prev, false)
          toast.error(t('common.error'))
          return
        }
      } else {
        const { error } = await supabase.from('ramadan_fasting_logs').upsert(
          {
            user_id: userId,
            hijri_year: hijriYear,
            ramadan_day: day,
            status,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id,hijri_year,ramadan_day' }
        )
        if (error) {
          await mutate(logsSwrKey!, prev, false)
          toast.error(t('common.error'))
          return
        }
        reachGoal('ramadan_fast_logged', { status })
      }
    },
    [logs, userId, hijriYear, logsSwrKey, t]
  )

  const persistQaza = useCallback(
    (key: QazaKey, computeNextValue: (current: number) => number) => {
      if (!userId || !qazaSwrKey) {
        const clamped = clampQaza(computeNextValue(qaza[key] ?? 0))
        const next: QazaCounters = { ...qaza, [key]: clamped }
        setLocalQaza(next)
        writeLocalQaza(next)
        reachGoal('qaza_updated', { type: key })
        return
      }

      const targetUserId = userId
      const targetSwrKey = qazaSwrKey
      const existingQueue = qazaQueuesRef.current.get(targetUserId)
      const queue: UserQazaQueue = existingQueue ?? {
        latest: qaza,
        committed: qaza,
        dirty: false,
        inFlight: false,
        version: 0,
        lastKey: null,
        timer: null,
      }
      if (!existingQueue) {
        qazaQueuesRef.current.set(targetUserId, queue)
      }

      const base = queue.dirty || queue.inFlight ? queue.latest : qaza
      const clamped = clampQaza(computeNextValue(base[key] ?? 0))
      const next: QazaCounters = { ...base, [key]: clamped }

      if (!queue.dirty && !queue.inFlight) {
        queue.committed = qaza
      }
      queue.latest = next
      queue.dirty = true
      queue.version += 1
      queue.lastKey = key
      void mutate(targetSwrKey, next, false)

      if (queue.timer) {
        clearTimeout(queue.timer)
      }
      queue.timer = setTimeout(() => {
        queue.timer = null
        void flushQaza(targetUserId, targetSwrKey)
      }, 250)
    },
    [qaza, userId, qazaSwrKey, flushQaza]
  )

  const adjustQaza = useCallback(
    (key: QazaKey, delta: number) => persistQaza(key, (current) => current + delta),
    [persistQaza]
  )

  const setQazaValue = useCallback(
    (key: QazaKey, value: number) => persistQaza(key, () => value),
    [persistQaza]
  )

  return {
    logs,
    qaza,
    loading: userId ? logsLoading || qazaLoading : false,
    setDayStatus,
    adjustQaza,
    setQazaValue,
  }
}
