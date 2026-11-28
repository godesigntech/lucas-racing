"use client"

import { useEffect, useRef } from "react"
import { Check, Flag } from "lucide-react"

import { cn } from "@/lib/utils"

import { type BuilderStep, builderSteps, type BuilderStepId } from "./builder-steps"

interface BuilderStepperProps {
  current: BuilderStepId
  /** Steps the customer has already been through. */
  visited: Set<BuilderStepId>
  onSelect: (step: BuilderStepId) => void
  /** The steps to show; all of them unless the builder is only for sketching a design. */
  steps?: BuilderStep[]
  /** Steps that can be opened; the rest are shown but locked (e.g. while templates are paused). */
  isOpen?: (step: BuilderStepId) => boolean
}

/**
 * All sixteen steps of the journey, grouped by what they're about, with a progress bar.
 * The build steps can be opened in any order; confirming the order and production come
 * after the basket, so they're shown but not clickable.
 */
export function BuilderStepper({ current, visited, onSelect, steps = builderSteps, isOpen = () => true }: BuilderStepperProps) {
  const list = useRef<HTMLOListElement>(null)
  const index = steps.findIndex((step) => step.id === current)
  const progress = ((index + 1) / steps.length) * 100

  useEffect(() => {
    list.current?.querySelector('[aria-current="step"]')?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" })
  }, [current])

  return (
    <nav aria-label="Builder steps" className="border-b border-carbon/10">
      <div className="px-4 pt-3 sm:px-5">
        <div className="flex items-baseline justify-between gap-3 text-xs">
          <span className="font-semibold uppercase tracking-wide text-muted-foreground">
            {steps[index]?.group}
          </span>
          <span className="text-muted-foreground">
            Step {index + 1} of {steps.length}
          </span>
        </div>
        <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-carbon/10" role="presentation">
          <span className="block h-full rounded-full bg-brand-ink transition-[width] duration-300" style={{ width: `${progress}%` }} />
        </div>
      </div>

      <ol ref={list} className="flex gap-1 overflow-x-auto px-3 py-3 [scrollbar-width:none] sm:px-4">
        {steps.map((step, position) => {
          const active = step.id === current
          const done = !active && visited.has(step.id)
          // The last two describe checkout and production, so they're marked as a later stage —
          // but they open, because customers (and the workshop) want to see what's coming.
          const later = step.stage !== "build"
          const locked = !isOpen(step.id)
          return (
            <li key={step.id} className="shrink-0">
              <button
                type="button"
                onClick={() => onSelect(step.id)}
                disabled={locked}
                aria-current={active ? "step" : undefined}
                // The label has to come first, or a screen reader announces the tooltip
                // instead of the step's name.
                aria-label={locked ? `${step.label} — opens when the new templates launch` : later ? `${step.label} — happens at checkout and after` : undefined}
                title={locked ? "Opens when the new templates launch" : later ? "Happens at checkout and after: open it to see what's next" : undefined}
                className={cn(
                  "flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium transition-colors",
                  active ? "bg-carbon text-paper" : "text-carbon/70 hover:bg-carbon/5 hover:text-carbon",
                  later && !active && "text-carbon/45",
                  locked && "cursor-not-allowed opacity-40 hover:bg-transparent hover:text-carbon/70",
                )}
              >
                <span
                  className={cn(
                    "grid size-5 place-items-center rounded-full text-[0.68rem] font-bold",
                    active ? "bg-brand text-carbon" : done ? "bg-brand-ink text-paper" : "bg-carbon/10 text-carbon",
                  )}
                >
                  {later ? <Flag className="size-2.5" aria-hidden /> : done ? <Check className="size-3" aria-hidden /> : position + 1}
                </span>
                {step.label}
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
