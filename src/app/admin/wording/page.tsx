import { Suspense } from "react"
import Link from "next/link"
import { ExternalLink } from "lucide-react"

import { AdminPageHeader } from "@/components/admin/admin-page-header"
import { KartShopTextForm } from "@/components/admin/wording/kart-shop-text-form"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { requireWordingEditor } from "@/lib/auth/session"
import { getKartShopTextForEditing } from "@/lib/data/page-text"

export const metadata = { title: "Page wording" }

export default function AdminWordingPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[32rem] rounded-2xl" />}>
      <Wording />
    </Suspense>
  )
}

async function Wording() {
  await requireWordingEditor()
  const text = await getKartShopTextForEditing()
  return (
    <>
      <AdminPageHeader
        title="Page wording"
        description="Change the words on the kart shop page. They appear on the website as soon as you save."
        actions={
          <Button asChild variant="outline">
            <Link href="/shop" target="_blank">
              <ExternalLink /> View the page
            </Link>
          </Button>
        }
      />
      <KartShopTextForm text={text} />
    </>
  )
}
