"use client"

import { useState, useTransition } from "react"
import { Loader2 } from "lucide-react"
import { toast } from "react-toastify"

import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { supplierAddOrderNote, supplierUpdateOrder } from "@/lib/actions/admin/supplier-orders"
import { orderStatusMeta } from "@/lib/orders/status"
import { supplierStatuses, type SupplierStatus } from "@/lib/orders/supplier"
import type { OrderStatus } from "@/types/order"

/**
 * For supplier shop staff: move an order of their own items along (the customer is
 * emailed), or add a note such as posting details. Payment and cancelling stay with
 * Lucas Racing, and orders that include other shops' items only take notes.
 */
export function SupplierOrderForm({ orderId, status }: { orderId: string; status: OrderStatus }) {
  const [next, setNext] = useState<SupplierStatus>((supplierStatuses as readonly string[]).includes(status) ? (status as SupplierStatus) : "confirmed")
  const [note, setNote] = useState("")
  const [pending, startTransition] = useTransition()
  const locked = status === "cancelled"

  function run(action: () => ReturnType<typeof supplierAddOrderNote>) {
    startTransition(async () => {
      try {
        const result = await action()
        if (result.ok) {
          toast.success(result.message)
          setNote("")
        } else toast.error(result.message)
      } catch {
        toast.error("That didn't save. Check your connection and try again.")
      }
    })
  }

  if (locked) return <p className="text-sm text-muted-foreground">This order was cancelled.</p>

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="supplier-status" className="text-sm font-medium">
          Order status
        </label>
        <Select value={next} onValueChange={(value) => setNext(value as SupplierStatus)}>
          <SelectTrigger id="supplier-status" className="w-full">
            <SelectValue>{orderStatusMeta[next].label}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {supplierStatuses.map((value) => (
              <SelectItem key={value} value={value}>
                {orderStatusMeta[value].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground">Changing it emails the customer. Only for orders that are all your items.</p>
      </div>
      <div className="space-y-1.5">
        <label htmlFor="supplier-note" className="text-sm font-medium">
          Note <span className="font-normal text-muted-foreground">(optional)</span>
        </label>
        <Textarea id="supplier-note" rows={3} maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} placeholder="e.g. Posted with Royal Mail, tracking AB123456789GB" />
        <p className="text-xs text-muted-foreground">Shown to the customer in their order history.</p>
      </div>
      <div className="flex flex-col gap-2">
        <Button type="button" disabled={pending || (next === status && !note.trim())} onClick={() => run(() => supplierUpdateOrder(orderId, { status: next, note }))}>
          {pending && <Loader2 className="animate-spin" aria-hidden />}
          Update order
        </Button>
        <Button type="button" variant="outline" disabled={pending || !note.trim()} onClick={() => run(() => supplierAddOrderNote(orderId, note))}>
          Add note only
        </Button>
      </div>
    </div>
  )
}
