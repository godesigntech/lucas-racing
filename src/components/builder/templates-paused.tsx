import Link from "next/link"
import { ArrowUpRight, Box, PenTool } from "lucide-react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { HelmetModel } from "@/types/helmet"

interface TemplatesPausedProps {
  /** The helmets that can be shown in 3D; tapping one turns the preview to it. */
  models?: HelmetModel[]
  current?: string
  onModel?: (id: string) => void
  className?: string
}

/**
 * Shown in place of the template list while templates are paused (Admin > Settings >
 * Launches): the new designs are being finished, and the helmets can still be seen in 3D.
 */
export function TemplatesPaused({ models = [], current, onModel, className }: TemplatesPausedProps) {
  return (
    <div className={cn("overflow-hidden rounded-3xl border border-carbon/10 bg-carbon text-paper", className)} role="status">
      <div className="space-y-4 p-6 sm:p-8">
        <span className="inline-flex items-center gap-2 rounded-full bg-brand px-3 py-1 text-xs font-semibold uppercase tracking-wide text-carbon">
          <PenTool className="size-3.5" aria-hidden /> In the design studio
        </span>
        <h3 className="font-display text-3xl font-bold uppercase leading-none sm:text-4xl">Templates are under design</h3>
        <p className="max-w-prose text-sm text-paper/75 sm:text-base">
          Our designers are crafting a new collection of templates for the Arai SK-6 and Bell KC7. Until they launch, explore both helmets in 3D. Choosing a design, customising
          and ordering open as soon as the new collection is ready.
        </p>

        {models.length > 1 && onModel && (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Helmet shown in 3D">
            {models.map((model) => (
              <button
                key={model.id}
                type="button"
                onClick={() => onModel(model.id)}
                aria-pressed={model.id === current}
                className={cn(
                  "inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition-colors",
                  model.id === current ? "border-brand bg-brand text-carbon" : "border-paper/25 text-paper hover:border-paper/60",
                )}
              >
                <Box className="size-4" aria-hidden /> {model.name}
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-paper/15 pt-4 text-sm">
          <span className="text-paper/60">Have a design in mind already?</span>
          <Button asChild variant="link" className="h-auto p-0 text-brand">
            <Link href="/contact">
              Talk to our team <ArrowUpRight aria-hidden />
            </Link>
          </Button>
        </div>
      </div>
    </div>
  )
}
