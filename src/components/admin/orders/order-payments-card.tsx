import { ExternalLink } from "lucide-react"

import { AdminCard } from "@/components/admin/admin-card"
import { formatDateTime, formatMoney } from "@/lib/format"
import type { OrderPayment } from "@/lib/payments/order-payments"
import type { DueShare, PaymentAccount } from "@/lib/payments/split"

const owners: Record<PaymentAccount, string> = { howard: "Howard's Stripe", stephen: "Stephen's Stripe" }
const kinds: Record<OrderPayment["kind"], string> = { deposit: "Deposit", balance: "Balance", full: "Payment" }

/** What each Stripe account is owed and has been paid for this order. */
export function OrderPaymentsCard({ shares, payments }: { shares: DueShare[]; payments: OrderPayment[] }) {
  const taken = payments.filter((payment) => payment.status === "paid" || payment.status === "refunded")
  return (
    <AdminCard title="Payments" description="Online payments, by who they go to.">
      <ul className="space-y-4 text-sm">
        {shares.map((share) => (
          <li key={share.account}>
            <p className="font-semibold">{owners[share.account]}</p>
            <p className="text-muted-foreground">
              {formatMoney(share.paid)} of {formatMoney(share.total)} paid
              {share.paid === 0 && share.deposit !== null && ` · deposit ${formatMoney(share.deposit)}`}
            </p>
            <ul className="mt-1 space-y-1">
              {taken
                .filter((payment) => payment.account === share.account)
                .map((payment) => (
                  <li key={payment.id} className="flex justify-between gap-3">
                    <span>
                      {kinds[payment.kind]} {formatMoney(payment.amount)}
                      {payment.refundedAmount > 0 && ` (${formatMoney(payment.refundedAmount)} refunded)`}
                      {payment.paidAt && <span className="block text-xs text-muted-foreground">{formatDateTime(payment.paidAt)}</span>}
                    </span>
                    {payment.stripePaymentIntent && (
                      <a
                        href={`https://dashboard.stripe.com/payments/${payment.stripePaymentIntent}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 underline-offset-4 hover:underline"
                      >
                        Stripe <ExternalLink className="size-3.5" aria-hidden />
                      </a>
                    )}
                  </li>
                ))}
            </ul>
          </li>
        ))}
      </ul>
    </AdminCard>
  )
}
