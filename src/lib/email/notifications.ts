import "server-only"

import { getSiteSettings } from "@/lib/data/settings"
import { canCreateAccounts, createAdminClient } from "@/lib/supabase/admin"
import { createPublicClient } from "@/lib/supabase/server"
import { formatMoney } from "@/lib/format"
import type { RecordedPayment } from "@/lib/payments/order-payments"
import { sellerNames } from "@/lib/payments/split"
import { activeAccounts } from "@/lib/payments/stripe"

import { emailLayout, escapeHtml, sendEmail, siteUrl } from "./send"

// Every email the site sends. Each is called from `after()` so it never slows
// down the customer, and sendEmail() quietly skips while email isn't set up.

/** The workshop inbox: the contact email in admin Settings, or WORKSHOP_EMAIL. */
async function workshopInbox(): Promise<string | null> {
  try {
    const settings = await getSiteSettings()
    return settings.contactEmail || process.env.WORKSHOP_EMAIL || null
  } catch {
    return process.env.WORKSHOP_EMAIL || null
  }
}

/** The first name for a greeting; "there" if no name was given, so a greeting never has a gap. */
function firstNameOf(fullName: string | null | undefined): string {
  return fullName?.trim().split(/\s+/)[0] || "there"
}

function paragraphs(text: string): string {
  return text
    .split(/\n{2,}/)
    .map((block) => `<p style="margin:0 0 12px">${escapeHtml(block).replace(/\n/g, "<br>")}</p>`)
    .join("")
}

function detailRows(rows: [string, string][]): string {
  const cells = rows
    .filter(([, value]) => value)
    .map(
      ([label, value]) =>
        `<tr><td style="padding:4px 12px 4px 0;color:#5c635d;vertical-align:top;white-space:nowrap">${escapeHtml(label)}</td><td style="padding:4px 0">${escapeHtml(value)}</td></tr>`,
    )
    .join("")
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="font-size:14px;margin:8px 0 16px">${cells}</table>`
}

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------

export interface PlacedOrder {
  id: string
  orderNumber: string
  customerName: string
  customerEmail: string
  deliveryLabel: string
  total: number
  items: { name: string; quantity: number; lineTotal: number; storeId?: string | null; summary: { label: string; value: string }[] }[]
  /** Helmet orders get a proof to approve; product-only orders don't. */
  hasHelmets: boolean
}

export async function notifyOrderPlaced(order: PlacedOrder): Promise<void> {
  const itemsHtml = order.items
    .map(
      (item) =>
        `<p style="margin:16px 0 4px;font-weight:700">${escapeHtml(item.name)} × ${item.quantity} · ${escapeHtml(formatMoney(item.lineTotal))}</p>` +
        detailRows(item.summary.map((line) => [line.label, line.value])),
    )
    .join("")
  const itemsText = order.items
    .map((item) => `${item.name} x${item.quantity} (${formatMoney(item.lineTotal)})\n${item.summary.map((line) => `  ${line.label}: ${line.value}`).join("\n")}`)
    .join("\n\n")
  const firstName = firstNameOf(order.customerName)
  const payOnline = activeAccounts().length > 0

  await sendEmail({
    to: order.customerEmail,
    subject: `Order ${order.orderNumber} received – Lucas Racing`,
    html: emailLayout({
      heading: `Thanks ${firstName}, we've got your order`,
      body:
        paragraphs(
          payOnline
            ? `We've got your order ${order.orderNumber}. If you haven't paid yet, open your order to pay.${order.hasHelmets ? " We'll email you a digital proof of your helmet to approve before anything is painted." : ""}`
            : order.hasHelmets
            ? `Your order ${order.orderNumber} is with the workshop. We'll email you a digital proof of your helmet to approve, along with how to pay. Nothing is painted until you've signed it off.`
            : `Your order ${order.orderNumber} is with the team. We'll confirm it and send you a secure payment link.`,
        ) +
        itemsHtml +
        detailRows([
          ["Delivery", order.deliveryLabel],
          ["Total", formatMoney(order.total)],
        ]),
      action: { label: "View your order", href: siteUrl(`/account/orders/${order.orderNumber}`) },
    }),
    text: `Thanks ${firstName}, we've got your order ${order.orderNumber}.\n\n${itemsText}\n\nDelivery: ${order.deliveryLabel}\nTotal: ${formatMoney(order.total)}\n\n${payOnline ? "If you haven't paid yet, open your order to pay." : order.hasHelmets ? "We'll email you a proof to approve before anything is painted." : "We'll confirm your order and send a secure payment link."}\n${siteUrl(`/account/orders/${order.orderNumber}`)}`,
  })

  const inbox = await workshopInbox()
  if (!inbox) return
  await sendEmail({
    to: inbox,
    replyTo: order.customerEmail,
    subject: `New order ${order.orderNumber} from ${order.customerName || order.customerEmail} – ${formatMoney(order.total)}`,
    html: emailLayout({
      heading: `New order ${order.orderNumber}`,
      body: detailRows([
        ["Customer", order.customerName],
        ["Email", order.customerEmail],
        ["Delivery", order.deliveryLabel],
        ["Total", formatMoney(order.total)],
      ]) + itemsHtml,
      action: { label: "Open in admin", href: siteUrl(`/admin/orders/${order.id}`) },
    }),
    text: `New order ${order.orderNumber} from ${order.customerName} (${order.customerEmail}), ${formatMoney(order.total)}.\n\n${itemsText}\n\n${siteUrl(`/admin/orders/${order.id}`)}`,
  })

  await notifySupplierShops(order)
}

/**
 * Supplier shops with their own order email (e.g. trophies@lucasracing.co.uk) get an alert
 * with just their items, so they can prepare them. Lucas Racing still gets the whole order.
 */
async function notifySupplierShops(order: PlacedOrder): Promise<void> {
  const storeIds = [...new Set(order.items.map((item) => item.storeId).filter((id): id is string => Boolean(id)))]
  if (!storeIds.length) return
  // Supplier details are private (admins and that shop's staff), so they're read with the secret key.
  if (!canCreateAccounts) return
  const [{ data: suppliers }, { data: names }] = await Promise.all([
    createAdminClient().from("supplier_shops").select("store_id, order_email").in("store_id", storeIds).neq("order_email", ""),
    createPublicClient().from("stores").select("id, name").in("id", storeIds),
  ])
  const stores = (suppliers ?? []).map((row) => ({ id: row.store_id, order_email: row.order_email, name: names?.find((store) => store.id === row.store_id)?.name ?? row.store_id }))
  for (const store of stores) {
    const items = order.items.filter((item) => item.storeId === store.id)
    const total = items.reduce((sum, item) => sum + item.lineTotal, 0)
    const itemsHtml = items
      .map(
        (item) =>
          `<p style="margin:16px 0 4px;font-weight:700">${escapeHtml(item.name)} × ${item.quantity} · ${escapeHtml(formatMoney(item.lineTotal))}</p>` +
          detailRows(item.summary.map((line) => [line.label, line.value])),
      )
      .join("")
    const itemsText = items.map((item) => `${item.name} x${item.quantity} (${formatMoney(item.lineTotal)})`).join("\n")
    await sendEmail({
      to: store.order_email,
      replyTo: order.customerEmail,
      subject: `New ${store.name} order ${order.orderNumber} – ${formatMoney(total)}`,
      html: emailLayout({
        heading: `New ${store.name} order ${order.orderNumber}`,
        body:
          paragraphs("A customer has ordered from your shop on lucasracing.co.uk. Lucas Racing takes the payment; you prepare and send the items.") +
          detailRows([
            ["Customer", order.customerName],
            ["Email", order.customerEmail],
            ["Delivery", order.deliveryLabel],
            ["Your items", formatMoney(total)],
          ]) +
          itemsHtml,
        action: { label: "Open the order", href: siteUrl(`/admin/orders/${order.id}`) },
      }),
      text: `New ${store.name} order ${order.orderNumber} from ${order.customerName} (${order.customerEmail}).\n\n${itemsText}\n\nYour items: ${formatMoney(total)}\n${siteUrl(`/admin/orders/${order.id}`)}`,
    })
  }
}

// ---------------------------------------------------------------------------
// Design assistant quotes and contact enquiries
// ---------------------------------------------------------------------------

/** Admin quote list filtered to one reference. */
function quoteLink(reference: string): string {
  return siteUrl(`/admin/quotes?q=${encodeURIComponent(reference)}`)
}

export async function notifyNewQuote(quote: {
  reference: string
  name: string
  email: string
  phone: string
  helmet: string
  notes: string
  summary: string
}): Promise<void> {
  const inbox = await workshopInbox()
  if (!inbox) return
  await sendEmail({
    to: inbox,
    replyTo: quote.email,
    subject: `Quote request ${quote.reference} from ${quote.name}`,
    html: emailLayout({
      heading: `Quote request ${quote.reference}`,
      body:
        detailRows([
          ["Name", quote.name],
          ["Email", quote.email],
          ["Phone", quote.phone],
          ["Helmet", quote.helmet],
        ]) +
        (quote.summary ? paragraphs(`Concept: ${quote.summary}`) : "") +
        (quote.notes ? paragraphs(`Notes: ${quote.notes}`) : ""),
      action: { label: "See the photo and concept", href: quoteLink(quote.reference) },
    }),
    text: `Quote request ${quote.reference} from ${quote.name} (${quote.email}).\n${quote.summary}\n${quote.notes}\n${quoteLink(quote.reference)}`,
  })
}

export async function notifyNewEnquiry(enquiry: {
  name: string
  email: string
  phone: string
  topic: string
  design: string
  message: string
}): Promise<void> {
  const inbox = await workshopInbox()
  if (!inbox) return
  await sendEmail({
    to: inbox,
    replyTo: enquiry.email,
    subject: `Website enquiry: ${enquiry.topic} – ${enquiry.name}`,
    html: emailLayout({
      heading: "New website enquiry",
      body:
        detailRows([
          ["Name", enquiry.name],
          ["Email", enquiry.email],
          ["Phone", enquiry.phone],
          ["About", enquiry.topic],
          ["Design", enquiry.design],
        ]) + paragraphs(enquiry.message),
      action: { label: "Open enquiries", href: siteUrl("/admin/enquiries") },
    }),
    text: `Enquiry from ${enquiry.name} (${enquiry.email}${enquiry.phone ? `, ${enquiry.phone}` : ""})\nAbout: ${enquiry.topic}\n\n${enquiry.message}`,
  })
}

// ---------------------------------------------------------------------------
// Live chat: only the first unread message in a run is emailed, so a burst of
// messages sends one email.
// ---------------------------------------------------------------------------

export async function notifyCustomerMessage(message: { conversationId: string; customerName: string; body: string; team?: string }): Promise<void> {
  const inbox = await workshopInbox()
  if (!inbox) return
  await sendEmail({
    to: inbox,
    subject: `${message.team ? `[${message.team}] ` : ""}New chat message from ${message.customerName || "a customer"}`,
    html: emailLayout({
      heading: `${message.customerName || "A customer"} sent a message`,
      body: paragraphs(message.body || "Sent a photo."),
      action: { label: "Reply in the admin panel", href: siteUrl(`/admin/messages/${message.conversationId}`) },
    }),
    text: `${message.customerName || "A customer"}: ${message.body || "Sent a photo."}\n\nReply: ${siteUrl(`/admin/messages/${message.conversationId}`)}`,
  })
}

export async function notifyWorkshopReply(reply: { customerEmail: string; customerName: string; body: string }): Promise<void> {
  if (!reply.customerEmail) return
  const firstName = firstNameOf(reply.customerName)
  await sendEmail({
    to: reply.customerEmail,
    subject: "New message from the Lucas Racing workshop",
    html: emailLayout({
      heading: `Hi ${firstName}, the workshop replied`,
      body: paragraphs(reply.body || "We sent you a photo."),
      action: { label: "Open the chat", href: siteUrl("/account") },
    }),
    text: `Hi ${firstName}, the workshop replied:\n\n${reply.body || "We sent you a photo."}\n\nOpen the chat on ${siteUrl()} (bottom left, once you're logged in).`,
  })
}

// ---------------------------------------------------------------------------
// Proofs and production
// ---------------------------------------------------------------------------

/** The workshop has sent a proof; the helmet waits until the customer answers. */
export async function notifyProofReady(proof: {
  orderNumber: string
  customerName: string
  customerEmail: string
  version: number
}): Promise<void> {
  const firstName = firstNameOf(proof.customerName)
  const href = siteUrl(`/account/orders/${proof.orderNumber}`)
  const line =
    proof.version === 1
      ? `Your proof for order ${proof.orderNumber} is ready to look at.`
      : `We've sent an updated proof (number ${proof.version}) for order ${proof.orderNumber}.`

  await sendEmail({
    to: proof.customerEmail,
    subject: `Your helmet proof is ready – ${proof.orderNumber}`,
    html: emailLayout({
      heading: `${firstName}, your proof is ready`,
      body: paragraphs(
        `${line}\n\nHave a proper look, and either approve it or tell us what to change. Nothing is masked, painted or dipped until you've approved it, and there's no charge for changes at this stage.`,
      ),
      action: { label: "View and approve your proof", href },
    }),
    text: `${firstName}, ${line}\n\nApprove it, or tell us what to change. Nothing is painted until you approve.\n\n${href}`,
  })
}

/** The customer has answered a proof. Goes to the workshop, not the customer. */
export async function notifyProofAnswered(answer: {
  orderNumber: string
  customerName: string
  approved: boolean
  note: string
  version: number
}): Promise<void> {
  const inbox = await workshopInbox()
  if (!inbox) return
  const verdict = answer.approved ? "approved" : "asked for changes to"

  await sendEmail({
    to: inbox,
    subject: `${answer.customerName} ${verdict} proof ${answer.version} – ${answer.orderNumber}`,
    html: emailLayout({
      heading: answer.approved ? `Proof approved – ${answer.orderNumber}` : `Changes requested – ${answer.orderNumber}`,
      body:
        detailRows([
          ["Customer", answer.customerName],
          ["Order", answer.orderNumber],
          ["Proof", `Number ${answer.version}`],
        ]) + (answer.note ? paragraphs(answer.note) : ""),
      action: { label: "Open in admin", href: siteUrl(`/admin/orders?q=${encodeURIComponent(answer.orderNumber)}`) },
    }),
    text: `${answer.customerName} ${verdict} proof ${answer.version} on ${answer.orderNumber}.${answer.note ? `\n\n${answer.note}` : ""}`,
  })
}

/** Keeps the customer posted as their helmet moves through the workshop. */
export async function notifyOrderStatus(update: {
  orderNumber: string
  customerName: string
  customerEmail: string
  label: string
  description: string
  note: string
  estimatedCompletionDate: string | null
}): Promise<void> {
  const firstName = firstNameOf(update.customerName)
  const href = siteUrl(`/account/orders/${update.orderNumber}`)

  await sendEmail({
    to: update.customerEmail,
    subject: `${update.orderNumber}: ${update.label} – Lucas Racing`,
    html: emailLayout({
      heading: `${firstName}, your order is ${update.label.toLowerCase()}`,
      body:
        paragraphs(update.description) +
        (update.note ? paragraphs(update.note) : "") +
        detailRows([
          ["Order", update.orderNumber],
          ["Status", update.label],
          ["Estimated completion", update.estimatedCompletionDate ?? ""],
        ]),
      action: { label: "Track your order", href },
    }),
    text: `${firstName}, order ${update.orderNumber} is now: ${update.label}.\n\n${update.description}${update.note ? `\n\n${update.note}` : ""}\n\n${href}`,
  })
}

/** The workshop's price for a bespoke build, with the deposit due to start it. */
export async function notifyQuotePrice(quote: {
  reference: string
  customerName: string
  customerEmail: string
  designName: string
  price: number
  deposit: number
  chrome: boolean
  note: string
}): Promise<void> {
  const firstName = firstNameOf(quote.customerName)
  const href = siteUrl("/account/quotes")
  const money = (value: number) => `£${value.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  const depositText = quote.chrome ? `${money(quote.deposit)} (10% plus the chrome base coat)` : `${money(quote.deposit)} (10%)`
  await sendEmail({
    to: quote.customerEmail,
    subject: `Your helmet price (${quote.reference}) – Lucas Racing`,
    html: emailLayout({
      heading: `${firstName}, your helmet is priced`,
      body:
        paragraphs(`Thanks for sending us your ${quote.designName} design. Here's our price.`) +
        detailRows([
          ["Quote", quote.reference],
          ["Price", money(quote.price)],
          ["Deposit to start", depositText],
        ]) +
        (quote.note ? paragraphs(quote.note) : "") +
        paragraphs("Pay the deposit and we'll book your helmet in. We'll send your payment link shortly."),
      action: { label: "See your quote", href },
    }),
    text: `${firstName}, your ${quote.designName} design (${quote.reference}) is priced at ${money(quote.price)}. Deposit to start: ${depositText}.${quote.note ? `\n\n${quote.note}` : ""}\n\n${href}`,
  })
}

/** Confirms a competition entry to the entrant. */
export async function notifyCompetitionEntry(entry: {
  reference: string
  customerName: string
  customerEmail: string
  designName: string
  competitionTitle: string
  closesAt: string | null
  updated: boolean
}): Promise<void> {
  const firstName = firstNameOf(entry.customerName)
  const href = siteUrl("/account/competition")
  const closes = entry.closesAt
    ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" }).format(new Date(entry.closesAt))
    : ""
  await sendEmail({
    to: entry.customerEmail,
    subject: `${entry.updated ? "Entry updated" : "You're in"}: ${entry.competitionTitle} – Lucas Racing`,
    html: emailLayout({
      heading: entry.updated ? `${firstName}, your entry is updated` : `${firstName}, you're in!`,
      body:
        paragraphs(`Thanks for entering ${entry.competitionTitle} with your design "${entry.designName}".`) +
        detailRows([
          ["Entry", entry.reference],
          ["Design", entry.designName],
          ["Entries close", closes],
        ]) +
        paragraphs("You can update your design until entries close: open the builder, change it and enter again."),
      action: { label: "See your entry", href },
    }),
    text: `${firstName}, your entry ${entry.reference} ("${entry.designName}") for ${entry.competitionTitle} is saved.${closes ? ` Entries close ${closes}.` : ""}\n\n${href}`,
  })
}

/** Sends an entrant their voucher code once the vote is in. */
export async function notifyCompetitionVoucher(voucher: {
  customerName: string
  customerEmail: string
  code: string
  percentOff: number
  /** "2nd place" for the top five, empty otherwise. */
  placeLabel: string
  expiresAt: string
}): Promise<void> {
  const firstName = firstNameOf(voucher.customerName)
  const href = siteUrl("/helmet-builder")
  const expires = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" }).format(new Date(voucher.expiresAt))
  const intro = voucher.placeLabel
    ? `Your design came ${voucher.placeLabel} in our helmet competition. Thank you for entering!`
    : "Thank you for entering our helmet competition!"
  await sendEmail({
    to: voucher.customerEmail,
    subject: `Your ${voucher.percentOff}% helmet voucher – Lucas Racing`,
    html: emailLayout({
      heading: `${firstName}, here's your voucher`,
      body:
        paragraphs(`${intro} Here's ${voucher.percentOff}% off your own custom helmet finish.`) +
        detailRows([
          ["Voucher code", voucher.code],
          ["Discount", `${voucher.percentOff}% off one custom helmet finish`],
          ["Use it by", expires],
        ]) +
        paragraphs("Design your helmet in our builder and enter the code at checkout. It's also in your account under Competition."),
      action: { label: "Design your helmet", href },
    }),
    text: `${firstName}, ${intro} Your voucher ${voucher.code} gives ${voucher.percentOff}% off one custom helmet finish until ${expires}. Enter it at checkout.\n\n${href}`,
  })
}

/** Tells the winner they've won. */
export async function notifyCompetitionWinner(winner: {
  reference: string
  customerName: string
  customerEmail: string
  designName: string
  competitionTitle: string
  prize: string
}): Promise<void> {
  const firstName = firstNameOf(winner.customerName)
  const href = siteUrl("/account/competition")
  await sendEmail({
    to: winner.customerEmail,
    subject: "You won the Lucas Racing helmet competition!",
    html: emailLayout({
      heading: `Congratulations ${firstName}, you won!`,
      body:
        paragraphs(`Your design "${winner.designName}" won ${winner.competitionTitle}.`) +
        (winner.prize ? paragraphs(`Your prize: ${winner.prize}`) : "") +
        paragraphs("We'll be in touch shortly to confirm your helmet size and arrange everything."),
      action: { label: "See your entry", href },
    }),
    text: `Congratulations ${firstName}! Your design "${winner.designName}" (${winner.reference}) won ${winner.competitionTitle}. We'll be in touch shortly.\n\n${href}`,
  })
}

/** A payment came through: a receipt for the customer and an alert for the workshop. */
export async function notifyPaymentReceived(payment: RecordedPayment): Promise<void> {
  const { data: order } = await createAdminClient()
    .from("orders")
    .select("order_number, customer_name, customer_email, payment_status")
    .eq("id", payment.orderId)
    .maybeSingle()
  if (!order) return
  const amount = formatMoney(payment.amount)
  const what = payment.kind === "deposit" ? "deposit" : payment.kind === "balance" ? "balance payment" : "payment"
  const href = siteUrl(`/account/orders/${order.order_number}`)
  const left = order.payment_status === "paid" ? "Your order is now fully paid." : "You can see what's left to pay on your order page."

  await sendEmail({
    to: order.customer_email,
    subject: `Payment received for order ${order.order_number} – Lucas Racing`,
    html: emailLayout({
      heading: `Thanks ${firstNameOf(order.customer_name)}, we've got your ${what}`,
      body:
        paragraphs(`We've received your ${what} of ${amount}. ${left}`) +
        detailRows([
          ["Order", order.order_number],
          ["Paid", amount],
          ["Paid to", sellerNames[payment.account]],
        ]),
      action: { label: "View your order", href },
    }),
    text: `We've received your ${what} of ${amount} for order ${order.order_number} (paid to ${sellerNames[payment.account]}). ${left}\n\n${href}`,
  })

  // The people chosen in Admin > Settings (Howard and Wendy), or the workshop inbox.
  const settings = await getSiteSettings().catch(() => null)
  const chosen = (settings?.paymentEmails ?? "").split(/[\s,;]+/).filter(Boolean)
  const fallback = await workshopInbox()
  const recipients = chosen.length ? chosen : fallback ? [fallback] : []
  if (!recipients.length) return
  const owner = payment.account === "howard" ? "Howard" : "Stephen"
  const adminHref = siteUrl(`/admin/orders/${payment.orderId}`)
  await sendEmail({
    to: recipients,
    subject: `${amount} ${what} received for order ${order.order_number}`,
    html: emailLayout({
      heading: `${amount} ${what} received`,
      body: detailRows([
        ["Order", order.order_number],
        ["Customer", order.customer_name],
        ["Stripe account", owner],
      ]),
      action: { label: "Open in admin", href: adminHref },
    }),
    text: `${amount} ${what} received for order ${order.order_number} from ${order.customer_name} (${owner}'s Stripe).\n\n${adminHref}`,
  })
}
