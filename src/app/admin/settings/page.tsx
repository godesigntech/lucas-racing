import { Suspense } from "react"

import { AdminPageHeader } from "@/components/admin/admin-page-header"
import { AdminUsersCard } from "@/components/admin/settings/admin-users-card"
import { BusinessForm } from "@/components/admin/settings/business-form"
import { DeliveryMethodsForm } from "@/components/admin/settings/delivery-methods-form"
import { LaunchesCard } from "@/components/admin/settings/launches-card"
import { PartsDiscountCard } from "@/components/admin/settings/parts-discount-card"
import { SocialLinksForm } from "@/components/admin/settings/social-links-form"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { getAdminSettings } from "@/lib/data/admin"
import { canCreateAccounts } from "@/lib/supabase/admin"

export const metadata = { title: "Settings" }

export default function AdminSettingsPage() {
  return (
    <>
      <AdminPageHeader title="Settings" description="Business details, social links, delivery options, page launches and admin access." />
      <Suspense fallback={<Skeleton className="h-[36rem] rounded-2xl" />}>
        <SettingsEditor />
      </Suspense>
    </>
  )
}

async function SettingsEditor() {
  const { settings, admins, currentEmail, supplierShops } = await getAdminSettings()

  return (
    <Tabs defaultValue="business" className="gap-6">
      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <TabsList className="h-11 rounded-full bg-carbon/5 p-1">
          <TabsTrigger value="business" className="rounded-full px-4">
            Business
          </TabsTrigger>
          <TabsTrigger value="social" className="rounded-full px-4">
            Social links
          </TabsTrigger>
          <TabsTrigger value="delivery" className="rounded-full px-4">
            Delivery
          </TabsTrigger>
          <TabsTrigger value="discounts" className="rounded-full px-4">
            Discounts
          </TabsTrigger>
          <TabsTrigger value="launches" className="rounded-full px-4">
            Launches
          </TabsTrigger>
          <TabsTrigger value="admins" className="rounded-full px-4">
            Admins
          </TabsTrigger>
        </TabsList>
      </div>
      <TabsContent value="business">
        <BusinessForm settings={settings} />
      </TabsContent>
      <TabsContent value="social">
        <SocialLinksForm links={settings.socialLinks} />
      </TabsContent>
      <TabsContent value="delivery">
        <DeliveryMethodsForm methods={settings.deliveryMethods} />
      </TabsContent>
      <TabsContent value="discounts">
        <PartsDiscountCard tiers={settings.partsDiscounts} />
      </TabsContent>
      <TabsContent value="launches">
        <LaunchesCard kartPartsLive={settings.kartPartsLive} showNews={settings.showNews} showGallery={settings.showGallery} siteNotice={settings.siteNotice} showSiteNotice={settings.showSiteNotice} checkoutEnabled={settings.checkoutEnabled} helmetTemplatesLive={settings.helmetTemplatesLive} />
      </TabsContent>
      <TabsContent value="admins">
        <AdminUsersCard admins={admins} currentEmail={currentEmail} canCreateAccounts={canCreateAccounts} supplierShops={supplierShops} />
      </TabsContent>
    </Tabs>
  )
}
