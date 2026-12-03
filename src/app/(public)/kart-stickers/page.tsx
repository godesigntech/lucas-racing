import { Suspense } from "react"
import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import { LayoutTemplate, PencilLine, Send, Sparkles } from "lucide-react"

import { KartPartsSheet } from "@/components/kart-stickers/kart-parts-sheet"
import { KartStickerSteps } from "@/components/kart-stickers/kart-sticker-steps"
import { KartStickerStudio } from "@/components/kart-stickers/kart-sticker-studio"
import { Container } from "@/components/layout/container"
import { StudioBanner } from "@/components/shared/studio-banner"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { images } from "@/constants/images"
import { getCurrentUser } from "@/lib/auth/session"
import { getKartStickerCatalog, getMyKartStudio, type KartStickerCatalog } from "@/lib/data/kart-stickers"
import { readyKartLayouts } from "@/lib/kart-stickers/options"
import { kartPositions } from "@/lib/kart-stickers/parts"

export const metadata: Metadata = {
  title: "Kart sticker designer",
  description: "Design your own kart stickers with AI: pick the parts for your kart (a full set or single replacements), describe the look, add your number, name and logos, and send it for a quote.",
}

const steps = [
  { icon: LayoutTemplate, title: "Pick your parts", text: "A full set for your kart, or just the parts you need. Mix models to match your kart." },
  { icon: PencilLine, title: "Describe your design", text: "Colours, style, number, name, logos and finish." },
  { icon: Sparkles, title: "Let the AI design it", text: "Try as many versions as you like, up to five a day." },
  { icon: Send, title: "Send it for a quote", text: "We check it, prepare it for print and send you a price." },
]

/** A slim title strip, the progress steps, then the form on the left and the results on the right. */
export default function KartStickersPage() {
  return (
    <>
      <StudioBanner
        eyebrow="Kart sticker designer"
        title="Design my kart stickers"
        description="Create a custom kart sticker design with AI, then send it to our team for a print quote."
        image={images.connor}
      />
      <section className="py-5 sm:py-8">
        <Container className="max-sm:px-3">
          <Suspense fallback={<StudioSkeleton />}>
            <Studio />
          </Suspense>
        </Container>
      </section>
    </>
  )
}

async function Studio() {
  const user = await getCurrentUser()
  if (!user) return <SignInFirst catalog={await getKartStickerCatalog()} />
  const [{ designs, remaining, limit }, catalog] = await Promise.all([getMyKartStudio(user.id), getKartStickerCatalog()])
  return <KartStickerStudio initialDesigns={designs} initialRemaining={remaining} limit={limit} parts={catalog.parts} kits={catalog.kits} kitPrices={catalog.kitPrices} />
}

/** Designing needs an account: the AI's designs are kept in it, and it's how we quote. */
function SignInFirst({ catalog }: { catalog: KartStickerCatalog }) {
  const next = encodeURIComponent("/kart-stickers")
  const layout = readyKartLayouts[0]
  // An example set of parts: the full-size kit with the most of them.
  const kit = catalog.kits.filter((item) => item.sizeClass === "full-size").sort((a, b) => Object.keys(b.parts).length - Object.keys(a.parts).length)[0]
  const exampleParts = kit ? kartPositions.flatMap((position) => catalog.parts.filter((part) => part.code === kit.parts[position] && part.position === position)) : []
  const sizes = new Set(catalog.parts.map((part) => part.sizeClass)).size
  return (
    <div className="space-y-5">
    <KartStickerSteps current={1} />
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start lg:gap-8">
      <section aria-labelledby="kart-stickers-title" className="flex min-w-0 flex-col rounded-[1.75rem] border border-carbon/10 bg-card">
        <header className="border-b border-carbon/10 px-5 py-5 sm:px-6">
          <h2 id="kart-stickers-title" className="font-display text-2xl font-bold uppercase leading-none sm:text-3xl">
            How it works
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Pick the sticker parts for your kart, a full set or just the ones you need, describe the look and our AI designs them. Happy with it? Send it to us for a quote.
          </p>
        </header>
        <ol className="space-y-4 px-5 py-5 sm:px-6">
          {steps.map(({ icon: Icon, title, text }, index) => (
            <li key={title} className="flex gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent text-brand-ink">
                <Icon className="size-4" aria-hidden />
              </span>
              <span className="text-sm">
                <span className="block text-[0.7rem] font-semibold text-muted-foreground">Step {index + 1}</span>
                <span className="block font-semibold">{title}</span>
                <span className="block text-muted-foreground">{text}</span>
              </span>
            </li>
          ))}
        </ol>
        <footer className="space-y-3 rounded-b-[1.75rem] border-t border-carbon/10 bg-carbon/[0.03] px-5 py-5 sm:px-6">
          <p className="text-sm">
            <span className="font-semibold">Log in to start designing.</span>{" "}
            <span className="text-muted-foreground">A free account keeps your designs together so you can send your favourite for a quote.</span>
          </p>
          <div className="flex flex-wrap gap-3">
            <Button asChild size="lg">
              <Link href={`/signup?next=${next}`}>Create a free account</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href={`/login?next=${next}`}>Log in</Link>
            </Button>
          </div>
        </footer>
      </section>

      {kit && exampleParts.length > 0 ? (
        <figure className="overflow-hidden rounded-[1.75rem] border border-carbon/10 bg-card lg:sticky lg:top-24">
          <div className="relative bg-white p-4">
            <KartPartsSheet parts={exampleParts} className="mx-auto max-w-[32rem]" />
            <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-carbon px-3 py-1 text-xs font-semibold text-paper">
              <LayoutTemplate className="size-3.5 text-brand" aria-hidden /> Example: {kit.name}
            </span>
          </div>
          <figcaption className="px-4 py-3 text-xs text-muted-foreground">
            <span className="font-semibold text-carbon">
              {catalog.parts.length} sticker parts for {catalog.kits.length} karts{sizes > 1 ? ": full-size, cadet and bambino" : ""}.
            </span>{" "}
            Choose the model for each part (Nassau panel, front bumper, side pods, rear bumper), mix models to match your kart, or order just one part to replace a
            damaged sticker.
          </figcaption>
        </figure>
      ) : layout && (
        <figure className="overflow-hidden rounded-[1.75rem] border border-carbon/10 bg-card lg:sticky lg:top-24">
          <div className="relative aspect-square bg-white lg:aspect-[5/4]">
            <Image src={layout.image} alt={`${layout.name} blank sticker layout`} fill sizes="(min-width: 1024px) 50vw, 100vw" className="object-contain p-4" preload />
            <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-carbon px-3 py-1 text-xs font-semibold text-paper">
              <LayoutTemplate className="size-3.5 text-brand" aria-hidden /> {layout.name} layout
            </span>
          </div>
          <figcaption className="px-4 py-3 text-xs text-muted-foreground">
            <span className="font-semibold text-carbon">One of {readyKartLayouts.length} kart layouts.</span> The AI fills these panels with your design:
            nassau, side pods and front bumper.
          </figcaption>
        </figure>
      )}
    </div>
    </div>
  )
}

function StudioSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading the kart sticker designer">
      <Skeleton className="h-14 rounded-2xl" />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-8">
      <Skeleton className="h-[32rem] rounded-[1.75rem]" />
      <Skeleton className="aspect-square rounded-[1.75rem]" />
      </div>
    </div>
  )
}
