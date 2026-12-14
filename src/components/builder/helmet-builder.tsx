"use client"

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import Link from "next/link"
import { ArrowDown, ArrowLeft, ArrowRight, ShoppingBag, Trophy } from "lucide-react"
import { toast } from "react-toastify"

import { SaveDesignButton } from "@/components/studio/save-design-button"
import { AiHelpNudge } from "@/components/builder/ai-help-nudge"
import { EnterCompetitionButton } from "@/components/builder/enter-competition-button"
import { RequestQuoteButton } from "@/components/builder/request-quote-button"
import { StudioActions } from "@/components/studio/studio-actions"
import { StudioPreview } from "@/components/studio/studio-preview"
import { Button } from "@/components/ui/button"
import { useHelmetConfigurator } from "@/hooks/use-helmet-configurator"
import { basket } from "@/lib/basket/basket-store"
import { getCategory } from "@/lib/catalog/categories"
import { configToSearchParams, logoPlacements, namePlacements, numberPlacements, selectedSpoilers } from "@/lib/configurator/helmet-configuration"
import { decalSlot, faceFor, type HelmetSpot, offsetsForSpot, placementForSpot } from "@/lib/helmet-3d/decal-layout"
import { pendingPrices } from "@/lib/configurator/pending-prices"
import { chromeBaseCoatPrice, helmetDeposit, quoteReasons } from "@/lib/configurator/pricing-rules"
import { getTreatment, requiresGloss, resolveRegions, setTreatment, templateArtworkUrl } from "@/lib/configurator/regions"
import { buildSceneDesign, designMainColour, fittingFinishes, withShellPrint } from "@/lib/configurator/scene-design"
import { shareTags } from "@/constants/brand"
import { formatMoney } from "@/lib/format"
import { hasCustomParts } from "@/lib/helmet-3d/parts"
import { get3dModel } from "@/lib/helmet-3d/models"
import { designHasHydroFilm } from "@/lib/competition/prizes"
import { decodeShared } from "@/lib/configurator/share-link"
import { OWN_HELMET_FORM_ID, setDesignReference } from "@/lib/own-helmet/design-reference"
import { createClient } from "@/lib/supabase/browser"
import type { PriceBook } from "@/types/catalog"
import type { HelmetConfiguration, RegionTreatment } from "@/types/configurator"
import type { CatalogProduct } from "@/types/product"
import type { BuilderCompetition } from "@/types/competition"
import type { AeroKit, DesignTemplate, Visor } from "@/types/templates"
import type { ProductionOptions } from "@/lib/data/production"

import { builderSteps, type BuilderStepId } from "./builder-steps"
import { PricesHiddenContext } from "./prices-context"
import { BuilderStepper } from "./builder-stepper"
import { RegionStep } from "./region-step"
import { StepFinish, StepHelmet, StepRoute, StepSize, StepTrims } from "./step-options"
import { StepAero, StepVisor, StepVisorStrip } from "./step-fittings"
import { type PlacingTarget, StepLogos, StepPersonalisation } from "./step-personal"
import { StepConfirm, StepProduction } from "./step-next-stages"
import { StepReview } from "./step-review"
import { StepTemplate } from "./step-template"
import { TemplatesPaused } from "./templates-paused"

interface HelmetBuilderProps {
  products: CatalogProduct[]
  priceBook: PriceBook
  templates?: DesignTemplate[]
  aeroKits?: AeroKit[]
  visors?: Visor[]
  production?: ProductionOptions
  /** The current competition, if any. While it takes entries, the review step offers to enter it. */
  competition?: BuilderCompetition | null
  /**
   * Only for sketching a design (the own-helmet page): no helmet choice, prices, review or
   * basket. The design is shared with the request form through lib/own-helmet/design-reference.
   */
  sketch?: boolean
  /**
   * Templates are paused (Admin > Settings > Launches): both helmets still show in 3D, plain,
   * but choosing a template, customising and ordering are locked, with a message instead.
   */
  paused?: boolean
}

const noSubscription = () => () => {}

/** Query parameters that say how to open the builder rather than what the design is. */
const NOT_DESIGN_PARAMS = new Set(["template", "design", "competition", "step", "resume"])

/** The builder's address for this build on this step. */
function builderAddress(config: HelmetConfiguration, step: BuilderStepId, competitionMode: boolean): string {
  return `/helmet-builder?${configToSearchParams(config)}&step=${step}${competitionMode ? "&competition=1" : ""}`
}

/** Used until the production tables exist; the preview then shows generic wording. */
const emptyProduction: ProductionOptions = { ready: false, weeks: [], tiers: [], standardLeadWeeks: 6 }

/** Where an in-progress build is kept, so a reload doesn't lose it. */
const DRAFT_KEY = "lucas-racing:builder-draft:v1"
const SKETCH_DRAFT_KEY = "lucas-racing:own-helmet-sketch:v1"


/**
 * The helmet builder. Opens on ?template=<slug> (or the first template), a share
 * link's build, or a saved design (?design=<id>). The page passes the query it
 * rendered with, and the browser's URL takes over once loaded.
 */
export function HelmetBuilder({
  products,
  priceBook,
  templates = [],
  aeroKits = [],
  visors = [],
  production = emptyProduction,
  competition = null,
  sketch = false,
  paused = false,
  initialSearch = "",
}: HelmetBuilderProps & { initialSearch?: string }) {
  const search = useSyncExternalStore(noSubscription, () => window.location.search, () => initialSearch)
  const params = useMemo(() => new URLSearchParams(search), [search])
  const saved = useSavedDesign(params.get("design"))

  // The draft in sessionStorage is deliberately not read here: it only exists in the
  // browser, so using it during render would make the first client render disagree with
  // the server's HTML. BuilderBody restores it after hydration instead.
  const start = useMemo(() => {
    const slug = saved?.productSlug ?? params.get("template")
    const product = products.find((item) => item.slug === slug) ?? products[0]
    const shared = [...params.keys()].some((key) => !NOT_DESIGN_PARAMS.has(key))
    return {
      product,
      config: saved?.config ?? (shared ? decodeSharedLink(params) : undefined),
      shared: shared || Boolean(saved),
      step: params.get("step"),
      // Back from logging in: the draft in this tab is the whole build (logos too).
      resume: params.has("resume"),
    }
  }, [saved, params, products])

  if (!start.product) {
    return <p className="rounded-3xl border border-carbon/10 bg-card p-8 text-center text-muted-foreground">No templates are available right now.</p>
  }
  return (
    <BuilderBody
      key={`${search}|${saved ? "saved" : ""}`}
      products={products}
      priceBook={priceBook}
      templates={templates}
      aeroKits={aeroKits}
      visors={visors}
      production={production}
      competition={competition}
      sketch={sketch}
      paused={paused}
      competitionMode={!sketch && params.has("competition") && Boolean(competition)}
      start={{ product: start.product, config: start.config, shared: start.shared, step: start.step, resume: start.resume }}
    />
  )
}

/**
 * A share link carries the flat fields as query parameters, as it always has, plus
 * everything that doesn't fit in one (regions, personalisation, logos) in `d`.
 */
function decodeSharedLink(params: URLSearchParams): HelmetConfiguration {
  const flat = Object.fromEntries(params) as unknown as HelmetConfiguration
  const packed = params.get("d")
  const nested = packed ? decodeShared(packed) : null
  return nested && typeof nested === "object" ? { ...flat, ...(nested as Partial<HelmetConfiguration>) } : flat
}

function readDraft(key: string): { productSlug: string; config: HelmetConfiguration } | null {
  try {
    const raw = sessionStorage.getItem(key)
    return raw ? (JSON.parse(raw) as { productSlug: string; config: HelmetConfiguration }) : null
  } catch {
    return null
  }
}

/** A design saved in the customer's account, once loaded. Only its owner can read it. */
function useSavedDesign(designId: string | null): { productSlug: string; config: HelmetConfiguration } | null {
  const [loaded, setLoaded] = useState<{ id: string; productSlug: string; config: HelmetConfiguration } | null>(null)
  useEffect(() => {
    if (!designId) return
    let cancelled = false
    createClient()
      .from("saved_designs")
      .select("config, product_slug")
      .eq("id", designId)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled && data) setLoaded({ id: designId, productSlug: data.product_slug, config: data.config as unknown as HelmetConfiguration })
      })
    return () => {
      cancelled = true
    }
  }, [designId])
  return loaded && loaded.id === designId ? loaded : null
}

function BuilderBody({
  products,
  priceBook,
  templates = [],
  aeroKits = [],
  visors = [],
  production = emptyProduction,
  competition = null,
  competitionMode = false,
  sketch = false,
  paused = false,
  start,
}: HelmetBuilderProps & {
  /** Opened from the competition page: the build is for entering, not buying. */
  competitionMode?: boolean
} & { start: { product: CatalogProduct; config?: HelmetConfiguration; shared?: boolean; step?: string | null; resume?: boolean } }) {
  // Resolved from the build's own template slug, so switching template can't be stale.
  const getExtras = useCallback(
    (current: HelmetConfiguration) => {
      const design = products.find((item) => item.slug === current.template) ?? start.product
      return {
        regions: resolveRegions(design, current.model, templates).map(({ key, label, kind, coverage }) => ({ key, label, kind, coverage })),
        aeroKits,
        visors,
      }
    },
    [products, start.product, templates, aeroKits, visors],
  )
  const { product, config, update, chooseTemplate, look, price, summary } = useHelmetConfigurator(products, priceBook, start, getExtras)
  // A sketch skips choosing the helmet and the review: it's only the design.
  const steps = useMemo(() => (sketch ? builderSteps.filter((item) => item.stage === "build" && item.id !== "helmet" && item.id !== "review") : builderSteps), [sketch])
  const draftKey = sketch ? SKETCH_DRAFT_KEY : DRAFT_KEY
  // The step is in the address too, so Back and Forward move between steps and a link
  // (e.g. back from logging in) opens on the step the customer was on.
  // While paused only the helmet and the template step (which then holds the message) open.
  const isOpen = useCallback((id: BuilderStepId) => !paused || id === "helmet" || id === "template", [paused])
  const isStep = useCallback((id: string | null | undefined): id is BuilderStepId => steps.some((item) => item.id === id && isOpen(item.id)), [steps, isOpen])
  const [stepId, setStepId] = useState<BuilderStepId>(isStep(start.step) ? start.step : paused && isStep("template") ? "template" : steps[0].id)
  // The part being coloured in steps 4 and 6, and the last colour or film applied, which a tap on the helmet repeats.
  const [activeZone, setActiveZone] = useState("")
  const [brush, setBrush] = useState<RegionTreatment | null>(null)
  // The name, flag, logo or image being dragged into place on the helmet, if any.
  const [placing, setPlacing] = useState<PlacingTarget | null>(null)
  const placingHere = placing && ((placing.list === "personalisation" && stepId === "details") || (placing.list === "logos" && stepId === "logos")) ? placing : null
  const [visited, setVisited] = useState<Set<BuilderStepId>>(() => new Set([steps[0].id, stepId]))
  // Signed URLs for the customer's logos, so the 3D preview can draw them.
  const [logoUrls, setLogoUrls] = useState<Record<string, string>>({})
  // Which exact build was last added, so editing it brings "Add to basket" back.
  const [addedBuild, setAddedBuild] = useState<string | null>(null)
  const added = addedBuild === JSON.stringify(config)
  const previewRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLElement>(null)

  // A step the builder doesn't show here (a sketch has no helmet step) falls back to the first.
  const index = Math.max(0, steps.findIndex((step) => step.id === stepId))
  const step = steps[index]
  // Navigation runs over all sixteen: the last two are previews of what happens after
  // the basket, not dead ends.
  const next = steps[index + 1] && isOpen(steps[index + 1].id) ? steps[index + 1] : undefined
  const previous = steps[index - 1] && isOpen(steps[index - 1].id) ? steps[index - 1] : undefined
  // While templates are paused, a helmet with no templates yet (the Arai SKV-R) can still be looked
  // at in 3D: it's shown, but the build stays on a helmet it can be ordered on.
  const [previewModelId, setPreviewModelId] = useState<string | null>(null)
  const hasTemplates = useCallback((id: string) => products.some((candidate) => candidate.models.includes(id)), [products])
  const shownModelId = paused && previewModelId ? previewModelId : config.model
  const model = priceBook.models.find((item) => item.id === shownModelId)
  // Every helmet with templates of its own; picking one moves the build onto its designs.
  const models = priceBook.models.filter((item) => item.isActive && (hasTemplates(item.id) || (paused && get3dModel(item.id))))
  const pickModel = useCallback(
    (id: string) => {
      if (hasTemplates(id)) {
        setPreviewModelId(null)
        update({ model: id })
      } else setPreviewModelId(id)
    },
    [hasTemplates, update],
  )

  const regions = useMemo(() => resolveRegions(product, config.model, templates), [product, config.model, templates])
  const glossOnly = requiresGloss(config, regions)
  const artworkUrl = useMemo(() => templateArtworkUrl(product, config.model, templates), [product, config.model, templates])
  const design = useMemo(() => buildSceneDesign(config, regions, priceBook, logoUrls, artworkUrl), [config, regions, priceBook, logoUrls, artworkUrl])
  const previewLook = useMemo(() => withShellPrint(look, config, logoUrls), [look, config, logoUrls])
  // Until a template is chosen the helmet is shown as it arrives: plain white.
  const plain = paused || builderSteps.findIndex((item) => item.id === stepId) < builderSteps.findIndex((item) => item.id === "template")
  const shownLook = useMemo(() => (plain ? { ...previewLook, base: "#f4f3ee", baseTexture: undefined, finish: "gloss" as const } : previewLook), [plain, previewLook])
  const visor = useMemo(() => visors.find((item) => item.id === config.visor) ?? null, [visors, config.visor])
  const aeroMesh = useMemo(() => selectedSpoilers(config, aeroKits).map((kit) => kit.meshName as string), [config, aeroKits])
  const fittings = useMemo(
    () => fittingFinishes(config, priceBook, aeroMesh.length > 0, designMainColour(config, regions)),
    [config, priceBook, aeroMesh, regions],
  )

  // Anything the workshop hasn't priced yet. The build is still previewable; checkout isn't.
  const pending = useMemo(
    () => pendingPrices(config, regions, priceBook, { aeroKits, visors }),
    [config, regions, priceBook, aeroKits, visors],
  )

  const onLogoUrl = useCallback((path: string, url: string) => {
    setLogoUrls((current) => (current[path] === url ? current : { ...current, [path]: url }))
  }, [])

  // A reopened build's own prints are private files: sign them so the 3D preview can show them straight away.
  const unsignedPrints = Object.values(config.regions ?? {})
    .flatMap((treatment) => (treatment.print && !logoUrls[treatment.print] ? [treatment.print] : []))
    .join("|")
  useEffect(() => {
    if (!unsignedPrints) return
    let cancelled = false
    createClient()
      .storage.from("design-logos")
      .createSignedUrls(unsignedPrints.split("|"), 3600)
      .then(({ data }) => {
        if (cancelled) return
        for (const link of data ?? []) if (link.path && link.signedUrl) onLogoUrl(link.path, link.signedUrl)
      })
    return () => {
      cancelled = true
    }
  }, [unsignedPrints, onLogoUrl])

  // Picks up an unfinished build after a reload. Done here rather than in the initial
  // state because sessionStorage doesn't exist on the server, and a share link or a
  // saved design always wins over it.
  const restored = useRef(false)
  useEffect(() => {
    if (restored.current) return
    restored.current = true
    if (start.shared && !start.resume) return
    const draft = readDraft(draftKey)
    if (draft && draft.productSlug === product.slug) update(draft.config)
  }, [start.shared, start.resume, product.slug, update, draftKey])

  // Metallic and chrome are lacquered gloss, which place_order() also enforces.
  useEffect(() => {
    if (glossOnly && config.finish !== "gloss") update({ finish: "gloss" })
  }, [glossOnly, config.finish, update])

  // Spoilers come from the aero kits (step 3), so every build carries a real kit for its
  // helmet: the standard one unless the customer picks another. Without one, pricing and
  // the 3D view fell back to the old yes/no spoiler and could add it unseen.
  useEffect(() => {
    const kits = aeroKits.filter((kit) => kit.modelId === config.model && kit.isActive)
    if (kits.length === 0) {
      if (config.spoiler === "yes") update({ spoiler: "no" })
      return
    }
    if (kits.some((kit) => kit.id === config.aero)) return
    const standard = kits.find((kit) => !kit.meshName) ?? kits[0]
    update({ v: "2", aero: standard.id, spoiler: standard.meshName ? "yes" : "no" })
  }, [aeroKits, config.model, config.aero, config.spoiler, update])

  // Keep the build through a reload, and keep the address bar shareable.
  useEffect(() => {
    try {
      sessionStorage.setItem(draftKey, JSON.stringify({ productSlug: product.slug, config }))
    } catch {
      // Private browsing, or storage turned off: the build just won't survive a reload.
    }
    // A sketch stays on its own page's address.
    if (sketch) return
    window.history.replaceState(window.history.state, "", builderAddress(config, stepId, competitionMode))
  }, [config, product.slug, competitionMode, draftKey, sketch, stepId])

  // Back and Forward move between the steps the customer went through.
  useEffect(() => {
    if (sketch) return
    const onPop = () => {
      const step = new URLSearchParams(window.location.search).get("step")
      if (isStep(step)) setStepId(step)
    }
    window.addEventListener("popstate", onPop)
    return () => window.removeEventListener("popstate", onPop)
  }, [sketch, isStep])

  // A sketch hands its design to the request form on the same page.
  useEffect(() => {
    // Paused: there's no design to send, only the plain helmet.
    if (!sketch || paused) return
    const allRegions = Object.fromEntries(regions.map((region) => [region.key, getTreatment(config, region.key) ?? { kind: "colour" as const, value: region.defaultColour }]))
    setDesignReference({
      slug: product.slug,
      name: product.name,
      config: { ...config, v: "2", regions: allRegions },
      summary: summary.map(({ key, label, value }) => ({ key, label, value })),
    })
  }, [sketch, paused, config, regions, product.slug, product.name, summary])

  function go(id: BuilderStepId) {
    if (!steps.some((item) => item.id === id) || !isOpen(id)) return
    if (id !== stepId && !sketch) window.history.pushState(window.history.state, "", builderAddress(config, id, competitionMode))
    setStepId(id)
    setVisited((current) => new Set(current).add(id))
    // On phones the panel sits under the preview: bring the new step into view.
    if (window.matchMedia("(max-width: 1023px)").matches) panelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
  }

  // Tapping the helmet in steps 4 and 6 selects that part and, once a colour or film has been chosen, fills it.
  function pickRegion(key: string) {
    if (stepId !== "colours" && stepId !== "pinstripes") return
    const region = regions.find((item) => item.key === key)
    if (!region || (stepId === "pinstripes") !== (region.kind === "pinstripe")) return
    setActiveZone(key)
    if (brush && (brush.kind !== "film" || region.allowsFilm)) update(setTreatment(config, key, brush))
  }

  // Dragging on the helmet moves the chosen item to that spot, if it's allowed there.
  function placeItem(spot: HelmetSpot) {
    if (!placingHere) return
    const { list, index } = placingHere
    if (list === "personalisation") {
      const items = config.personalisation ?? []
      const item = items[index]
      if (!item) return
      const position = placementForSpot(spot, item.kind === "number" ? numberPlacements : namePlacements, item.position)
      if (!position) return
      const moved = { ...item, position }
      const slot = decalSlot({ ...config, personalisation: items.map((entry, p) => (p === index ? moved : entry)) }, list, index, faceFor(position))
      update({ v: "2", personalisation: items.map((entry, p) => (p === index ? { ...moved, ...offsetsForSpot(slot, spot) } : entry)) })
    } else {
      const logos = config.logos ?? []
      const logo = logos[index]
      if (!logo) return
      const position = placementForSpot(spot, logoPlacements, logo.position)
      if (!position) return
      const moved = { ...logo, position }
      const slot = decalSlot({ ...config, logos: logos.map((entry, p) => (p === index ? moved : entry)) }, list, index, faceFor(position))
      update({ v: "2", logos: logos.map((entry, p) => (p === index ? { ...moved, ...offsetsForSpot(slot, spot) } : entry)) })
    }
  }

  // Every zone goes with the order, so its summary uses this template's own names for them.
  function fullConfig(): HelmetConfiguration {
    const allRegions = Object.fromEntries(regions.map((region) => [region.key, getTreatment(config, region.key) ?? { kind: "colour" as const, value: region.defaultColour }]))
    return { ...config, v: "2", regions: allRegions }
  }

  function addToBasket() {
    basket.add({ slug: product.slug, name: product.name, config: fullConfig() })
    setAddedBuild(JSON.stringify(config))
    toast.success(
      <span>
        {product.name} added to your basket.{" "}
        <Link href="/basket" className="font-semibold underline underline-offset-2">
          View basket
        </Link>
      </span>,
    )
  }

  // A bespoke image or a dip: the workshop prices it, so unpriced choices don't block it.
  const bespoke = useMemo(() => quoteReasons(config, priceBook), [config, priceBook])
  const blocked = bespoke.length === 0 && pending.length > 0
  // Where this build reopens, e.g. after logging in; competition mode carries over.
  // Back to this build on this step, with the whole draft restored (logos aren't in the address).
  const builderUrl = `${builderAddress(config, stepId, competitionMode)}&resume=1`
  const deposit = price && !blocked ? helmetDeposit(price.total, config, chromeBaseCoatPrice(priceBook)) : null
  // Competition entries need at least one hydrographic film.
  const hasFilm = designHasHydroFilm(fullConfig(), priceBook)

  const returnTo = sketch ? "/helmet-builder/own-helmet" : builderUrl
  // Where the footer's main action (basket, checkout, quote) sits: the last step, after
  // Review, Confirm and Production. A competition entry is made from Review, as the
  // competition rules say.
  const actionHere = competitionMode ? stepId === "review" : !next

  return (
    <PricesHiddenContext.Provider value={sketch}>
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-start lg:gap-8">
      <div className="lg:sticky lg:top-24" data-design-reference={sketch || undefined}>
        <StudioPreview
          ref={previewRef}
          look={shownLook}
          modelId={shownModelId}
          templateSlug={product.slug}
          modelName={model?.name ?? "Helmet"}
          designLabel={paused ? "New templates coming soon" : `${getCategory(product.category).label} · ${product.name}`}
          design={plain ? null : design}
          visor={visor}
          onPickRegion={pickRegion}
          placing={Boolean(placingHere)}
          onPlace={placeItem}
          visorStrip={fittings.visorStrip}
          visorStripFilmUrl={fittings.visorStripFilmUrl}
          spoilerFinish={fittings.spoilerFinish}
          aeroMesh={aeroMesh}
        />
        <Button variant="outline" className="mt-3 w-full" onClick={() => go("exterior")} disabled={paused}>
          {config.model === "bell-kc7" ? "Customize trims, GrillZ & visor screws" : "Customize trims, vents & screws"}
        </Button>
      </div>

      {/* data-helmet-builder hides the floating chat buttons on phones (globals.css): they would cover the step buttons. */}
      <section ref={panelRef} data-helmet-builder aria-label="Build your helmet" className="flex min-w-0 scroll-mt-20 flex-col rounded-[1.75rem] border border-carbon/10 bg-card">
        <header className="flex items-start justify-between gap-3 px-5 pt-5 sm:px-6">
          <div className="min-w-0">
            <p className="eyebrow text-muted-foreground">{sketch ? "Design reference" : "Helmet builder"}</p>
            <h1 className="mt-1 truncate font-display text-3xl font-bold uppercase leading-none sm:text-4xl">{paused ? (model?.name ?? "Helmet builder") : product.name}</h1>
          </div>
          <p className="shrink-0 text-right">
            {paused ? (
              <>
                <span className="block font-display text-2xl font-bold uppercase leading-none sm:text-3xl">Soon</span>
                <span className="text-xs text-muted-foreground">New templates</span>
              </>
            ) : sketch ? (
              <>
                <span className="block font-display text-2xl font-bold uppercase leading-none sm:text-3xl">Sketch</span>
                <span className="text-xs text-muted-foreground">Sent with your request</span>
              </>
            ) : bespoke.length > 0 ? (
              <>
                <span className="block font-display text-2xl font-bold uppercase leading-none sm:text-3xl" aria-live="polite">
                  Bespoke
                </span>
                <span className="text-xs text-muted-foreground">Priced by our team</span>
              </>
            ) : (
              <>
                <span className="block font-display text-2xl font-bold leading-none sm:text-3xl" aria-live="polite">
                  {!blocked && price ? formatMoney(price.total) : "—"}
                </span>
                <span className="text-xs text-muted-foreground">{deposit !== null ? `Deposit ${formatMoney(deposit)}` : "Price so far"}</span>
              </>
            )}
          </p>
        </header>

        {!sketch && !paused && competition && (competition.accepting || competitionMode) && (
          <p className="mx-5 mt-3 flex items-center gap-2 rounded-xl bg-accent px-3 py-2 text-xs text-accent-foreground sm:mx-6">
            <Trophy className="size-4 shrink-0 text-brand-ink" aria-hidden />
            <span>
              <Link href="/competition" className="font-semibold underline underline-offset-2">
                {competition.title}
              </Link>
              {competition.accepting
                ? `: design your helmet with at least one hydrographic film, then enter it from the Review step. When you share it, tag both ${shareTags}.`
                : competition.opensLater
                  ? ": entries open soon. Design your helmet now and save it to enter later."
                  : ": entries have closed."}
            </span>
          </p>
        )}

        <BuilderStepper current={stepId} visited={visited} onSelect={go} steps={steps} isOpen={isOpen} />

        <div className="flex-1 space-y-5 px-5 py-5 sm:px-6" role="region" aria-labelledby="builder-step-title">
          {/* After a while designing (past the template, before the review), offer AI help. */}
          <AiHelpNudge engaged={!sketch && !paused && visited.size >= 4 && step.stage === "build" && stepId !== "review" && stepId !== "helmet"} />
          <div>
            <p className="text-xs font-medium text-muted-foreground">
              Step {index + 1} of {steps.length}
            </p>
            <h2 id="builder-step-title" className="font-display text-2xl font-bold uppercase leading-tight">
              {step.title}
            </h2>
            <p className="text-sm text-muted-foreground">
              {paused && stepId === "template" ? "New designs for our helmets are on their way." : competitionMode && stepId === "review" ? "Check everything, then enter it in the competition." : step.description}
            </p>
          </div>

          {stepId === "helmet" && (
            <div className="space-y-6">
              <StepHelmet models={models} config={{ ...config, model: shownModelId }} update={(changes) => (changes.model ? pickModel(changes.model) : update(changes))} />
              {!paused && <StepRoute priceBook={priceBook} config={config} update={update} />}
              {!paused && <StepSize model={model} config={config} update={update} />}
            </div>
          )}
          {stepId === "aero" && <StepAero aeroKits={aeroKits} priceBook={priceBook} config={config} update={update} />}
          {stepId === "template" &&
            (paused ? (
              <TemplatesPaused models={sketch ? [] : models} current={shownModelId} onModel={pickModel} />
            ) : (
              <StepTemplate products={products} value={product.slug} modelId={config.model} onChange={chooseTemplate} />
            ))}
          {(stepId === "colours" || stepId === "pinstripes") && (
            <RegionStep
              mode={stepId === "colours" ? "zones" : "pinstripe"}
              regions={regions}
              priceBook={priceBook}
              config={config}
              update={update}
              activeKey={activeZone}
              onActiveKey={setActiveZone}
              onBrush={setBrush}
              hasArtwork={Boolean(artworkUrl)}
              returnTo={returnTo}
              onImageUrl={onLogoUrl}
            />
          )}
          {stepId === "finish" && <StepFinish priceBook={priceBook} config={config} update={update} glossOnly={glossOnly} />}
          {stepId === "details" && <StepPersonalisation priceBook={priceBook} config={config} update={update} placing={placing} onPlace={setPlacing} />}
          {stepId === "logos" && (
            <StepLogos config={config} update={update} priceBook={priceBook} returnTo={returnTo} onLogoUrl={onLogoUrl} placing={placing} onPlace={setPlacing} />
          )}
          {stepId === "exterior" && <StepTrims priceBook={priceBook} config={config} update={update} />}
          {stepId === "visor" && <StepVisor visors={visors} config={config} update={update} />}
          {stepId === "visorStrip" && <StepVisorStrip priceBook={priceBook} config={config} update={update} />}
          {stepId === "confirm" && (
            <StepConfirm production={production} hasBasketItem={added} blocked={blocked} />
          )}
          {stepId === "production" && <StepProduction />}
          {stepId === "review" && (
            <>
              {competitionMode ? (
                // The retail price is shown here too, as the competition rules say; entering is free.
                <StepReview summary={summary} price={price} onEdit={go} competitionEntry />
              ) : (
                <StepReview summary={summary} price={price} onEdit={go} pending={bespoke.length > 0 ? [] : pending} bespoke={bespoke} deposit={deposit} chrome={config.baseCoat === "chrome"} />
              )}
              {competition?.accepting && !competitionMode && (
                <div className="flex flex-col gap-3 rounded-2xl border border-carbon/10 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm">
                    <span className="font-semibold">{competition.title}</span>
                    <span className="block text-muted-foreground">Free to enter. Entering again replaces your entry.</span>
                  </p>
                  <EnterCompetitionButton
                    competition={competition}
                    slug={product.slug}
                    productName={product.name}
                    getConfig={fullConfig}
                    summary={summary}
                    returnTo={builderUrl}
                    hasFilm={hasFilm}
                    onAddFilm={() => go("colours")}
                    getPreview={() => previewRef.current}
                  />
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <SaveDesignButton productSlug={product.slug} productName={product.name} config={config} />
                <StudioActions
                  shareUrl={`/helmet-builder?${configToSearchParams(config)}`}
                  imageName={`lucas-racing-${product.slug}.png`}
                  imageCaption={`${product.name} · ${model?.name ?? ""}`}
                  getPreviewSvg={() => previewRef.current?.querySelector("svg") ?? null}
                  imageUnavailableReason={
                    hasCustomParts(config) || design.regions.some((region) => region.maskUrl)
                      ? "Use Share link to include your 3D artwork and accessory colours. Illustrated image export does not show these yet."
                      : undefined
                  }
                />
              </div>
            </>
          )}
        </div>

        <footer className="sticky bottom-0 z-10 flex items-center gap-2 rounded-b-[1.75rem] border-t border-carbon/10 bg-card px-4 py-3 shadow-[0_-8px_20px_-14px_rgb(0_0_0/0.25)] sm:px-6">
          {previous ? (
            <Button variant="outline" onClick={() => go(previous.id)} aria-label={`Back to ${previous.label.toLowerCase()}`}>
              <ArrowLeft /> <span className="max-sm:sr-only">Back</span>
            </Button>
          ) : (
            <span />
          )}
          <span className="ml-auto" />
          {paused ? (
            // Nothing to order while templates are paused: only the helmet and template steps open.
            next ? (
              <Button size="lg" onClick={() => go(next.id)}>
                Next: {next.label} <ArrowRight />
              </Button>
            ) : (
              <Button size="lg" disabled>
                Templates coming soon
              </Button>
            )
          ) : !actionHere ? (
            // Every step leads on to the next; the order button waits on the last one.
            next ? (
              <Button size="lg" onClick={() => go(next.id)}>
                Next: {next.label} <ArrowRight />
              </Button>
            ) : (
              <span />
            )
          ) : sketch ? (
            <Button size="lg" onClick={() => document.getElementById(OWN_HELMET_FORM_ID)?.scrollIntoView({ behavior: "smooth", block: "start" })}>
              Done: fill in your request <ArrowDown />
            </Button>
          ) : competitionMode && competition ? (
            // From the competition page: the build is entered, not bought.
            competition.accepting ? (
              <EnterCompetitionButton
                primary
                competition={competition}
                slug={product.slug}
                productName={product.name}
                getConfig={fullConfig}
                summary={summary}
                returnTo={builderUrl}
                hasFilm={hasFilm}
                onAddFilm={() => go("colours")}
                getPreview={() => previewRef.current}
              />
            ) : (
              <Button size="lg" disabled>
                <Trophy /> {competition.opensLater ? "Entries open soon" : "Entries have closed"}
              </Button>
            )
          ) : bespoke.length > 0 ? (
            <RequestQuoteButton
              slug={product.slug}
              name={product.name}
              getConfig={fullConfig}
              summary={summary}
              returnTo={builderUrl}
            />
          ) : blocked || !price ? (
            // Only when the workshop has left a choice unpriced; the review above says which.
            <Button size="lg" disabled>
              <ShoppingBag /> Choose a priced option to order
            </Button>
          ) : added ? (
            <Button asChild size="lg">
              <Link href="/checkout">
                Go to checkout <ArrowRight />
              </Link>
            </Button>
          ) : (
            <Button size="lg" onClick={addToBasket}>
              <ShoppingBag /> Add to basket · {formatMoney(price.total)}
            </Button>
          )}
        </footer>
      </section>
    </div>
    </PricesHiddenContext.Provider>
  )
}
