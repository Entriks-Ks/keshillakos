import { useRef, type ReactNode } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Environment, Float, Lightformer } from '@react-three/drei'
import type { Group, Mesh } from 'three'

/**
 * Hero 3D scene: a glossy interlaced ribbon (echoing the keshillohu glyph)
 * with a few floating spheres. Purely decorative; the profession labels
 * around it are plain HTML in HomePage.
 * Loaded lazily from HomePage so three.js never blocks the first paint.
 */

const INK = '#17202B'
const ACCENT = '#1F4FD1'
const ACCENT_LIGHT = '#8FA9F2'
const SAND = '#EFEDE7'

function Ribbon() {
  const mesh = useRef<Mesh>(null)
  useFrame((_, delta) => {
    if (!mesh.current) return
    mesh.current.rotation.x += delta * 0.12
    mesh.current.rotation.y += delta * 0.18
  })
  return (
    <mesh ref={mesh} scale={1.1}>
      <torusKnotGeometry args={[1, 0.34, 320, 48, 2, 3]} />
      <meshPhysicalMaterial
        color={ACCENT}
        metalness={0.25}
        roughness={0.18}
        clearcoat={1}
        clearcoatRoughness={0.12}
        envMapIntensity={1.2}
      />
    </mesh>
  )
}

function Orb({
  position,
  size,
  color,
  speed = 1.4,
}: {
  position: [number, number, number]
  size: number
  color: string
  speed?: number
}) {
  return (
    <Float speed={speed} rotationIntensity={0.4} floatIntensity={1.6}>
      <mesh position={position}>
        <sphereGeometry args={[size, 48, 48]} />
        <meshPhysicalMaterial color={color} roughness={0.25} metalness={0.1} clearcoat={0.8} />
      </mesh>
    </Float>
  )
}

/** Tilts the whole scene a little towards the pointer. */
function Rig({ children }: { children: ReactNode }) {
  const group = useRef<Group>(null)
  useFrame((state, delta) => {
    if (!group.current) return
    const k = 1 - Math.pow(0.002, delta)
    group.current.rotation.y += (state.pointer.x * 0.35 - group.current.rotation.y) * k
    group.current.rotation.x += (-state.pointer.y * 0.25 - group.current.rotation.x) * k
  })
  return <group ref={group}>{children}</group>
}

export default function HeroScene() {
  return (
    <Canvas
      className="khm-3d-canvas"
      dpr={[1, 2]}
      camera={{ position: [0, 0, 7.4], fov: 40 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      aria-hidden="true"
    >
      <ambientLight intensity={0.5} />
      <directionalLight position={[4, 5, 6]} intensity={1.4} />
      <Rig>
        <Float speed={1.2} rotationIntensity={0.3} floatIntensity={0.6}>
          <Ribbon />
        </Float>
        <Orb position={[1.75, 2.15, -0.6]} size={0.3} color={INK} speed={1.1} />
        <Orb position={[-2.0, 0.35, -0.4]} size={0.22} color={ACCENT_LIGHT} speed={1.7} />
        <Orb position={[1.95, -0.55, -0.2]} size={0.16} color={SAND} speed={2} />
        <Orb position={[-0.55, -2.2, 0.6]} size={0.14} color={ACCENT} speed={1.5} />
      </Rig>
      {/* Studio lighting built from light panels: no HDR download needed. */}
      <Environment resolution={256} frames={1}>
        <Lightformer intensity={2.2} position={[0, 4, 3]} scale={[8, 2, 1]} />
        <Lightformer intensity={1.2} position={[-5, 0, 2]} rotation-y={Math.PI / 2} scale={[6, 3, 1]} color={ACCENT_LIGHT} />
        <Lightformer intensity={1.4} position={[5, -1, 1]} rotation-y={-Math.PI / 2} scale={[6, 3, 1]} />
        <Lightformer intensity={0.8} position={[0, -4, 2]} scale={[8, 1, 1]} color={SAND} />
      </Environment>
    </Canvas>
  )
}
