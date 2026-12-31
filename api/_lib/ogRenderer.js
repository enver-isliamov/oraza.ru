// Pure-Node 1200x630 PNG generator for ORAZA Open Graph cards (0 npm deps).
import { deflateSync } from 'node:zlib'
import { getOgFont } from './ogFonts.js'
import { ALL_PRAYER_KEYS, PRAYER_LABELS_RU } from './prayerCalc.js'

const WIDTH = 1200
const HEIGHT = 630

// Precomputed CRC32 table for PNG chunks
const CRC_TABLE = new Uint32Array(256)
for (let i = 0; i < 256; i++) {
  let c = i
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  }
  CRC_TABLE[i] = c >>> 0
}

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  }
  return (c ^ 0xffffffff) >>> 0
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length, 0)
  const typeBuf = Buffer.from(type, 'ascii')
  const crcBuf = Buffer.alloc(4)
  const combined = Buffer.concat([typeBuf, data])
  crcBuf.writeUInt32BE(crc32(combined), 0)
  return Buffer.concat([len, combined, crcBuf])
}

function encodeRgbPng(width, height, rgb) {
  const stride = width * 3
  const raw = Buffer.alloc((stride + 1) * height)
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0 // Filter type 0 (None)
    rgb.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 2 // color type RGB
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  const idat = deflateSync(raw, { level: 6 })
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ])
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v
}

function createCanvas() {
  const buf = Buffer.alloc(WIDTH * HEIGHT * 3)

  function blendPixel(x, y, r, g, b, alpha) {
    if (x < 0 || x >= WIDTH || y < 0 || y >= HEIGHT || alpha <= 0) return
    const a = alpha > 1 ? 1 : alpha
    const inv = 1 - a
    const idx = (y * WIDTH + x) * 3
    buf[idx] = (buf[idx] * inv + r * a) | 0
    buf[idx + 1] = (buf[idx + 1] * inv + g * a) | 0
    buf[idx + 2] = (buf[idx + 2] * inv + b * a) | 0
  }

  function fillBackground(isUrgent = false) {
    for (let y = 0; y < HEIGHT; y++) {
      const ty = y / (HEIGHT - 1)
      for (let x = 0; x < WIDTH; x++) {
        const tx = x / (WIDTH - 1)
        const t = tx * 0.55 + ty * 0.45
        // Smooth diagonal ORAZA emerald gradient (or deep forest + subtle crimson glow for urgent)
        let r = 4 + (7 - 4) * t
        let g = 66 + (116 - 66) * (1 - ty * 0.55) + 12 * Math.sin(tx * 2.2)
        let b = 50 + (88 - 50) * (1 - t * 0.6)

        // Soft top-right radial glow
        const dx1 = x - 1030
        const dy1 = y - 120
        const d1 = Math.sqrt(dx1 * dx1 + dy1 * dy1)
        if (d1 < 440) {
          const glow = Math.pow(1 - d1 / 440, 2)
          if (isUrgent) {
            r += 110 * glow
            g += 10 * glow
            b += 35 * glow
          } else {
            r += 14 * glow
            g += 68 * glow
            b += 46 * glow
          }
        }

        // Subtle bottom-left gold ambient glow
        const dx2 = x - 120
        const dy2 = y - 590
        const d2 = Math.sqrt(dx2 * dx2 + dy2 * dy2)
        if (d2 < 380) {
          const glow = Math.pow(1 - d2 / 380, 2) * 0.28
          r += 245 * glow
          g += 180 * glow
          b += 45 * glow
        }

        const idx = (y * WIDTH + x) * 3
        buf[idx] = clamp(r | 0, 0, 255)
        buf[idx + 1] = clamp(g | 0, 0, 255)
        buf[idx + 2] = clamp(b | 0, 0, 255)
      }
    }

    // Subtle decorative concentric rings on the right side
    drawRing(1060, 150, 175, 2, [255, 255, 255], 0.07)
    drawRing(1060, 150, 255, 2, [255, 255, 255], 0.05)
    drawRing(1060, 150, 340, 2, [251, 191, 36], 0.05)
  }

  function drawCircle(cx, cy, radius, rgb, alpha = 1) {
    const x0 = Math.max(0, Math.floor(cx - radius - 1))
    const x1 = Math.min(WIDTH - 1, Math.ceil(cx + radius + 1))
    const y0 = Math.max(0, Math.floor(cy - radius - 1))
    const y1 = Math.min(HEIGHT - 1, Math.ceil(cy + radius + 1))
    for (let y = y0; y <= y1; y++) {
      const dy = y - cy
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx
        const dist = Math.sqrt(dx * dx + dy * dy)
        const cov = clamp(radius + 0.5 - dist, 0, 1)
        if (cov > 0) blendPixel(x, y, rgb[0], rgb[1], rgb[2], cov * alpha)
      }
    }
  }

  function drawRing(cx, cy, radius, thickness, rgb, alpha = 1) {
    const half = thickness / 2
    const x0 = Math.max(0, Math.floor(cx - radius - half - 1))
    const x1 = Math.min(WIDTH - 1, Math.ceil(cx + radius + half + 1))
    const y0 = Math.max(0, Math.floor(cy - radius - half - 1))
    const y1 = Math.min(HEIGHT - 1, Math.ceil(cy + radius + half + 1))
    for (let y = y0; y <= y1; y++) {
      const dy = y - cy
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx
        const dist = Math.abs(Math.sqrt(dx * dx + dy * dy) - radius)
        const cov = clamp(half + 0.5 - dist, 0, 1)
        if (cov > 0) blendPixel(x, y, rgb[0], rgb[1], rgb[2], cov * alpha)
      }
    }
  }

  function roundedRectDist(px, py, x, y, w, h, r) {
    const cx = x + w / 2
    const cy = y + h / 2
    const qx = Math.abs(px - cx) - (w / 2 - r)
    const qy = Math.abs(py - cy) - (h / 2 - r)
    const ox = qx > 0 ? qx : 0
    const oy = qy > 0 ? qy : 0
    return Math.sqrt(ox * ox + oy * oy) + Math.min(Math.max(qx, qy), 0) - r
  }

  function fillRoundRect(x, y, w, h, r, rgb, alpha = 1) {
    const rad = Math.min(r, w / 2, h / 2)
    const x0 = Math.max(0, Math.floor(x - 1))
    const x1 = Math.min(WIDTH - 1, Math.ceil(x + w + 1))
    const y0 = Math.max(0, Math.floor(y - 1))
    const y1 = Math.min(HEIGHT - 1, Math.ceil(y + h + 1))
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const d = roundedRectDist(px + 0.5, py + 0.5, x, y, w, h, rad)
        const cov = clamp(0.5 - d, 0, 1)
        if (cov > 0) blendPixel(px, py, rgb[0], rgb[1], rgb[2], cov * alpha)
      }
    }
  }

  function strokeRoundRect(x, y, w, h, r, thickness, rgb, alpha = 1) {
    const rad = Math.min(r, w / 2, h / 2)
    const half = thickness / 2
    const x0 = Math.max(0, Math.floor(x - half - 1))
    const x1 = Math.min(WIDTH - 1, Math.ceil(x + w + half + 1))
    const y0 = Math.max(0, Math.floor(y - half - 1))
    const y1 = Math.min(HEIGHT - 1, Math.ceil(y + h + half + 1))
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const d = Math.abs(roundedRectDist(px + 0.5, py + 0.5, x, y, w, h, rad))
        const cov = clamp(half + 0.5 - d, 0, 1)
        if (cov > 0) blendPixel(px, py, rgb[0], rgb[1], rgb[2], cov * alpha)
      }
    }
  }

  function drawCrescentLogo(cx, cy, outerR) {
    // Badge disc
    drawCircle(cx, cy, outerR, [16, 185, 129], 0.25)
    drawRing(cx, cy, outerR, 2, [167, 243, 208], 0.55)
    // Analytic crescent
    const rMain = outerR * 0.56
    const rCut = outerR * 0.46
    const cutX = cx + outerR * 0.22
    const cutY = cy - outerR * 0.10
    const x0 = Math.max(0, Math.floor(cx - rMain - 1))
    const x1 = Math.min(WIDTH - 1, Math.ceil(cx + rMain + 1))
    const y0 = Math.max(0, Math.floor(cy - rMain - 1))
    const y1 = Math.min(HEIGHT - 1, Math.ceil(cy + rMain + 1))
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const d1 = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2)
        const d2 = Math.sqrt((x - cutX) ** 2 + (y - cutY) ** 2)
        const covMain = clamp(rMain + 0.5 - d1, 0, 1)
        const covCut = clamp(rCut + 0.5 - d2, 0, 1)
        const cov = covMain * (1 - covCut)
        if (cov > 0) blendPixel(x, y, 253, 230, 138, cov)
      }
    }
    // Small star dot
    drawCircle(cx + outerR * 0.34, cy - outerR * 0.24, outerR * 0.09, [253, 230, 138], 1)
  }

  function normalizeText(text) {
    return String(text ?? '')
      .replace(/\s+/g, ' ')
      .replace(/[‘’ʼ`]/g, "'")
      .replace(/[“”]/g, '"')
      .trim()
  }

  function measureText(text, fontName) {
    const font = getOgFont(fontName)
    let w = 0
    for (const ch of normalizeText(text)) {
      const g = font.glyphs[ch]
      if (g) w += g[0]
    }
    return w
  }

  function drawText(text, x, baselineY, fontName, rgb, alpha = 1) {
    const font = getOgFont(fontName)
    const { atlas, glyphs } = font
    let cursorX = x
    const baseY = Math.round(baselineY)
    for (const ch of String(text ?? '').replace(/[‘’ʼ`]/g, "'").replace(/[“”]/g, '"')) {
      const g = glyphs[ch]
      if (!g) continue
      const [adv, offset, gw, gh, ox, oy] = g
      if (gw > 0 && gh > 0) {
        const startX = Math.round(cursorX + ox)
        const startY = Math.round(baseY + oy)
        for (let row = 0; row < gh; row++) {
          const py = startY + row
          if (py < 0 || py >= HEIGHT) continue
          const srcRow = offset + row * gw
          for (let col = 0; col < gw; col++) {
            const a = atlas[srcRow + col]
            if (a === 0) continue
            blendPixel(startX + col, py, rgb[0], rgb[1], rgb[2], (a / 255) * alpha)
          }
        }
      }
      cursorX += adv
    }
    return cursorX
  }

  function wrapLines(text, fontName, maxWidth, maxLines) {
    const clean = normalizeText(text)
    if (!clean) return []
    const words = clean.split(' ')
    const lines = []
    let current = ''

    const trimToWidth = (str, widthLimit) => {
      let s = str
      while (s.length > 1 && measureText(`${s}…`, fontName) > widthLimit) {
        s = s.slice(0, -1).trimEnd()
      }
      return `${s}…`
    }

    for (let i = 0; i < words.length; i++) {
      const word = words[i]
      const candidate = current ? `${current} ${word}` : word
      if (measureText(candidate, fontName) <= maxWidth) {
        current = candidate
        continue
      }
      if (current) {
        lines.push(current)
        if (lines.length === maxLines) {
          lines[maxLines - 1] = trimToWidth(lines[maxLines - 1], maxWidth)
          return lines
        }
        current = word
      } else {
        // Single long word
        lines.push(trimToWidth(word, maxWidth))
        if (lines.length === maxLines) return lines
        current = ''
      }
    }
    if (current) {
      if (lines.length < maxLines) {
        lines.push(current)
      } else {
        lines[maxLines - 1] = trimToWidth(lines[maxLines - 1], maxWidth)
      }
    }
    return lines
  }

  function drawPill(x, y, label, bgRgb, bgAlpha, fgRgb, borderRgb = null) {
    const fontName = 'reg26'
    const padX = 20
    const maxPillW = WIDTH - 64 - x
    if (maxPillW < padX * 2 + 24) return 0
    let text = normalizeText(label)
    const maxTextW = maxPillW - padX * 2
    if (measureText(text, fontName) > maxTextW) {
      while (text.length > 1 && measureText(`${text}…`, fontName) > maxTextW) {
        text = text.slice(0, -1).trimEnd()
      }
      text = `${text}…`
    }
    const textW = measureText(text, fontName)
    const h = 44
    const w = Math.ceil(textW + padX * 2)
    fillRoundRect(x, y, w, h, h / 2, bgRgb, bgAlpha)
    if (borderRgb) {
      strokeRoundRect(x, y, w, h, h / 2, 1.5, borderRgb, 0.55)
    }
    drawText(text, x + padX, y + 31, fontName, fgRgb, 1)
    return w
  }

  function drawHeader(domainLabel = 'oraza.ru') {
    drawCrescentLogo(90, 74, 28)
    const brandX = 132
    const brandW = measureText('ORAZA', 'bold30')
    drawText('ORAZA', brandX, 85, 'bold30', [255, 255, 255], 1)
    const dw = measureText(domainLabel, 'reg26')
    const domainX = WIDTH - 64 - dw
    drawText(domainLabel, domainX, 84, 'reg26', [167, 243, 208], 0.95)
    const dotX = brandX + brandW + 16
    const dotW = measureText('·', 'reg26')
    const tagline = 'Крымскотатарское приложение'
    const taglineX = dotX + dotW + 16
    const taglineW = measureText(tagline, 'reg26')
    if (taglineX + taglineW + 32 < domainX) {
      drawText('·', dotX, 84, 'reg26', [167, 243, 208], 0.7)
      drawText(tagline, taglineX, 84, 'reg26', [209, 250, 229], 0.9)
    }
  }

  return {
    fillBackground,
    fillRoundRect,
    strokeRoundRect,
    drawText,
    drawPill,
    drawHeader,
    measureText,
    wrapLines,
    toPng: () => encodeRgbPng(WIDTH, HEIGHT, buf),
  }
}

function formatRub(val) {
  const n = Math.round(Number(val) || 0)
  return `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} ₽`
}

export function renderOgCardPng(spec) {
  const c = createCanvas()
  const isUrgent = spec.type === 'yardym' && spec.urgent === true
  c.fillBackground(isUrgent)
  // Soft top border line
  c.fillRoundRect(0, 0, WIDTH, 6, 0, isUrgent ? [251, 113, 133] : [52, 211, 153], 0.85)
  c.drawHeader(spec.domainLabel || 'oraza.ru')

  if (spec.type === 'city') {
    const badgeW = c.drawPill(64, 134, 'РАСПИСАНИЕ НАМАЗОВ · ДУМ КРЫМА', [255, 255, 255], 0.14, [236, 253, 245], [167, 243, 208])
    if (spec.dateLabel) {
      c.drawPill(64 + badgeW + 14, 134, spec.dateLabel, [6, 78, 59], 0.45, [253, 230, 138], [251, 191, 36])
    }

    c.drawText(spec.cityRu || 'Симферополь', 64, 248, 'bold50', [255, 255, 255], 1)
    const sub = spec.cityCrh ? `${spec.cityCrh} · 5 обязательных намазов и направление Киблы` : '5 обязательных намазов и направление Киблы'
    c.drawText(sub, 64, 294, 'reg26', [209, 250, 229], 0.95)

    // 6 prayer time cards in a single row
    const gap = 12
    const cardW = Math.floor((WIDTH - 128 - gap * 5) / 6)
    const cardY = 342
    const cardH = 152
    const times = spec.times || {}

    ALL_PRAYER_KEYS.forEach((key, idx) => {
      const x = 64 + idx * (cardW + gap)
      const isHighlight = key === 'maghrib' || key === 'fajr'
      c.fillRoundRect(x, cardY, cardW, cardH, 20, [255, 255, 255], isHighlight ? 0.16 : 0.10)
      c.strokeRoundRect(
        x,
        cardY,
        cardW,
        cardH,
        20,
        isHighlight ? 2 : 1.5,
        isHighlight ? [253, 230, 138] : [209, 250, 229],
        isHighlight ? 0.55 : 0.25
      )
      const label = PRAYER_LABELS_RU[key]
      const lw = c.measureText(label, 'reg26')
      c.drawText(label, x + (cardW - lw) / 2, cardY + 50, 'reg26', isHighlight ? [254, 243, 199] : [167, 243, 208], 1)

      const timeStr = String(times[key] || '--:--')
      const tw = c.measureText(timeStr, 'bold30')
      c.drawText(timeStr, x + (cardW - tw) / 2, cardY + 108, 'bold30', [255, 255, 255], 1)
    })

    c.drawText('Автономный расчёт · Кибла · Хиджра · Рамазан-режим', 64, 558, 'reg26', [167, 243, 208], 0.85)
    return c.toPng()
  }

  if (spec.type === 'ramadan') {
    const badge = `РАМАЗАН ${spec.gregorianYear || 2027} · ${spec.hijriYear || 1448} Х.`
    c.drawPill(64, 134, badge, [251, 191, 36], 0.22, [254, 243, 199], [251, 191, 36])

    const cityHeading = spec.cityCrh ? `${spec.cityRu} · ${spec.cityCrh}` : (spec.cityRu || 'Симферополь')
    c.drawText(cityHeading, 64, 244, 'bold50', [255, 255, 255], 1)

    const statusText = spec.phase === 'during' && spec.dayNumber
      ? `День ${spec.dayNumber} из ${spec.daysCount || 30} · ${spec.dateLabel || ''}`
      : `До начала поста: ${spec.daysLeft ?? 0} дн. · ${spec.dateLabel || ''}`
    c.drawText(statusText, 64, 298, 'reg26', [253, 230, 138], 0.95)

    // Two large Suhur / Iftar cards
    const gap = 28
    const cardW = Math.floor((WIDTH - 128 - gap) / 2)
    const cardY = 342
    const cardH = 166

    // Suhur card
    c.fillRoundRect(64, cardY, cardW, cardH, 24, [255, 255, 255], 0.12)
    c.strokeRoundRect(64, cardY, cardW, cardH, 24, 1.5, [167, 243, 208], 0.45)
    c.drawText('СУХУР (ФАДЖР)', 96, cardY + 52, 'reg26', [167, 243, 208], 0.95)
    c.drawText(spec.suhurTime || '--:--', 96, cardY + 124, 'bold50', [255, 255, 255], 1)

    // Iftar card
    const rx = 64 + cardW + gap
    c.fillRoundRect(rx, cardY, cardW, cardH, 24, [245, 158, 11], 0.18)
    c.strokeRoundRect(rx, cardY, cardW, cardH, 24, 1.5, [251, 191, 36], 0.65)
    c.drawText('ИФТАР (МАГРИБ)', rx + 32, cardY + 52, 'reg26', [253, 230, 138], 0.95)
    c.drawText(spec.iftarTime || '--:--', rx + 32, cardY + 124, 'bold50', [255, 255, 255], 1)

    c.drawText('Трекер поста · Каза · Дуа · Расписание по Крыму', 64, 560, 'reg26', [167, 243, 208], 0.85)
    return c.toPng()
  }

  if (spec.type === 'meeting') {
    let px = 64
    px += c.drawPill(px, 134, 'КОЙДЕШЛЕР · ВСТРЕЧА СЕЛА', [255, 255, 255], 0.14, [236, 253, 245], [167, 243, 208]) + 14
    if (spec.fundVerified) {
      px += c.drawPill(px, 134, '✓ Проверенный сбор', [16, 185, 129], 0.32, [236, 253, 245], [110, 231, 183]) + 14
    } else if (spec.organizerVerified) {
      px += c.drawPill(px, 134, '✓ Проверенный организатор', [16, 185, 129], 0.28, [236, 253, 245], [110, 231, 183]) + 14
    }

    const titleLines = c.wrapLines(spec.title || 'Встреча односельчан', 'bold50', WIDTH - 128, 2)
    let ty = 248
    for (const line of titleLines) {
      c.drawText(line, 64, ty, 'bold50', [255, 255, 255], 1)
      ty += 62
    }

    const subLines = c.wrapLines(spec.subtitle || 'Присоединяйтесь к встрече земляков на ORAZA', 'reg26', WIDTH - 128, 2)
    let sy = Math.max(ty + 4, 310)
    for (const line of subLines) {
      c.drawText(line, 64, sy, 'reg26', [209, 250, 229], 0.95)
      sy += 36
    }

    // Bottom info card
    const cardY = 418
    const cardH = 148
    c.fillRoundRect(64, cardY, WIDTH - 128, cardH, 24, [255, 255, 255], 0.12)
    c.strokeRoundRect(64, cardY, WIDTH - 128, cardH, 24, 1.5, [167, 243, 208], 0.30)

    if (spec.fundGoal && Number(spec.fundGoal) > 0) {
      const current = Number(spec.fundCurrent) || 0
      const goal = Number(spec.fundGoal)
      const pct = clamp(Math.round((current / goal) * 100), 0, 100)
      const label = spec.fundPurpose ? `Сбор: ${spec.fundPurpose}` : 'Сбор на нужды села'
      const wrappedLabel = c.wrapLines(label, 'reg26', 690, 1)[0] || label
      c.drawText(wrappedLabel, 96, cardY + 50, 'reg26', [236, 253, 245], 0.95)

      const amtText = `${formatRub(current)} / ${formatRub(goal)}`
      const aw = c.measureText(amtText, 'bold30')
      c.drawText(amtText, WIDTH - 96 - aw, cardY + 52, 'bold30', [253, 230, 138], 1)

      const barX = 96
      const barY = cardY + 76
      const barW = WIDTH - 192
      const barH = 18
      c.fillRoundRect(barX, barY, barW, barH, 9, [6, 78, 59], 0.55)
      const fillW = Math.max(pct > 0 ? 18 : 0, Math.round((barW * pct) / 100))
      if (fillW > 0) {
        c.fillRoundRect(barX, barY, fillW, barH, 9, [52, 211, 153], 1)
      }

      const metaParts = [`Собрано ${pct}%`]
      if (spec.attendeesCount != null) metaParts.push(`Участников: ${spec.attendeesCount}`)
      if (spec.photoReportsCount > 0) metaParts.push(`Фотоотчётов: ${spec.photoReportsCount}`)
      c.drawText(metaParts.join('  •  '), 96, cardY + 126, 'reg26', [167, 243, 208], 0.95)
    } else {
      const metaParts = []
      if (spec.attendeesCount != null) metaParts.push(`Планируют прийти: ${spec.attendeesCount}`)
      if (spec.photoReportsCount > 0) metaParts.push(`Фотоотчётов: ${spec.photoReportsCount}`)
      metaParts.push('Карта сёл Крыма')
      c.drawText(metaParts.join('  •  '), 96, cardY + 62, 'bold30', [255, 255, 255], 1)
      c.drawText('Откройте страницу встречи, чтобы подтвердить участие и посмотреть карту', 96, cardY + 108, 'reg26', [209, 250, 229], 0.9)
    }

    return c.toPng()
  }

  if (spec.type === 'yardym') {
    let px = 64
    if (isUrgent) {
      px += c.drawPill(px, 134, 'СРОЧНО · МИКРО-ЯРДЫМ', [225, 29, 72], 0.95, [255, 255, 255], [253, 164, 175]) + 14
    } else {
      px += c.drawPill(px, 134, 'МИКРО-ЯРДЫМ · ВЗАИМОПОМОЩЬ', [255, 255, 255], 0.14, [236, 253, 245], [167, 243, 208]) + 14
    }
    if (spec.categoryLabel) {
      px += c.drawPill(px, 134, spec.categoryLabel, [6, 78, 59], 0.5, [253, 230, 138], [251, 191, 36]) + 14
    }
    if (spec.fundVerified) {
      c.drawPill(px, 134, '✓ Проверенный сбор', [16, 185, 129], 0.34, [236, 253, 245], [110, 231, 183])
    }

    const titleLines = c.wrapLines(spec.title || 'Обращение за помощью', 'bold50', WIDTH - 128, 2)
    let ty = 248
    for (const line of titleLines) {
      c.drawText(line, 64, ty, 'bold50', [255, 255, 255], 1)
      ty += 62
    }

    const descLines = c.wrapLines(spec.description || 'Помогите поддержать семью в Крыму напрямую без комиссии.', 'reg26', WIDTH - 128, 2)
    let sy = Math.max(ty + 6, 326)
    for (const line of descLines) {
      c.drawText(line, 64, sy, 'reg26', [209, 250, 229], 0.95)
      sy += 36
    }

    // Bottom info chips
    let cx = 64
    if (spec.district) {
      cx += c.drawPill(cx, 488, spec.district, [255, 255, 255], 0.14, [255, 255, 255], [167, 243, 208]) + 14
    }
    if (spec.responsesCount != null) {
      cx += c.drawPill(cx, 488, `Откликов: ${spec.responsesCount}`, [255, 255, 255], 0.14, [253, 230, 138], [251, 191, 36]) + 14
    }
    if (spec.photoReportsCount > 0) {
      cx += c.drawPill(cx, 488, `Фотоотчётов: ${spec.photoReportsCount}`, [255, 255, 255], 0.14, [236, 253, 245], [110, 231, 183]) + 14
    }
    c.drawText('0% комиссии · Прямая помощь сообществу', 64, 578, 'reg26', [167, 243, 208], 0.85)
    return c.toPng()
  }

  if (spec.type === 'master') {
    let px = 64
    px += c.drawPill(px, 134, spec.categoryLabel || 'МАСТЕРА СООБЩЕСТВА', [255, 255, 255], 0.14, [236, 253, 245], [167, 243, 208]) + 14
    if (spec.isVerified) {
      px += c.drawPill(px, 134, '✓ Проверен', [16, 185, 129], 0.34, [236, 253, 245], [110, 231, 183]) + 14
    }
    if (spec.halalVerified) {
      px += c.drawPill(px, 134, 'Халяль', [217, 119, 6], 0.32, [254, 243, 199], [251, 191, 36]) + 14
    }
    if (spec.isFounder && px < WIDTH - 260) {
      c.drawPill(px, 134, 'Основатель каталога', [180, 83, 9], 0.4, [254, 243, 199], [251, 191, 36])
    }

    const titleLines = c.wrapLines(spec.title || 'Мастер сообщества', 'bold50', WIDTH - 128, 2)
    let ty = 248
    for (const line of titleLines) {
      c.drawText(line, 64, ty, 'bold50', [255, 255, 255], 1)
      ty += 62
    }

    const descLines = c.wrapLines(
      spec.description || 'Проверенный локальный мастер и халяль-сервис на платформе ORAZA.',
      'reg26',
      WIDTH - 128,
      2
    )
    let sy = Math.max(ty + 6, 326)
    for (const line of descLines) {
      c.drawText(line, 64, sy, 'reg26', [209, 250, 229], 0.95)
      sy += 36
    }

    let cx = 64
    if (spec.city) {
      cx += c.drawPill(cx, 488, spec.city, [255, 255, 255], 0.14, [255, 255, 255], [167, 243, 208]) + 14
    }
    if (spec.priceHint) {
      cx += c.drawPill(cx, 488, spec.priceHint, [6, 78, 59], 0.5, [253, 230, 138], [251, 191, 36]) + 14
    }
    if (spec.reviewsCount > 0 && spec.ratingAvg > 0) {
      cx += c.drawPill(
        cx,
        488,
        `Рейтинг ${Number(spec.ratingAvg).toFixed(1)} (${spec.reviewsCount})`,
        [217, 119, 6],
        0.3,
        [254, 243, 199],
        [251, 191, 36]
      ) + 14
    }
    if (spec.photosCount > 0) {
      c.drawPill(cx, 488, `Фото: ${spec.photosCount}`, [255, 255, 255], 0.14, [236, 253, 245], [110, 231, 183])
    }

    c.drawText('Проверенный каталог сообщества · oraza.ru/masters', 64, 578, 'reg26', [167, 243, 208], 0.85)
    return c.toPng()
  }

  if (spec.type === 'village') {
    let px = 64
    px += c.drawPill(px, 134, 'КОЙДЕШЛЕР · 333 СЕЛА КРЫМА', [255, 255, 255], 0.14, [253, 230, 138], [251, 191, 36]) + 14
    if (spec.districtName) {
      c.drawPill(px, 134, spec.districtName, [6, 78, 59], 0.5, [236, 253, 245], [167, 243, 208])
    }

    c.drawText('Я ИЗ СЕЛА', 64, 236, 'bold30', [253, 230, 138], 0.95)

    const villageTitle = spec.title || 'Крым'
    const titleLines = c.wrapLines(villageTitle, 'bold50', WIDTH - 128, 2)
    let ty = 304
    for (const line of titleLines) {
      c.drawText(line, 64, ty, 'bold50', [255, 255, 255], 1)
      ty += 62
    }

    if (spec.subtitle) {
      c.drawText(spec.subtitle, 64, Math.max(ty + 6, 368), 'reg26', [209, 250, 229], 0.95)
    }

    const cardY = 428
    c.fillRoundRect(64, cardY, WIDTH - 128, 108, 22, [255, 255, 255], 0.12)
    c.strokeRoundRect(64, cardY, WIDTH - 128, 108, 22, 1.5, [167, 243, 208], 0.35)

    const countVal = Number(spec.membersCount ?? 0)
    const headline = countVal > 0
      ? `Земляков на ORAZA: ${countVal}`
      : 'Отметь своё родное село на карте'
    const subline = countVal > 0
      ? 'Присоединяйтесь к встречам односельчан и проверяйте карту Крыма'
      : 'Найдите историческое название и соберите земляков рядом'
    c.drawText(headline, 96, cardY + 46, 'bold30', [255, 255, 255], 1)
    c.drawText(subline, 96, cardY + 86, 'reg26', [209, 250, 229], 0.92)

    c.drawText('Карта сёл Крыма с историческими названиями · oraza.ru/village-meetings', 64, 582, 'reg26', [167, 243, 208], 0.85)
    return c.toPng()
  }

  // Default section card
  c.drawPill(64, 134, spec.badge || 'СООБЩЕСТВО КРЫМА · RU / QRM', [255, 255, 255], 0.14, [253, 230, 138], [251, 191, 36])

  const titleLines = c.wrapLines(spec.title || 'ORAZA — Крымскотатарское приложение', 'bold50', WIDTH - 128, 2)
  let ty = 256
  for (const line of titleLines) {
    c.drawText(line, 64, ty, 'bold50', [255, 255, 255], 1)
    ty += 62
  }

  const subLines = c.wrapLines(
    spec.subtitle || 'Расписание намазов по Крыму, этно-календарь, обрядовый гид, взаимопомощь Микро-Ярдым и встречи сёл Койдешлер',
    'reg26',
    WIDTH - 128,
    2
  )
  let sy = Math.max(ty + 10, 336)
  for (const line of subLines) {
    c.drawText(line, 64, sy, 'reg26', [209, 250, 229], 0.95)
    sy += 38
  }

  const chips = spec.chips || ['Намазы и Кибла', 'Койдешлер 2.0', 'Микро-Ярдым', 'Рамазан-режим']
  let cx = 64
  for (const chip of chips) {
    const w = Math.ceil(c.measureText(chip, 'reg26') + 40)
    if (cx + w > WIDTH - 64) break
    c.fillRoundRect(cx, 488, w, 52, 26, [255, 255, 255], 0.13)
    c.strokeRoundRect(cx, 488, w, 52, 26, 1.5, [167, 243, 208], 0.35)
    c.drawText(chip, cx + 20, 523, 'reg26', [236, 253, 245], 1)
    cx += w + 14
  }

  return c.toPng()
}
