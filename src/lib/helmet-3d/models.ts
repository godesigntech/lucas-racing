import type { HelmetModelId } from "@/types/helmet"

export interface Helmet3dModel {
  /** Optimised .glb served from /public. */
  url: string
  /** True while using a stand-in scan rather than a model with separate parts. */
  placeholder: boolean
}

/** Helmets we can show in 3D (scripts/prepare-bell-kc7.mjs, scripts/prepare-arai-sk6.mjs). */
export const helmet3dModels: Partial<Record<HelmetModelId, Helmet3dModel>> = {
  "bell-kc7": { url: "/models/bell-kc7.glb?v=kc7-artist-4", placeholder: false },
  "arai-sk6": { url: "/models/arai-sk6.glb?v=sk6-artist-6", placeholder: false },
  // Arai SKV-R. No templates yet: shown in 3D while templates are paused (scripts/prepare-hel-3.mjs).
  "hel-3": { url: "/models/hel-3.glb?v=hel3-artist-1", placeholder: false },
}

/** Which helmet a model file belongs to (visor stickers are cut to each helmet's template). */
export function modelIdForUrl(url: string): HelmetModelId | undefined {
  return (Object.entries(helmet3dModels) as [HelmetModelId, Helmet3dModel][]).find(([, model]) => model.url === url)?.[0]
}

export function get3dModel(modelId: HelmetModelId | undefined): Helmet3dModel | undefined {
  return modelId ? helmet3dModels[modelId] : undefined
}

/** The first of a product's helmets that has a 3D model. */
export function first3dModel(modelIds: HelmetModelId[]): { id: HelmetModelId; model: Helmet3dModel } | undefined {
  for (const id of modelIds) {
    const model = helmet3dModels[id]
    if (model) return { id, model }
  }
  return undefined
}
