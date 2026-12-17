const WIDTH = 1200
const HEIGHT = 630
export const SHARE_IMAGE_RATIO = WIDTH / HEIGHT

const INSET = 76
const TEXT_WIDTH = 750
const SERIF = 'Georgia, "Times New Roman", serif'
const SANS = 'system-ui, Arial, sans-serif'
const NAVY = '#1F3A5F'
const GOLD = '#B08A2E'
const INK = '#152C48'
const segments = typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : undefined

interface ShareImageContent {
  appName: string
  title: string
  summary: string
  url: string
  eyebrow?: string
  rtl: boolean
}

interface TextBlock {
  font: string
  lines: string[]
  leading: number
  height: number
}

function graphemes(text: string): string[] {
  return segments ? Array.from(segments.segment(text), ({ segment }) => segment) : Array.from(text)
}

function concise(text: string, limit: number): string {
  const clean = text.trim().replace(/\s+/gu, ' ')
  const chars = graphemes(clean)
  if (chars.length <= limit) return clean
  const cut = chars.slice(0, limit - 1).join('')
  const end = cut.lastIndexOf(' ')
  return `${end > cut.length * 0.85 ? cut.slice(0, end) : cut}…`
}

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    if (!word) continue
    const joined = line ? `${line} ${word}` : word
    if (ctx.measureText(joined).width <= width) {
      line = joined
      continue
    }
    if (line) lines.push(line)
    if (ctx.measureText(word).width <= width) {
      line = word
      continue
    }
    line = ''
    for (const part of graphemes(word)) {
      if (line && ctx.measureText(line + part).width > width) {
        lines.push(line)
        line = ''
      }
      line += part
    }
  }
  if (line) lines.push(line)
  return lines
}

function ellipsize(ctx: CanvasRenderingContext2D, text: string, width: number): string {
  const chars = graphemes(text)
  while (chars.length && ctx.measureText(`${chars.join('').trimEnd()}…`).width > width) chars.pop()
  return `${chars.join('').trimEnd()}…`
}

function fitBlock(
  ctx: CanvasRenderingContext2D,
  text: string,
  { width = TEXT_WIDTH, maxHeight, maxLines, maxSize, minSize, font, lineHeight }: {
    width?: number
    maxHeight: number
    maxLines: number
    maxSize: number
    minSize: number
    font: string
    lineHeight: number
  },
): TextBlock {
  const available = width - 10
  for (let size = maxSize; ; size -= 1) {
    const face = font.replace('%', String(size))
    ctx.font = face
    const leading = Math.ceil(size * lineHeight)
    const capacity = Math.min(maxLines, Math.max(1, Math.floor(maxHeight / leading)))
    const lines = wrap(ctx, text, available)
    if (lines.length <= capacity || size === minSize) {
      if (lines.length > capacity) {
        lines.length = capacity
        lines[capacity - 1] = ellipsize(ctx, lines[capacity - 1] ?? '', available)
      }
      return { font: face, lines, leading, height: lines.length * leading }
    }
  }
}

function paintBlock(
  ctx: CanvasRenderingContext2D, block: TextBlock, x: number, y: number, color: string,
) {
  ctx.font = block.font
  ctx.fillStyle = color
  ctx.textBaseline = 'alphabetic'
  for (const line of block.lines) {
    const { actualBoundingBoxAscent: ascent, actualBoundingBoxDescent: descent } = ctx.measureText(line)
    const offset = Number.isFinite(ascent + descent) ? (ascent - descent) / 2 : block.leading * 0.27
    ctx.fillText(line, x, y + block.leading / 2 + offset)
    y += block.leading
  }
}

function diamond(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x, y - r)
  ctx.lineTo(x + r, y)
  ctx.lineTo(x, y + r)
  ctx.lineTo(x - r, y)
  ctx.closePath()
}

function stroke(ctx: CanvasRenderingContext2D, path: string, color: string, width = 1) {
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.stroke(new Path2D(path))
}

function paintPanel(ctx: CanvasRenderingContext2D, rtl: boolean) {
  ctx.save()
  if (rtl) {
    ctx.translate(WIDTH, 0)
    ctx.scale(-1, 1)
  }
  const panel = ctx.createLinearGradient(890, 0, WIDTH, HEIGHT)
  panel.addColorStop(0, NAVY)
  panel.addColorStop(1, '#101C33')
  ctx.fillStyle = panel
  ctx.fillRect(890, 0, WIDTH - 890, HEIGHT)
  ctx.fillStyle = GOLD
  ctx.fillRect(890, 0, 3, HEIGHT)
  ctx.strokeStyle = '#D9B45A62'
  ctx.strokeRect(916.5, 26.5, 257, 577)
  ctx.strokeStyle = '#D9B45A36'
  ctx.strokeRect(924.5, 34.5, 241, 561)

  const center = 1045
  for (const radius of [108, 94, 78]) {
    ctx.beginPath()
    ctx.arc(center, 315, radius, 0, Math.PI * 2)
    ctx.stroke()
  }
  stroke(ctx, 'M1045 97V187 M1045 443V533 M993 315H930 M1097 315H1160', '#D9B45A66')
  ctx.fillStyle = '#E6C97B'
  for (const y of [81, 194, 436, 549]) {
    diamond(ctx, center, y, y === 81 || y === 549 ? 5 : 3)
    ctx.fill()
  }

  // The cover, page edges and fine ruling evoke an open printed volume.
  const cover = new Path2D('M1045 383 Q1006 358 970 377 L958 365 V267 L973 257 Q1011 243 1045 267 Q1079 243 1117 257 L1132 267 V365 L1120 377 Q1084 358 1045 383Z')
  ctx.fillStyle = '#13243E'
  ctx.fill(cover)
  ctx.strokeStyle = '#CCAA60'
  ctx.lineWidth = 2
  ctx.stroke(cover)
  const pages = new Path2D('M1045 366 Q1010 339 974 356 V248 Q1010 231 1045 258 Q1080 231 1116 248 V356 Q1080 339 1045 366Z')
  const paper = ctx.createLinearGradient(974, 242, 1116, 363)
  paper.addColorStop(0, '#FFF5D9')
  paper.addColorStop(1, '#D7B978')
  ctx.fillStyle = paper
  ctx.fill(pages)
  ctx.stroke(pages)
  stroke(ctx, 'M1045 258V366 M970 366Q1008 351 1040 375 M1120 366Q1082 351 1050 375', '#8A6939', 1.5)
  for (let y = 269; y <= 329; y += 12) {
    stroke(ctx, `M987 ${y}Q1004 ${y - 6} 1033 ${y + 9} M1057 ${y + 9}Q1085 ${y - 6} 1103 ${y}`, '#8162378F', 1.25)
  }
  ctx.restore()
}

function siteAddress(url: string): string {
  const { host, pathname } = new URL(url)
  return `${host}${pathname.replace(/\/+$/u, '')}`
}

function paint(ctx: CanvasRenderingContext2D, content: ShareImageContent) {
  const parchment = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT)
  parchment.addColorStop(0, '#FFFBF2')
  parchment.addColorStop(1, '#EFE1C1')
  ctx.fillStyle = parchment
  ctx.fillRect(0, 0, WIDTH, HEIGHT)
  paintPanel(ctx, content.rtl)
  const { rtl } = content
  const x = (n: number) => rtl ? WIDTH - n : n
  ctx.direction = rtl ? 'rtl' : 'ltr'
  ctx.textAlign = 'start'
  ctx.lineCap = 'round'
  ctx.strokeStyle = '#B08A2E66'
  ctx.strokeRect(x(26.5), 26.5, rtl ? -838 : 838, 577)
  stroke(ctx, `M${x(INSET)} 126H${x(814)} M${x(INSET)} 513H${x(814)}`, '#B08A2E90')

  const seal = x(INSET + 21)
  ctx.fillStyle = NAVY
  diamond(ctx, seal, 77, 21)
  ctx.fill()
  stroke(ctx, `M${seal} 85q-6-4-10-2V70q4-2 10 2q6-4 10-2v13q-4-2-10 2V72`, '#F1D58E', 1.5)
  const label = { maxHeight: 40, maxLines: 1, maxSize: 24, minSize: 15, font: `650 %px ${SANS}`, lineHeight: 1.25 }
  paintBlock(ctx, fitBlock(ctx, content.appName, label), x(INSET + 55), 62, NAVY)

  const eyebrow = fitBlock(ctx, concise(content.eyebrow ?? '', 80), label)
  const summary = fitBlock(ctx, concise(content.summary, 180), {
    maxHeight: 131, maxLines: 3, maxSize: 33, minSize: 25, font: `400 %px ${SANS}`, lineHeight: 1.32,
  })
  const eyebrowSpace = eyebrow.height ? eyebrow.height + 16 : 0
  const summarySpace = summary.height ? summary.height + 23 : 0
  const title = fitBlock(ctx, concise(content.title, 150), {
    maxHeight: 337 - eyebrowSpace - summarySpace, maxLines: 3,
    maxSize: 86, minSize: 38, font: `700 %px ${SERIF}`, lineHeight: 1.15,
  })
  const start = 151 + (337 - eyebrowSpace - title.height - summarySpace) / 2
  paintBlock(ctx, eyebrow, x(INSET), start, '#785718')
  paintBlock(ctx, title, x(INSET), start + eyebrowSpace, INK)
  paintBlock(ctx, summary, x(INSET), start + eyebrowSpace + title.height + 23, '#33455B')

  ctx.fillStyle = GOLD
  diamond(ctx, x(INSET + 6), 556, 5)
  ctx.fill()
  ctx.direction = 'ltr'
  ctx.textAlign = rtl ? 'right' : 'left'
  paintBlock(ctx, fitBlock(ctx, siteAddress(content.url), label), x(INSET + 26), 541, NAVY)
}

export async function renderShareImage(content: ShareImageContent): Promise<Blob> {
  const canvas = document.createElement('canvas')
  const scale = 1.5
  canvas.width = WIDTH * scale
  canvas.height = HEIGHT * scale
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D unavailable')
  ctx.scale(scale, scale)
  paint(ctx, content)
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('PNG encoding failed')), 'image/png')
  })
}
