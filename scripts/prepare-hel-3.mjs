// Turns the 3D artist's Arai SKV-R (the third helmet, id hel-3) into the file the website loads: the shell
// split out of the artist's combined body mesh and named what the code looks for, the
// visor named, textures shrunk to web size, and the whole file compressed.
//
// Run again whenever the artist sends a new version:
//   node scripts/prepare-hel-3.mjs "D:/downloads/Helmet3.glb"

import { NodeIO, PropertyType } from "@gltf-transform/core"
import { ALL_EXTENSIONS, EXTMeshoptCompression } from "@gltf-transform/extensions"
import { dedup, prune, quantize, reorder, textureCompress, weld } from "@gltf-transform/functions"
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer"
import sharp from "sharp"

import { unwrapShell } from "./unwrap-hel-3.mjs"

const [source, target = "public/models/hel-3.glb"] = process.argv.slice(2)
if (!source) throw new Error("Usage: node scripts/prepare-hel-3.mjs <artist file.glb> [output.glb]")

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder })
const document = await io.read(source)
const root = document.getRoot()
const scene = root.getDefaultScene() ?? root.listScenes()[0]

function findNode(name) {
  const node = root.listNodes().find((item) => item.getName().trim() === name)
  if (!node) throw new Error(`The model has no node called "${name}".`)
  return node
}

// The artist's "Cube" is the shell, its rubber trims and the lining in one mesh, one
// material each. The viewer paints the node called "Shell", so each becomes its own part.
const body = findNode("Cube")
const pieces = { Material: "Shell", "Black Rubber": "RubberBase", Fabric: "Interior" }
for (const primitive of body.getMesh().listPrimitives()) {
  const material = primitive.getMaterial()?.getName() ?? ""
  const name = pieces[material] ?? `Body_${material.replace(/\W+/g, "_")}`
  const node = document
    .createNode(name)
    .setTranslation(body.getTranslation())
    .setRotation(body.getRotation())
    .setScale(body.getScale())
    .setMesh(document.createMesh(name).addPrimitive(primitive))
  // The shell is painted per helmet: its own material, so the spoiler sharing it stays as drawn.
  if (name === "Shell") primitive.setMaterial(primitive.getMaterial().clone().setName("Shell"))
  scene.addChild(node)
}
if (!root.listNodes().some((node) => node.getName() === "Shell")) throw new Error('The body mesh has no "Material" part to use as the shell.')
unwrapShell(document, findNode("Shell"))
body.getMesh().dispose()
body.dispose()

/** Artist's name → the name the code looks for. Everything else keeps the artist's look. */
const renames = { "Helmet.003": "Visor", "Helmet.001": "TopFin" }
for (const [from, to] of Object.entries(renames)) findNode(from).setName(to)

await document.transform(
  weld(),
  // Textures arrive at print size (up to 6 MB each); 1024 px is plenty on screen.
  textureCompress({ encoder: sharp, targetFormat: "webp", resize: [1024, 1024], quality: 85 }),
  dedup({ propertyTypes: [PropertyType.ACCESSOR, PropertyType.TEXTURE, PropertyType.MATERIAL] }),
  prune({ keepAttributes: true }),
  reorder({ encoder: MeshoptEncoder }),
  // UVs stay as exact floats, so templates can be cut against the shell later.
  quantize({ pattern: /^(POSITION|NORMAL)(_\d+)?$/, quantizePosition: 14, quantizeNormal: 12 }),
)
document.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })

await io.write(target, document)

let triangles = 0
for (const mesh of root.listMeshes()) for (const primitive of mesh.listPrimitives()) triangles += (primitive.getIndices()?.getCount() ?? 0) / 3
console.log(`Wrote ${target}: ${root.listNodes().length} parts, ${Math.round(triangles).toLocaleString()} triangles.`)
console.log(root.listNodes().map((node) => node.getName()).join(", "))
