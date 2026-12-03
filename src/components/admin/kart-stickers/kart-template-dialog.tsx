"use client"

import { useState, useTransition } from "react"
import { FileUp, Loader2 } from "lucide-react"
import { toast } from "react-toastify"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { addKartTemplate } from "@/lib/actions/admin/kart-stickers"
import { kartPositionLabels, kartPositions, kartSizeClasses, kartSizeLabels, type KartPosition, type KartSizeClass } from "@/lib/kart-stickers/parts"
import { createClient } from "@/lib/supabase/browser"

const MAX_BYTES = 10 * 1024 * 1024

interface KartTemplateDialogProps {
  trigger: React.ReactNode
  /** Models already in the list, suggested as you type. */
  models: string[]
  /** Set when uploading a new version of an existing part. */
  part?: { code: string; sizeClass: KartSizeClass; position: KartPosition; model: string }
}

/**
 * Adds a kart sticker template: pick the size of kart, the part and the bodywork model,
 * then upload the template PDF. The PDF goes straight to private storage from the
 * browser; the website then reads its outline and puts the part live in the designer.
 */
export function KartTemplateDialog({ trigger, models, part }: KartTemplateDialogProps) {
  const [open, setOpen] = useState(false)
  const [sizeClass, setSizeClass] = useState<KartSizeClass>(part?.sizeClass ?? "full-size")
  const [position, setPosition] = useState<KartPosition>(part?.position ?? "front")
  const [model, setModel] = useState(part?.model ?? "")
  const [code, setCode] = useState(part?.code ?? "")
  const [file, setFile] = useState<File | null>(null)
  const [pending, startTransition] = useTransition()

  function submit() {
    if (!model.trim()) return toast.error("Which bodywork model is it for? e.g. KG 507")
    if (!file) return toast.error("Choose the template PDF.")
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) return toast.error("The template must be a PDF.")
    if (file.size > MAX_BYTES) return toast.error("That PDF is over 10 MB.")
    startTransition(async () => {
      try {
        const name = file.name.replace(/\.pdf$/i, "").replace(/[^A-Za-z0-9._-]+/g, "-").slice(0, 100) || "template"
        const uploadedPath = `uploads/${crypto.randomUUID()}/${name}.pdf`
        const { error } = await createClient().storage.from("kart-templates").upload(uploadedPath, file, { contentType: "application/pdf" })
        if (error) throw new Error(error.message)
        const result = await addKartTemplate({ sizeClass, position, model, code, uploadedPath })
        if (!result.ok) {
          toast.error(result.message)
          return
        }
        toast.success(result.message)
        setOpen(false)
        setFile(null)
        if (!part) {
          setModel("")
          setCode("")
        }
      } catch (error) {
        toast.error(error instanceof Error ? `The PDF didn't upload: ${error.message}` : "The PDF didn't upload. Please try again.")
      }
    })
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !pending && setOpen(next)}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{part ? `New template for ${part.code}` : "Add a template"}</DialogTitle>
          <DialogDescription>
            Upload the template as a vector PDF at its real size (the same kind of file as the template pack). The website draws the preview from it and puts the part live in
            the kart sticker designer.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1.5 text-sm font-medium">
            Size of kart
            <select
              value={sizeClass}
              disabled={Boolean(part)}
              onChange={(event) => setSizeClass(event.target.value as KartSizeClass)}
              className="h-10 w-full rounded-xl border border-carbon/15 bg-card px-3 font-normal"
            >
              {kartSizeClasses.map((item) => (
                <option key={item} value={item}>
                  {kartSizeLabels[item].label}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1.5 text-sm font-medium">
            Part
            <select
              value={position}
              disabled={Boolean(part)}
              onChange={(event) => setPosition(event.target.value as KartPosition)}
              className="h-10 w-full rounded-xl border border-carbon/15 bg-card px-3 font-normal"
            >
              {kartPositions.map((item) => (
                <option key={item} value={item}>
                  {kartPositionLabels[item]}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1.5 text-sm font-medium sm:col-span-2">
            Bodywork model
            <Input value={model} onChange={(event) => setModel(event.target.value)} maxLength={80} placeholder="e.g. KG 507" list="kart-models" />
            <datalist id="kart-models">
              {models.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
            <span className="block text-xs font-normal text-muted-foreground">Customers choose parts by this name, so keep it the same for every part of that bodywork.</span>
          </label>
          <label className="space-y-1.5 text-sm font-medium">
            Part number <span className="font-normal text-muted-foreground">(optional)</span>
            <Input
              value={code}
              disabled={Boolean(part)}
              onChange={(event) => setCode(event.target.value.toUpperCase())}
              maxLength={40}
              placeholder="e.g. G35"
            />
          </label>
          <label className="space-y-1.5 text-sm font-medium">
            Template PDF
            <span className="flex h-10 items-center gap-2 rounded-xl border border-dashed border-carbon/25 px-3 text-sm font-normal">
              <FileUp className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <input type="file" accept="application/pdf,.pdf" onChange={(event) => setFile(event.target.files?.[0] ?? null)} className="min-w-0 flex-1 text-xs file:hidden" />
            </span>
          </label>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" disabled={pending} onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button type="button" disabled={pending} onClick={submit}>
            {pending && <Loader2 className="animate-spin" aria-hidden />}
            {part ? "Upload new template" : "Add template"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
