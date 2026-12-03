import { Suspense } from "react"
import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import { MessageCircle } from "lucide-react"

import { Container } from "@/components/layout/container"
import { PageHero } from "@/components/shared/page-hero"
import { ShopResults } from "@/components/shop/shop-results"
import { ShopToolbar } from "@/components/shop/shop-toolbar"
import { StoreCategoryNav } from "@/components/shop/store-category-nav"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { brandLogos } from "@/constants/brand"
import { images } from "@/constants/images"
import { getShopCategories } from "@/lib/data/shop"
import { categoryWithChildren, listShopProducts } from "@/lib/data/shop-listing"
import { readShopQuery, shopPageHref, type ShopSearchParams } from "@/lib/shop/shop-query"

export const metadata: Metadata = {
  title: "Trophies",
  description: "Trophies and awards for clubs, championships and race days from Lucas Racing.",
}

const ENQUIRY = "Hi, I'm asking about trophies: "

/** The Trophy Shop: trophies made and sent by our trophy supplier, sold through the shared basket and checkout. */
export default function TrophiesPage({ searchParams }: PageProps<"/trophies">) {
  return (
    <>
      <PageHero
        eyebrow="Lucas Racing trophies"
        title={
          <>
            Trophies for
            <span className="block text-brand">every podium</span>
          </>
        }
        description="Trophies and awards for clubs, championships and race days, engraved and sent to you."
        image={images.teamPhoto}
        logo={brandLogos.lucasRacing}
      />
      <section className="py-12 sm:py-16">
        <Container className="space-y-6">
          <Suspense fallback={<Skeleton className="h-[30rem] rounded-3xl" />}>
            {searchParams.then((params) => (
              <Range params={params} />
            ))}
          </Suspense>
        </Container>
      </section>
    </>
  )
}

async function Range({ params }: { params: ShopSearchParams }) {
  const categories = await getShopCategories("trophies")
  const slug = typeof params.category === "string" ? params.category : undefined
  const category = slug ? categories.find((item) => item.slug === slug) : undefined
  const { filtered, ...query } = readShopQuery(params)
  const result = await listShopProducts({ ...query, store: "trophies", categoryIds: category ? categoryWithChildren(categories, category) : undefined })
  const empty = result.total === 0 && !filtered && !category

  if (empty) {
    return (
      <div className="flex flex-col items-center rounded-[2rem] bg-[radial-gradient(circle_at_50%_0%,#fde3d6,#f4f3ee_70%)] px-6 py-16 text-center">
        <Image src={brandLogos.lucasRacing.src} alt={brandLogos.lucasRacing.alt} width={brandLogos.lucasRacing.width} height={brandLogos.lucasRacing.height} className="h-14 w-auto" />
        <h2 className="mt-6 font-display text-4xl font-bold uppercase">Trophies coming soon</h2>
        <p className="mt-2 max-w-md text-muted-foreground">We&apos;re getting the trophy range ready. Need trophies for your club or championship now? Get in touch.</p>
        <Button asChild className="mt-6">
          <Link href={`/contact?message=${encodeURIComponent(ENQUIRY)}`}>
            <MessageCircle /> Ask about trophies
          </Link>
        </Button>
      </div>
    )
  }

  return (
    <>
      <StoreCategoryNav categories={categories} active={category?.slug} basePath="/trophies" label="Trophy categories" />
      <Suspense fallback={<Skeleton className="h-24 rounded-3xl" />}>
        <ShopToolbar />
      </Suspense>
      <ShopResults
        result={result}
        filtered={filtered || Boolean(category)}
        pageHref={(page) => shopPageHref("/trophies", params, page)}
        enquiry={{ label: "Ask about trophies", message: ENQUIRY }}
      />
    </>
  )
}
