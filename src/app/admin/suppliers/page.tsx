import { Suspense } from "react"
import Link from "next/link"
import { ChevronLeft, ChevronRight } from "lucide-react"

import { AdminCard } from "@/components/admin/admin-card"
import { AdminPageHeader } from "@/components/admin/admin-page-header"
import { SupplierShopForm } from "@/components/admin/suppliers/supplier-shop-form"
import { Skeleton } from "@/components/ui/skeleton"
import { MIGRATION_NOTICE } from "@/lib/data/schema-state"
import { getSupplierOverview, monthRange } from "@/lib/data/suppliers"
import { formatMoney } from "@/lib/format"

export const metadata = { title: "Supplier shops" }

export default function AdminSuppliersPage({ searchParams }: PageProps<"/admin/suppliers">) {
  return (
    <Suspense fallback={<Skeleton className="h-[30rem] rounded-2xl" />}>
      {searchParams.then((params) => (
        <Suppliers month={typeof params.month === "string" ? params.month : undefined} />
      ))}
    </Suspense>
  )
}

/** "2026-12" → "December 2026". */
function monthLabel(month: string): string {
  const [year, monthNumber] = month.split("-").map(Number)
  return new Date(Date.UTC(year, monthNumber - 1, 1)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })
}

function shiftMonth(month: string, by: number): string {
  const [year, monthNumber] = month.split("-").map(Number)
  const date = new Date(Date.UTC(year, monthNumber - 1 + by, 1))
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`
}

async function Suppliers({ month }: { month: string | undefined }) {
  const { user, range, shops, sales, ready } = await getSupplierOverview(month)
  const admin = user.role === "admin"
  const thisMonth = monthRange(undefined).month

  if (!ready) {
    return (
      <>
        <AdminPageHeader title="Supplier shops" />
        <AdminCard title="Not set up yet">
          <p className="text-sm text-muted-foreground">{MIGRATION_NOTICE}</p>
        </AdminCard>
      </>
    )
  }

  return (
    <>
      <AdminPageHeader
        title={admin ? "Supplier shops" : "Your sales"}
        description={
          admin
            ? "Shops run by outside suppliers under the Lucas Racing name. Customers pay Lucas Racing; each month, pay the supplier their share of the paid sales."
            : "Your shop's sales on lucasracing.co.uk. Lucas Racing takes the payments and pays you your share of the paid sales."
        }
      />

      <div className="space-y-6">
        <AdminCard
          title={`Sales in ${monthLabel(range.month)}`}
          description="Items in orders placed that month, not counting cancelled orders. You're paid on orders marked paid."
          action={
            <div className="flex items-center gap-1">
              <Link href={`/admin/suppliers?month=${shiftMonth(range.month, -1)}`} aria-label="Previous month" className="grid size-8 place-items-center rounded-lg border border-carbon/15 hover:border-carbon/40">
                <ChevronLeft className="size-4" aria-hidden />
              </Link>
              {range.month !== thisMonth && (
                <Link href={`/admin/suppliers?month=${shiftMonth(range.month, 1)}`} aria-label="Next month" className="grid size-8 place-items-center rounded-lg border border-carbon/15 hover:border-carbon/40">
                  <ChevronRight className="size-4" aria-hidden />
                </Link>
              )}
            </div>
          }
          flush
        >
          {sales.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[40rem] text-sm">
                <thead className="border-b border-carbon/10 text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-5 py-3 font-medium">Shop</th>
                    <th className="px-3 py-3 text-right font-medium">Orders</th>
                    <th className="px-3 py-3 text-right font-medium">Items</th>
                    <th className="px-3 py-3 text-right font-medium">Sales</th>
                    <th className="px-3 py-3 text-right font-medium">Paid</th>
                    <th className="px-3 py-3 text-right font-medium">Lucas Racing keeps</th>
                    <th className="px-5 py-3 text-right font-medium">{admin ? "Pay the supplier" : "You're paid"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-carbon/10">
                  {sales.map((row) => (
                    <tr key={row.storeId}>
                      <td className="px-5 py-3">
                        <span className="font-semibold">{row.storeName}</span>
                        {row.supplierName && <span className="block text-xs text-muted-foreground">{row.supplierName}</span>}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">{row.orders}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{row.items}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{formatMoney(row.sales)}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{formatMoney(row.paidSales)}</td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {formatMoney(row.commission)} <span className="text-xs text-muted-foreground">({row.commissionPercent}%)</span>
                      </td>
                      <td className="px-5 py-3 text-right font-semibold tabular-nums">{formatMoney(row.owed)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="px-5 py-8 text-sm text-muted-foreground">No supplier shops yet.</p>
          )}
          <p className="border-t border-carbon/10 px-5 py-3 text-xs text-muted-foreground">
            Online payments aren&apos;t switched on yet, so orders are marked paid by hand in Orders until they are.
          </p>
        </AdminCard>

        {admin && shops.length > 0 && (
          <AdminCard
            title="Shop settings"
            description="Who supplies each shop, where its new-order emails go (Lucas Racing still gets every order), and the share of sales Lucas Racing keeps. Give a supplier a Shop staff login in Settings › Team access."
          >
            <ul className="divide-y divide-carbon/10">
              {shops.map((shop) => (
                <li key={shop.id} className="space-y-3 py-4 first:pt-0 last:pb-0">
                  <p className="font-display text-lg font-bold uppercase leading-none">{shop.name}</p>
                  <SupplierShopForm shop={shop} />
                </li>
              ))}
            </ul>
          </AdminCard>
        )}
      </div>
    </>
  )
}
