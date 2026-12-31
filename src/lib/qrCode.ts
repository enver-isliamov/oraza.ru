// Pure TypeScript ISO/IEC 18004 QR Code matrix generator (Byte mode, EC Level M, Versions 1–6).
// Zero external dependencies. Supports UTF-8 payloads up to 106 bytes.

export interface QrVersionSpec {
  version: number
  size: number
  ecPerBlock: number
  blocks: readonly number[]
  maxBytes: number
  alignCenter: number | null
}

export const QR_VERSIONS_M: readonly QrVersionSpec[] = [
  { version: 1, size: 21, ecPerBlock: 10, blocks: [16], maxBytes: 14, alignCenter: null },
  { version: 2, size: 25, ecPerBlock: 16, blocks: [28], maxBytes: 26, alignCenter: 18 },
  { version: 3, size: 29, ecPerBlock: 26, blocks: [44], maxBytes: 42, alignCenter: 22 },
  { version: 4, size: 33, ecPerBlock: 18, blocks: [32, 32], maxBytes: 62, alignCenter: 26 },
  { version: 5, size: 37, ecPerBlock: 24, blocks: [43, 43], maxBytes: 84, alignCenter: 30 },
  { version: 6, size: 41, ecPerBlock: 16, blocks: [27, 27, 27, 27], maxBytes: 106, alignCenter: 34 },
]

// GF(256) with primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 (0x11d)
const GF_EXP = new Uint8Array(512)
const GF_LOG = new Uint8Array(256)
let gfVal = 1
for (let i = 0; i < 255; i += 1) {
  GF_EXP[i] = gfVal
  GF_LOG[gfVal] = i
  gfVal <<= 1
  if (gfVal & 0x100) gfVal ^= 0x11d
}
for (let i = 255; i < 512; i += 1) {
  GF_EXP[i] = GF_EXP[i - 255]
}

export function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0
  return GF_EXP[GF_LOG[a] + GF_LOG[b]]
}

export function buildRsGenerator(degree: number): Uint8Array {
  let poly = new Uint8Array([1])
  for (let i = 0; i < degree; i += 1) {
    const next = new Uint8Array(poly.length + 1)
    const root = GF_EXP[i]
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j]
      next[j + 1] ^= gfMul(poly[j], root)
    }
    poly = next
  }
  return poly
}

export function computeRsRemainder(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = buildRsGenerator(ecCount)
  const buf = new Uint8Array(data.length + ecCount)
  buf.set(data, 0)
  for (let i = 0; i < data.length; i += 1) {
    const coef = buf[i]
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j += 1) {
        buf[i + j] ^= gfMul(gen[j], coef)
      }
    }
  }
  return buf.slice(data.length)
}

export function computeFormatBitsM(mask: number): number {
  // EC Level M indicator = 00 (2 bits), mask = 3 bits
  const data = mask & 0x07
  let val = data << 10
  for (let i = 14; i >= 10; i -= 1) {
    if ((val >> i) & 1) {
      val ^= 0x537 << (i - 10)
    }
  }
  return ((data << 10) | val) ^ 0x5412
}

export function encodeQrDataCodewords(bytes: Uint8Array, spec: QrVersionSpec): Uint8Array {
  const totalDataBytes = spec.blocks.reduce((sum, len) => sum + len, 0)
  if (bytes.length > spec.maxBytes) {
    throw new Error(`QR payload too long (${bytes.length} bytes > max ${spec.maxBytes})`)
  }

  const bits: number[] = []
  const pushBits = (value: number, count: number) => {
    for (let i = count - 1; i >= 0; i -= 1) {
      bits.push((value >> i) & 1)
    }
  }

  // Byte mode indicator (0100) + 8-bit character count (Versions 1–9)
  pushBits(0b0100, 4)
  pushBits(bytes.length, 8)
  for (let i = 0; i < bytes.length; i += 1) {
    pushBits(bytes[i], 8)
  }

  const maxBits = totalDataBytes * 8
  const terminatorLen = Math.min(4, maxBits - bits.length)
  for (let i = 0; i < terminatorLen; i += 1) bits.push(0)
  while (bits.length % 8 !== 0) bits.push(0)

  const out = new Uint8Array(totalDataBytes)
  const writtenBytes = bits.length / 8
  for (let i = 0; i < writtenBytes; i += 1) {
    let b = 0
    for (let j = 0; j < 8; j += 1) {
      b = (b << 1) | bits[i * 8 + j]
    }
    out[i] = b
  }

  const padBytes = [0xec, 0x11]
  for (let i = writtenBytes; i < totalDataBytes; i += 1) {
    out[i] = padBytes[(i - writtenBytes) % 2]
  }
  return out
}

export function buildQrInterleavedStream(bytes: Uint8Array, spec: QrVersionSpec): {
  stream: Uint8Array
  dataBlocks: Uint8Array[]
  ecBlocks: Uint8Array[]
} {
  const dataCodewords = encodeQrDataCodewords(bytes, spec)
  const dataBlocks: Uint8Array[] = []
  const ecBlocks: Uint8Array[] = []
  let offset = 0
  for (const len of spec.blocks) {
    const block = dataCodewords.slice(offset, offset + len)
    offset += len
    dataBlocks.push(block)
    ecBlocks.push(computeRsRemainder(block, spec.ecPerBlock))
  }

  const maxDataLen = Math.max(...spec.blocks)
  const totalLen = dataCodewords.length + spec.blocks.length * spec.ecPerBlock
  const stream = new Uint8Array(totalLen)
  let pos = 0
  for (let i = 0; i < maxDataLen; i += 1) {
    for (const block of dataBlocks) {
      if (i < block.length) {
        stream[pos] = block[i]
        pos += 1
      }
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i += 1) {
    for (const ec of ecBlocks) {
      stream[pos] = ec[i]
      pos += 1
    }
  }
  return { stream, dataBlocks, ecBlocks }
}

function shouldFlipMask(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0: return (r + c) % 2 === 0
    case 1: return r % 2 === 0
    case 2: return c % 3 === 0
    case 3: return (r + c) % 3 === 0
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0
    case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
    default: return false
  }
}

function drawFinderPattern(
  modules: boolean[][],
  isFunction: boolean[][],
  top: number,
  left: number
): void {
  const size = modules.length
  for (let dr = -1; dr <= 7; dr += 1) {
    for (let dc = -1; dc <= 7; dc += 1) {
      const r = top + dr
      const c = left + dc
      if (r < 0 || r >= size || c < 0 || c >= size) continue
      const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6
      const isBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6
      const isCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4
      modules[r][c] = inOuter && (isBorder || isCore)
      isFunction[r][c] = true
    }
  }
}

function drawAlignmentPattern(
  modules: boolean[][],
  isFunction: boolean[][],
  centerR: number,
  centerC: number
): void {
  for (let dr = -2; dr <= 2; dr += 1) {
    for (let dc = -2; dc <= 2; dc += 1) {
      const r = centerR + dr
      const c = centerC + dc
      const dist = Math.max(Math.abs(dr), Math.abs(dc))
      modules[r][c] = dist === 0 || dist === 2
      isFunction[r][c] = true
    }
  }
}

function applyFormatBits(modules: boolean[][], formatBits: number): void {
  const size = modules.length
  const getBit = (idx: number) => ((formatBits >> idx) & 1) === 1

  // Top-left horizontal (bits 14..9, 8, 7)
  for (let i = 0; i <= 5; i += 1) modules[8][i] = getBit(14 - i)
  modules[8][7] = getBit(8)
  modules[8][8] = getBit(7)
  modules[7][8] = getBit(6)
  // Top-left vertical (bits 5..0)
  for (let i = 0; i <= 5; i += 1) modules[5 - i][8] = getBit(5 - i)

  // Bottom-left vertical (bits 14..8)
  for (let i = 0; i <= 6; i += 1) modules[size - 1 - i][8] = getBit(14 - i)
  // Top-right horizontal (bits 7..0)
  for (let i = 0; i <= 7; i += 1) modules[8][size - 8 + i] = getBit(7 - i)
}

function computePenalty(modules: boolean[][]): number {
  const size = modules.length
  let penalty = 0

  // Rule 1: 5+ consecutive modules in row/col
  for (let r = 0; r < size; r += 1) {
    let runColor = modules[r][0]
    let runLen = 1
    for (let c = 1; c < size; c += 1) {
      if (modules[r][c] === runColor) {
        runLen += 1
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5)
        runColor = modules[r][c]
        runLen = 1
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5)
  }
  for (let c = 0; c < size; c += 1) {
    let runColor = modules[0][c]
    let runLen = 1
    for (let r = 1; r < size; r += 1) {
      if (modules[r][c] === runColor) {
        runLen += 1
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5)
        runColor = modules[r][c]
        runLen = 1
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5)
  }

  // Rule 2: 2x2 blocks of same color
  for (let r = 0; r < size - 1; r += 1) {
    for (let c = 0; c < size - 1; c += 1) {
      const v = modules[r][c]
      if (v === modules[r][c + 1] && v === modules[r + 1][c] && v === modules[r + 1][c + 1]) {
        penalty += 3
      }
    }
  }

  // Rule 3: finder-like 1:1:3:1:1 patterns
  const p1 = [true, false, true, true, true, false, true, false, false, false, false]
  const p2 = [false, false, false, false, true, false, true, true, true, false, true]
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c <= size - 11; c += 1) {
      let m1 = true
      let m2 = true
      for (let k = 0; k < 11; k += 1) {
        if (modules[r][c + k] !== p1[k]) m1 = false
        if (modules[r][c + k] !== p2[k]) m2 = false
      }
      if (m1 || m2) penalty += 40
    }
  }
  for (let c = 0; c < size; c += 1) {
    for (let r = 0; r <= size - 11; r += 1) {
      let m1 = true
      let m2 = true
      for (let k = 0; k < 11; k += 1) {
        if (modules[r + k][c] !== p1[k]) m1 = false
        if (modules[r + k][c] !== p2[k]) m2 = false
      }
      if (m1 || m2) penalty += 40
    }
  }

  // Rule 4: dark module balance
  let dark = 0
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (modules[r][c]) dark += 1
    }
  }
  const pct = (dark * 100) / (size * size)
  penalty += Math.floor(Math.abs(pct - 50) / 5) * 10

  return penalty
}

export function selectQrVersion(byteLength: number): QrVersionSpec {
  const spec = QR_VERSIONS_M.find((v) => byteLength <= v.maxBytes)
  if (!spec) {
    throw new Error(`QR payload exceeds supported version 6 max (106 bytes): got ${byteLength}`)
  }
  return spec
}

export interface GeneratedQrMatrix {
  version: number
  size: number
  mask: number
  formatBits: number
  modules: boolean[][]
}

export function generateQrMatrix(text: string): GeneratedQrMatrix {
  const bytes = new TextEncoder().encode(text)
  const spec = selectQrVersion(bytes.length)
  const { stream } = buildQrInterleavedStream(bytes, spec)
  const size = spec.size

  const baseModules: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false))
  const isFunction: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false))

  // Finder patterns + separators
  drawFinderPattern(baseModules, isFunction, 0, 0)
  drawFinderPattern(baseModules, isFunction, 0, size - 7)
  drawFinderPattern(baseModules, isFunction, size - 7, 0)

  // Alignment pattern for versions 2–6 (only bottom-right doesn't overlap finders)
  if (spec.alignCenter !== null) {
    drawAlignmentPattern(baseModules, isFunction, spec.alignCenter, spec.alignCenter)
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i += 1) {
    if (!isFunction[6][i]) {
      baseModules[6][i] = i % 2 === 0
      isFunction[6][i] = true
    }
    if (!isFunction[i][6]) {
      baseModules[i][6] = i % 2 === 0
      isFunction[i][6] = true
    }
  }

  // Dark module
  baseModules[4 * spec.version + 9][8] = true
  isFunction[4 * spec.version + 9][8] = true

  // Reserve format info cells
  for (let i = 0; i <= 8; i += 1) {
    if (i !== 6) {
      isFunction[8][i] = true
      isFunction[i][8] = true
    }
  }
  for (let i = 0; i < 8; i += 1) {
    isFunction[8][size - 1 - i] = true
  }
  for (let i = 0; i < 7; i += 1) {
    isFunction[size - 1 - i][8] = true
  }

  // Place interleaved data + EC bitstream in zigzag order
  const totalBits = stream.length * 8
  let bitIdx = 0
  let upward = true
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    for (let step = 0; step < size; step += 1) {
      const r = upward ? size - 1 - step : step
      for (const dc of [0, -1]) {
        const c = right + dc
        if (isFunction[r][c]) continue
        if (bitIdx < totalBits) {
          const byte = stream[bitIdx >> 3]
          const bit = (byte >> (7 - (bitIdx & 7))) & 1
          baseModules[r][c] = bit === 1
          bitIdx += 1
        }
      }
    }
    upward = !upward
  }

  // Evaluate all 8 masks and pick lowest penalty
  let bestMask = 0
  let bestPenalty = Infinity
  let bestModules: boolean[][] = baseModules

  for (let mask = 0; mask < 8; mask += 1) {
    const candidate = baseModules.map((row, r) =>
      row.map((val, c) => (isFunction[r][c] ? val : shouldFlipMask(mask, r, c) ? !val : val))
    )
    const fmt = computeFormatBitsM(mask)
    applyFormatBits(candidate, fmt)
    const penalty = computePenalty(candidate)
    if (penalty < bestPenalty) {
      bestPenalty = penalty
      bestMask = mask
      bestModules = candidate
    }
  }

  return {
    version: spec.version,
    size,
    mask: bestMask,
    formatBits: computeFormatBitsM(bestMask),
    modules: bestModules,
  }
}
