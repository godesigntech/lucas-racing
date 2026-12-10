"use client"

import { useEffect, useState } from "react"
import { CreditCard, Loader2, Lock } from "lucide-react"
import { toast } from "react-toastify"

import { Button } from "@/components/ui/button"
import { payForOrder } from "@/lib/actions/payments"
import { formatMoney } from "@/lib/format"
import { sellerGoods, sellerNames, type DueShare, type PaymentAccount, type PaymentChoice } from "@/lib/payments/split"

const choiceLabels: Record<PaymentChoice["kind"], string> = { deposit: "Pay deposit", balance: "Pay balance", full: "Pay" }

interface OrderPaymentsProps {
  orderNumber: string
  shares: DueShare[]
  /** The sides that can be paid online now; the rest get a payment link. */
  accounts: PaymentAccount[]
}

/** Pay buttons on the customer's order. An order from both sellers is paid in two payments. */
export function OrderPayments({ orderNumber, shares, accounts }: OrderPaymentsProps) {
  const [busy, setBusy] = useState<string | null>(null)
  // The browser's Back button can bring this page back exactly as it was left, mid-click.
  useEffect(() => {
    const reset = () => setBusy(null)
    window.addEventListener("pageshow", reset)
    return () => window.removeEventListener("pageshow", reset)
  }, [])
  const due = shares.filter((share) => share.choices.length > 0)
  if (due.length === 0) return null

  async function pay(account: PaymentAccount, kind: PaymentChoice["kind"]) {
    setBusy(`${account}-${kind}`)
    try {
      const result = await payForOrder({ orderNumber, account, kind })
      if (result.ok && result.data) {
        window.location.assign(result.data.url)
        return
      }
      toast.error(result.message)
    } catch {
      toast.error("The payment page didn't open. Check your connection and try again.")
    }
    setBusy(null)
  }

  return (
    <section aria-labelledby="payment-heading" className="rounded-3xl bg-carbon p-5 text-paper sm:p-6">
      <div className="flex items-center gap-3">
        <CreditCard className="size-5 shrink-0 text-brand" aria-hidden />
        <h2 id="payment-heading" className="font-display text-2xl font-bold uppercase">
          Pay for your order
        </h2>
      </div>
      {shares.length > 1 && (
        <p className="mt-2 text-sm text-paper/70">Your order is from two sellers, so it&apos;s paid in two payments.</p>
      )}
      <ul className="mt-4 space-y-3">
        {due.map((share) => (
          <li key={share.account} className="flex flex-col gap-4 rounded-2xl bg-white/10 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-sm">
              <p className="font-semibold">
                {sellerNames[share.account]} · {sellerGoods[share.account]}
              </p>
              <p className="mt-0.5 text-paper/60">
                Total {formatMoney(share.total)}
                {share.paid > 0 && ` · ${formatMoney(share.paid)} paid`}
              </p>
            </div>
            {accounts.includes(share.account) ? (
              <div className="flex flex-col gap-2 sm:items-end">
                {share.choices.map((choice, index) => (
                  <Button
                    key={choice.kind}
                    size={index === 0 ? "lg" : "sm"}
                    variant={index === 0 ? "default" : "ghost"}
                    className={index === 0 ? "w-full sm:w-auto" : "text-paper hover:bg-white/10 hover:text-paper"}
                    disabled={busy !== null}
                    onClick={() => pay(share.account, choice.kind)}
                  >
                    {busy === `${share.account}-${choice.kind}` && <Loader2 className="animate-spin" aria-hidden />}
                    {index > 0 ? "Or pay in full" : choiceLabels[choice.kind]} {formatMoney(choice.amount)}
                  </Button>
                ))}
              </div>
            ) : (
              <p className="text-sm text-paper/70">We&apos;ll send you a payment link.</p>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-4 flex items-start gap-2 text-xs text-paper/55">
        <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        You pay on Stripe&apos;s secure page. We never see your card details.
      </p>
    </section>
  )
}
