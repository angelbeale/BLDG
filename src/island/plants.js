import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { growTree, varyPreset, PRESETS } from './ezTree.js'
import { rng } from './terrain.js'

const Y = new THREE.Vector3(0, 1, 0)

/**
 * Grow every tree and bush, placed on the island. Returns merged geometries:
 *   wood:   all trunks and branches
 *   leaves: { [texture]: leaf cards }  (one mesh per leaf texture)
 */
export function buildTrees(trees) {
  const wood = [], leaves = {}
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3()
  for (const t of trees) {
    const r = rng(t.seed)
    const preset = PRESETS[t.kind]
    const g = growTree(varyPreset(preset, r), r)
    m.compose(t.p, q.setFromAxisAngle(Y, t.rot), s.setScalar(t.scale))
    wood.push(g.wood.applyMatrix4(m))
    ;(leaves[preset.texture] ??= []).push(g.leaves.applyMatrix4(m))
  }
  const merged = {}
  for (const [k, list] of Object.entries(leaves)) merged[k] = mergeGeometries(list)
  return { wood: wood.length ? mergeGeometries(wood) : null, leaves: merged }
}

/**
 * Fill leafy volumes with leaf cards: each volume (a lumpy ball of radius r) gets
 * cards scattered through it, mostly near its surface, turned every which way.
 * Every card is lit as if it were the surface of its ball (normals point outward),
 * so a shrub reads as a soft, dense mass made of leaves.
 */
export function buildCardCloud(volumes, { cardSize = 0.34, perArea = 22, seed = 1, minCards = 6 } = {}) {
  const rand = rng(seed)
  const pos = [], nor = [], uv = [], col = []
  const dir = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Color()
  const q = new THREE.Quaternion(), e = new THREE.Euler()
  const corner = new THREE.Vector3()
  const CORNERS = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]

  for (const v of volumes) {
    const count = Math.max(minCards, Math.round(perArea * 4 * Math.PI * v.r * v.r))
    for (let i = 0; i < count; i++) {
      // Direction from the centre, and depth: most cards near the skin, some inside.
      dir.set(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1)
      if (dir.lengthSq() > 1 || dir.lengthSq() < 1e-4) { i--; continue }
      dir.normalize()
      const depth = 0.55 + 0.45 * Math.sqrt(rand())
      const centre = v.p.clone().addScaledVector(dir, v.r * depth).multiply(new THREE.Vector3(1, 1, 1))
      centre.y = v.p.y + (centre.y - v.p.y) * 0.85 // slightly squat
      const size = cardSize * (0.75 + rand() * 0.5) * Math.min(1, 0.6 + v.r)
      q.setFromEuler(e.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI))
      // Soft-volume lighting: the ball's outward direction, tipped toward the sky.
      n.copy(dir).lerp(Y, 0.25).normalize()
      // Darker deep inside and underneath; a little variation card to card.
      const k = (0.6 + 0.4 * depth + 0.15 * dir.y) * (0.9 + rand() * 0.2)
      c.copy(v.color).multiplyScalar(k)
      for (const idx of [0, 1, 2, 0, 2, 3]) {
        const [x, y] = CORNERS[idx]
        corner.set(x * size, y * size, 0).applyQuaternion(q).add(centre)
        pos.push(corner.x, corner.y, corner.z)
        nor.push(n.x, n.y, n.z)
        uv.push(x + 0.5, y + 0.5)
        col.push(c.r, c.g, c.b)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  return g
}
