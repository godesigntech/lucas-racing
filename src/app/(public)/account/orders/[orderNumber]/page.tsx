import { Suspense } from "react"
import Link from "next/link"
import { ArrowLeft, PartyPopper } from "lucide-react"

import { DeliveryDetails } from "@/components/orders/delivery-details"
import { InfoCard } from "@/components/orders/info-card"
import { OrderItems } from "@/components/orders/order-items"
import { OrderPayments } from "@/components/orders/order-payments"
import { OrderProgress } from "@/components/orders/order-progress"
import { OrderTimeline } from "@/components/orders/order-timeline"
import { OrderTotals } from "@/components/orders/order-totals"
import { FinishedPhotos, ProofApproval } from "@/components/orders/proof-approval"
import { OrderStatusBadge, PaymentStatusBadge } from "@/components/orders/status-badge"
import { Skeleton } from "@/components/ui/skeleton"
import { getMyOrder } from "@/lib/data/account"
import { listOrderProofs, pendingProof } from "@/lib/data/proofs"
import { formatUkDateShort } from "@/lib/dates/uk"
import { formatDateTime } from "@/lib/format"
import { paymentDescription, statusDescription } from "@/lib/orders/status"
import { isPayable, listOrderPayments, orderShares } from "@/lib/payments/order-payments"
import { activeAccounts } from "@/lib/payments/stripe"

export const metadata = { title: "Order details" }

export default function AccountOrderPage({ params, searchParams }: PageProps<"/account/orders/[orderNumber]">) {
  return (
    <>
      <Link
        href="/account/orders"
        className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-carbon"
      >
        <ArrowLeft className="size-4" aria-hidden /> All orders
      </Link>
      <Suspense fallback={<OrderSkeleton />}>
        {Promise.all([params, searchParams]).then(([{ orderNumber }, query]) => (
          <OrderDetail orderNumber={orderNumber} justPlaced={query.placed === "1"} payment={typeof query.payment === "string" ? query.payment : ""} />
        ))}
      </Suspense>
    </>
  )
}

async function OrderDetail({ orderNumber, justPlaced, payment }: { orderNumber: string; justPlaced: boolean; payment: string }) {
  const order = await getMyOrder(decodeURIComponent(orderNumber))
  const hasHelmets = order.items.some((item) => item.kind === "helmet")
  const hasProducts = order.items.some((item) => item.kind !== "helmet")
  const proofs = await listOrderProofs(order.id)
  const awaiting = pendingProof(proofs)
  // Online payment appears once a Stripe account's keys are set.
  const accounts = activeAccounts()
  const shares = accounts.length > 0 && isPayable(order) ? orderShares(order, await listOrderPayments(order.id)) : []
  const payOnline = shares.some((share) => share.choices.length > 0 && accounts.includes(share.account))
  const photos = proofs.filter((proof) => proof.kind === "production_photo")

  return (
    <div className="space-y-6">
      {(payment === "received" || payment === "processing") && (
        <div className="flex gap-4 rounded-3xl bg-brand p-5 text-carbon" role="status">
          <PartyPopper className="mt-0.5 size-6 shrink-0" aria-hidden />
          <div className="min-w-0 break-words">
            <p className="font-display text-2xl font-bold uppercase">
              {payment === "received" ? "Payment received. Thank you!" : "Payment processing"}
            </p>
            <p className="text-sm">
              {payment === "received"
                ? `We'll email a receipt to ${order.customerEmail}.`
                : "Your payment is being confirmed. We'll email you when it's through, so there's no need to pay again."}
            </p>
          </div>
        </div>
      )}

      {justPlaced && !payment && (
        <div className="flex gap-4 rounded-3xl bg-brand p-5 text-carbon" role="status">
          <PartyPopper className="mt-0.5 size-6 shrink-0" aria-hidden />
          <div>
            <p className="font-display text-2xl font-bold uppercase">Order placed. Thank you!</p>
            <p className="text-sm">
              {payOnline
                ? "Pay below and we'll get started."
                : hasHelmets
                ? `We'll email your digital proof to ${order.customerEmail}. Once you approve it, we'll send a payment link and get started.`
                : `We'll confirm your order by email at ${order.customerEmail} and send a secure payment link.`}
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow text-muted-foreground">Placed {formatDateTime(order.createdAt)}</p>
          <h1 className="display mt-2 text-5xl sm:text-6xl">{order.orderNumber}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <OrderStatusBadge status={order.status} />
          <PaymentStatusBadge status={order.paymentStatus} />
        </div>
      </div>

      {payOnline && payment !== "processing" && <OrderPayments orderNumber={order.orderNumber} shares={shares} accounts={accounts} />}

      {awaiting && <ProofApproval proof={awaiting} payOnline={accounts.length > 0} />}

      <InfoCard title="Progress">
        <OrderProgress status={order.status} />
        <p className="mt-4 text-sm text-muted-foreground">
          {statusDescription(order.status, hasHelmets)}{" "}
          {order.status !== "cancelled" && paymentDescription(order.paymentStatus, hasHelmets, payOnline)}
        </p>
        {order.productionStartDate && (
          <dl className="mt-4 grid gap-2 border-t border-carbon/10 pt-4 text-sm sm:grid-cols-2">
            <div className="flex justify-between gap-3 sm:block">
              <dt className="text-muted-foreground">Production starts</dt>
              <dd className="font-medium">{formatUkDateShort(order.productionStartDate)}</dd>
            </div>
            {order.estimatedCompletionDate && (
              <div className="flex justify-between gap-3 sm:block">
                <dt className="text-muted-foreground">Estimated completion</dt>
                <dd className="font-medium">{formatUkDateShort(order.estimatedCompletionDate)}</dd>
              </div>
            )}
          </dl>
        )}
      </InfoCard>

      <FinishedPhotos photos={photos} />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <InfoCard title={hasHelmets && !hasProducts ? "Helmets" : "Items"}>
          <OrderItems items={order.items} />
          <div className="mt-6 border-t border-carbon/10 pt-5">
            <OrderTotals order={payOnline ? { ...order, depositAmount: 0 } : order} />
          </div>
        </InfoCard>

        <div className="space-y-6">
          <InfoCard title="Delivery">
            <DeliveryDetails order={order} />
          </InfoCard>
          {order.customerNotes && (
            <InfoCard title="Your notes">
              <p className="whitespace-pre-line text-sm text-carbon/80">{order.customerNotes}</p>
            </InfoCard>
          )}
          <InfoCard title="History">
            <OrderTimeline events={order.events} />
          </InfoCard>
        </div>
      </div>
    </div>
  )
}

function OrderSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading order">
      <Skeleton className="h-16 w-72" />
      <Skeleton className="h-28 rounded-3xl" />
      <Skeleton className="h-96 rounded-3xl" />
    </div>
  )
}
