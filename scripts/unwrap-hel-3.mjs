// Lays the Arai SKV-R (hel-3) shell out flat for templates. The artist's file has no usable
// layout: every little face covers the whole texture. This gives the shell the same layout as
// the Bell and the SK-6: cut along the centre line over the top and down the back, the two
// halves joined at the chin. Used by scripts/prepare-hel-3.mjs.
//
// One half is flattened with as little stretch as possible (as-rigid-as-possible) and mirrored,
// so left and right match exactly. Metres, y up, z forward, x = 0 the centre line.

/** Empty space left at the sheet's left and right edges, as a share of its width. */
const MARGIN = 24 / 4096
/** Half the gap between the two forehead corners, in metres of shell. */
const FOREHEAD_GAP = 0.012
const CENTRE = [0, 0.31, 0]

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a) => {
  const length = Math.hypot(...a) || 1
  return a.map((value) => value / length)
}

/** Pixels of each face seen from all round the helmet, front side only. */
function visibility(points, faces, normals) {
  const SIZE = 700
  const VIEWS = 90
  const seen = new Uint32Array(faces.length)
  for (let view = 0; view < VIEWS; view++) {
    const y = 1 - (2 * (view + 0.5)) / VIEWS
    const ring = Math.sqrt(1 - y * y)
    const toEye = [ring * Math.cos(view * 2.399963), y, ring * Math.sin(view * 2.399963)]
    const right = unit(cross(Math.abs(y) > 0.9 ? [1, 0, 0] : [0, 1, 0], toEye))
    const up = cross(toEye, right)
    const flat = points.map((point) => {
      const p = sub(point, CENTRE)
      return [SIZE / 2 + (dot(p, right) * SIZE) / 0.9, SIZE / 2 - (dot(p, up) * SIZE) / 0.9, dot(p, toEye)]
    })
    const depth = new Float32Array(SIZE * SIZE).fill(-9)
    const owner = new Int32Array(SIZE * SIZE).fill(-1)
    faces.forEach((face, index) => {
      const [a, b, c] = face.map((i) => flat[i])
      const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
      if (Math.abs(area) < 1e-9) return
      const facing = dot(normals[index], toEye) > 0.1
      for (let py = Math.ceil(Math.min(a[1], b[1], c[1])); py <= Math.max(a[1], b[1], c[1]); py++) {
        for (let px = Math.ceil(Math.min(a[0], b[0], c[0])); px <= Math.max(a[0], b[0], c[0]); px++) {
          const l1 = ((px - a[0]) * (c[1] - a[1]) - (py - a[1]) * (c[0] - a[0])) / area
          const l2 = ((b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0])) / area
          if (l1 < 0 || l2 < 0 || l1 + l2 > 1) continue
          const z = (1 - l1 - l2) * a[2] + l1 * b[2] + l2 * c[2]
          if (z <= depth[py * SIZE + px]) continue
          depth[py * SIZE + px] = z
          owner[py * SIZE + px] = facing ? index : -1
        }
      }
    })
    for (const index of owner) if (index >= 0) seen[index]++
  }
  return seen
}

const edgeKey = (a, b) => (a < b ? `${a}_${b}` : `${b}_${a}`)

/** The chosen faces grouped into pieces joined edge to edge, biggest first. */
function pieces(faces, chosen) {
  const parent = new Map(chosen.map((index) => [index, index]))
  const find = (x) => {
    while (parent.get(x) !== x) x = parent.get(x)
    return x
  }
  const byEdge = new Map()
  for (const index of chosen) {
    for (let k = 0; k < 3; k++) {
      const key = edgeKey(faces[index][k], faces[index][(k + 1) % 3])
      if (byEdge.has(key)) parent.set(find(byEdge.get(key)), find(index))
      else byEdge.set(key, index)
    }
  }
  const groups = new Map()
  for (const index of chosen) groups.set(find(index), [...(groups.get(find(index)) ?? []), index])
  return [...groups.values()].sort((a, b) => b.length - a.length)
}

/**
 * As-rigid-as-possible flattening. `fixed` pins a vertex's x and/or y (undefined = free).
 * Returns vertex → [x, y], y up.
 */
function flatten(points, faces, start, fixed, rounds) {
  const vertices = [...new Set(faces.flat())]
  const local = new Map(vertices.map((vertex, index) => [vertex, index]))
  const count = vertices.length
  const triangles = faces.map((face) => {
    const [a, b, c] = face.map((i) => points[i])
    const e = sub(b, a)
    const g = sub(c, a)
    const base = Math.hypot(...e)
    const shape = [[0, 0], [base, 0], [dot(g, e) / base, Math.hypot(...cross(e, g)) / base]]
    const weights = [0, 1, 2].map((k) => {
      const [p, q, r] = [shape[k], shape[(k + 1) % 3], shape[(k + 2) % 3]]
      const u = [p[0] - r[0], p[1] - r[1]]
      const v = [q[0] - r[0], q[1] - r[1]]
      const cot = (u[0] * v[0] + u[1] * v[1]) / Math.abs(u[0] * v[1] - u[1] * v[0]) / 2
      return Math.min(20, Math.max(0.02, cot))
    })
    return { corners: face.map((i) => local.get(i)), shape, weights }
  })
  const links = vertices.map(() => new Map())
  const diagonal = new Float64Array(count)
  for (const { corners, weights } of triangles) {
    for (let k = 0; k < 3; k++) {
      const [a, b, w] = [corners[k], corners[(k + 1) % 3], weights[k]]
      links[a].set(b, (links[a].get(b) ?? 0) + w)
      links[b].set(a, (links[b].get(a) ?? 0) + w)
      diagonal[a] += w
      diagonal[b] += w
    }
  }
  const around = links.map((map) => [...map])
  const result = [0, 1].map((axis) => Float64Array.from(vertices, (vertex) => fixed(vertex)?.[axis] ?? start(vertex)[axis]))
  const pinned = [0, 1].map((axis) => Uint8Array.from(vertices, (vertex) => (fixed(vertex)?.[axis] === undefined ? 0 : 1)))
  if (!pinned[1].includes(1)) pinned[1][0] = 1

  for (let round = 0; round < rounds; round++) {
    // 1. The best rotation for every triangle.
    const wanted = [new Float64Array(count), new Float64Array(count)]
    for (const { corners, shape, weights } of triangles) {
      let cos = 0
      let sin = 0
      const edges = [0, 1, 2].map((k) => {
        const j = (k + 1) % 3
        const [a, b, w] = [corners[k], corners[j], weights[k]]
        const [px, py] = [shape[k][0] - shape[j][0], shape[k][1] - shape[j][1]]
        const [qx, qy] = [result[0][a] - result[0][b], result[1][a] - result[1][b]]
        cos += w * (px * qx + py * qy)
        sin += w * (px * qy - py * qx)
        return [a, b, w, px, py]
      })
      const length = Math.hypot(cos, sin) || 1
      for (const [a, b, w, px, py] of edges) {
        const x = (w * (cos * px - sin * py)) / length
        const y = (w * (sin * px + cos * py)) / length
        wanted[0][a] += x
        wanted[0][b] -= x
        wanted[1][a] += y
        wanted[1][b] -= y
      }
    }
    // 2. The vertex positions that fit those rotations best (conjugate gradient).
    for (const axis of [0, 1]) {
      const x = result[axis]
      const pin = pinned[axis]
      const multiply = (v) =>
        Float64Array.from(v, (value, i) => {
          if (pin[i]) return 0
          let sum = diagonal[i] * value
          for (const [j, w] of around[i]) sum -= w * v[j]
          return sum
        })
      const first = multiply(x)
      const residual = wanted[axis].map((value, i) => (pin[i] ? 0 : value - first[i]))
      let direction = residual.map((value, i) => value / diagonal[i])
      let energy = residual.reduce((sum, value, i) => sum + value * direction[i], 0)
      const target = Math.max(energy * 1e-10, 1e-22)
      for (let step = 0; step < 250 && energy > target; step++) {
        const moved = multiply(direction)
        const alpha = energy / direction.reduce((sum, value, i) => sum + value * moved[i], 0)
        let next = 0
        for (let i = 0; i < count; i++) {
          x[i] += alpha * direction[i]
          residual[i] -= alpha * moved[i]
          next += (residual[i] * residual[i]) / diagonal[i]
        }
        const beta = next / energy
        direction = direction.map((value, i) => residual[i] / diagonal[i] + beta * value)
        energy = next
      }
    }
  }
  return new Map(vertices.map((vertex, index) => [vertex, [result[0][index], result[1][index]]]))
}

/** Gives the shell node's mesh a new, flat TEXCOORD_0. */
export function unwrapShell(document, node) {
  const [primitive] = node.getMesh().listPrimitives()
  const position = primitive.getAttribute("POSITION")
  const indices = primitive.getIndices()
  const matrix = node.getWorldMatrix()

  // The file splits vertices at every face; join them again by position.
  const points = []
  const ids = new Map()
  const pointOf = Array.from({ length: position.getCount() }, (_, i) => {
    const p = position.getElement(i, [])
    const key = p.map((value) => value.toFixed(5)).join()
    if (!ids.has(key)) {
      ids.set(key, points.length)
      points.push([0, 1, 2].map((k) => matrix[k] * p[0] + matrix[4 + k] * p[1] + matrix[8 + k] * p[2] + matrix[12 + k]))
    }
    return ids.get(key)
  })
  const corners = []
  for (let t = 0; t < indices.getCount(); t += 3) {
    const face = [0, 1, 2].map((c) => indices.getScalar(t + c))
    if (new Set(face.map((i) => pointOf[i])).size === 3) corners.push(face)
  }
  const faces = corners.map((face) => face.map((i) => pointOf[i]))
  const middle = (face) => [0, 1, 2].map((k) => (points[face[0]][k] + points[face[1]][k] + points[face[2]][k]) / 3)
  const normals = faces.map(([a, b, c]) => unit(cross(sub(points[b], points[a]), sub(points[c], points[a]))))

  // The painted outside, then the recessed strip round the eyeport that sits behind the visor.
  const seen = visibility(points, faces, normals)
  const outside = faces.flatMap((face, i) => (seen[i] > 2 && dot(normals[i], unit(sub(middle(face), CENTRE))) > 0.2 ? [i] : []))
  const [shell, recess] = pieces(faces, outside)

  const rightHalf = (list) => list.filter((i) => middle(faces[i])[0] > 0)
  let half = rightHalf(shell)
  // Slivers of the step down to the recess hang off the shell's edge there; take them off.
  for (;;) {
    const uses = new Map()
    for (const i of half) for (let k = 0; k < 3; k++) {
      const key = edgeKey(faces[i][k], faces[i][(k + 1) % 3])
      uses.set(key, (uses.get(key) ?? 0) + 1)
    }
    const kept = half.filter((i) => {
      const [x, y, z] = middle(faces[i])
      if (x < 0.19 || y < 0.23 || y > 0.4 || z < -0.07 || z > 0.2) return true
      return [0, 1, 2].filter((k) => uses.get(edgeKey(faces[i][k], faces[i][(k + 1) % 3])) === 1).length < 2
    })
    if (kept.length === half.length) break
    half = kept
  }
  half = pieces(faces, half)[0]

  // Start from the half seen from its side, like a map of a hemisphere, then relax it.
  const start = (vertex) => {
    const p = sub(points[vertex], CENTRE)
    const angle = Math.acos(p[0] / Math.hypot(...p))
    const around = Math.hypot(p[1], p[2]) || 1
    return [(-p[2] / around) * angle * 0.26 + 0.4, (p[1] / around) * angle * 0.26]
  }
  const onCentre = (vertex) => Math.abs(points[vertex][0]) < 1e-4
  const chin = (vertex) => onCentre(vertex) && points[vertex][2] > 0 && points[vertex][1] < 0.28
  const halfFaces = half.map((i) => faces[i])
  const forehead = [...new Set(halfFaces.flat())]
    .filter((vertex) => onCentre(vertex) && points[vertex][1] > 0.3)
    .reduce((best, vertex) => (points[vertex][2] > points[best][2] ? vertex : best))
  const main = flatten(points, halfFaces, start, (vertex) => (vertex === forehead ? [FOREHEAD_GAP] : chin(vertex) ? [0] : undefined), 1200)

  // The recess continues the design around it: its edge follows the shell's, the rest relaxes.
  const nearest = (map, p) => {
    let best = null
    let distance = Infinity
    for (const [vertex, flat] of map) {
      const d = Math.hypot(...sub(points[vertex], p))
      if (d < distance) [best, distance] = [flat, d]
    }
    return [best, distance]
  }
  const recessFaces = rightHalf(recess).map((i) => faces[i])
  const anchors = new Map()
  for (const vertex of new Set(recessFaces.flat())) {
    const [flat, distance] = nearest(main, points[vertex])
    if (distance < 0.008) anchors.set(vertex, flat)
    else if (chin(vertex)) anchors.set(vertex, [0])
  }
  const behind = flatten(points, recessFaces, (vertex) => nearest(main, points[vertex])[0], (vertex) => anchors.get(vertex), 300)

  // Sheet coordinates: full width, centred, v down, the other half mirrored.
  const all = [...main.values()]
  const scale = (0.5 - MARGIN) / Math.max(...all.map((p) => p[0]))
  const centreY = (Math.max(...all.map((p) => p[1])) + Math.min(...all.map((p) => p[1]))) / 2
  const toSheet = ([x, y], side) => [0.5 + side * x * scale, 0.5 - (y - centreY) * scale]
  const mirrored = (map) => {
    const grid = new Map()
    const cell = (p, d = [0, 0, 0]) => p.map((value, k) => Math.round(value * 5000) + d[k]).join()
    for (const [vertex, flat] of map) grid.set(cell(points[vertex]), flat)
    return (vertex, side) => {
      if (side > 0) return map.get(vertex)
      const p = [-points[vertex][0], points[vertex][1], points[vertex][2]]
      for (const a of [0, -1, 1]) for (const b of [0, -1, 1]) for (const c of [0, -1, 1]) {
        const found = grid.get(cell(p, [a, b, c]))
        if (found) return found
      }
      return undefined
    }
  }
  const onMain = mirrored(main)
  const onRecess = mirrored(behind)
  const trimmed = new Set(rightHalf(shell).filter((i) => !half.includes(i)).map((i) => middle(faces[i]).map((value) => value.toFixed(3)).join()))
  const shellSet = new Set(shell)
  const recessSet = new Set(recess)
  const cornerSheet = faces.map((face, i) => {
    const centre = middle(face)
    const side = centre[0] >= 0 ? 1 : -1
    const isTrimmed = trimmed.has([Math.abs(centre[0]), centre[1], centre[2]].map((value) => value.toFixed(3)).join())
    const lookup = shellSet.has(i) && !isTrimmed ? onMain : recessSet.has(i) ? onRecess : null
    const flat = lookup && face.map((vertex) => lookup(vertex, side))
    if (flat?.every(Boolean)) return flat.map((p) => toSheet(p, side))
    // Rims, slots and undersides: one colour, taken from the nearest bit of shell.
    const [p] = nearest(main, [Math.abs(centre[0]), centre[1], centre[2]])
    return [0, 1, 2].map(() => toSheet(p, side))
  })

  // Write it back, splitting vertices only where the flat layout is cut.
  const made = new Map()
  const source = []
  const uv = []
  const order = corners.flatMap((face, i) =>
    face.map((vertex, c) => {
      const flat = cornerSheet[i][c]
      const key = `${vertex}_${flat[0].toFixed(6)}_${flat[1].toFixed(6)}`
      if (!made.has(key)) {
        made.set(key, source.length)
        source.push(vertex)
        uv.push(...flat)
      }
      return made.get(key)
    }),
  )
  const buffer = document.getRoot().listBuffers()[0]
  for (const semantic of primitive.listSemantics()) {
    const old = primitive.getAttribute(semantic)
    if (semantic.startsWith("TEXCOORD_")) {
      primitive.setAttribute(semantic, null)
      continue
    }
    const size = old.getElementSize()
    const array = new Float32Array(source.length * size)
    source.forEach((vertex, i) => array.set(old.getElement(vertex, []), i * size))
    primitive.setAttribute(semantic, document.createAccessor().setType(old.getType()).setArray(array).setBuffer(buffer))
  }
  primitive.setAttribute("TEXCOORD_0", document.createAccessor().setType("VEC2").setArray(new Float32Array(uv)).setBuffer(buffer))
  primitive.setIndices(document.createAccessor().setType("SCALAR").setArray(new Uint32Array(order)).setBuffer(buffer))
  console.log(`Unwrapped the shell: ${shell.length} outside faces, ${recess.length} behind the visor, ${trimmed.size} slivers trimmed each side.`)
}
