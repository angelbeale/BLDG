import { useRef, useState } from 'react'
import { input } from './input.js'

const RANGE = 45 // px from the centre to full speed

// On-screen stick for touch screens. Writes to input.joy.
export default function Joystick() {
  const base = useRef()
  const [knob, setKnob] = useState({ x: 0, y: 0 })

  const update = (e) => {
    const r = base.current.getBoundingClientRect()
    let x = e.clientX - (r.left + r.width / 2)
    let y = e.clientY - (r.top + r.height / 2)
    const d = Math.hypot(x, y)
    if (d > RANGE) { x *= RANGE / d; y *= RANGE / d }
    setKnob({ x, y })
    input.joy.x = x / RANGE
    input.joy.y = -y / RANGE
  }
  const release = () => {
    setKnob({ x: 0, y: 0 })
    input.joy.x = input.joy.y = 0
  }

  return (
    <div
      ref={base}
      className="joystick"
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); update(e) }}
      onPointerMove={(e) => { if (e.buttons || e.pointerType === 'touch') update(e) }}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <div className="knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
    </div>
  )
}
