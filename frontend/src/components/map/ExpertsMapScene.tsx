import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useLoader, useThree, type ThreeEvent } from '@react-three/fiber'
import { ContactShadows, Html, OrbitControls } from '@react-three/drei'
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  ImageLoader,
  Line,
  LineBasicMaterial,
  MathUtils,
  SRGBColorSpace,
  TextureLoader,
  type Group,
  type Mesh,
  type MeshStandardMaterial,
} from 'three'
import { KOSOVO_OUTLINE } from '../../data/kosovoOutline'
import { KOSOVO_REGIONS } from '../../data/kosovoRegions'

/**
 * The WebGL half of the experts map: a relief model of Kosovo built from real elevation data (SRTM via AWS Terrain
 * Tiles, see scripts/build-kosovo-terrain.py), cut out along the border like a museum block, with rivers and the
 * seven regions drawn on it. One glowing pillar per city stands on the terrain, its height following the number of
 * experts there. Everything the user can do here (hover, select) is also available from the accessible city list
 * next to it, so the canvas itself is decorative for assistive technology.
 * Loaded lazily by ExpertsMapSection; three.js never blocks the page.
 */

export type MapCity = { id: string; name: string; count: number; x: number; y: number; region: string }
export type MapPalette = { accent: string; surface: string; ink: string; line: string; dark: boolean }

type SceneProps = {
  cities: MapCity[]
  selectedId: string | null
  hoveredId: string | null
  onHover: (id: string | null) => void
  onSelect: (id: string) => void
  palette: MapPalette
  countLabel: (count: number) => string
  reducedMotion: boolean
}

const ASSETS = `${import.meta.env.BASE_URL}map/`
const MAP_W = 612
const MAP_H = 696.3
const SCALE = 1 / 100 // SVG units → scene units; the country is about 6.1 × 7 units
const CX = 306
const CY = 348
/** Heightmap: 204 × 232 cells of 3 SVG units, value v → 200 + 10·v metres. */
const GW = 204
const GH = 232
const CELL = 3
/** Scene units per metre above 200 m. About 5× vertical exaggeration, so the mountains read at this size. */
const RISE = 0.21 / 1000
/** Bottom of the block's side walls. */
const FLOOR = -0.14
const PILLAR_MIN = 0.12
const PILLAR_RANGE = 1.45

/** SVG point → ground position (x east, z south; y up). */
const toGround = (x: number, y: number) => [(x - CX) * SCALE, (y - CY) * SCALE] as const

type Terrain = ReturnType<typeof buildTerrain>

function buildTerrain(heightImage: HTMLImageElement) {
  const canvas = document.createElement('canvas')
  canvas.width = GW
  canvas.height = GH
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(heightImage, 0, 0)
  const pixels = ctx.getImageData(0, 0, GW, GH).data
  const metres = new Float32Array(GW * GH)
  for (let i = 0; i < metres.length; i++) metres[i] = 200 + 10 * pixels[i * 4]

  /** Terrain height (scene units) at an SVG point, bilinear between cell centres. */
  const heightAt = (sx: number, sy: number) => {
    const fx = MathUtils.clamp(sx / CELL - 0.5, 0, GW - 1)
    const fy = MathUtils.clamp(sy / CELL - 0.5, 0, GH - 1)
    const x0 = Math.floor(fx)
    const y0 = Math.floor(fy)
    const x1 = Math.min(GW - 1, x0 + 1)
    const y1 = Math.min(GH - 1, y0 + 1)
    const tx = fx - x0
    const ty = fy - y0
    const top = metres[y0 * GW + x0] * (1 - tx) + metres[y0 * GW + x1] * tx
    const bottom = metres[y1 * GW + x0] * (1 - tx) + metres[y1 * GW + x1] * tx
    return (top * (1 - ty) + bottom * ty - 200) * RISE
  }

  // Terrain surface over the whole bounding box; the alpha mask cuts it to the border.
  const positions = new Float32Array(GW * GH * 3)
  const uvs = new Float32Array(GW * GH * 2)
  for (let j = 0; j < GH; j++) {
    for (let i = 0; i < GW; i++) {
      const sx = (i / (GW - 1)) * MAP_W
      const sy = (j / (GH - 1)) * MAP_H
      const v = j * GW + i
      const [gx, gz] = toGround(sx, sy)
      positions.set([gx, heightAt(sx, sy), gz], v * 3)
      uvs.set([sx / MAP_W, 1 - sy / MAP_H], v * 2)
    }
  }
  const index: number[] = []
  for (let j = 0; j < GH - 1; j++) {
    for (let i = 0; i < GW - 1; i++) {
      const a = j * GW + i
      index.push(a, a + GW, a + 1, a + 1, a + GW, a + GW + 1)
    }
  }
  const surface = new BufferGeometry()
  surface.setAttribute('position', new BufferAttribute(positions, 3))
  surface.setAttribute('uv', new BufferAttribute(uvs, 2))
  surface.setIndex(index)
  surface.computeVertexNormals()

  // Mask: white inside the border, drawn at 2× so the cut edge stays smooth.
  const mask = document.createElement('canvas')
  mask.width = MAP_W * 2
  mask.height = Math.round(MAP_H * 2)
  const m = mask.getContext('2d')!
  m.fillStyle = '#000'
  m.fillRect(0, 0, mask.width, mask.height)
  m.fillStyle = '#fff'
  m.beginPath()
  KOSOVO_OUTLINE.forEach(([x, y], i) => (i ? m.lineTo(x * 2, y * 2) : m.moveTo(x * 2, y * 2)))
  m.closePath()
  m.fill()
  const alpha = new CanvasTexture(mask)

  // Side walls of the block, from the terrain edge down to the floor, earthy and darker toward the bottom.
  const wallPositions: number[] = []
  const wallColors: number[] = []
  const top = new Color('#8a7556')
  const bottom = new Color('#3b3127')
  const ring = [...KOSOVO_OUTLINE, KOSOVO_OUTLINE[0]]
  for (let k = 0; k < ring.length - 1; k++) {
    const [ax, ay] = ring[k]
    const [bx, by] = ring[k + 1]
    const [agx, agz] = toGround(ax, ay)
    const [bgx, bgz] = toGround(bx, by)
    const ah = heightAt(ax, ay)
    const bh = heightAt(bx, by)
    wallPositions.push(agx, ah, agz, agx, FLOOR, agz, bgx, bh, bgz, bgx, bh, bgz, agx, FLOOR, agz, bgx, FLOOR, bgz)
    for (const c of [top, bottom, top, top, bottom, bottom]) wallColors.push(c.r, c.g, c.b)
  }
  const walls = new BufferGeometry()
  walls.setAttribute('position', new Float32BufferAttribute(wallPositions, 3))
  walls.setAttribute('color', new Float32BufferAttribute(wallColors, 3))
  walls.computeVertexNormals()

  // Thin border lines draped on the terrain: the country's edge and each region's outline.
  const drape = (points: ReadonlyArray<readonly [number, number]>, lift: number) => {
    const flat: number[] = []
    for (const [x, y] of points) {
      const [gx, gz] = toGround(x, y)
      flat.push(gx, heightAt(x, y) + lift, gz)
    }
    return new Float32Array(flat)
  }
  const regions = KOSOVO_REGIONS.map((region) => {
    const values = region.path.match(/-?\d+(?:\.\d+)?/g)!.map(Number)
    const points: [number, number][] = []
    for (let i = 0; i + 1 < values.length; i += 2) points.push([values[i], values[i + 1]])
    return { id: region.id, line: drape(points, 0.008) }
  })
  const edge = drape(KOSOVO_OUTLINE, 0.004)

  return { surface, alpha, walls, regions, edge, heightAt }
}

function useTerrain(): Terrain {
  const heightImage = useLoader(ImageLoader, `${ASSETS}kosovo-height.png`)
  return useMemo(() => buildTerrain(heightImage), [heightImage])
}

function Relief({ terrain, focusRegion, palette }: { terrain: Terrain; focusRegion: string | undefined; palette: MapPalette }) {
  const relief = useLoader(TextureLoader, `${ASSETS}kosovo-relief.webp`)
  useEffect(() => {
    relief.colorSpace = SRGBColorSpace
    relief.anisotropy = 8
    relief.needsUpdate = true
  }, [relief])

  // Border lines as plain three.js objects (JSX <line> would be an SVG element to TypeScript).
  const edge = useMemo(() => {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(terrain.edge, 3))
    return new Line(geometry, new LineBasicMaterial({ color: '#fffaf0', transparent: true, opacity: 0.8 }))
  }, [terrain])
  const regionLines = useMemo(() => terrain.regions.map((region) => {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(region.line, 3))
    return { id: region.id, line: new Line(geometry, new LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.45 })) }
  }), [terrain])
  useEffect(() => {
    for (const { id, line } of regionLines) {
      const focused = id === focusRegion
      const material = line.material as LineBasicMaterial
      material.color.set(focused ? palette.accent : '#ffffff')
      material.opacity = focused ? 0.95 : 0.45
      material.depthTest = !focused
      line.renderOrder = focused ? 2 : 1
    }
  }, [regionLines, focusRegion, palette.accent])

  return (
    <group>
      <mesh geometry={terrain.surface}>
        <meshStandardMaterial map={relief} alphaMap={terrain.alpha} alphaTest={0.5} roughness={0.95} metalness={0} />
      </mesh>
      <mesh geometry={terrain.walls}>
        <meshStandardMaterial vertexColors roughness={1} metalness={0} side={DoubleSide} />
      </mesh>
      <primitive object={edge} />
      {regionLines.map(({ id, line }) => <primitive key={id} object={line} />)}
    </group>
  )
}

function CityMarker({
  city, base, max, rank, active, dimmed, palette, onHover, onSelect, countLabel, showLabel, reducedMotion,
}: {
  city: MapCity
  base: number
  max: number
  rank: number
  active: boolean
  dimmed: boolean
  palette: MapPalette
  onHover: (id: string | null) => void
  onSelect: (id: string) => void
  countLabel: (count: number) => string
  showLabel: boolean
  reducedMotion: boolean
}) {
  const [gx, gz] = toGround(city.x, city.y)
  const pillar = useRef<Mesh>(null)
  const pillarMaterial = useRef<MeshStandardMaterial>(null)
  const halo = useRef<Mesh>(null)
  const label = useRef<Group>(null)
  const born = useRef<number | null>(null)
  const empty = city.count === 0
  const height = empty ? 0.035 : PILLAR_MIN + PILLAR_RANGE * Math.sqrt(city.count / Math.max(1, max))
  const accent = useMemo(() => new Color(palette.accent), [palette.accent])
  const mutedColor = useMemo(() => new Color('#f8fafc'), [])

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime
    if (born.current === null) born.current = t
    // Pillars rise one after another on first paint (largest city first), then follow hover/selection.
    const delay = reducedMotion ? 0 : Math.min(rank, 20) * 0.045
    const growing = reducedMotion ? 1 : MathUtils.smoothstep(t - born.current - delay, 0, 0.9)
    const k = 1 - Math.exp(-delta * 8)
    if (pillar.current) {
      const goal = height * growing * (active ? 1.08 : 1)
      pillar.current.scale.y = MathUtils.lerp(pillar.current.scale.y, Math.max(goal, 0.0001), k)
      pillar.current.position.y = base + pillar.current.scale.y / 2
    }
    if (pillarMaterial.current) {
      const m = pillarMaterial.current
      m.emissiveIntensity = MathUtils.lerp(m.emissiveIntensity, active ? 0.9 : dimmed ? 0.05 : 0.35, k)
      m.opacity = MathUtils.lerp(m.opacity, dimmed ? 0.4 : 1, k)
    }
    if (halo.current) {
      const pulse = active && !reducedMotion ? 1 + (Math.sin(t * 3.2) + 1) * 0.35 : 1
      halo.current.scale.setScalar(MathUtils.lerp(halo.current.scale.x, (active ? 1.6 : 1) * pulse, k))
    }
    if (label.current && pillar.current) label.current.position.y = base + pillar.current.scale.y + 0.08
  })

  const handlers = {
    onPointerOver: (e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); onHover(city.id); document.body.style.cursor = 'pointer' },
    onPointerOut: () => { onHover(null); document.body.style.cursor = '' },
    onClick: (e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); onSelect(city.id) },
  }

  return (
    <group position={[gx, 0, gz]}>
      {/* Halo on the ground, drawn over the terrain so slopes never hide it */}
      <mesh ref={halo} position={[0, base + 0.006, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={3}>
        <ringGeometry args={[0.06, 0.092, 40]} />
        <meshBasicMaterial color={empty ? mutedColor : accent} transparent opacity={empty ? 0.6 : active ? 0.85 : 0.55} depthTest={false} depthWrite={false} />
      </mesh>

      {/* Pillar (a small post for cities without experts yet) */}
      <mesh ref={pillar} scale={[1, 0.0001, 1]} {...handlers}>
        <cylinderGeometry args={[empty ? 0.022 : 0.04, empty ? 0.022 : 0.047, 1, 32]} />
        <meshStandardMaterial
          ref={pillarMaterial}
          color={empty ? mutedColor : accent}
          emissive={empty ? mutedColor : accent}
          emissiveIntensity={0.35}
          roughness={0.3}
          metalness={0.15}
          transparent
        />
      </mesh>

      {/* Bigger invisible hit area, so small pillars are easy to hover on touch screens */}
      <mesh position={[0, base + 0.25, 0]} visible={false} {...handlers}>
        <cylinderGeometry args={[0.13, 0.13, 0.5, 12]} />
      </mesh>

      <group ref={label} position={[0, base + 0.1, 0]}>
        {showLabel ? (
          <Html center zIndexRange={[30, 10]} style={{ pointerEvents: 'none' }}>
            <div className={`xmap-label${active ? ' is-active' : ''}${dimmed ? ' is-dimmed' : ''}`}>
              <strong>{city.name}</strong>
              <span>{countLabel(city.count)}</span>
            </div>
          </Html>
        ) : null}
      </group>
    </group>
  )
}

function KosovoModel({
  cities, selectedId, hoveredId, onHover, onSelect, palette, countLabel, reducedMotion,
}: SceneProps) {
  const terrain = useTerrain()
  const root = useRef<Group>(null)
  const max = Math.max(1, ...cities.map((city) => city.count))
  const focusId = hoveredId ?? selectedId

  const ranked = useMemo(() => [...cities].sort((a, b) => b.count - a.count), [cities])
  const rankOf = useMemo(() => new Map(ranked.map((city, index) => [city.id, index])), [ranked])
  // Always label the busiest cities (five, or three on phones); any other city gets its label while hovered or selected.
  const narrow = useThree((state) => state.size.width < 560)
  const labelled = useMemo(() => new Set(ranked.filter((city) => city.count > 0).slice(0, narrow ? 3 : 5).map((city) => city.id)), [ranked, narrow])
  const focusRegion = cities.find((city) => city.id === focusId)?.region

  // Labels mount a frame after the canvas: an Html label created in the very first render pass can miss its container.
  const [labelsReady, setLabelsReady] = useState(false)
  useEffect(() => {
    const frame = requestAnimationFrame(() => setLabelsReady(true))
    return () => cancelAnimationFrame(frame)
  }, [])

  useFrame((state, delta) => {
    if (!root.current || reducedMotion) return
    // A slow idle sway that settles while the user is pointing at a city.
    const goal = focusId ? root.current.rotation.y : Math.sin(state.clock.elapsedTime * 0.22) * 0.16
    root.current.rotation.y = MathUtils.lerp(root.current.rotation.y, goal, 1 - Math.exp(-delta * 1.5))
  })

  return (
    <group ref={root}>
      {/* Soft shadow under the block. It sways with the map, so it is drawn once instead of every frame. */}
      <ContactShadows
        key={palette.dark ? 'dark' : 'light'}
        frames={1}
        position={[0, FLOOR - 0.01, 0]}
        scale={11}
        blur={2.6}
        far={1.5}
        resolution={512}
        opacity={palette.dark ? 0.7 : 0.4}
        color={palette.dark ? '#000000' : '#1e2a3a'}
      />
      <Relief terrain={terrain} focusRegion={focusRegion} palette={palette} />
      {cities.map((city) => (
        <CityMarker
          key={city.id}
          city={city}
          base={terrain.heightAt(city.x, city.y)}
          max={max}
          rank={rankOf.get(city.id) ?? 0}
          active={city.id === focusId}
          dimmed={!!focusId && city.id !== focusId}
          palette={palette}
          onHover={onHover}
          onSelect={onSelect}
          countLabel={countLabel}
          showLabel={labelsReady && (labelled.has(city.id) || city.id === focusId)}
          reducedMotion={reducedMotion}
        />
      ))}
    </group>
  )
}

/** Keeps the whole country in frame: narrow canvases (phones) pull the camera back instead of cropping the map. */
function CameraRig() {
  const { camera, size, controls } = useThree()
  useEffect(() => {
    const aspect = size.width / Math.max(1, size.height)
    const distance = aspect < 1.25 ? 1.05 / aspect : 1.0
    camera.position.set(0, 7.3 * distance, 7.9 * distance)
    // On tall canvases aim a little further north so the country sits in the middle rather than near the top.
    const targetZ = aspect < 1.25 ? 0.25 : 0.95
    camera.lookAt(0, 0, targetZ)
    const orbit = controls as unknown as { target?: { set: (x: number, y: number, z: number) => void }; update?: () => void } | null
    orbit?.target?.set(0, 0, targetZ)
    orbit?.update?.()
  }, [camera, size.width, size.height, controls])
  return null
}

export default function ExpertsMapScene(props: SceneProps) {
  const host = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(true)

  // Render only while the map is on screen.
  useEffect(() => {
    const node = host.current
    if (!node) return
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.02 })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  return (
    <div ref={host} className="xmap-canvas" aria-hidden>
      <Canvas
        frameloop={visible ? 'always' : 'never'}
        dpr={[1, 2]}
        gl={{ antialias: true, alpha: true }}
        camera={{ position: [0, 7.3, 7.9], fov: 36 }}
        onPointerMissed={() => props.onHover(null)}
      >
        <ambientLight intensity={props.palette.dark ? 0.7 : 0.85} />
        <hemisphereLight args={['#ffffff', '#cbd5e1', props.palette.dark ? 0.55 : 0.7]} />
        {/* Sun from the north-west, like the baked hillshade */}
        <directionalLight position={[-4, 6.5, -3.5]} intensity={props.palette.dark ? 1.0 : 1.25} />
        <directionalLight position={[3, 4, 5]} intensity={0.35} />
        <CameraRig />
        <Suspense fallback={null}>
          <KosovoModel {...props} />
        </Suspense>
        <OrbitControls
          makeDefault
          enablePan={false}
          enableZoom={false}
          enableDamping
          dampingFactor={0.08}
          rotateSpeed={0.5}
          minPolarAngle={0.35}
          maxPolarAngle={1.05}
          minAzimuthAngle={-0.7}
          maxAzimuthAngle={0.7}
        />
      </Canvas>
    </div>
  )
}
