"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowRight, Lock, ShoppingBag } from "lucide-react"

import { EmptyState } from "@/components/shared/empty-state"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Deposit } from "@/components/checkout/order-summary-card"
import type { AvailableLine } from "@/lib/basket/resolve-basket"
import { partsDiscount } from "@/lib/basket/parts-discount"
import { basketQuoteMessage } from "@/lib/basket/quote-message"
import { useResolvedBasket } from "@/lib/basket/use-resolved-basket"
import { chromeBaseCoatPrice, chromeHelmetCount, helmetsDeposit } from "@/lib/configurator/pricing-rules"
import { formatMoney } from "@/lib/format"
import type { PriceBook } from "@/types/catalog"
import type { CatalogProduct } from "@/types/product"
import type { PartsDiscountTier } from "@/types/settings"

import { BasketLine } from "./basket-line"
import { ProductionStart } from "./production-start"

interface BasketViewProps {
  products: CatalogProduct[]
  priceBook: PriceBook
  /** Off: a quote request instead of checkout (Admin > Settings > Launches). */
  checkoutEnabled?: boolean
  /** Online payment is set up, so orders are paid when placed. */
  payOnline?: boolean
  /** Weeks a helmet can start in (Mondays, soonest first), from the production calendar. */
  startWeeks?: string[]
  /** Kart parts quantity discount steps (Admin > Settings). */
  partsDiscounts?: PartsDiscountTier[]
}

export function BasketView({ products, priceBook, checkoutEnabled = true, payOnline = false, startWeeks = [], partsDiscounts = [] }: BasketViewProps) {
  const router = useRouter()
  const [startWeek, setStartWeek] = useState(startWeeks[0] ?? "")
  const { items, lines, subtotal, loaded } = useResolvedBasket(products, priceBook)
  const available = lines.filter((line): line is AvailableLine => line.available)
  const orderable = available.length > 0
  const hasHelmets = lines.some((line) => line.available && line.kind === "helmet")
  const discount = partsDiscount(available, partsDiscounts)
  const total = Math.round((subtotal - discount.amount) * 100) / 100

  if (!loaded) return <Skeleton className="h-80 rounded-3xl" aria-label="Loading your basket" />

  if (items.length === 0) {
    return (
      <EmptyState
        icon={ShoppingBag}
        title="Your basket is empty"
        description="Shop MS Kart karts and parts, or design a custom helmet and add it here."
        action={
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button asChild>
              <Link href="/shop">
                Shop MS Kart <ArrowRight />
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/customisation/helmets">Custom helmets</Link>
            </Button>
          </div>
        }
      />
    )
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-10">
      <ul className="space-y-4" aria-label="Basket items">
        {lines.map((line) => (
          <BasketLine key={line.item.id} line={line} priceBook={priceBook} />
        ))}
      </ul>

      <aside className="space-y-5 self-start rounded-3xl bg-carbon p-6 text-paper lg:sticky lg:top-32">
        <h2 className="font-display text-3xl font-bold uppercase">Summary</h2>
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between">
            <dt className="text-paper/60">Subtotal</dt>
            <dd className="font-semibold tabular-nums">{formatMoney(subtotal)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-paper/60">Delivery</dt>
            <dd className="text-paper/60">Chosen at checkout</dd>
          </div>
          {discount.amount > 0 && (
            <div className="flex justify-between">
              <dt className="text-paper/60">Kart parts discount ({discount.parts} parts, {discount.percent}%)</dt>
              <dd className="font-semibold tabular-nums text-brand">−{formatMoney(discount.amount)}</dd>
            </div>
          )}
        </dl>
        {discount.next && (
          <p className="rounded-xl bg-white/5 px-3 py-2 text-xs text-paper/75">
            Add {discount.next.parts - discount.parts} more custom {discount.next.parts - discount.parts === 1 ? "part" : "parts"} to get {discount.next.percent}% off your kart parts.
          </p>
        )}
        <div className="flex items-baseline justify-between border-t border-white/10 pt-4">
          <span className="text-sm text-paper/60">Estimated total</span>
          <span className="font-display text-4xl font-bold">{formatMoney(total)}</span>
        </div>
        {hasHelmets && (
          // Only helmets take a deposit; karts, parts and clothing are paid in full.
          <Deposit
            label="Estimated deposit"
            amount={helmetsDeposit(available, chromeBaseCoatPrice(priceBook))}
            chrome={chromeHelmetCount(available) > 0}
            mixed={available.some((line) => line.kind !== "helmet")}
          />
        )}
        {hasHelmets && (
          // Checkout asks for the week itself; a quote request carries the preferred week.
          <ProductionStart weeks={startWeeks} value={startWeek} onChange={checkoutEnabled ? undefined : setStartWeek} />
        )}
        {orderable && !checkoutEnabled ? (
          // While checkout is off (Admin > Settings > Launches), the basket goes to the team as a quote request.
          <>
            <Button size="lg" className="w-full" onClick={() => router.push(`/contact?message=${encodeURIComponent(basketQuoteMessage(available, window.location.origin, hasHelmets ? startWeek : undefined, discount))}`)}>
              Request a quote <ArrowRight />
            </Button>
            <p className="text-xs text-paper/70">We&apos;re not taking orders online just yet. Send us your basket and we&apos;ll reply with a quote.</p>
          </>
        ) : orderable ? (
          <Button asChild size="lg" className="w-full">
            <Link href="/checkout">
              Go to checkout <ArrowRight />
            </Link>
          </Button>
        ) : (
          <Button size="lg" className="w-full" disabled>
            Go to checkout
          </Button>
        )}
        <p className="flex items-start gap-2 text-xs text-paper/55">
          <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {payOnline
            ? hasHelmets
              ? "Pay a deposit to book your helmet. You approve a digital proof before it's painted."
              : "You pay on Stripe's secure page when you place your order."
            : hasHelmets
            ? "You approve a digital proof before any helmet is painted. Nothing is charged today."
            : "Nothing is charged today. We confirm your order and send a secure payment link."}
        </p>
        <Link href="/shop" className="block text-center text-sm text-paper/70 underline-offset-4 hover:underline">
          Continue shopping
        </Link>
      </aside>
    </div>
  )
}
