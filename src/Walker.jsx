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
  const { camera, gl } = useThree()
  const state = useRef(null)

  const respawn = () => {
    state.current = {
      feet: new THREE.Vector3(...spawn.position),
      vel: new THREE.Vector3(),
      vy: 0,
      grounded: false,
      yaw: THREE.MathUtils.degToRad(spawn.yaw ?? 0),
      pitch: 0,
    }
  }
  if (!state.current) respawn()
  useEffect(respawn, [spawn])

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
    const floorY = toFloor === Infinity ? -Infinity : origin.y - toFloor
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
