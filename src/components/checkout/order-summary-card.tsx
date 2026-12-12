import Image from "next/image"
import { Package } from "lucide-react"

import { HelmetArt } from "@/components/helmet/helmet-art"
import type { PartsDiscount } from "@/lib/basket/parts-discount"
import type { AvailableLine } from "@/lib/basket/resolve-basket"
import { chromeHelmetCount, helmetsDeposit } from "@/lib/configurator/pricing-rules"
import { formatMoney } from "@/lib/format"
import { isExternalImage } from "@/lib/shop/images"

interface OrderSummaryCardProps {
  lines: AvailableLine[]
  subtotal: number
  deliveryLabel?: string
  deliveryPrice: number
  /** Charged when the customer picks a faster turnaround than standard. */
  rushFee?: number
  rushLabel?: string
  /** The chrome base coat's price, paid in full with the deposit for each chrome helmet. */
  chromePrice?: number
  /** A competition voucher: what it takes off, and its code. */
  discount?: { amount: number; code: string; percentOff: number } | null
  /** The kart parts quantity discount, worked out like the order will be. */
  partsDiscount?: PartsDiscount
  /** Paying online: what's charged today, shown instead of the deposit. */
  payNow?: number
  /** Shown above the order button: the voucher field. */
  extra?: React.ReactNode
  children?: React.ReactNode
}

function LineThumb({ line }: { line: AvailableLine }) {
  if (line.kind === "helmet") return <HelmetArt look={line.look} />
  // eslint-disable-next-line @next/next/no-img-element -- signed, short-lived link to a private picture
  if (line.kind === "kart") return line.imageUrl ? <img src={line.imageUrl} alt="" className="size-full object-contain" /> : <Package className="size-6 text-carbon/50" aria-hidden />
  const image = line.product.images[0]
  return image ? (
    <span className="relative block size-full">
      <Image src={image} alt="" fill sizes="64px" unoptimized={isExternalImage(image)} className="object-contain" />
    </span>
  ) : (
    <Package className="size-6 text-carbon/50" aria-hidden />
  )
}

function lineDetail(line: AvailableLine): string {
  const parts =
    line.kind === "helmet"
      ? [line.summary.find((row) => row.key === "model")?.value, `Size ${line.item.config.size}`]
      : line.kind === "kart"
        ? line.summary.filter((row) => row.label === "Parts" || row.label === "Finish").map((row) => row.value)
        : [line.variantLabel, ...line.finishSummary.map((row) => row.value)]
  if (line.quantity > 1) parts.push(`×${line.quantity}`)
  return parts.filter(Boolean).join(" · ")
}

/** The deposit due to book the helmets: 10%, plus each chrome base coat in full. Anything else is paid in full. */
export function Deposit({ amount, chrome, mixed = false, label = "Deposit to start" }: { amount: number; chrome: boolean; mixed?: boolean; label?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 rounded-2xl bg-white/10 px-4 py-3">
      <span className="text-sm">
        {label}
        <span className="block text-xs text-paper/55">{mixed ? "10% of the helmets" : "10%"} to book your slot{chrome ? ", plus the chrome base coat in full" : ""}{mixed ? ". Everything else is paid in full" : ""}</span>
      </span>
      <span className="font-display text-2xl font-bold tabular-nums">{formatMoney(amount)}</span>
    </div>
  )
}

export function OrderSummaryCard({
  lines,
  subtotal,
  deliveryLabel,
  deliveryPrice,
  rushFee = 0,
  rushLabel,
  chromePrice = 0,
  discount = null,
  partsDiscount,
  payNow,
  extra,
  children,
}: OrderSummaryCardProps) {
  const total = Math.round((subtotal + deliveryPrice + rushFee - (discount?.amount ?? 0) - (partsDiscount?.amount ?? 0)) * 100) / 100
  return (
    <aside className="space-y-5 rounded-3xl bg-carbon p-6 text-paper" aria-label="Order summary">
      <h2 className="font-display text-3xl font-bold uppercase">Your order</h2>
      <ul className="space-y-4">
        {lines.map((line) => (
          <li key={line.item.id} className="flex items-center gap-3">
            <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-xl bg-paper/95 p-1.5">
              <LineThumb line={line} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{line.kind === "helmet" ? line.product.name : line.kind === "kart" ? line.name : line.product.title}</span>
              <span className="block truncate text-xs text-paper/55">{lineDetail(line)}</span>
            </span>
            <span className="text-sm font-semibold tabular-nums">{formatMoney(line.lineTotal)}</span>
          </li>
        ))}
      </ul>
      <dl className="space-y-2 border-t border-white/10 pt-4 text-sm">
        <div className="flex justify-between">
          <dt className="text-paper/60">Subtotal</dt>
          <dd className="tabular-nums">{formatMoney(subtotal)}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-paper/60">Delivery{deliveryLabel && ` · ${deliveryLabel}`}</dt>
          <dd className="tabular-nums">{deliveryPrice ? formatMoney(deliveryPrice) : "Free"}</dd>
        </div>
        {rushFee > 0 && (
          <div className="flex justify-between gap-3">
            <dt className="text-paper/60">{rushLabel ?? "Faster turnaround"}</dt>
            <dd className="tabular-nums">{formatMoney(rushFee)}</dd>
          </div>
        )}
        {partsDiscount && partsDiscount.amount > 0 && (
          <div className="flex justify-between gap-3">
            <dt className="text-paper/60">
              Kart parts discount · {partsDiscount.parts} parts, {partsDiscount.percent}% off
            </dt>
            <dd className="tabular-nums">−{formatMoney(partsDiscount.amount)}</dd>
          </div>
        )}
        {discount && discount.amount > 0 && (
          <div className="flex justify-between gap-3">
            <dt className="text-paper/60">
              Voucher {discount.code} · {discount.percentOff}% off your helmet finish
            </dt>
            <dd className="tabular-nums">−{formatMoney(discount.amount)}</dd>
          </div>
        )}
      </dl>
      <div className="flex items-baseline justify-between border-t border-white/10 pt-4">
        <span className="text-sm text-paper/60">Total</span>
        <span className="font-display text-4xl font-bold">{formatMoney(total)}</span>
      </div>
      {payNow === undefined ? (
        lines.some((line) => line.kind === "helmet") && (
          <Deposit
            amount={helmetsDeposit(lines, chromePrice)}
            chrome={chromeHelmetCount(lines) > 0}
            mixed={lines.some((line) => line.kind !== "helmet")}
          />
        )
      ) : (
        <div className="flex items-baseline justify-between gap-3 rounded-2xl bg-white/10 px-4 py-3">
          <span className="text-sm">
            To pay now
            {payNow < total && <span className="block text-xs text-paper/55">The rest is paid later</span>}
          </span>
          <span className="font-display text-2xl font-bold tabular-nums">{formatMoney(payNow)}</span>
        </div>
      )}
      {extra}
      {children}
    </aside>
  )
}
