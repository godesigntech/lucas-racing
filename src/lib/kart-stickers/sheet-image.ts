import "server-only"

import { readFile } from "node:fs/promises"
import path from "node:path"

import sharp from "sharp"

import { sheetLayout, type KartPart } from "./parts"

/** The AI's image edits work on square pictures; this is the size we send. */
const SHEET = 1024

/**
 * One blank sheet with the chosen parts laid out on it (sheetLayout()), as a PNG: the
 * picture the AI paints the customer's design onto.
 *
 * @param origin The site's address, to fetch outlines that aren't on disk (uploaded ones,
 *               or every outline where the site's files aren't deployed with the server).
 */
export async function renderPartsSheet(parts: KartPart[], origin: string): Promise<Uint8Array> {
  const boxes = sheetLayout(parts)
  const layers = await Promise.all(
    boxes.map(async (box) => {
      const part = parts.find((item) => item.position === box.position)!
      const svg = await loadOutline(part.outlineUrl!, origin)
      const width = Math.max(8, Math.round(box.width * SHEET))
      const height = Math.max(8, Math.round(box.height * SHEET))
      const input = await sharp(svg, { density: 300 }).resize(width, height, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer()
      return { input, left: Math.round(box.x * SHEET), top: Math.round(box.y * SHEET) }
    }),
  )
  return new Uint8Array(await sharp({ create: { width: SHEET, height: SHEET, channels: 3, background: "#ffffff" } }).composite(layers).png().toBuffer())
}

async function loadOutline(url: string, origin: string): Promise<Buffer> {
  if (url.startsWith("/")) {
    try {
      return await readFile(path.join(process.cwd(), "public", url))
    } catch {
      // Not on disk where the server runs: fetch it from the site instead.
    }
  }
  const response = await fetch(new URL(url, origin))
  if (!response.ok) throw new Error(`Couldn't load the outline ${url}`)
  return Buffer.from(await response.arrayBuffer())
}
