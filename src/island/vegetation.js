import * as THREE from 'three'
import { rng } from './terrain.js'

// Plant palettes (sRGB).
const SHRUB_GREENS = ['#5d7d34', '#71903c', '#4b6a30', '#8ea04c', '#64793f', '#98a866', '#557035']
const SILVER = ['#a1ad94', '#b2baa4', '#93a08a']
const FLOWER = ['#e0b836', '#e8c64a', '#d6a530']
const GRASS_DRY = ['#ffffff', '#f3e9d6', '#e9dcc0', '#fff4dc']
const GRASS_GREEN = ['#b7c48a', '#a4b47a', '#c5c98e']

const pick = (rand, list) => new THREE.Color(list[Math.floor(rand() * list.length)])

/**
 * Where every plant goes. Returns plain lists for the renderers:
 *   trees:   grown by ezTree.js   { kind, p, scale, rot, seed }
 *   foliage: leafy volumes        { p, r, color }  (filled with leaf cards)
 *   flowers: blossom clusters     { p, size, color }
 *   tufts:   grass tufts          { p, scale, rot, lean, color }
 *   rocks:   boulders             { p, scale }
 */
export function growVegetation(T, seed = 7) {
  const rand = rng(seed * 31 + 5)
  const trees = [], foliage = [], flowers = [], tufts = [], rocks = []
  const v3 = (x, y, z) => new THREE.Vector3(x, y, z)
  const ground = (x, z, sink = 0.08) => v3(x, T.height(x, z) - sink, z)
  const plant = (kind, x, z, scale) =>
    trees.push({ kind, p: ground(x, z), scale, rot: rand() * Math.PI * 2, seed: Math.floor(rand() * 1e9) })

  // A shrub: a mound of leafy volumes; some carry yellow flowers.
  function shrub(x, z, s, palette) {
    const n = 7 + Math.floor(rand() * 10)
    for (let i = 0; i < n; i++) {
      const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * s
      const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d
      const r = s * (0.3 + rand() * 0.3)
      foliage.push({ p: v3(px, T.height(px, pz) + r * 0.55, pz), r, color: pick(rand, palette) })
    }
    if (rand() < 0.15) {
      const y = T.height(x, z)
      for (let i = 0; i < 10; i++) {
        const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * s * 1.1
        flowers.push({ p: v3(x + Math.cos(a) * d, y + s * (0.6 + rand() * 0.5), z + Math.sin(a) * d), size: 0.22 + rand() * 0.12, color: pick(rand, FLOWER) })
      }
    }
  }

  // ---- Place it all -------------------------------------------------------------
  // Grove trees: a close group in the planting zone.
  const spots = []
  for (let tries = 0; spots.length < 4 && tries < 400; tries++) {
    const p = T.randomTop(rand, 0.25)
    if (T.green(p.x, p.z) > 0.8 && spots.every((q) => q.distanceTo(p) > 1.4 && q.distanceTo(p) < 4.5)) spots.push(p)
  }
  spots.forEach((p, i) => plant('grove', p.x, p.z, 0.85 + rand() * 0.3 + (i === 0 ? 0.2 : 0)))

  // One airy tree on the dry slope.
  for (let tries = 0; tries < 400; tries++) {
    const p = T.randomTop(rand, 0.2)
    if (p.x > 6 && T.green(p.x, p.z) < 0.05 && T.path(p.x, p.z) < 0.05) { plant('savanna', p.x, p.z, 1); break }
  }

  // Twiggy bushes on the dry grass.
  for (let n = 0, tries = 0; n < 6 && tries < 600; tries++) {
    const p = T.randomTop(rand, 0.08)
    if (T.green(p.x, p.z) < 0.1 && T.path(p.x, p.z) < 0.05) { plant('twig', p.x, p.z, 0.9 + rand() * 0.5); n++ }
  }

  // Shrubs fill the planting zone; a few strays out on the grass.
  for (let n = 0, tries = 0; n < 220 && tries < 8000; tries++) {
    const p = T.randomTop(rand, 0.03)
    const g = T.green(p.x, p.z)
    if (rand() < g * g || (rand() < 0.015 && T.path(p.x, p.z) < 0.05)) {
      shrub(p.x, p.z, 0.35 + rand() * 0.45, rand() < 0.2 ? SILVER : SHRUB_GREENS)
      n++
    }
  }

  // A boulder in among the shrubs.
  for (let tries = 0; tries < 300; tries++) {
    const p = T.randomTop(rand, 0.3)
    if (T.green(p.x, p.z) > 0.6 && spots.every((q) => q.distanceTo(p) > 1.5)) {
      rocks.push({ p: v3(p.x, p.y + 0.25, p.z), scale: 0.75 })
      break
    }
  }

  // Grass tufts everywhere but the path; dry straw on the open ground, greener in the planting.
  for (let tries = 0; tufts.length < 9000 && tries < 40000; tries++) {
    const p = T.randomTop(rand, 0.005)
    if (rand() < T.path(p.x, p.z) * 1.3) continue
    const g = T.green(p.x, p.z)
    if (g > 0.5 && rand() < 0.6) continue // shrubs take over the planting zone
    tufts.push({
      p,
      scale: (g > 0.5 ? 0.25 : 0.45) + rand() * (g > 0.5 ? 0.25 : 0.4) + 0.15 * T.smooth(4, 11, p.x),
      rot: rand() * Math.PI * 2,
      lean: T.normal(p.x, p.z),
      color: pick(rand, g > 0.5 ? GRASS_GREEN : GRASS_DRY),
    })
  }

  return { trees, foliage, flowers, tufts, rocks }
}
