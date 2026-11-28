// Draws a helmet's UV guide for designers: the shell's surface laid flat, as it sits on
// the square texture the 3D model uses, so a design drawn on it maps onto the helmet with
// no fitting or stretching.
//
//   node scripts/make-uv-guide.mjs arai-sk6 [out.svg]
//
// Writes a 4096 × 4096 SVG: grey background, every UV triangle of the shell (and the SK-6's rim
// strips) in white with a dark outline, and notes. Taken from the model's "Shell" mesh UVs (public/models/<model>.glb).

import { writeFileSync } from "node:fs"

import { NodeIO } from "@gltf-transform/core"
import { ALL_EXTENSIONS } from "@gltf-transform/extensions"
import { MeshoptDecoder } from "meshoptimizer"

const model = process.argv[2] ?? "arai-sk6"
const out = process.argv[3] ?? `assets/${model}/${model}-uv-guide.svg`
const SIZE = 4096

await MeshoptDecoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder })
const document = await io.read(`public/models/${model}.glb`)
const shell = document.getRoot().listNodes().find((node) => node.getName() === "Shell")
if (!shell) throw new Error(`No "Shell" mesh in ${model}.glb`)

// 1. Every UV triangle of the shell, as the Bell guide draws them.
const triangles = []
for (const primitive of shell.getMesh().listPrimitives()) {
  const uv = primitive.getAttribute("TEXCOORD_0")
  const indices = primitive.getIndices()
  for (let t = 0; t < indices.getCount() / 3; t++) {
    const p = [0, 1, 2].map((c) => uv.getElement(indices.getScalar(t * 3 + c), []).map((value) => +(value * SIZE).toFixed(1)))
    const doubled = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0])
    if (Math.abs(doubled) > 0.01) triangles.push(p)
  }
}
const pathData = triangles.map((p) => `M${p[0][0]} ${p[0][1]}L${p[1][0]} ${p[1][1]}L${p[2][0]} ${p[2][1]}Z`).join("")
const shapes = triangles

// 4. Where the shell is, for the notes.
let [x0, y0, x1, y1] = [SIZE, SIZE, 0, 0]
for (const loop of shapes) for (const [x, y] of loop) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)]
const names = { "arai-sk6": "Arai SK-6", "bell-kc7": "Bell KC7" }
const label = (x, y, text, size = 44, anchor = "middle", fill = "#1b1d1c", weight = 700) =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" fill="${fill}">${text}</text>`
const notes = [
  `${names[model] ?? model} UV guide · ${SIZE} × ${SIZE} px · the square texture the 3D helmet uses`,
  "Draw inside the white shapes. Everything outside them never shows. Delete this guide layer before export.",
  "Run artwork about 20 px past every white edge (bleed). No outline strokes. Flat vector colours. Transparent background.",
  "Where the two halves join (centre top and centre back) every band must meet at the same height on both sides.",
  "One flat colour per zone (base, main panels, second colour, lines) so customers can recolour each one.",
]

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}" font-family="Arial, Helvetica, sans-serif">
<rect width="${SIZE}" height="${SIZE}" fill="#8d8d8d"/>
<g id="guide-notes">
${notes.map((note, i) => label(SIZE / 2, 150 + i * 70, note, i === 0 ? 60 : 40, "middle", i === 0 ? "#ffffff" : "#f1f1f1", i === 0 ? 700 : 400)).join("\n")}
</g>
<defs><path id="uv-pieces" d="${pathData}" stroke-linejoin="round"/></defs>
<use href="#uv-pieces" fill="#1b1d1c" stroke="#1b1d1c" stroke-width="10"/>
<use href="#uv-pieces" fill="#ffffff" stroke="#ffffff" stroke-width="1.5"/>
<g id="info">
${label(SIZE / 2, SIZE - 220, `Shell area: x ${Math.round(x0)}–${Math.round(x1)}, y ${Math.round(y0)}–${Math.round(y1)} px`, 40, "middle", "#ffffff", 400)}
</g>
</svg>
`
writeFileSync(out, svg)
console.log(`${out}: ${triangles.length} triangles, shell area x ${Math.round(x0)}–${Math.round(x1)}, y ${Math.round(y0)}–${Math.round(y1)}, ${(svg.length / 1024).toFixed(0)} KB`)
