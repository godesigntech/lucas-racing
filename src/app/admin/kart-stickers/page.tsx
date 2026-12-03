import { Suspense } from "react"
import Link from "next/link"
import { ExternalLink, FileUp, Plus } from "lucide-react"

import { AdminCard } from "@/components/admin/admin-card"
import { AdminPageHeader } from "@/components/admin/admin-page-header"
import { FilterTabs } from "@/components/admin/filter-tabs"
import { KartKitDialog } from "@/components/admin/kart-stickers/kart-kit-dialog"
import { KartKitRow } from "@/components/admin/kart-stickers/kart-kit-row"
import { KartPartCard } from "@/components/admin/kart-stickers/kart-part-card"
import { KartKitPricesForm } from "@/components/admin/kart-stickers/kart-prices-forms"
import { KartTemplateDialog } from "@/components/admin/kart-stickers/kart-template-dialog"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { getKartStickerAdmin } from "@/lib/data/kart-stickers"
import { MIGRATION_NOTICE } from "@/lib/data/schema-state"
import { isKartSizeClass, kartPositionLabels, kartPositions, kartSizeClasses, kartSizeLabels, type KartSizeClass } from "@/lib/kart-stickers/parts"

export const metadata = { title: "Kart stickers" }

export default function AdminKartStickersPage({ searchParams }: PageProps<"/admin/kart-stickers">) {
  return (
    <Suspense fallback={<Skeleton className="h-[40rem] rounded-2xl" />}>
      {searchParams.then((params) => (
        <KartStickers size={typeof params.size === "string" && isKartSizeClass(params.size) ? params.size : "full-size"} />
      ))}
    </Suspense>
  )
}

async function KartStickers({ size }: { size: KartSizeClass }) {
  const data = await getKartStickerAdmin()
  if (!data) {
    return (
      <>
        <AdminPageHeader title="Kart stickers" />
        <AdminCard title="Not set up yet">
          <p className="text-sm text-muted-foreground">{MIGRATION_NOTICE}</p>
        </AdminCard>
      </>
    )
  }

  const parts = data.parts.filter((part) => part.sizeClass === size)
  const kits = data.kits.filter((kit) => kit.sizeClass === size)
  const models = [...new Set(data.parts.map((part) => part.model))].sort()
  const kitCount = (code: string) => data.kits.filter((kit) => Object.values(kit.parts).includes(code)).length

  return (
    <>
      <AdminPageHeader
        title="Kart stickers"
        description="The sticker parts customers choose from in the kart sticker designer, and the ready-made kits they can start from."
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/kart-stickers" target="_blank">
                <ExternalLink /> Open the designer
              </Link>
            </Button>
            <KartKitDialog
              parts={data.parts}
              sizeClass={size}
              trigger={
                <Button variant="outline">
                  <Plus /> Add a kit
                </Button>
              }
            />
            <KartTemplateDialog
              models={models}
              trigger={
                <Button>
                  <FileUp /> Add a template
                </Button>
              }
            />
          </>
        }
      />

      <div className="space-y-6">
        <AdminCard title="Adding a new template">
          <ol className="grid gap-3 text-sm sm:grid-cols-3">
            <li>
              <span className="font-semibold">1. Add a template.</span>{" "}
              <span className="text-muted-foreground">Pick the size of kart, the part and the bodywork model (e.g. KG 507), and upload the template PDF.</span>
            </li>
            <li>
              <span className="font-semibold">2. Check the preview.</span>{" "}
              <span className="text-muted-foreground">It appears below and goes live in the designer straight away. Switch it off to hide it.</span>
            </li>
            <li>
              <span className="font-semibold">3. Add it to a kit (optional).</span>{" "}
              <span className="text-muted-foreground">Kits fill in all of a kart&apos;s parts at once. Edit a kit or add a new one below.</span>
            </li>
          </ol>
        </AdminCard>

        <FilterTabs
          label="Size of kart"
          active={size}
          hrefFor={(value) => `/admin/kart-stickers?size=${value}`}
          tabs={kartSizeClasses.map((item) => ({ value: item, label: kartSizeLabels[item].label, count: data.parts.filter((part) => part.sizeClass === item && part.isActive).length }))}
        />

        <AdminCard title={`${kartSizeLabels[size].label} kit prices`}>
          <KartKitPricesForm key={size} sizeClass={size} prices={data.kitPrices.find((item) => item.sizeClass === size)} />
        </AdminCard>

        {kartPositions.map((position) => {
          const list = parts.filter((part) => part.position === position)
          const live = list.filter((part) => part.isActive).length
          return (
            <AdminCard key={position} title={`${kartPositionLabels[position]} (${live} live of ${list.length})`}>
              {list.length ? (
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
                  {list.map((part) => (
                    <KartPartCard key={part.code} part={part} models={models} kitCount={kitCount(part.code)} />
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">No {kartPositionLabels[position].toLowerCase()} templates for this size yet.</p>
              )}
            </AdminCard>
          )
        })}

        <AdminCard title={`Kits (${kits.filter((kit) => kit.isActive).length} live of ${kits.length})`} description="Kits only show the parts that are live." flush>
          {kits.length ? (
            <ul className="divide-y divide-carbon/10">
              {kits.map((kit) => (
                <KartKitRow key={kit.id} kit={kit} parts={data.parts} />
              ))}
            </ul>
          ) : (
            <p className="px-5 py-8 text-sm text-muted-foreground">No kits for this size yet.</p>
          )}
        </AdminCard>
      </div>
    </>
  )
}
