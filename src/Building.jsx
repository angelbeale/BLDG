import { useLayoutEffect, useRef } from 'react'
import { useGLTF } from '@react-three/drei'
import { buildColliders } from './colliders.js'
import SampleHouse from './SampleHouse.jsx'

const asset = (path) => import.meta.env.BASE_URL + path.replace(/^\//, '')

function Model({ house }) {
  const { scene } = useGLTF(asset(house.model))
  useLayoutEffect(() => {
    scene.traverse((o) => {
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true }
    })
  }, [scene])
  return <primitive object={scene} />
}

// Renders a house and hands its collision meshes to onReady once it is in place.
export default function Building({ house, onReady }) {
  const group = useRef()
  useLayoutEffect(() => {
    onReady(buildColliders(group.current, house.passThrough))
  }, [house])
  return (
    <group ref={group} scale={house.scale ?? 1}>
      {house.model ? <Model house={house} /> : <SampleHouse />}
    </group>
  )
}
