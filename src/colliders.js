import * as THREE from 'three'
import { computeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh'

// Fast raycasts against large CAD meshes.
THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree
THREE.Mesh.prototype.raycast = acceleratedRaycast

// Double-sided so single-sided CAD walls still stop you from both sides.
const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })

// Collision copies of every mesh under `root` (not rendered), skipping any whose
// name, or a parent's name, contains one of `passThrough`.
export function buildColliders(root, passThrough = []) {
  root.updateMatrixWorld(true)
  const skip = passThrough.map((s) => s.toLowerCase())
  const named = (o) => {
    for (let p = o; p && p !== root.parent; p = p.parent) {
      const n = (p.name || '').toLowerCase()
      if (n && skip.some((s) => n.includes(s))) return true
    }
    return false
  }
  const colliders = []
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.userData.noCollide || named(o)) return
    if (!o.geometry.boundsTree) o.geometry.computeBoundsTree()
    const c = new THREE.Mesh(o.geometry, material)
    c.matrixAutoUpdate = false
    c.matrixWorld.copy(o.matrixWorld)
    colliders.push(c)
  })
  return colliders
}
