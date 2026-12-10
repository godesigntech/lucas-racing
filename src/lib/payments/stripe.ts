import "server-only"

import Stripe from "stripe"

import { canCreateAccounts } from "@/lib/supabase/admin"

import { paymentAccounts, type PaymentAccount } from "./split"

// Two Stripe accounts, one for each seller. Paying online switches on by itself for an
// account once its secret key is set; without keys the site works as before.

const secretKeys: Record<PaymentAccount, string | undefined> = {
  howard: process.env.STRIPE_HOWARD_SECRET_KEY,
  stephen: process.env.STRIPE_STEPHEN_SECRET_KEY,
}
const webhookSecrets: Record<PaymentAccount, string | undefined> = {
  howard: process.env.STRIPE_HOWARD_WEBHOOK_SECRET,
  stephen: process.env.STRIPE_STEPHEN_WEBHOOK_SECRET,
}

export function isPaymentAccount(value: string): value is PaymentAccount {
  return (paymentAccounts as readonly string[]).includes(value)
}

/** The accounts that can take payments. Payments are recorded with Supabase's secret key, so that's needed too. */
export function activeAccounts(): PaymentAccount[] {
  return canCreateAccounts ? paymentAccounts.filter((account) => secretKeys[account]) : []
}

export function webhookSecret(account: PaymentAccount): string | undefined {
  return webhookSecrets[account]
}

const clients: Partial<Record<PaymentAccount, Stripe>> = {}

export function stripeFor(account: PaymentAccount): Stripe {
  const key = secretKeys[account]
  if (!key) throw new Error(`Stripe isn't set up for ${account}.`)
  return (clients[account] ??= new Stripe(key, { maxNetworkRetries: 1, timeout: 8_000, ...localTestServer() }))
}

/** A pretend Stripe on this computer, for testing without an account. Never used in production. */
function localTestServer(): { host: string; port: number; protocol: "http" } | undefined {
  const address = process.env.STRIPE_TEST_SERVER
  if (!address || process.env.NODE_ENV === "production") return undefined
  const { hostname, port } = new URL(address)
  return { host: hostname, port: Number(port), protocol: "http" }
}
