import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { Loader2, Plus, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '../hooks/useAuth'
import {
  MAX_MASTER_PORTFOLIO_PHOTOS,
  deleteMasterPortfolioPhoto,
  uploadMasterPortfolioPhoto,
  useMasterPhotos,
} from '../hooks/useMasterExtras'
import {
  ALLOWED_PORTFOLIO_MIME_TYPES,
  isSafePortfolioImageUrl,
  validatePortfolioFileMeta,
} from '../lib/imageCompress'
import { reachGoal } from '../lib/analytics'
import type { CommunityMasterRow, MasterPortfolioPhotoRow } from '../lib/supabase'
import { Button } from './ui/button'
import { Input } from './ui/input'

interface MasterPortfolioSectionProps {
  master: CommunityMasterRow
}

export default function MasterPortfolioSection({ master }: MasterPortfolioSectionProps) {
  const { t } = useTranslation()
  const { user, profile } = useAuth()
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [caption, setCaption] = useState('')
  const [uploading, setUploading] = useState(false)
  const [deletingPhotoId, setDeletingPhotoId] = useState<string | null>(null)
  const [lightboxPhoto, setLightboxPhoto] = useState<MasterPortfolioPhotoRow | null>(null)

  useEffect(() => {
    if (!lightboxPhoto) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxPhoto(null)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [lightboxPhoto])

  const { photos, loading: photosLoading } = useMasterPhotos(master.id)

  const isStaff = profile?.role === 'admin' || profile?.role === 'moderator'
  const isOwner = Boolean(user && master.author_id && user.id === master.author_id)
  const canManagePhotos = Boolean(user && (isOwner || isStaff))
  const safePhotos = photos.filter((p) => isSafePortfolioImageUrl(p.image_url))

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !user) return

    const metaCheck = validatePortfolioFileMeta(file.type, file.size)
    if (!metaCheck.ok) {
      toast.error(
        metaCheck.code === 'INVALID_MIME'
          ? t('masters.portfolio_invalid_type')
          : t('masters.portfolio_too_large')
      )
      return
    }
    if (photos.length >= MAX_MASTER_PORTFOLIO_PHOTOS) {
      toast.error(t('masters.portfolio_limit_reached'))
      return
    }

    setUploading(true)
    const { error } = await uploadMasterPortfolioPhoto({
      masterId: master.id,
      authorId: user.id,
      masterOwnerId: master.author_id,
      file,
      caption,
      existingCount: photos.length,
    })
    setUploading(false)

    if (error) {
      if (error.message === 'INVALID_MIME') toast.error(t('masters.portfolio_invalid_type'))
      else if (error.message === 'FILE_TOO_LARGE') toast.error(t('masters.portfolio_too_large'))
      else if (error.message === 'LIMIT_REACHED') toast.error(t('masters.portfolio_limit_reached'))
      else toast.error(t('masters.portfolio_upload_error'))
      return
    }

    reachGoal('master_photo_uploaded', { category: master.category })
    setCaption('')
    toast.success(t('masters.portfolio_upload_success'))
  }

  const handleDeletePhoto = async (photo: MasterPortfolioPhotoRow) => {
    if (!window.confirm(t('masters.portfolio_delete_confirm'))) return
    setDeletingPhotoId(photo.id)
    const { error } = await deleteMasterPortfolioPhoto(photo, master.author_id)
    setDeletingPhotoId(null)
    if (error) {
      toast.error(error.message)
      return
    }
    if (lightboxPhoto?.id === photo.id) setLightboxPhoto(null)
    toast.success(t('masters.portfolio_deleted'))
  }

  return (
    <>
      <div className="space-y-3">
        {canManagePhotos && photos.length < MAX_MASTER_PORTFOLIO_PHOTOS && (
          <div className="bg-emerald-50/60 border border-emerald-200 border-dashed rounded-xl p-3 space-y-2.5">
            <Input
              value={caption}
              maxLength={200}
              onChange={(e) => setCaption(e.target.value)}
              placeholder={t('masters.portfolio_caption_ph')}
              className="bg-white text-xs h-9"
            />
            <input
              ref={fileInputRef}
              type="file"
              accept={ALLOWED_PORTFOLIO_MIME_TYPES.join(',')}
              className="hidden"
              onChange={handleFileSelected}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                size="sm"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="bg-emerald-600 hover:bg-emerald-700 text-xs"
              >
                {uploading ? (
                  <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5 mr-1" />
                )}
                {t('masters.portfolio_add_photo')}
              </Button>
              <span className="text-[11px] text-gray-500">
                {photos.length}/{MAX_MASTER_PORTFOLIO_PHOTOS}
              </span>
            </div>
            <p className="text-[11px] text-gray-500 leading-relaxed">
              {t('masters.portfolio_compress_hint')}
            </p>
          </div>
        )}

        {photosLoading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {[...Array(3)].map((_, idx) => (
              <div key={idx} className="aspect-square rounded-xl bg-gray-100 animate-pulse" />
            ))}
          </div>
        ) : safePhotos.length === 0 ? (
          <div className="bg-gray-50 border border-dashed border-gray-200 rounded-xl p-6 text-center text-xs text-gray-500">
            {t('masters.portfolio_empty')}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {safePhotos.map((photo) => (
              <div
                key={photo.id}
                className="group relative aspect-square rounded-xl overflow-hidden bg-gray-100 border border-gray-200"
              >
                <button
                  type="button"
                  onClick={() => setLightboxPhoto(photo)}
                  className="block w-full h-full"
                >
                  <img
                    src={photo.image_url}
                    alt={photo.caption || master.title}
                    loading="lazy"
                    className="w-full h-full object-cover"
                  />
                </button>
                {photo.caption && (
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-1.5">
                    <p className="text-[10px] text-white line-clamp-1">{photo.caption}</p>
                  </div>
                )}
                {canManagePhotos && (
                  <button
                    type="button"
                    disabled={deletingPhotoId === photo.id}
                    onClick={() => handleDeletePhoto(photo)}
                    aria-label={t('common.delete')}
                    className="absolute top-1.5 right-1.5 p-1.5 rounded-lg bg-black/60 text-white hover:bg-rose-600 transition-colors"
                  >
                    {deletingPhotoId === photo.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {lightboxPhoto && createPortal(
        <div
          className="fixed inset-0 z-[100] bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightboxPhoto(null)}
          role="dialog"
          aria-modal="true"
        >
          <button
            type="button"
            aria-label={t('common.close')}
            onClick={() => setLightboxPhoto(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/15 text-white hover:bg-white/25 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
          <div
            className="max-w-3xl max-h-[85vh] flex flex-col items-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={lightboxPhoto.image_url}
              alt={lightboxPhoto.caption || master.title}
              className="max-w-full max-h-[75vh] object-contain rounded-xl"
            />
            {lightboxPhoto.caption && (
              <p className="text-sm text-white/90 text-center max-w-lg">{lightboxPhoto.caption}</p>
            )}
          </div>
        </div>,
        document.body
      )}
    </>
  )
}
