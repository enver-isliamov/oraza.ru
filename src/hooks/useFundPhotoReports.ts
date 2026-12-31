import useSWR, { mutate } from 'swr'
import { FundPhotoReportRow, supabase } from '../lib/supabase'

export const FUND_REPORTS_BUCKET = 'fund-reports'
export const MAX_FUND_PHOTO_REPORTS = 6
export const MAX_REPORT_FILE_SIZE_BYTES = 3 * 1024 * 1024
export const ALLOWED_REPORT_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

export function isSafeReportImageUrl(url?: string | null): boolean {
  if (!url) return false
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:'
  } catch {
    return false
  }
}

export async function cleanupFundReportFiles(
  targetType: 'meeting' | 'help_request',
  targetId: string
): Promise<void> {
  try {
    const { data, error } = await supabase
      .from('fund_photo_reports')
      .select('id, storage_path')
      .eq('target_type', targetType)
      .eq('target_id', targetId)

    if (error || !data || data.length === 0) return

    const paths = data
      .map((row) => (typeof row.storage_path === 'string' ? row.storage_path.trim() : ''))
      .filter(Boolean)

    let storageRemovedOk = paths.length === 0
    if (paths.length > 0) {
      const { error: removeError } = await supabase.storage
        .from(FUND_REPORTS_BUCKET)
        .remove(paths)
      storageRemovedOk = !removeError
    }

    if (storageRemovedOk) {
      const ids = data.map((row) => row.id).filter(Boolean)
      if (ids.length > 0) {
        await supabase
          .from('fund_photo_reports')
          .delete()
          .in('id', ids)
      }
    }
  } catch {
    // DB trigger queues any leftover storage paths if cleanup fails
  }
}

export function useFundPhotoReports(targetType: 'meeting' | 'help_request', targetId?: string) {
  const swrKey = targetId ? `fund_photo_reports_${targetType}_${targetId}` : null

  const { data: reports = [], isLoading } = useSWR<FundPhotoReportRow[]>(
    swrKey,
    async () => {
      const { data, error } = await supabase
        .from('fund_photo_reports')
        .select('*')
        .eq('target_type', targetType)
        .eq('target_id', targetId!)
        .order('created_at', { ascending: false })
      if (error) throw error
      return (data as FundPhotoReportRow[]) ?? []
    },
    { revalidateOnFocus: false }
  )

  const invalidateTargetCaches = async () => {
    if (swrKey) await mutate(swrKey)
    if (targetType === 'meeting') {
      await mutate('meetings')
      if (targetId) await mutate(`meeting_${targetId}`)
    } else {
      await mutate('help_requests')
      if (targetId) await mutate(`yardym_detail_${targetId}`)
    }
  }

  const uploadPhotoReport = async ({
    file,
    caption,
    amountRub,
    authorId,
  }: {
    file: File
    caption: string
    amountRub: number | null
    authorId: string
  }): Promise<{ error: Error | null }> => {
    if (!targetId) {
      return { error: new Error('Target ID is missing') }
    }
    const ext = ALLOWED_REPORT_MIME_TO_EXT[file.type]
    if (!ext) {
      return { error: new Error('INVALID_MIME') }
    }
    if (file.size <= 0 || file.size > MAX_REPORT_FILE_SIZE_BYTES) {
      return { error: new Error('FILE_TOO_LARGE') }
    }
    if (reports.length >= MAX_FUND_PHOTO_REPORTS) {
      return { error: new Error('LIMIT_REACHED') }
    }

    const storagePath = `${authorId}/${targetType}/${targetId}/${crypto.randomUUID()}.${ext}`

    const { error: uploadError } = await supabase.storage
      .from(FUND_REPORTS_BUCKET)
      .upload(storagePath, file, { contentType: file.type, upsert: false })

    if (uploadError) {
      return { error: new Error(uploadError.message) }
    }

    const { data: pub } = supabase.storage
      .from(FUND_REPORTS_BUCKET)
      .getPublicUrl(storagePath)

    const { error: insertError } = await supabase.from('fund_photo_reports').insert({
      target_type: targetType,
      target_id: targetId,
      author_id: authorId,
      storage_path: storagePath,
      image_url: pub.publicUrl,
      caption: caption.trim().slice(0, 300),
      amount_rub: amountRub,
    })

    if (insertError) {
      await supabase.storage.from(FUND_REPORTS_BUCKET).remove([storagePath]).catch(() => undefined)
      return { error: new Error(insertError.message) }
    }

    await invalidateTargetCaches()
    return { error: null }
  }

  const deletePhotoReport = async (report: FundPhotoReportRow): Promise<{ error: Error | null }> => {
    const storagePath = report.storage_path?.trim()
    if (storagePath) {
      const { error: storageError } = await supabase.storage
        .from(FUND_REPORTS_BUCKET)
        .remove([storagePath])

      if (storageError && !/not found|404/i.test(storageError.message)) {
        return { error: new Error(storageError.message) }
      }
    }

    const { error: deleteError } = await supabase
      .from('fund_photo_reports')
      .delete()
      .eq('id', report.id)

    if (deleteError) {
      return { error: new Error(deleteError.message) }
    }

    await invalidateTargetCaches()
    return { error: null }
  }

  return {
    reports,
    loading: isLoading,
    uploadPhotoReport,
    deletePhotoReport,
    refresh: invalidateTargetCaches,
  }
}
