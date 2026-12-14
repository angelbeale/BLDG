import { Suspense, useEffect, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { useProgress, Environment, Lightformer } from '@react-three/drei'
import { getHouse, DEFAULT_HOUSE } from './houses.js'
import { input } from './input.js'
import Building from './Building.jsx'
import Walker from './Walker.jsx'
import Joystick from './Joystick.jsx'

const params = new URLSearchParams(location.search)
const house = getHouse(params.get('house') || DEFAULT_HOUSE)
const debug = params.has('debug')
const touch = matchMedia('(pointer: coarse)').matches

function Loading() {
  const { active, progress } = useProgress()
  if (!active) return null
  return <div className="loading"><span>{Math.round(progress)}%</span></div>
}

function Lights() {
  return (
    <>
      <hemisphereLight args={['#f4f6f8', '#8a8780', 1.4]} />
      <directionalLight
        position={[12, 20, 8]}
        intensity={2.2}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-25}
        shadow-camera-right={25}
        shadow-camera-top={25}
        shadow-camera-bottom={-25}
        shadow-bias={-0.0005}
      />
      {/* Soft studio reflections for metal and glass, made in place (nothing downloaded). */}
      <Environment resolution={256} environmentIntensity={0.6}>
        <Lightformer form="rect" intensity={2} color="#ffffff" position={[0, 12, 0]} rotation-x={Math.PI / 2} scale={[40, 40, 1]} />
        <Lightformer form="rect" intensity={1} color="#e9eef2" position={[0, 4, -30]} scale={[60, 8, 1]} />
        <Lightformer form="rect" intensity={1} color="#f2eee9" position={[0, 4, 30]} rotation-y={Math.PI} scale={[60, 8, 1]} />
        <Lightformer form="rect" intensity={0.6} color="#8a8780" position={[0, -6, 0]} rotation-x={-Math.PI / 2} scale={[60, 60, 1]} />
      </Environment>
    </>
  )
}

export default function HouseViewer() {
  const [colliders, setColliders] = useState([])
  const readout = useRef()

  // Keyboard, held state only. Ignored while typing in a field.
  useEffect(() => {
    const set = (on) => (e) => {
      if (e.target.closest?.('input, textarea')) return
      input.keys[e.code] = on
      if (on && e.code === 'KeyR') input.reset = true
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault()
    }
    const down = set(true), up = set(false)
    const clear = () => { input.keys = {} }
    addEventListener('keydown', down)
    addEventListener('keyup', up)
    addEventListener('blur', clear)
    return () => {
      removeEventListener('keydown', down)
      removeEventListener('keyup', up)
      removeEventListener('blur', clear)
    }
  }, [])

  if (!house) {
    return <div className="message">No house called “{params.get('house')}”.</div>
  }

  const showPosition = debug
    ? (s) => {
        const p = s.feet
        readout.current.textContent =
          `position: [${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)}]  yaw: ${Math.round((s.yaw * 180) / Math.PI) % 360}`
      }
    : undefined

  return (
    <>
      <Canvas
        shadows
        camera={{ fov: 70, near: 0.05, far: 500 }}
        gl={{ antialias: true }}
        tabIndex={0}
      >
        <color attach="background" args={['#dcdcda']} />
        <Lights />
        <Suspense fallback={null}>
          <Building house={house} onReady={setColliders} />
        </Suspense>
        <Walker colliders={colliders} spawn={house.spawn} onMove={showPosition} />
      </Canvas>

      <header className="hud top">
        <span className="title">{house.title}</span>
        <button onClick={() => { input.reset = true }}>Back to start</button>
      </header>
      <footer className="hud bottom">
        {touch
          ? 'Drag to look · Joystick to walk'
          : 'Drag to look · WASD / arrows to walk · Shift to run · R to restart'}
      </footer>
      {debug && <div className="hud readout" ref={readout} />}
      {touch && <Joystick />}
      <Loading />
    </>
  )
}
