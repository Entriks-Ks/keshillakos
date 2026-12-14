import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import {
  BufferGeometry, CanvasTexture, Color, Float32BufferAttribute, MathUtils, SRGBColorSpace, Vector3,
  type Group, type Mesh, type MeshBasicMaterial, type ShaderMaterial, type Sprite,
} from 'three'
import { KOSOVO_CITY_POINTS, type KosovoCityPoint } from '../data/kosovoCityPoints'
import { KOSOVO_OUTLINE } from '../data/kosovoOutline'
import { KOSOVO_REGIONS } from '../data/kosovoRegions'

/**
 * Hero visual: Kosovo in 3D, drawn as dots that rise with the real relief (public/map/kosovo-height.png), with a pin
 * and name for every municipality. Pins drop in one after another; the seven regional centres always show their
 * name, the others on hover. Clicking a pin opens the experts there (onSelect). Colours are the theme's tokens.
 * Loaded lazily from HomePage.
 */

export type HeroMapColors = { accent: string; surface: string; ink: string }

type Props = {
  colors: HeroMapColors
  counts: Record<string, number>
  countLabel: (count: number) => string
  onSelect: (city: KosovoCityPoint) => void
  label: string
  animate: boolean
}

const MAIN = new Set(['pristina', 'prizren', 'peja', 'gjakova', 'ferizaj', 'gjilan', 'mitrovica'])
const ZS = 0.6 // relief exaggeration (scene units for 2230 m)
const toScene = (x: number, y: number, metres: number, lift = 0) =>
  new Vector3((x - 306) / 100, -(y - 348) / 100, ((metres - 200) / 2230) * ZS + lift)

/** Point-in-polygon (even–odd) on the outline in SVG units. */
function inside(px: number, py: number, poly: ReadonlyArray<readonly [number, number]>) {
  let hit = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]
    const [xj, yj] = poly[j]
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) hit = !hit
  }
  return hit
}

type Terrain = { elevation: (x: number, y: number) => number; positions: Float32Array; heights: Float32Array }

/** Loads the heightmap (204 × 232, 3 SVG units per pixel, metres = 200 + 10 × value) and lays a hex grid of dots on it. */
function useTerrain() {
  const [terrain, setTerrain] = useState<Terrain | null>(null)
  useEffect(() => {
    let cancelled = false
    const image = new Image()
    image.onload = () => {
      if (cancelled) return
      const canvas = document.createElement('canvas')
      canvas.width = image.width
      canvas.height = image.height
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) return
      ctx.drawImage(image, 0, 0)
      const pixels = ctx.getImageData(0, 0, image.width, image.height).data
      const elevation = (x: number, y: number) => {
        const col = Math.min(image.width - 1, Math.max(0, Math.floor(x / 3)))
        const row = Math.min(image.height - 1, Math.max(0, Math.floor(y / 3)))
        return 200 + 10 * pixels[(row * image.width + col) * 4]
      }
      const positions: number[] = []
      const heights: number[] = []
      const step = 4.6
      for (let row = 0, y = 0; y <= 696; row++, y += step * 0.866) {
        for (let x = row % 2 ? step / 2 : 0; x <= 612; x += step) {
          if (!inside(x, y, KOSOVO_OUTLINE)) continue
          const metres = elevation(x, y)
          const v = toScene(x, y, metres)
          positions.push(v.x, v.y, v.z)
          heights.push(Math.min(1, Math.max(0, (metres - 250) / 1700)))
        }
      }
      setTerrain({ elevation, positions: new Float32Array(positions), heights: new Float32Array(heights) })
    }
    image.src = '/map/kosovo-height.png'
    return () => { cancelled = true }
  }, [])
  return terrain
}

function Relief({ terrain, colors }: { terrain: Terrain; colors: HeroMapColors }) {
  const material = useRef<ShaderMaterial>(null)
  const geometry = useMemo(() => {
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(terrain.positions, 3))
    g.setAttribute('aH', new Float32BufferAttribute(terrain.heights, 1))
    return g
  }, [terrain])
  const { low, high } = useMemo(() => {
    const accent = new Color(colors.accent)
    const hsl = { h: 0, s: 0, l: 0 }
    accent.getHSL(hsl)
    const dark = new Color(colors.surface).getHSL({ h: 0, s: 0, l: 0 }).l < 0.5
    return { low: new Color().setHSL(hsl.h, hsl.s * (dark ? 0.45 : 0.7), dark ? 0.35 : 0.76), high: accent }
  }, [colors])
  useEffect(() => {
    if (!material.current) return
    material.current.uniforms.uLow.value = low
    material.current.uniforms.uHigh.value = high
  }, [low, high])

  return (
    <points geometry={geometry}>
      <shaderMaterial
        ref={material}
        transparent
        depthWrite={false}
        uniforms={{ uLow: { value: low }, uHigh: { value: high }, uSize: { value: 3.2 } }}
        vertexShader={`attribute float aH; varying float vH; uniform float uSize;
          void main(){ vH = aH; vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = uSize * (0.85 + 0.5 * aH) * (9.0 / -mv.z); gl_Position = projectionMatrix * mv; }`}
        fragmentShader={`uniform vec3 uLow; uniform vec3 uHigh; varying float vH;
          void main(){ float r = length(gl_PointCoord - 0.5); if (r > 0.5) discard;
            gl_FragColor = vec4(mix(uLow, uHigh, pow(vH, 0.8)), (0.7 + 0.3 * vH) * smoothstep(0.5, 0.3, r));
            #include <colorspace_fragment>
          }`}
      />
    </points>
  )
}

function Borders({ terrain, colors }: { terrain: Terrain; colors: HeroMapColors }) {
  const lines = useMemo(() => {
    const drape = (points: ReadonlyArray<readonly [number, number]>, lift: number) =>
      new BufferGeometry().setFromPoints([...points, points[0]].map(([x, y]) => toScene(x, y, terrain.elevation(x, y), lift)))
    const regions = KOSOVO_REGIONS.map((region) => {
      const nums = region.path.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? []
      const pts: [number, number][] = []
      for (let i = 0; i + 1 < nums.length; i += 2) pts.push([nums[i], nums[i + 1]])
      return drape(pts, 0.016)
    })
    return { outer: drape(KOSOVO_OUTLINE, 0.02), regions }
  }, [terrain])
  return (
    <group>
      <lineLoop geometry={lines.outer}>
        <lineBasicMaterial color={colors.accent} transparent opacity={0.85} />
      </lineLoop>
      {lines.regions.map((geometry, i) => (
        <lineLoop key={i} geometry={geometry}>
          <lineBasicMaterial color={colors.accent} transparent opacity={0.28} />
        </lineLoop>
      ))}
    </group>
  )
}

/**
 * Map-pin sprite (teardrop with a hole) drawn in the theme's colours: shaded from light at the top to deep at the tip,
 * a white rim so it stands off the map, a soft shine, and a white centre with a small dot. The tip is at the bottom
 * centre of the texture.
 */
function usePinTexture(fill: string, hole: string) {
  return useMemo(() => {
    const W = 256
    const H = 320
    const canvas = document.createElement('canvas')
    canvas.width = W
    canvas.height = H
    const g = canvas.getContext('2d')!
    const cx = W / 2
    const cy = 116
    const r = 92
    const shape = () => {
      g.beginPath()
      g.moveTo(cx, 306)
      g.bezierCurveTo(cx - 38, 236, cx - r, 184, cx - r, cy)
      g.arc(cx, cy, r, Math.PI, 0)
      g.bezierCurveTo(cx + r, 184, cx + 38, 236, cx, 306)
      g.closePath()
    }
    const base = new Color(fill)
    const light = `#${base.clone().offsetHSL(0, 0, 0.16).getHexString()}`
    const deep = `#${base.clone().offsetHSL(0, 0.02, -0.14).getHexString()}`
    // Drop shadow and white rim.
    g.save()
    g.shadowColor = 'rgba(12, 18, 32, 0.38)'
    g.shadowBlur = 16
    g.shadowOffsetY = 6
    shape()
    g.fillStyle = '#ffffff'
    g.fill()
    g.restore()
    // Body: lit from the top left.
    g.save()
    g.translate(cx, cy + 20)
    g.scale(0.9, 0.9)
    g.translate(-cx, -(cy + 20))
    shape()
    const body = g.createLinearGradient(cx - r, cy - r, cx + r * 0.6, 300)
    body.addColorStop(0, light)
    body.addColorStop(0.45, fill)
    body.addColorStop(1, deep)
    g.fillStyle = body
    g.fill()
    // Shine.
    g.beginPath()
    g.ellipse(cx - 30, cy - 46, 40, 22, -0.6, 0, Math.PI * 2)
    g.fillStyle = 'rgba(255, 255, 255, 0.28)'
    g.fill()
    g.restore()
    // White centre with a soft inner edge and a small dot.
    g.beginPath()
    g.arc(cx, cy + 2, 34, 0, Math.PI * 2)
    g.fillStyle = hole
    g.fill()
    const inner = g.createRadialGradient(cx, cy + 2, 22, cx, cy + 2, 34)
    inner.addColorStop(0, 'rgba(12, 18, 32, 0)')
    inner.addColorStop(1, 'rgba(12, 18, 32, 0.16)')
    g.fillStyle = inner
    g.fill()
    g.beginPath()
    g.arc(cx, cy + 2, 12, 0, Math.PI * 2)
    g.fillStyle = fill
    g.fill()
    const texture = new CanvasTexture(canvas)
    texture.colorSpace = SRGBColorSpace
    texture.anisotropy = 8
    return texture
  }, [fill, hole])
}

/** Soft elliptical shadow under each pin's tip. */
function useGroundShadow() {
  return useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 64
    const g = canvas.getContext('2d')!
    const gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    gradient.addColorStop(0, 'rgba(12, 18, 32, 0.55)')
    gradient.addColorStop(1, 'rgba(12, 18, 32, 0)')
    g.fillStyle = gradient
    g.fillRect(0, 0, 64, 64)
    return new CanvasTexture(canvas)
  }, [])
}

type PinState = { focus: boolean; hovered: boolean }

function Pin({
  city, index, base, size, textures, colors, state, setHovered, onSelect, animate,
}: {
  city: KosovoCityPoint
  index: number
  base: Vector3
  size: number
  textures: { normal: CanvasTexture; active: CanvasTexture; shadow: CanvasTexture }
  colors: HeroMapColors
  state: PinState
  setHovered: (slug: string | null) => void
  onSelect: (city: KosovoCityPoint) => void
  animate: boolean
}) {
  const group = useRef<Group>(null)
  const sprite = useRef<Sprite>(null)
  const ripple = useRef<Mesh>(null)
  const shade = useRef<Mesh>(null)
  const started = useRef<number | null>(null)
  const lit = state.focus || state.hovered

  useFrame((clock) => {
    const g = group.current
    if (!g) return
    const now = clock.clock.elapsedTime
    if (started.current == null) started.current = now
    const t = now - started.current
    // Drop in one after another (ease out with a small bounce).
    const local = animate ? Math.min(1, Math.max(0, (t - 0.2 - index * 0.04) / 0.7)) : 1
    const c1 = 1.5
    const drop = local === 1 ? 1 : 1 + (c1 + 1) * Math.pow(local - 1, 3) + c1 * Math.pow(local - 1, 2)
    g.position.z = base.z + (1 - drop) * 1.4
    const sp = sprite.current
    if (sp) {
      const lift = lit ? (animate ? 0.06 + Math.abs(Math.sin(now * 5)) * 0.05 : 0.06) : 0
      sp.position.z = MathUtils.lerp(sp.position.z, lift, 0.2)
      const target = size * (lit ? 1.3 : 1) * Math.max(0.001, Math.min(1, local * 1.5))
      sp.scale.set(MathUtils.lerp(sp.scale.x, target * 0.8, 0.25), MathUtils.lerp(sp.scale.y, target, 0.25), 1)
      // The ground shadow shrinks and fades as the pin lifts.
      const sh = shade.current
      if (sh) {
        const away = Math.min(1, sp.position.z / 0.12)
        sh.scale.set(size * 0.55 * (1 - 0.35 * away) * Math.min(1, local * 1.5), size * 0.24 * (1 - 0.35 * away) * Math.min(1, local * 1.5), 1)
        ;(sh.material as MeshBasicMaterial).opacity = 0.9 * (1 - 0.5 * away) * Math.min(1, local)
      }
    }
    // Ground ripple: a slow ping for every city, a strong one for the city in focus.
    const r = ripple.current
    if (r && animate) {
      const period = lit ? 1.2 : 4.5
      const p = ((now + index * 0.37) % period) / period
      r.scale.setScalar(0.4 + p * (lit ? 3.2 : 1.8))
      ;(r.material as MeshBasicMaterial).opacity = (1 - p) * (lit ? 0.7 : 0.28) * Math.min(1, local)
    }
  })

  return (
    <group ref={group} position={[base.x, base.y, base.z]}>
      <mesh ref={ripple} position={[0, 0, 0.006]}>
        <ringGeometry args={[size * 0.18, size * 0.24, 40]} />
        <meshBasicMaterial color={colors.accent} transparent opacity={0} depthWrite={false} />
      </mesh>
      <mesh ref={shade} position={[0, 0, 0.008]} scale={[0.001, 0.001, 1]}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={textures.shadow} transparent opacity={0} depthWrite={false} />
      </mesh>
      <sprite
        ref={sprite}
        renderOrder={10 + index}
        center={[0.5, 0]}
        scale={[0.001, 0.001, 1]}
        onPointerOver={(e) => { e.stopPropagation(); setHovered(city.slug); document.body.style.cursor = 'pointer' }}
        onPointerOut={() => { setHovered(null); document.body.style.cursor = '' }}
        onClick={(e) => { e.stopPropagation(); onSelect(city) }}
      >
        {/* Drawn after the map and without depth testing, so the dots never show through a pin. */}
        <spriteMaterial map={lit ? textures.active : textures.normal} transparent depthWrite={false} depthTest={false} />
      </sprite>
    </group>
  )
}

/** Greedy label placement: important cities first; a label that would overlap one already placed is hidden. */
function useLabelLayout(
  anchors: { slug: string; position: Vector3; width: number; priority: number }[],
  pinned: string | null,
  space: RefObject<Group | null>,
) {
  const { camera, size } = useThree()
  const [visible, setVisible] = useState<Set<string>>(new Set())
  const last = useRef(0)
  const tmp = useMemo(() => new Vector3(), [])
  useFrame((state) => {
    if (state.clock.elapsedTime - last.current < 0.25) return
    last.current = state.clock.elapsedTime
    const placed: { x: number; y: number; w: number; h: number }[] = []
    const next = new Set<string>()
    const ordered = [...anchors].sort((a, b) => (b.slug === pinned ? 1e9 : b.priority) - (a.slug === pinned ? 1e9 : a.priority))
    for (const a of ordered) {
      // Anchors are in the map group's space: take them to world space, then to the screen.
      if (!space.current) return
      tmp.copy(a.position).applyMatrix4(space.current.matrixWorld).project(camera)
      const x = (tmp.x + 1) / 2 * size.width
      const y = (1 - tmp.y) / 2 * size.height
      // The label in focus is a bigger two-line pill.
      const w = a.slug === pinned ? Math.max(a.width * 1.3, 140) : a.width
      const h = a.slug === pinned ? 46 : 22
      const box = { x: x - w / 2 - 3, y: y - h - 12, w: w + 6, h }
      if (placed.some((b) => box.x < b.x + b.w && box.x + box.w > b.x && box.y < b.y + b.h && box.y + box.h > b.y)) continue
      placed.push(box)
      next.add(a.slug)
    }
    if (next.size !== visible.size || [...next].some((slug) => !visible.has(slug))) setVisible(next)
  })
  return visible
}

function Scene({ colors, counts, countLabel, onSelect, animate }: Omit<Props, 'label'>) {
  const terrain = useTerrain()
  const root = useRef<Group>(null)
  const { pointer, viewport } = useThree()
  const [hovered, setHovered] = useState<string | null>(null)
  const [focus, setFocus] = useState<string | null>(null)
  const [labelsReady, setLabelsReady] = useState(false)
  useEffect(() => {
    // Html labels mount a frame after the canvas, so the first one never misses its container.
    const frame = requestAnimationFrame(() => setLabelsReady(true))
    return () => cancelAnimationFrame(frame)
  }, [])
  const fit = Math.min(1.15, viewport.width / 6.5, viewport.height / 5.9)
  const textures = {
    normal: usePinTexture(colors.accent, '#ffffff'),
    active: usePinTexture(colors.ink, '#ffffff'),
    shadow: useGroundShadow(),
  }
  const max = Math.max(1, ...Object.values(counts))

  // A small tour: every few seconds the next city with professionals (largest first) comes into focus.
  const tour = useMemo(() => {
    const withCounts = KOSOVO_CITY_POINTS.filter((city) => (counts[city.slug] ?? 0) > 0)
      .sort((a, b) => (counts[b.slug] ?? 0) - (counts[a.slug] ?? 0))
    return (withCounts.length ? withCounts : KOSOVO_CITY_POINTS.filter((city) => MAIN.has(city.slug))).map((city) => city.slug)
  }, [counts])
  useEffect(() => {
    if (!animate || hovered || tour.length === 0) return
    let i = 0
    setFocus(tour[0])
    const timer = window.setInterval(() => { i = (i + 1) % tour.length; setFocus(tour[i]) }, 2600)
    return () => window.clearInterval(timer)
  }, [animate, hovered, tour])

  useFrame((state, delta) => {
    const g = root.current
    if (!g) return
    const k = 1 - Math.exp(-delta * 2.5)
    const sway = animate ? Math.sin(state.clock.elapsedTime * 0.3) * 0.05 : 0
    g.rotation.z = MathUtils.lerp(g.rotation.z, sway + pointer.x * 0.08, k)
    g.rotation.x = MathUtils.lerp(g.rotation.x, -pointer.y * 0.05, k)
  })

  const pins = useMemo(() => {
    if (!terrain) return []
    return KOSOVO_CITY_POINTS.map((city) => {
      const count = counts[city.slug] ?? 0
      const main = MAIN.has(city.slug)
      // Pin size follows the number of professionals; regional centres never drop below a clear size.
      const size = Math.max(main ? 0.3 : 0.19, 0.19 + 0.24 * Math.sqrt(count / max))
      return { city, count, main, size, base: toScene(city.x, city.y, terrain.elevation(city.x, city.y), 0.01) }
    })
  }, [terrain, counts, max])

  const active = hovered ?? focus
  const anchors = useMemo(() => pins.map(({ city, count, main, size, base }) => ({
    slug: city.slug,
    position: base.clone().setZ(base.z + size * 1.15),
    width: city.name.length * (main ? 7.6 : 6.4) + 16,
    priority: (main ? 1000 : 0) + count,
  })), [pins])
  const visibleLabels = useLabelLayout(anchors, active, root)

  return (
    <group ref={root} scale={fit}>
      {terrain && <Relief terrain={terrain} colors={colors} />}
      {terrain && <Borders terrain={terrain} colors={colors} />}
      {pins.map(({ city, size, base }, i) => (
        <Pin
          key={city.slug}
          city={city}
          index={i}
          base={base}
          size={size}
          textures={textures}
          colors={colors}
          state={{ focus: focus === city.slug && !hovered, hovered: hovered === city.slug }}
          setHovered={setHovered}
          onSelect={onSelect}
          animate={animate}
        />
      ))}
      {labelsReady && pins.map(({ city, count, main, size, base }) => {
        const isActive = active === city.slug
        if (!visibleLabels.has(city.slug) && !isActive) return null
        return (
          <Html key={city.slug} position={[base.x, base.y, base.z + size * 1.15]} center zIndexRange={isActive ? [60, 50] : [40, 10]} style={{ pointerEvents: 'none' }}>
            <div className={`khk-label${main ? ' is-main' : ''}${isActive ? ' is-active' : ''}`}>
              <strong>{city.name}</strong>
              {isActive && count > 0 ? <span>{countLabel(count)}</span> : null}
            </div>
          </Html>
        )
      })}
    </group>
  )
}

export default function HeroKosovoMap(props: Props) {
  const host = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(true)
  useEffect(() => {
    const node = host.current
    if (!node) return
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.02 })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  return (
    <div ref={host} className="khk-canvas" role="img" aria-label={props.label}>
      <Canvas
        frameloop={visible ? 'always' : 'never'}
        dpr={[1, 2]}
        gl={{ antialias: true, alpha: true }}
        camera={{ position: [0, -9.6, 8.9], fov: 28 }}
        onCreated={({ camera }) => camera.lookAt(0, 0.05, 0)}
      >
        <ambientLight intensity={1.4} />
        <directionalLight position={[-3, -4, 8]} intensity={1.2} />
        <Scene {...props} />
      </Canvas>
    </div>
  )
}
