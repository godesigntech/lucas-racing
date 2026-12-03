import path from "node:path"

import { Download } from "lucide-react"

import { AdminCard } from "@/components/admin/admin-card"
import { kartPositionLabels, kartSizeLabels, isKartSizeClass, type KartPartChoice } from "@/lib/kart-stickers/parts"
import { createClient } from "@/lib/supabase/server"

const LINK_SECONDS = 60 * 60

/**
 * The parts a kart sticker request is for (all of the design's parts, or the replacements
 * the customer picked), each with links to its production templates.
 */
export async function KartPartTemplates({ sizeClass, parts, orderParts }: { sizeClass: string; parts: KartPartChoice[]; orderParts: KartPartChoice[] }) {
  if (orderParts.length === 0) return null
  const supabase = await createClient()
  const { data: rows } = await supabase
    .from("kart_sticker_parts")
    .select("code, template_paths, width_mm, height_mm, status, status_note")
    .in(
      "code",
      orderParts.map((part) => part.code),
    )
  const paths = (rows ?? []).flatMap((row) => row.template_paths)
  const { data: signed } = paths.length ? await supabase.storage.from("kart-templates").createSignedUrls(paths, LINK_SECONDS) : { data: [] }
  const links = new Map((signed ?? []).flatMap((link) => (link.path && link.signedUrl ? [[link.path, link.signedUrl] as const] : [])))
  const replacements = orderParts.length < parts.length

  return (
    <AdminCard
      title={replacements ? `Parts to print (${orderParts.length} of ${parts.length})` : `Parts to print (${orderParts.length})`}
      description={
        [isKartSizeClass(sizeClass) ? `${kartSizeLabels[sizeClass].label} kart.` : "", replacements ? "The customer only wants these parts from their design." : "", "Template links work for an hour."]
          .filter(Boolean)
          .join(" ")
      }
    >
      <ul className="divide-y divide-carbon/10 text-sm">
        {orderParts.map((part) => {
          const row = rows?.find((item) => item.code === part.code)
          return (
            <li key={part.position} className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0">
                <p className="font-semibold">{kartPositionLabels[part.position]}</p>
                <p className="text-muted-foreground">
                  {part.model} · {part.code}
                  {row?.width_mm && row.height_mm ? ` · ${row.width_mm} × ${row.height_mm} mm` : ""}
                </p>
                {row?.status_note && <p className="text-xs text-muted-foreground">{row.status_note}</p>}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(row?.template_paths ?? []).map((file) => {
                  const url = links.get(file)
                  return url ? (
                    <a
                      key={file}
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full border border-carbon/15 px-3 py-1 text-xs font-medium transition-colors hover:border-carbon/40"
                    >
                      <Download className="size-3.5" aria-hidden /> {templateLabel(file)}
                    </a>
                  ) : null
                })}
                {!row?.template_paths.length && <span className="text-xs text-muted-foreground">No template file yet</span>}
              </div>
            </li>
          )
        })}
      </ul>
    </AdminCard>
  )
}

/** "…_Side-pod_G08_Shape-A.pdf" → "Shape A"; a single template is just "Template". */
function templateLabel(file: string): string {
  const name = path.basename(file, ".pdf")
  const shape = name.match(/shape-([ab])\b/i)?.[1]
  if (shape) return `Shape ${shape.toUpperCase()}`
  if (/layout-([ab])\b/i.test(name)) return `Layout ${name.match(/layout-([ab])\b/i)![1].toUpperCase()}`
  return /fit-comparison|number-plate|stu-\d+/i.test(name) ? "Check file" : "Template"
}
