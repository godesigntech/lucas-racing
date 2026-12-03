// Uploads the original kart sticker templates (PDFs from the client's pack) to the private
// kart-templates bucket, at the paths the parts list in the database points to, so the
// workshop can download them from Admin > Quotes and Admin > Kart stickers.
//
//   node --env-file=.env.local scripts/upload-kart-sticker-templates.mjs "<extracted pack folder>"
//
// Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY. Files already there are kept.

import { readFileSync } from "node:fs"
import path from "node:path"

import { createClient } from "@supabase/supabase-js"

const [packDir] = process.argv.slice(2)
if (!packDir) throw new Error('Usage: node --env-file=.env.local scripts/upload-kart-sticker-templates.mjs "<pack folder>"')
const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY must be set.")

const supabase = createClient(url, key, { auth: { persistSession: false } })
const { parts } = JSON.parse(readFileSync("scripts/assets/kart-sticker-parts.json", "utf8"))

let uploaded = 0
let kept = 0
for (const part of parts) {
  for (const file of part.files) {
    const target = `${part.code.toLowerCase()}/${path.basename(file)}`
    const { error } = await supabase.storage
      .from("kart-templates")
      .upload(target, readFileSync(path.join(packDir, file)), { contentType: "application/pdf", upsert: false })
    if (!error) uploaded++
    else if (/exists|duplicate/i.test(error.message)) kept++
    else throw new Error(`${target}: ${error.message}`)
  }
}
console.log(`Uploaded ${uploaded} templates (${kept} already there).`)
