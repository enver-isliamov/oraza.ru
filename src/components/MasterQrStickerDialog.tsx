import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Download, Printer, QrCode } from 'lucide-react'
import { toast } from 'sonner'
import { generateQrMatrix } from '../lib/qrCode'
import { SITE_ORIGIN } from '../lib/seo'
import { Button } from './ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './ui/dialog'

interface MasterQrStickerDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  masterId: string
  title: string
  categoryLabel: string
  city: string
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let current = ''
  for (const word of words) {
    const test = current ? `${current} ${word}` : word
    if (ctx.measureText(test).width <= maxWidth) {
      current = test
    } else {
      if (current) lines.push(current)
      if (lines.length === maxLines - 1) {
        current = word
        break
      }
      current = word
    }
  }
  if (current) lines.push(current)
  return lines.slice(0, maxLines)
}

export default function MasterQrStickerDialog({
  open,
  onOpenChange,
  masterId,
  title,
  categoryLabel,
  city,
}: MasterQrStickerDialogProps) {
  const { t } = useTranslation()
  const profileUrl = `${SITE_ORIGIN}/masters/${masterId}`

  const qr = useMemo(() => {
    try {
      return generateQrMatrix(profileUrl)
    } catch {
      return null
    }
  }, [profileUrl])

  const quietZone = 4
  const totalUnits = qr ? qr.size + quietZone * 2 : 0

  const handleDownloadPng = () => {
    if (!qr) return
    try {
      const width = 900
      const height = 1120
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Canvas unavailable')

      // Background
      const grad = ctx.createLinearGradient(0, 0, width, height)
      grad.addColorStop(0, '#065f46')
      grad.addColorStop(1, '#0f766e')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, width, height)

      // Inner white sticker card
      ctx.fillStyle = '#ffffff'
      drawRoundedRect(ctx, 48, 48, width - 96, height - 96, 40)
      ctx.fill()

      // Brand header
      ctx.fillStyle = '#047857'
      ctx.font = '700 32px Inter, system-ui, -apple-system, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('ORAZA · МАСТЕР СООБЩЕСТВА', width / 2, 132)

      // QR frame
      const qrBoxSize = 540
      const qrBoxX = (width - qrBoxSize) / 2
      const qrBoxY = 180
      ctx.fillStyle = '#f9fafb'
      ctx.strokeStyle = '#d1fae5'
      ctx.lineWidth = 4
      drawRoundedRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 28)
      ctx.fill()
      ctx.stroke()

      const qrInner = 476
      const modulePx = qrInner / totalUnits
      const offsetX = qrBoxX + (qrBoxSize - qrInner) / 2
      const offsetY = qrBoxY + (qrBoxSize - qrInner) / 2
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(offsetX, offsetY, qrInner, qrInner)
      ctx.fillStyle = '#064e3b'
      for (let r = 0; r < qr.size; r += 1) {
        for (let c = 0; c < qr.size; c += 1) {
          if (qr.modules[r][c]) {
            ctx.fillRect(
              offsetX + (c + quietZone) * modulePx,
              offsetY + (r + quietZone) * modulePx,
              Math.ceil(modulePx),
              Math.ceil(modulePx)
            )
          }
        }
      }

      // Master title & metadata
      ctx.fillStyle = '#111827'
      ctx.font = '700 44px Inter, system-ui, -apple-system, sans-serif'
      const lines = wrapCanvasText(ctx, title, width - 160, 2)
      let ty = 800
      for (const line of lines) {
        ctx.fillText(line, width / 2, ty)
        ty += 54
      }

      ctx.fillStyle = '#047857'
      ctx.font = '600 28px Inter, system-ui, -apple-system, sans-serif'
      ctx.fillText(`${categoryLabel} · ${city}`, width / 2, Math.max(ty + 18, 888))

      ctx.fillStyle = '#4b5563'
      ctx.font = '500 24px Inter, system-ui, -apple-system, sans-serif'
      ctx.fillText(t('masters.qr_scan_hint'), width / 2, 956)

      ctx.fillStyle = '#6b7280'
      ctx.font = '600 24px Inter, system-ui, -apple-system, sans-serif'
      ctx.fillText(`oraza.ru/masters/${masterId.slice(0, 8)}...`, width / 2, 1006)

      const url = canvas.toDataURL('image/png')
      const a = document.createElement('a')
      a.href = url
      a.download = `oraza-master-qr-${masterId.slice(0, 8)}.png`
      a.click()
      toast.success(t('masters.qr_downloaded'))
    } catch {
      toast.error(t('common.error'))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm print:shadow-none print:border-0">
        <DialogHeader className="text-left print:hidden">
          <DialogTitle className="flex items-center gap-2 text-base">
            <QrCode className="w-4 h-4 text-emerald-600" />
            <span>{t('masters.qr_title')}</span>
          </DialogTitle>
          <DialogDescription className="text-xs">
            {t('masters.qr_subtitle')}
          </DialogDescription>
        </DialogHeader>

        <div className="bg-gradient-to-br from-emerald-700 to-teal-700 p-4 rounded-2xl print:p-6">
          <div className="bg-white rounded-2xl p-5 text-center space-y-3 shadow-sm">
            <p className="text-[11px] font-bold tracking-wider text-emerald-700 uppercase">
              ORAZA · {t('masters.title')}
            </p>

            {qr ? (
              <div className="mx-auto w-56 h-56 bg-white p-2 rounded-xl border border-emerald-100">
                <svg
                  viewBox={`0 0 ${totalUnits} ${totalUnits}`}
                  className="w-full h-full"
                  role="img"
                  aria-label={title}
                  shapeRendering="crispEdges"
                >
                  <rect width={totalUnits} height={totalUnits} fill="#ffffff" />
                  {qr.modules.map((row, r) =>
                    row.map((dark, c) =>
                      dark ? (
                        <rect
                          key={`${r}-${c}`}
                          x={c + quietZone}
                          y={r + quietZone}
                          width={1}
                          height={1}
                          fill="#064e3b"
                        />
                      ) : null
                    )
                  )}
                </svg>
              </div>
            ) : (
              <p className="text-xs text-rose-600 py-8">{t('common.error')}</p>
            )}

            <div className="space-y-1">
              <p className="font-bold text-gray-900 text-base leading-snug line-clamp-2">{title}</p>
              <p className="text-xs font-medium text-emerald-700">
                {categoryLabel} · {city}
              </p>
              <p className="text-[11px] text-gray-500 pt-1">{t('masters.qr_scan_hint')}</p>
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-2 print:hidden">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            className="text-xs"
          >
            <Printer className="w-3.5 h-3.5 mr-1" />
            {t('masters.qr_print')}
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={!qr}
            onClick={handleDownloadPng}
            className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs"
          >
            <Download className="w-3.5 h-3.5 mr-1" />
            {t('masters.qr_download_png')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
