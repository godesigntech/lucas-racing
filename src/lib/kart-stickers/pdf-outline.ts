import { inflateSync } from "node:zlib"

/**
 * Reads the cut outline from a kart sticker template PDF: the vector lines and curves the
 * template is drawn with, at its real size. The client's templates are simple one-page
 * PDFs (ReportLab), drawn with moveto/lineto/curveto paths, so a small reader is enough;
 * text, images and colours are ignored.
 *
 * Self-contained (node:zlib only) so scripts/prepare-kart-parts-templates.ts can run it
 * with plain `node`, and the admin upload can use it on the server.
 */

export interface PdfOutline {
  /** SVG path data, in PDF points with the y axis flipped (top-left origin). */
  paths: string[]
  /** The outline's bounding box in points. */
  box: { x: number; y: number; width: number; height: number }
  /** Real size of the outline in millimetres. */
  widthMm: number
  heightMm: number
  /** The PDF's title, when it has one. */
  title: string
}

const MM_PER_POINT = 25.4 / 72

function ascii85(text: string): Buffer {
  const body = text.replace(/\s+/g, "").replace(/^<~/, "").replace(/~>$/, "")
  const out: number[] = []
  let group: number[] = []
  const flush = (count: number) => {
    let value = 0
    for (const digit of group) value = value * 85 + digit
    const bytes = [(value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255]
    out.push(...bytes.slice(0, count))
  }
  for (const char of body) {
    if (char === "z" && group.length === 0) {
      out.push(0, 0, 0, 0)
      continue
    }
    group.push(char.charCodeAt(0) - 33)
    if (group.length === 5) {
      flush(4)
      group = []
    }
  }
  if (group.length) {
    const count = group.length - 1
    while (group.length < 5) group.push(84)
    flush(count)
  }
  return Buffer.from(out)
}

/** Every stream in the file, decoded. */
function streams(raw: string): string[] {
  const found: string[] = []
  const pattern = /<<((?:(?!>>\s*stream)[\s\S])*?)>>\s*stream\r?\n([\s\S]*?)endstream/g
  for (const match of raw.matchAll(pattern)) {
    const dict = match[1]
    const filters = [...(dict.match(/\/Filter\s*(\[[^\]]*\]|\/\w+)/)?.[1] ?? "").matchAll(/\/(\w+)/g)].map((item) => item[1])
    let data: Buffer = Buffer.from(match[2], "latin1")
    try {
      for (const filter of filters) {
        if (filter === "ASCII85Decode" || filter === "A85") data = ascii85(data.toString("latin1"))
        else if (filter === "FlateDecode" || filter === "Fl") data = inflateSync(data)
        else throw new Error(`unsupported filter ${filter}`)
      }
    } catch {
      continue
    }
    found.push(data.toString("latin1"))
  }
  return found
}

type Matrix = [number, number, number, number, number, number]
const multiply = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[1] * n[2],
  m[0] * n[1] + m[1] * n[3],
  m[2] * n[0] + m[3] * n[2],
  m[2] * n[1] + m[3] * n[3],
  m[4] * n[0] + m[5] * n[2] + n[4],
  m[4] * n[1] + m[5] * n[3] + n[5],
]

/** Reads the outline of a template PDF. Throws when the file has no vector outline. */
export function readPdfOutline(bytes: Uint8Array): PdfOutline {
  const raw = Buffer.from(bytes).toString("latin1")
  if (!raw.startsWith("%PDF")) throw new Error("That file isn't a PDF.")
  const media = raw.match(/\/MediaBox\s*\[\s*([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s*\]/)
  const pageHeight = media ? Number(media[4]) : 0
  const title = (raw.match(/\/Title\s*\(((?:\\.|[^\\)])*)\)/)?.[1] ?? "").replace(/\\(.)/g, "$1").trim()

  const paths: string[] = []
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity

  for (const content of streams(raw)) {
    // Drop text objects and strings so only drawing operators remain.
    const cleaned = content.replace(/BT[\s\S]*?ET/g, " ").replace(/\((?:\\.|[^\\)])*\)/g, " ")
    const tokens = cleaned.match(/-?\d*\.?\d+(?:e-?\d+)?|[A-Za-z*'"]+/g) ?? []
    let ctm: Matrix = [1, 0, 0, 1, 0, 0]
    const stack: Matrix[] = []
    let operands: number[] = []
    let current: string[] = []
    let start: [number, number] | null = null
    // The current path's extent; only painted paths count (clipping boxes are discarded).
    let bounds = [Infinity, Infinity, -Infinity, -Infinity]

    const point = (x: number, y: number): string => {
      const px = ctm[0] * x + ctm[2] * y + ctm[4]
      const py = pageHeight - (ctm[1] * x + ctm[3] * y + ctm[5])
      bounds = [Math.min(bounds[0], px), Math.min(bounds[1], py), Math.max(bounds[2], px), Math.max(bounds[3], py)]
      return `${round(px)} ${round(py)}`
    }
    const discard = () => {
      current = []
      start = null
      bounds = [Infinity, Infinity, -Infinity, -Infinity]
    }
    let last: [number, number] = [0, 0]

    for (const token of tokens) {
      if (/^-?\d*\.?\d/.test(token)) {
        operands.push(Number(token))
        continue
      }
      const o = operands
      switch (token) {
        case "q":
          stack.push(ctm)
          break
        case "Q":
          ctm = stack.pop() ?? [1, 0, 0, 1, 0, 0]
          break
        case "cm":
          if (o.length >= 6) ctm = multiply(o.slice(-6) as Matrix, ctm)
          break
        case "m":
          current.push(`M${point(o[0], o[1])}`)
          last = [o[0], o[1]]
          start = last
          break
        case "l":
          current.push(`L${point(o[0], o[1])}`)
          last = [o[0], o[1]]
          break
        case "c":
          current.push(`C${point(o[0], o[1])} ${point(o[2], o[3])} ${point(o[4], o[5])}`)
          last = [o[4], o[5]]
          break
        case "v":
          current.push(`C${point(last[0], last[1])} ${point(o[0], o[1])} ${point(o[2], o[3])}`)
          last = [o[2], o[3]]
          break
        case "y":
          current.push(`C${point(o[0], o[1])} ${point(o[2], o[3])} ${point(o[2], o[3])}`)
          last = [o[2], o[3]]
          break
        case "h":
          current.push("Z")
          if (start) last = start
          break
        case "re": {
          const [x, y, w, h] = o
          current.push(`M${point(x, y)} L${point(x + w, y)} L${point(x + w, y + h)} L${point(x, y + h)} Z`)
          break
        }
        case "S":
        case "s":
        case "f":
        case "F":
        case "f*":
        case "B":
        case "B*":
        case "b":
        case "b*":
          if (token === "s" || token === "b" || token === "b*") current.push("Z")
          if (current.length) {
            paths.push(current.join(" "))
            minX = Math.min(minX, bounds[0])
            minY = Math.min(minY, bounds[1])
            maxX = Math.max(maxX, bounds[2])
            maxY = Math.max(maxY, bounds[3])
          }
          discard()
          break
        case "n":
          discard()
          break
      }
      operands = []
    }
  }

  if (!paths.length || !Number.isFinite(minX)) throw new Error("No cut outline was found in that PDF. Send the vector template, not a scan or picture.")
  const width = maxX - minX
  const height = maxY - minY
  return {
    paths,
    box: { x: minX, y: minY, width, height },
    widthMm: Math.round(width * MM_PER_POINT),
    heightMm: Math.round(height * MM_PER_POINT),
    title,
  }
}

const round = (value: number) => Math.round(value * 10) / 10

/**
 * A preview SVG of the outline: plain light grey panels with a thin outline on a
 * transparent background, cropped to the outline (the same look as the blank layouts the
 * AI designs on). Not at real size: production uses the original PDF.
 */
export function outlineToSvg(outline: PdfOutline): string {
  const pad = Math.max(outline.box.width, outline.box.height) * 0.02
  const x = round(outline.box.x - pad)
  const y = round(outline.box.y - pad)
  const w = round(outline.box.width + pad * 2)
  const h = round(outline.box.height + pad * 2)
  const stroke = round(Math.max(w, h) / 450)
  const body = outline.paths.map((d) => `<path d="${d}"/>`).join("")
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${Math.round(w)}" height="${Math.round(h)}"><g fill="#d3d5d9" fill-rule="evenodd" stroke="#6b7075" stroke-width="${stroke}" stroke-linejoin="round">${body}</g></svg>`
}
