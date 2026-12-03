// Turns the client's kart sticker template pack (Kart-Template-Pack.zip, extracted, and
// Kart-Template-Parts.csv) into what the kart sticker designer uses:
//   public/kart-stickers/parts/<code>.svg   a preview outline of every part with a template
//   scripts/assets/kart-sticker-parts.json  parts, kits and template files, for the migration
//                                           and for scripts/upload-kart-sticker-templates.mjs
//
//   node scripts/prepare-kart-sticker-parts.mjs "<extracted pack folder>" "<Kart-Template-Parts.csv>"
//
// A part is one sticker shape (its "Part ID", e.g. G08-L): a side pod, Nassau panel, front
// or rear bumper for one bodywork model ("Actual mould"). Kits (the CSV's dropdown names)
// are ready-made sets of parts. Customers can mix parts from different models.

import { readFileSync } from "node:fs"
import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"

import Papa from "papaparse"

import { outlineToSvg, readPdfOutline } from "../src/lib/kart-stickers/pdf-outline.ts"

const [packDir, csvFile] = process.argv.slice(2)
if (!packDir || !csvFile) throw new Error('Usage: node scripts/prepare-kart-sticker-parts.mjs "<pack folder>" "<csv>"')

const classes = { "Full-size": "full-size", Cadet: "cadet", Bambino: "bambino" }
const positions = { "Left side pod": "left-pod", "Right side pod": "right-pod", "Nassau panel": "nassau", "Front bumper": "front", "Rear bumper": "rear" }
const positionOrder = Object.values(positions)

const rows = Papa.parse(readFileSync(csvFile, "utf8").replace(/^﻿/, ""), { header: true, skipEmptyLines: true }).data
const slug = (text) => text.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60)

const parts = new Map()
const kits = new Map()

for (const row of rows) {
  const sizeClass = classes[row["Class"]]
  const position = positions[row["Replacement part"]]
  const code = row["Part ID"]?.trim()
  const kitName = row["Kit or dropdown name"]?.trim()
  if (!sizeClass || !position || !code || !kitName) {
    console.warn("Skipped row:", row["Class"], row["Kit or dropdown name"], row["Replacement part"], row["Part ID"])
    continue
  }

  const files = [row["Individual PDF"], row["Check PDF 1"], row["Check PDF 2"]].map((file) => file?.trim()).filter(Boolean)
  const part = parts.get(code) ?? {
    code,
    sizeClass,
    position,
    model: "",
    held: false,
    statusNote: "",
    files: [],
    kits: [],
  }
  part.model ||= row["Actual mould"]?.trim() || ""
  part.held ||= row["Ownership"]?.trim() === "Held"
  part.statusNote ||= row["Artwork status"]?.trim() || ""
  for (const file of files) if (!part.files.includes(file)) part.files.push(file)
  if (!part.kits.includes(kitName)) part.kits.push(kitName)
  parts.set(code, part)

  const kitId = `${sizeClass}-${slug(kitName)}`
  const kit = kits.get(kitId) ?? { id: kitId, sizeClass, name: kitName, parts: {} }
  kit.parts[position] ??= code
  kits.set(kitId, kit)
}

// A part with no model name takes its first kit's name.
for (const part of parts.values()) part.model ||= part.kits[0]

/**
 * The file the preview is drawn from: the part's own template, or for handed side pods
 * (one A/B pair shared by both sides) shape A for the left and shape B for the right.
 */
function previewSource(part) {
  const own = part.files.find((file) => file.startsWith("Parts/"))
  if (own) return own
  const checks = part.files.filter((file) => file.startsWith("Checks/"))
  if (part.position === "right-pod") return checks.find((file) => /Shape-B|shape-B/.test(file)) ?? checks[0]
  if (part.position === "left-pod") return checks.find((file) => /Shape-A|shape-A/.test(file)) ?? checks[0]
  return checks[0]
}

const outDir = "public/kart-stickers/parts"
await mkdir(outDir, { recursive: true })
let previews = 0
let bytes = 0
for (const part of parts.values()) {
  const source = previewSource(part)
  if (!source) continue
  try {
    const outline = readPdfOutline(readFileSync(path.join(packDir, source)))
    const svg = outlineToSvg(outline)
    const file = `${part.code.toLowerCase()}.svg`
    await writeFile(path.join(outDir, file), svg)
    part.outline = `/kart-stickers/parts/${file}`
    part.widthMm = outline.widthMm
    part.heightMm = outline.heightMm
    previews++
    bytes += svg.length
  } catch (error) {
    console.warn(`${part.code}: no preview (${error.message})`)
  }
}

const sortedParts = [...parts.values()].sort(
  (a, b) => a.sizeClass.localeCompare(b.sizeClass) || positionOrder.indexOf(a.position) - positionOrder.indexOf(b.position) || a.model.localeCompare(b.model) || a.code.localeCompare(b.code),
)
const sortedKits = [...kits.values()].sort((a, b) => a.sizeClass.localeCompare(b.sizeClass) || a.name.localeCompare(b.name))

await writeFile(
  "scripts/assets/kart-sticker-parts.json",
  JSON.stringify(
    {
      parts: sortedParts.map(({ kits: _kits, ...part }) => ({ ...part, files: part.files })),
      kits: sortedKits,
    },
    null,
    2,
  ),
)

// The data migration: parts (held parts with an outline are live), kits (live when they
// have a live part) and which part each kit uses where.
const sql = (value) => (value === null || value === undefined ? "null" : typeof value === "number" || typeof value === "boolean" ? String(value) : `'${String(value).replace(/'/g, "''")}'`)
const array = (items) => (items.length ? `array[${items.map(sql).join(", ")}]::text[]` : "'{}'::text[]")
const livePart = (part) => part.held && Boolean(part.outline)
const partValues = sortedParts.map((part, index) =>
  `  (${[
    sql(part.code),
    sql(part.sizeClass),
    sql(part.position),
    sql(part.model.slice(0, 80)),
    sql(part.outline ?? null),
    sql(part.widthMm ?? null),
    sql(part.heightMm ?? null),
    array(part.files.map((file) => `${part.code.toLowerCase()}/${path.basename(file)}`)),
    sql(part.held ? "held" : "outstanding"),
    sql(part.statusNote.slice(0, 200)),
    sql(livePart(part)),
    sql((index + 1) * 10),
  ].join(", ")})`,
)
const kitValues = sortedKits.map((kit, index) => {
  const live = Object.values(kit.parts).some((code) => livePart(parts.get(code)))
  return `  (${[sql(kit.id), sql(kit.sizeClass), sql(kit.name.slice(0, 80)), sql(live), sql((index + 1) * 10)].join(", ")})`
})
const kitPartValues = sortedKits.flatMap((kit) => Object.entries(kit.parts).map(([position, code]) => `  (${sql(kit.id)}, ${sql(position)}, ${sql(code)})`))
await writeFile(
  "supabase/migrations/20261203009600_kart_sticker_parts_data.sql",
  [
    "-- The client's kart sticker template pack (3 Dec 2026), from scripts/prepare-kart-sticker-parts.mjs.",
    "-- Parts marked held with a template outline are live; outstanding parts stay switched off",
    "-- until the client confirms their fit. Kits are live when they have at least one live part.",
    "",
    "-- Some parts have up to 8 template and check files (one per kit's source file).",
    "alter table public.kart_sticker_parts drop constraint if exists kart_sticker_parts_template_paths_check;",
    "alter table public.kart_sticker_parts add constraint kart_sticker_parts_template_paths_check check (cardinality(template_paths) <= 20);",
    "",
    "insert into public.kart_sticker_parts (code, size_class, position, model, outline_url, width_mm, height_mm, template_paths, status, status_note, is_active, sort_order) values",
    partValues.join(",\n"),
    "on conflict (code) do nothing;",
    "",
    "insert into public.kart_sticker_kits (id, size_class, name, is_active, sort_order) values",
    kitValues.join(",\n"),
    "on conflict (id) do nothing;",
    "",
    "insert into public.kart_sticker_kit_parts (kit_id, position, part_code) values",
    kitPartValues.join(",\n"),
    "on conflict (kit_id, position) do nothing;",
    "",
  ].join("\n"),
)

const held = sortedParts.filter((part) => part.held)
console.log(`${sortedParts.length} parts (${held.length} held, ${sortedParts.length - held.length} outstanding), ${previews} previews (${Math.round(bytes / 1024)} KB), ${sortedKits.length} kits`)
for (const [label, sizeClass] of Object.entries(classes)) {
  const counts = positionOrder.map((position) => `${position} ${held.filter((part) => part.sizeClass === sizeClass && part.position === position && part.outline).length}`)
  console.log(`  ${label} (held, with outline): ${counts.join(", ")}`)
}
