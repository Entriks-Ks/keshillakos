import { useRef, useMemo, Suspense } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { OrbitControls, Float, Environment, MeshDistortMaterial, Sphere } from '@react-three/drei'
import * as THREE from 'three'

/**
 * Floating 3D geometric structure representing professional knowledge
 */
function FloatingGeometry({ position, scale }: { position: [number, number, number]; scale: number }) {
  const meshRef = useRef<THREE.Mesh>(null)

  useFrame((state) => {
    if (meshRef.current) {
      meshRef.current.rotation.y = state.clock.elapsedTime * 0.2
      meshRef.current.rotation.x = Math.sin(state.clock.elapsedTime * 0.3) * 0.2
    }
  })

  return (
    <Float speed={2} rotationIntensity={0.5} floatIntensity={0.5}>
      <mesh ref={meshRef} position={position} scale={scale}>
        <octahedronGeometry args={[1, 0]} />
        <meshStandardMaterial
          color="#1F4FD1"
          metalness={0.6}
          roughness={0.3}
          emissive="#1F4FD1"
          emissiveIntensity={0.1}
        />
      </mesh>
    </Float>
  )
}

/**
 * Document/folder representation
 */
function DocumentElement({ position }: { position: [number, number, number] }) {
  const meshRef = useRef<THREE.Mesh>(null)

  useFrame((state) => {
    if (meshRef.current) {
      meshRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.5) * 0.3
    }
  })

  return (
    <Float speed={1.5} rotationIntensity={0.3} floatIntensity={0.4}>
      <mesh ref={meshRef} position={position}>
        <boxGeometry args={[1.2, 1.5, 0.08]} />
        <meshStandardMaterial color="#FFFFFF" metalness={0.1} roughness={0.4} />
      </mesh>
    </Float>
  )
}

/**
 * Connection nodes representing network of experts
 */
function ConnectionNode({ position }: { position: [number, number, number] }) {
  return (
    <Float speed={1.8} rotationIntensity={0.2} floatIntensity={0.6}>
      <mesh position={position}>
        <sphereGeometry args={[0.15, 16, 16]} />
        <meshStandardMaterial
          color="#1F4FD1"
          metalness={0.8}
          roughness={0.2}
          emissive="#1F4FD1"
          emissiveIntensity={0.3}
        />
      </mesh>
    </Float>
  )
}

/**
 * Distorted sphere background element
 */
function DistortedSphere() {
  const meshRef = useRef<THREE.Mesh>(null)

  useFrame((state) => {
    if (meshRef.current) {
      meshRef.current.rotation.y = state.clock.elapsedTime * 0.05
    }
  })

  return (
    <mesh ref={meshRef} position={[0, 0, -3]}>
      <Sphere args={[2.5, 128, 128]}>
        <MeshDistortMaterial
          color="#EFEDE7"
          attach="material"
          distort={0.4}
          speed={1.5}
          roughness={0.8}
          metalness={0.1}
        />
      </Sphere>
    </mesh>
  )
}

/**
 * Connection lines between nodes
 */
function ConnectionLines() {
  const lines = useMemo(() => {
    const positions = [
      [2, 1, 0],
      [-1.5, 2, 0],
      [1, -1.5, 0],
      [-2, 0, 0],
    ]

    return positions.map((pos, i) => {
      const nextPos = positions[(i + 1) % positions.length]
      const points = [new THREE.Vector3(...pos), new THREE.Vector3(...nextPos)]
      return new THREE.BufferGeometry().setFromPoints(points)
    })
  }, [])

  return (
    <>
      {lines.map((geometry, i) => (
        <line key={i} geometry={geometry}>
          <lineBasicMaterial color="#1F4FD1" opacity={0.2} transparent linewidth={1} />
        </line>
      ))}
    </>
  )
}

/**
 * Complete 3D scene
 */
function Scene() {
  return (
    <>
      <ambientLight intensity={0.5} />
      <directionalLight position={[10, 10, 5]} intensity={1} />
      <spotLight position={[0, 10, 10]} angle={0.3} penumbra={1} intensity={0.5} castShadow />

      <DistortedSphere />

      {/* Floating geometric structures */}
      <FloatingGeometry position={[2, 1, 0]} scale={0.8} />
      <FloatingGeometry position={[-2, -1, 0]} scale={0.6} />
      <FloatingGeometry position={[0, 2, -1]} scale={0.5} />

      {/* Document elements */}
      <DocumentElement position={[-1.5, 1.5, 0.5]} />
      <DocumentElement position={[1.5, -1, 0.3]} />

      {/* Connection nodes */}
      <ConnectionNode position={[2, 1, 0]} />
      <ConnectionNode position={[-1.5, 2, 0]} />
      <ConnectionNode position={[1, -1.5, 0]} />
      <ConnectionNode position={[-2, 0, 0]} />

      {/* Connection lines */}
      <ConnectionLines />

      <Environment preset="city" />
    </>
  )
}

/**
 * Loading fallback
 */
function LoadingFallback() {
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'linear-gradient(135deg, #EFEDE7 0%, #FAFAF7 100%)',
      }}
    >
      <div
        style={{
          width: '48px',
          height: '48px',
          border: '3px solid #E4E2DC',
          borderTopColor: '#1F4FD1',
          borderRadius: '50%',
          animation: 'spin 1s linear infinite',
        }}
      />
    </div>
  )
}

/**
 * Main 3D Hero Component
 */
export default function Hero3D() {
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        position: 'relative',
      }}
    >
      <Suspense fallback={<LoadingFallback />}>
        <Canvas
          camera={{ position: [0, 0, 8], fov: 45 }}
          style={{ background: 'transparent' }}
          dpr={[1, 2]}
          gl={{ antialias: true, alpha: true }}
        >
          <Scene />
          <OrbitControls
            enableZoom={false}
            enablePan={false}
            autoRotate
            autoRotateSpeed={0.5}
            maxPolarAngle={Math.PI / 2}
            minPolarAngle={Math.PI / 2}
          />
        </Canvas>
      </Suspense>

      <style>{`
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  )
}
