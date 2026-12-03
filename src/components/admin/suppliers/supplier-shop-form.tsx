"use client"

import { useState, useTransition } from "react"
import { Loader2 } from "lucide-react"
import { toast } from "react-toastify"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { saveSupplierShop } from "@/lib/actions/admin/suppliers"
import type { SupplierShop } from "@/lib/data/suppliers"

/** One supplier shop's settings: the supplier, where its order emails go, and Lucas Racing's share. */
export function SupplierShopForm({ shop }: { shop: SupplierShop }) {
  const [supplierName, setSupplierName] = useState(shop.supplierName)
  const [orderEmail, setOrderEmail] = useState(shop.orderEmail)
  const [commission, setCommission] = useState(String(shop.commissionPercent))
  const [pending, startTransition] = useTransition()
  const dirty = supplierName !== shop.supplierName || orderEmail !== shop.orderEmail || commission !== String(shop.commissionPercent)

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        startTransition(async () => {
          try {
            const result = await saveSupplierShop(shop.id, { supplierName, orderEmail, commissionPercent: commission })
            if (result.ok) toast.success(result.message)
            else toast.error(result.message)
          } catch {
            toast.error("That didn't save. Check your connection and try again.")
          }
        })
      }}
      className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_8rem_auto] sm:items-end"
    >
      <label className="space-y-1.5 text-sm font-medium">
        Supplier
        <Input value={supplierName} onChange={(event) => setSupplierName(event.target.value)} maxLength={80} placeholder="e.g. Kodi" />
      </label>
      <label className="space-y-1.5 text-sm font-medium">
        Order emails go to
        <Input type="email" value={orderEmail} onChange={(event) => setOrderEmail(event.target.value)} placeholder="e.g. trophies@lucasracing.co.uk" />
      </label>
      <label className="space-y-1.5 text-sm font-medium">
        We keep (%)
        <Input type="number" min={0} max={100} step={0.5} value={commission} onChange={(event) => setCommission(event.target.value)} />
      </label>
      <Button type="submit" disabled={pending || !dirty}>
        {pending && <Loader2 className="animate-spin" aria-hidden />}
        Save
      </Button>
    </form>
  )
}
