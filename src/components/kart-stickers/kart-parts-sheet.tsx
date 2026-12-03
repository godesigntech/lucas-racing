import { kartPositionLabels, sheetLayout, type KartPart } from "@/lib/kart-stickers/parts"
import { cn } from "@/lib/utils"

/**
 * The chosen parts on one blank sheet, laid out the way the AI receives them
 * (sheetLayout()): Nassau panel on top, front bumper in the middle, side pods and the
 * rear bumper along the bottom.
 */
export function KartPartsSheet({ parts, className }: { parts: KartPart[]; className?: string }) {
  const boxes = sheetLayout(parts)
  return (
    <div className={cn("relative aspect-square w-full bg-white", className)} role="img" aria-label={`Blank stickers: ${parts.map((part) => `${kartPositionLabels[part.position]} (${part.model})`).join(", ")}`}>
      {boxes.map((box) => {
        const part = parts.find((item) => item.position === box.position)
        if (!part?.outlineUrl) return null
        return (
          // eslint-disable-next-line @next/next/no-img-element -- small SVG outlines, some from storage
          <img
            key={box.position}
            src={part.outlineUrl}
            alt=""
            className="absolute object-contain"
            style={{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.width * 100}%`, height: `${box.height * 100}%` }}
          />
        )
      })}
    </div>
  )
}
