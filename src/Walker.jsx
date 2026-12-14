import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { input } from './input.js'

const EYE = 1.6         // m: feet to eyes
const RADIUS = 0.3      // m: how close you get to a wall
const STEP = 0.45       // m: tallest step you walk up without jumping
const WALK = 1.6        // m/s
const RUN = 3.6         // m/s (Shift)
const ACCEL = 10        // how quickly you reach walking speed (1/s)
const GRAVITY = 9.81
const LOOK = 0.0035     // rad per pixel of drag
const KEY_TURN = 1.8    // rad/s with Q/E
const PITCH_LIMIT = 1.45
const SNAP = 1.0        // m: how far above the spawn point to look for its floor
const BODY_HEIGHTS = [STEP + 0.05, 1.0, 1.7] // heights (from the feet) that walls are tested at

const ray = new THREE.Raycaster()
ray.firstHitOnly = true
const DOWN = new THREE.Vector3(0, -1, 0)
const origin = new THREE.Vector3()
const dir = new THREE.Vector3()
const euler = new THREE.Euler(0, 0, 0, 'YXZ')

const held = (...codes) => codes.some((c) => input.keys[c])

function hitDistance(colliders, from, direction, far) {
  ray.set(from, direction)
  ray.far = far
  const hit = ray.intersectObjects(colliders, false)[0]
  return hit ? hit.distance : Infinity
}

// Is the body blocked moving `dist` metres along the unit vector `d`?
function blocked(colliders, feet, d, dist) {
  return BODY_HEIGHTS.some((h) => {
    origin.set(feet.x, feet.y + h, feet.z)
    return hitDistance(colliders, origin, d, dist + RADIUS) < dist + RADIUS
  })
}

export default function Walker({ colliders, spawn, onMove }) {
  const { camera, gl, scene } = useThree()
  const state = useRef(null)
  const coll = useRef(colliders)
  coll.current = colliders

  const respawn = () => {
    // Stand on the floor at the spawn point, even if its height is a little off
    // (up to SNAP metres too low, e.g. inside a raised floor slab).
    const feet = new THREE.Vector3(...spawn.position)
    if (colliders.length) {
      origin.set(feet.x, feet.y + SNAP, feet.z)
      const d = hitDistance(colliders, origin, DOWN, SNAP + 1)
      if (d < Infinity) feet.y = origin.y - d
    }
    state.current = {
      feet,
      vel: new THREE.Vector3(),
      vy: 0,
      grounded: false,
      yaw: THREE.MathUtils.degToRad(spawn.yaw ?? 0),
      pitch: 0,
    }
  }
  if (!state.current) respawn()
  // Back to the start when the house changes or its collision meshes arrive.
  useEffect(respawn, [spawn, colliders])

  // With ?debug, window.bldg.teleport(x, y, z, yaw, pitch) jumps anywhere (degrees).
  useEffect(() => {
    if (!new URLSearchParams(location.search).has('debug')) return
    window.bldg = {
      // freeze: hold the camera there (no walking or gravity), for looking around from the air
      teleport(x, y, z, yaw = 0, pitch = 0, freeze = false) {
        const s = state.current
        s.feet.set(x, y, z); s.vel.set(0, 0, 0); s.vy = 0; s.grounded = false; s.frozen = freeze
        s.yaw = THREE.MathUtils.degToRad(yaw); s.pitch = THREE.MathUtils.degToRad(pitch)
      },
      // Distances to the nearest collider from where you stand: ahead/behind/left/right
      // at each body height, and down to the floor.
      probe() {
        const s = state.current, out = { colliders: coll.current.length, feet: s.feet.toArray().map((v) => +v.toFixed(2)) }
        const sin = Math.sin(s.yaw), cos = Math.cos(s.yaw)
        const dirs = { ahead: [-sin, 0, -cos], behind: [sin, 0, cos], left: [-cos, 0, sin], right: [cos, 0, -sin] }
        for (const [k, d] of Object.entries(dirs)) {
          out[k] = BODY_HEIGHTS.map((h) => {
            origin.set(s.feet.x, s.feet.y + h, s.feet.z)
            return +hitDistance(coll.current, origin, dir.set(...d), 50).toFixed(2)
          })
        }
        origin.set(s.feet.x, s.feet.y + STEP, s.feet.z)
        out.floorBelow = +(STEP - hitDistance(coll.current, origin, DOWN, 200)).toFixed(3)
        return out
      },
      // What is at this point of the screen (pixels)? Mesh name, material and distance.
      pick(px, py) {
        const r = gl.domElement.getBoundingClientRect()
        const p = new THREE.Raycaster()
        p.setFromCamera({ x: ((px - r.left) / r.width) * 2 - 1, y: -((py - r.top) / r.height) * 2 + 1 }, camera)
        const hit = p.intersectObject(scene, true)[0]
        if (!hit) return null
        const g = hit.object.geometry, f = hit.face
        const corner = (i) => ({
          p: [g.attributes.position.getX(i), g.attributes.position.getY(i), g.attributes.position.getZ(i)].map((v) => +v.toFixed(2)),
          uv: g.attributes.uv && [g.attributes.uv.getX(i), g.attributes.uv.getY(i)].map((v) => +v.toFixed(3)),
        })
        return { mesh: hit.object.name, material: hit.object.material?.name, distance: +hit.distance.toFixed(2), triangle: [f.a, f.b, f.c].map(corner) }
      },
    }
  }, [])

  // Drag to look (mouse, pen or one finger).
  useEffect(() => {
    const el = gl.domElement
    let last = null
    const down = (e) => {
      last = { x: e.clientX, y: e.clientY, id: e.pointerId }
      el.setPointerCapture(e.pointerId)
      el.focus()
    }
    const move = (e) => {
      if (!last || e.pointerId !== last.id) return
      const s = state.current
      s.yaw -= (e.clientX - last.x) * LOOK
      s.pitch = THREE.MathUtils.clamp(s.pitch - (e.clientY - last.y) * LOOK, -PITCH_LIMIT, PITCH_LIMIT)
      last.x = e.clientX
      last.y = e.clientY
    }
    const up = (e) => { if (last && e.pointerId === last.id) last = null }
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
    }
  }, [gl])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    if (input.reset) { input.reset = false; respawn() }
    const s = state.current
    if (s.frozen) {
      camera.position.set(s.feet.x, s.feet.y + EYE, s.feet.z)
      camera.quaternion.setFromEuler(euler.set(s.pitch, s.yaw, 0))
      return
    }

    // Turn with Q / E as well as dragging.
    s.yaw += (held('KeyQ') - held('KeyE')) * KEY_TURN * dt

    // Wanted velocity from keys and joystick.
    let fwd = held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown') + input.joy.y
    let side = held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft') + input.joy.x
    const len = Math.hypot(fwd, side)
    if (len > 1) { fwd /= len; side /= len }
    const speed = held('ShiftLeft', 'ShiftRight') ? RUN : WALK
    const sin = Math.sin(s.yaw), cos = Math.cos(s.yaw)
    const wantX = (-sin * fwd + cos * side) * speed
    const wantZ = (-cos * fwd - sin * side) * speed
    const k = 1 - Math.exp(-ACCEL * dt)
    s.vel.x += (wantX - s.vel.x) * k
    s.vel.z += (wantZ - s.vel.z) * k

    // Horizontal move, one axis at a time so you slide along walls.
    if (colliders.length) {
      for (const axis of ['x', 'z']) {
        const step = s.vel[axis] * dt
        if (!step) continue
        dir.set(0, 0, 0)[axis] = Math.sign(step)
        if (blocked(colliders, s.feet, dir, Math.abs(step))) s.vel[axis] = 0
        else s.feet[axis] += step
      }
    } else {
      s.feet.x += s.vel.x * dt
      s.feet.z += s.vel.z * dt
    }

    // Vertical: find the floor below (or a step up to STEP above) and stand on it.
    origin.set(s.feet.x, s.feet.y + STEP, s.feet.z)
    const toFloor = colliders.length ? hitDistance(colliders, origin, DOWN, 200) : Infinity
    // Past the edge of the model there is still ground: the level you started on.
    const floorY = toFloor === Infinity ? spawn.position[1] : origin.y - toFloor
    if (s.grounded && floorY > s.feet.y - STEP) {
      // On the ground: follow it up and down steps.
      s.feet.y = floorY
      s.vy = 0
    } else {
      s.vy -= GRAVITY * dt
      s.feet.y += s.vy * dt
      s.grounded = s.feet.y <= floorY
      if (s.grounded) { s.feet.y = floorY; s.vy = 0 }
    }
    if (s.feet.y < -50) respawn() // fell off the world

    camera.position.set(s.feet.x, s.feet.y + EYE, s.feet.z)
    euler.set(s.pitch, s.yaw, 0)
    camera.quaternion.setFromEuler(euler)
    onMove?.(s)
  })

  return null
}
