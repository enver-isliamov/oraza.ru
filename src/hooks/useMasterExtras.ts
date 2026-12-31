import useSWR, { mutate } from 'swr'
import { MasterPortfolioPhotoRow, MasterReviewRow, supabase } from '../lib/supabase'
import {
  compressImageFile,
  validateMasterReviewInput,
  validatePortfolioFileMeta,
} from '../lib/imageCompress'

export const MASTER_PORTFOLIO_BUCKET = 'master-portfolio'
export const MAX_MASTER_PORTFOLIO_PHOTOS = 6
export const ADMIN_MASTER_REVIEWS_SWR_KEY = 'master_reviews_admin'

const APPROVED_MASTERS_KEY = 'community_masters_approved'
const ADMIN_MASTERS_KEY = 'community_masters_admin'

async function invalidateMasterAndPhotoCaches(masterId: string, authorId?: string | null) {
  await mutate(`master_photos_${masterId}`)
  await mutate(`community_master_${masterId}`)
  await mutate((key) => typeof key === 'string' && key.startsWith('master_photos_batch_'))
  await mutate((key) => typeof key === 'string' && key.startsWith('community_masters_mine_'))
  await mutate(APPROVED_MASTERS_KEY)
  await mutate(ADMIN_MASTERS_KEY)
  if (authorId) {
    await mutate(`community_masters_mine_${authorId}`)
  }
}

async function invalidateMasterAndReviewCaches(masterId: string) {
  await mutate(`master_reviews_${masterId}`)
  await mutate(`community_master_${masterId}`)
  await mutate((key) => typeof key === 'string' && key.startsWith('community_masters_mine_'))
  await mutate(ADMIN_MASTER_REVIEWS_SWR_KEY)
  await mutate(APPROVED_MASTERS_KEY)
  await mutate(ADMIN_MASTERS_KEY)
}

export async function cleanupMasterPortfolioFiles(
  masterId: string
): Promise<{ error: Error | null }> {
  const { data, error } = await supabase
    .from('master_portfolio_photos')
    .select('id, storage_path')
    .eq('master_id', masterId)

  if (error) {
    return { error: new Error(error.message) }
  }

  const photoRows = data ?? []
  const photoPaths = [
    ...new Set(
      photoRows
        .map((row) => (typeof row.storage_path === 'string' ? row.storage_path.trim() : ''))
        .filter(Boolean)
    ),
  ]

  if (photoPaths.length > 0) {
    const { error: removeError } = await supabase.storage
      .from(MASTER_PORTFOLIO_BUCKET)
      .remove(photoPaths)

    if (removeError && !/not found|404/i.test(removeError.message)) {
      return { error: new Error(removeError.message) }
    }
  }

  const photoIds = photoRows.map((row) => row.id).filter(Boolean)
  if (photoIds.length > 0) {
    const { error: dbDeleteError } = await supabase
      .from('master_portfolio_photos')
      .delete()
      .in('id', photoIds)

    if (dbDeleteError) {
      return { error: new Error(dbDeleteError.message) }
    }
  }

  return { error: null }
}

export async function drainMasterPortfolioCleanupQueue(): Promise<{
  drained: number
  error: Error | null
}> {
  const { data, error } = await supabase
    .from('master_portfolio_storage_cleanup_queue')
    .select('storage_path')
    .limit(100)

  if (error) {
    return { drained: 0, error: new Error(error.message) }
  }

  const paths = [
    ...new Set(
      (data ?? [])
        .map((row) => (typeof row.storage_path === 'string' ? row.storage_path.trim() : ''))
        .filter(Boolean)
    ),
  ]

  if (paths.length === 0) {
    return { drained: 0, error: null }
  }

  const { error: removeError } = await supabase.storage
    .from(MASTER_PORTFOLIO_BUCKET)
    .remove(paths)

  if (removeError && !/not found|404/i.test(removeError.message)) {
    return { drained: 0, error: new Error(removeError.message) }
  }

  const { error: delQueueError } = await supabase
    .from('master_portfolio_storage_cleanup_queue')
    .delete()
    .in('storage_path', paths)

  if (delQueueError) {
    return { drained: 0, error: new Error(delQueueError.message) }
  }

  return { drained: paths.length, error: null }
}

export function useMasterPhotos(masterId?: string | null) {
  const key = masterId ? `master_photos_${masterId}` : null
  const { data: photos = [], isLoading } = useSWR<MasterPortfolioPhotoRow[]>(
    key,
    async () => {
      const { data, error } = await supabase
        .from('master_portfolio_photos')
        .select('*')
        .eq('master_id', masterId!)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true })
      if (error) {
        console.error('Error loading master photos:', error)
        throw error
      }
      return (data as MasterPortfolioPhotoRow[]) ?? []
    },
    { revalidateOnFocus: false }
  )
  return {
    photos,
    loading: isLoading,
    refresh: () => (key ? mutate(key) : undefined),
  }
}

export function useBatchMasterPhotos(masterIds: string[]) {
  const uniqueSorted = [...new Set(masterIds.filter(Boolean))].sort()
  const key = uniqueSorted.length > 0 ? `master_photos_batch_${uniqueSorted.join(',')}` : null

  const { data: photosByMaster = {}, isLoading } = useSWR<Record<string, MasterPortfolioPhotoRow[]>>(
    key,
    async () => {
      const { data, error } = await supabase
        .from('master_portfolio_photos')
        .select('*')
        .in('master_id', uniqueSorted)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true })
      if (error) {
        console.error('Error loading batch master photos:', error)
        throw error
      }
      if (!data) return {}

      const grouped: Record<string, MasterPortfolioPhotoRow[]> = {}
      for (const row of data as MasterPortfolioPhotoRow[]) {
        if (!grouped[row.master_id]) grouped[row.master_id] = []
        grouped[row.master_id].push(row)
      }
      return grouped
    },
    { revalidateOnFocus: false }
  )

  return { photosByMaster, loading: isLoading }
}

export async function uploadMasterPortfolioPhoto({
  masterId,
  authorId,
  masterOwnerId,
  file,
  caption,
  existingCount,
}: {
  masterId: string
  authorId: string
  masterOwnerId?: string | null
  file: File
  caption: string
  existingCount: number
}): Promise<{ error: Error | null }> {
  const metaCheck = validatePortfolioFileMeta(file.type, file.size)
  if (!metaCheck.ok) {
    return { error: new Error(metaCheck.code) }
  }
  if (existingCount >= MAX_MASTER_PORTFOLIO_PHOTOS) {
    return { error: new Error('LIMIT_REACHED') }
  }

  let compressed: { blob: Blob; contentType: 'image/webp' | 'image/jpeg'; ext: 'webp' | 'jpg' }
  try {
    compressed = await compressImageFile(file)
  } catch (err) {
    return { error: err instanceof Error ? err : new Error('IMAGE_DECODE_FAILED') }
  }

  const storagePath = `${authorId}/${masterId}/${crypto.randomUUID()}.${compressed.ext}`
  const { error: uploadError } = await supabase.storage
    .from(MASTER_PORTFOLIO_BUCKET)
    .upload(storagePath, compressed.blob, {
      contentType: compressed.contentType,
      upsert: false,
    })

  if (uploadError) {
    return { error: new Error(uploadError.message) }
  }

  const { data: pub } = supabase.storage
    .from(MASTER_PORTFOLIO_BUCKET)
    .getPublicUrl(storagePath)

  const { error: insertError } = await supabase.from('master_portfolio_photos').insert({
    master_id: masterId,
    author_id: authorId,
    storage_path: storagePath,
    image_url: pub.publicUrl,
    caption: caption.trim().slice(0, 200),
    sort_order: existingCount,
  })

  if (insertError) {
    await supabase.storage
      .from(MASTER_PORTFOLIO_BUCKET)
      .remove([storagePath])
      .catch(() => undefined)
    return { error: new Error(insertError.message) }
  }

  await invalidateMasterAndPhotoCaches(masterId, masterOwnerId ?? authorId)
  return { error: null }
}

export async function deleteMasterPortfolioPhoto(
  photo: MasterPortfolioPhotoRow,
  masterOwnerId?: string | null
): Promise<{ error: Error | null }> {
  const storagePath = photo.storage_path?.trim()
  if (storagePath) {
    const { error: storageError } = await supabase.storage
      .from(MASTER_PORTFOLIO_BUCKET)
      .remove([storagePath])

    if (storageError && !/not found|404/i.test(storageError.message)) {
      return { error: new Error(storageError.message) }
    }
  }

  const { error: deleteError } = await supabase
    .from('master_portfolio_photos')
    .delete()
    .eq('id', photo.id)

  if (deleteError) {
    return { error: new Error(deleteError.message) }
  }

  await invalidateMasterAndPhotoCaches(photo.master_id, masterOwnerId ?? photo.author_id)
  return { error: null }
}

export function useMasterReviews(masterId?: string | null) {
  const key = masterId ? `master_reviews_${masterId}` : null
  const { data: reviews = [], isLoading } = useSWR<MasterReviewRow[]>(
    key,
    async () => {
      const { data, error } = await supabase
        .from('master_reviews')
        .select('*, author:profiles!master_reviews_author_id_fkey(name, avatar_url)')
        .eq('master_id', masterId!)
        .order('created_at', { ascending: false })
      if (error) {
        console.error('Error loading master reviews:', error)
        throw error
      }
      return (data as MasterReviewRow[]) ?? []
    },
    { revalidateOnFocus: false }
  )
  return {
    reviews,
    loading: isLoading,
    refresh: () => (key ? mutate(key) : undefined),
  }
}

export async function submitMasterReview({
  masterId,
  authorId,
  masterAuthorId,
  rating,
  comment,
  existingReviewId,
}: {
  masterId: string
  authorId: string
  masterAuthorId?: string | null
  rating: number
  comment: string
  existingReviewId?: string | null
}): Promise<{ error: Error | null }> {
  const check = validateMasterReviewInput(rating, comment, authorId, masterAuthorId)
  if (!check.ok) {
    return { error: new Error(check.code) }
  }

  if (existingReviewId) {
    const { error } = await supabase
      .from('master_reviews')
      .update({
        rating: check.rating,
        comment: check.comment,
        status: 'pending',
      })
      .eq('id', existingReviewId)
    if (error) return { error: new Error(error.message) }
  } else {
    const { error } = await supabase.from('master_reviews').insert({
      master_id: masterId,
      author_id: authorId,
      rating: check.rating,
      comment: check.comment,
      status: 'pending',
    })
    if (error) return { error: new Error(error.message) }
  }

  await invalidateMasterAndReviewCaches(masterId)
  return { error: null }
}

export async function deleteMasterReview(
  reviewId: string,
  masterId: string
): Promise<{ error: Error | null }> {
  const { error } = await supabase.from('master_reviews').delete().eq('id', reviewId)
  if (error) return { error: new Error(error.message) }
  await invalidateMasterAndReviewCaches(masterId)
  return { error: null }
}

export function useAdminMasterReviews(enabled: boolean) {
  const { data: reviews = [], isLoading } = useSWR<MasterReviewRow[]>(
    enabled ? ADMIN_MASTER_REVIEWS_SWR_KEY : null,
    async () => {
      const { data, error } = await supabase
        .from('master_reviews')
        .select(
          '*, author:profiles!master_reviews_author_id_fkey(name, avatar_url), master:community_masters(id, title, city)'
        )
        .order('created_at', { ascending: false })
      if (error) throw error
      return (data as MasterReviewRow[]) ?? []
    },
    { revalidateOnFocus: false }
  )
  return {
    reviews,
    loading: isLoading,
    refresh: () => mutate(ADMIN_MASTER_REVIEWS_SWR_KEY),
  }
}

export async function moderateMasterReview({
  id,
  masterId,
  status,
  note,
}: {
  id: string
  masterId: string
  status: 'pending' | 'approved' | 'rejected'
  note?: string | null
}): Promise<{ error: Error | null }> {
  const { error } = await supabase.rpc('moderate_master_review', {
    p_review_id: id,
    p_status: status,
    p_note: note ?? null,
  })
  if (error) return { error: new Error(error.message) }
  await invalidateMasterAndReviewCaches(masterId)
  return { error: null }
}
