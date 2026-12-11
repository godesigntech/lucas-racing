"use client"

import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Loader2 } from "lucide-react"

import { AdminCard } from "@/components/admin/admin-card"
import { fieldA11y, FormField } from "@/components/forms/form-field"
import { runAction } from "@/components/forms/use-action-form"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { saveKartShopText } from "@/lib/actions/admin/page-text"
import { kartShopTextDefaults, kartShopTextFields, kartShopTextSchema, type KartShopText } from "@/lib/page-text/kart-shop"

export function KartShopTextForm({ text }: { text: KartShopText }) {
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<KartShopText>({ resolver: zodResolver(kartShopTextSchema), defaultValues: text })

  async function onSubmit(values: KartShopText) {
    const result = await runAction(() => saveKartShopText(values), setError)
    if (!result?.ok) return
    // An emptied field has gone back to the original wording: show it.
    reset(Object.fromEntries(kartShopTextFields.map(({ name }) => [name, values[name].trim() || kartShopTextDefaults[name]])) as KartShopText)
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <AdminCard title="Kart shop page">
        <div className="space-y-5">
          {kartShopTextFields.map((field) => {
            const error = errors[field.name]?.message
            const id = `wording-${field.name}`
            return (
              <FormField key={field.name} id={id} label={field.label} error={error}>
                {"long" in field ? <Textarea {...register(field.name)} defaultValue={text[field.name]} {...fieldA11y(id, error)} rows={4} /> : <Input {...register(field.name)} defaultValue={text[field.name]} {...fieldA11y(id, error)} />}
              </FormField>
            )
          })}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">Empty a box and save to bring back its original words.</p>
            <Button type="submit" size="lg" disabled={isSubmitting || !isDirty}>
              {isSubmitting && <Loader2 className="animate-spin" aria-hidden />}
              Save
            </Button>
          </div>
        </div>
      </AdminCard>
    </form>
  )
}
