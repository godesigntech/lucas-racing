import { DEPOSIT_RATE, roundMoney } from "@/lib/configurator/pricing-rules"

/**
 * Who gets paid for what (client, 9 Dec 2026). Howard's Stripe account takes karts, kart
 * parts (customised ones too), clothing, teamwear and trophies; Stephen's takes helmets,
 * kart stickers and visor stickers. Shared by checkout (what's due now) and the server.
 */
export const paymentAccounts = ["howard", "stephen"] as const
export type PaymentAccount = (typeof paymentAccounts)[number]

/** How each side is named to customers: the seller in the terms and conditions. */
export const sellerNames: Record<PaymentAccount, string> = { howard: "Lucas Racing", stephen: "HydroKarts" }
export const sellerGoods: Record<PaymentAccount, string> = {
  howard: "Karts, parts, clothing and trophies",
  stephen: "Helmets and stickers",
}

/** In an order with both, delivery goes to Howard, whose shops send the goods. Not confirmed by the client. */
const MIXED_DELIVERY_ACCOUNT: PaymentAccount = "howard"

export interface PayableLine {
  kind: "helmet" | "product" | "kart"
  productSlug: string
  lineTotal: number
}

export interface PayableOrder {
  items: PayableLine[]
  total: number
  deliveryPrice: number
  /** Taken off the customised kart parts, so off Howard's side. */
  partsDiscount: number
  /** The whole order's deposit: 10%, plus each chrome base coat in full. */
  depositAmount: number
}

export function accountForLine(line: Pick<PayableLine, "kind" | "productSlug">): PaymentAccount {
  // The visor sticker is sold as a shop product but belongs with the helmets.
  return line.kind !== "product" || line.productSlug.startsWith("visor") ? "stephen" : "howard"
}

export interface OrderShare {
  account: PaymentAccount
  total: number
  /** Helmets: what books the slot. Null when this side is paid in one go. */
  deposit: number | null
}

/** Splits an order between the two accounts. The shares always add up to the order's total. */
export function splitOrder(order: PayableOrder): OrderShare[] {
  const { items, total } = order
  const used = paymentAccounts.filter((account) => items.some((item) => accountForLine(item) === account))
  let howard = used.includes("howard") ? total : 0
  if (used.length === 2) {
    const goods = items.filter((item) => accountForLine(item) === "howard").reduce((sum, item) => sum + item.lineTotal, 0)
    const delivery = MIXED_DELIVERY_ACCOUNT === "howard" ? order.deliveryPrice : 0
    // The rush fee and a voucher only apply to helmets, so they stay in Stephen's remainder.
    howard = Math.min(total, Math.max(0, goods - order.partsDiscount + delivery))
  }
  howard = roundMoney(howard)
  const stephen = roundMoney(total - howard)
  const hasHelmets = items.some((item) => item.kind === "helmet")
  // The order's deposit counts 10% of everything; Howard's side is paid in full instead.
  const deposit = roundMoney(order.depositAmount - howard * DEPOSIT_RATE)

  const shares: OrderShare[] = [
    { account: "howard", total: howard, deposit: null },
    { account: "stephen", total: stephen, deposit: hasHelmets && deposit > 0 && deposit < stephen ? deposit : null },
  ]
  return shares.filter((share) => used.includes(share.account) && share.total > 0)
}

export type PaymentKind = "deposit" | "balance" | "full"

export interface PaymentChoice {
  kind: PaymentKind
  amount: number
}

export interface DueShare extends OrderShare {
  paid: number
  /** Ways to pay what's left, soonest first. Empty once it's all paid. */
  choices: PaymentChoice[]
}

/** What's still to pay on each side, given what's been paid so far. */
export function dueShares(order: PayableOrder, paid: Record<PaymentAccount, number>): DueShare[] {
  return splitOrder(order).map((share) => {
    const done = roundMoney(paid[share.account])
    const left = roundMoney(share.total - done)
    const choices: PaymentChoice[] = []
    if (done === 0 && share.deposit !== null) choices.push({ kind: "deposit", amount: share.deposit })
    if (left > 0) choices.push({ kind: done > 0 ? "balance" : "full", amount: left })
    return { ...share, paid: done, choices }
  })
}
