/* Verrerie réaliste et légère : un seul matériau « verre » partagé, liquides à surface horizontale. */
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { color } from './chem.js'
import { VESSELS, BURETTE, surface } from './vessels.js'

/**
 * Verre : presque invisible de face, plus dense sur les bords (effet de Fresnel), reflets toujours visibles.
 * Bien moins coûteux qu'une vraie réfraction, donc utilisable sur tous les PC.
 */
class GlassMaterial extends THREE.MeshStandardMaterial {
  constructor(o) {
    super({ color: '#dcebf2', roughness: 0.06, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.5, ...o })
  }
  onBeforeCompile(sh) {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float fr = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.4);
       vec3 spec = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
       diffuseColor.a = clamp(diffuseColor.a * mix(0.07, 0.62, fr) + 0.75 * dot(spec, vec3(0.33)), 0.0, 0.95);
       #include <opaque_fragment>`,
    )
  }
  customProgramCacheKey() {
    return 'verre'
  }
}
export const glass = new GlassMaterial()
export const amber = new GlassMaterial({ color: '#7a3d0e', opacity: 5 })

// fond plat : un anneau de plus près du bord garde des normales verticales (sinon il paraît rayé)
const flat = (p) => (Math.abs(p[0][1] - p[1][1]) < 1e-6 ? [p[0], [p[1][0] * 0.88, p[1][1]], ...p.slice(1)] : p)
const lathe = (pts, n = 40) => new THREE.LatheGeometry(flat(pts).map(([r, y]) => new THREE.Vector2(r, y)), n)
const cache = {}
const once = (k, f) => (cache[k] ??= f())

/** paroi : profil extérieur (épaisseur 1,2 %) et bourrelet au bord */
export function Shell({ kind, amber: brown }) {
  const v = VESSELS[kind]
  const geo = once('shell-' + kind, () => lathe(v.profile.map(([r, y], i) => [r + (i && r > 0.02 ? 0.008 : 0), Math.max(0.008, y - (y < 0.03 ? 0.007 : 0))]), kind === 'pipette' || kind === 'tube' ? 24 : 48))
  const [r, y] = v.profile[v.profile.length - 1]
  return (
    <>
      <mesh geometry={geo} material={brown ? amber : glass} renderOrder={4} />
      <mesh position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]} material={glass} renderOrder={4}>
        <torusGeometry args={[r + 0.006, kind === 'pipette' ? 0.005 : 0.011, 8, 40]} />
      </mesh>
    </>
  )
}

const DOWN = new THREE.Vector3(0, -1, 0)

/**
 * Liquide : on remplit tout le volume intérieur et on le coupe au niveau voulu par un plan horizontal
 * (la surface reste donc horizontale quand on incline le récipient).
 */
export function Liquid({ item }) {
  const v = VESSELS[item.kind]
  const geo = once('liq-' + item.kind, () => lathe(v.profile.map(([r, y]) => [r * 0.985, y]), 40))
  const plane = useMemo(() => [new THREE.Plane(DOWN.clone(), 0)], [])
  const body = useRef()
  const top = useRef()
  const shown = useRef(null)
  useFrame(() => {
    const { sol, cap, tilt } = item
    const on = sol.V > 1e-6
    body.current.visible = on
    top.current.visible = on && tilt < 0.03
    if (!on) return (shown.current = null)
    const s = surface(item.kind, sol.V / cap)
    if (tilt > 0.03) {
      const low = item.pos[1] - v.r * Math.sin(tilt)
      const span = v.h * Math.cos(tilt) + 2 * v.r * Math.sin(tilt)
      plane[0].constant = low + (s.y / v.h) * Math.max(span, 0.02)
    } else {
      plane[0].constant = item.pos[1] + s.y
      top.current.position.y = s.y
      top.current.scale.setScalar(Math.max(0.001, s.r * 0.985))
    }
    // couleur lissée : un virage d'indicateur se voit comme un fondu
    const c = color(sol)
    const k = shown.current ? 0.12 : 1
    shown.current ??= [...c.rgb, c.alpha]
    const q = shown.current
    for (let i = 0; i < 4; i++) q[i] += ((i < 3 ? c.rgb[i] : c.alpha) - q[i]) * k
    body.current.material.color.setRGB(q[0], q[1], q[2], THREE.SRGBColorSpace)
    top.current.material.color.setRGB(q[0] * 0.85 + 0.12, q[1] * 0.85 + 0.12, q[2] * 0.85 + 0.12, THREE.SRGBColorSpace)
    body.current.material.opacity = Math.min(0.92, q[3] + 0.1)
    top.current.material.opacity = Math.min(0.92, q[3] + 0.05)
  })
  return (
    <>
      <mesh ref={body} geometry={geo} renderOrder={2} visible={false}>
        <meshStandardMaterial transparent roughness={0.15} depthWrite={false} clippingPlanes={plane} />
      </mesh>
      <mesh ref={top} rotation={[-Math.PI / 2, 0, 0]} renderOrder={3} visible={false}>
        <circleGeometry args={[1, 40]} />
        <meshStandardMaterial transparent roughness={0.05} depthWrite={false} />
      </mesh>
    </>
  )
}

/* ------------------------------- sérigraphie ------------------------------- */

const canvasTexture = (w, h, draw) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** graduations blanches de `max` mL, imprimées sur la face avant */
export function Scale({ kind, cap, marks }) {
  const v = VESSELS[kind]
  const y0 = 0.06, y1 = v.h - 0.05
  const tex = useMemo(
    () =>
      canvasTexture(256, 512, (g, W, H) => {
        g.fillStyle = g.strokeStyle = '#ffffff'
        g.textBaseline = 'middle'
        for (const [mL, label] of marks) {
          const y = surface(kind, mL / (cap * 1000)).y
          const py = H - ((y - y0) / (y1 - y0)) * H
          g.fillRect(20, py - 2, label ? 90 : 50, 4)
          g.font = 'bold 34px system-ui, sans-serif'
          if (label) g.fillText(label, 122, py)
        }
      }),
    [kind, cap], // eslint-disable-line react-hooks/exhaustive-deps
  )
  return (
    <mesh position={[0, (y0 + y1) / 2, 0]} renderOrder={5}>
      <cylinderGeometry args={[v.r + 0.012, v.r + 0.012, y1 - y0, 20, 1, true, -0.6, 1.2]} />
      <meshBasicMaterial map={tex} transparent depthWrite={false} opacity={0.9} />
    </mesh>
  )
}

function labelTexture(tag) {
  return canvasTexture(640, 400, (g, W, H) => {
    g.fillStyle = '#fdfbf5'
    g.fillRect(0, 0, W, H)
    g.fillStyle = tag.color
    g.fillRect(0, 0, W, 64)
    g.fillRect(0, H - 14, W, 14)
    g.textAlign = 'center'
    const fit = (text, y, size, col, weight = 800) => {
      g.fillStyle = col
      do g.font = `${weight} ${size}px system-ui, sans-serif`
      while (g.measureText(text).width > W - 150 && (size -= 3) > 20)
      g.fillText(text, W / 2, y)
    }
    fit(tag.name, 165, 82, '#16181c')
    if (tag.formula) fit(tag.formula, 252, 62, '#3a3f47', 600)
    if (tag.conc) fit(tag.conc, 345, 66, '#b3261e')
  })
}

/** flacon de réactif : verre, bouchon à vis (retiré quand on verse), étiquette imprimée */
export function Bottle({ item, lab }) {
  const cap = useRef()
  const tex = useMemo(() => labelTexture(item.tag), [item.tag])
  useFrame(() => {
    const s = lab.steps[lab.i]
    const inUse = s.to === item.id && (lab.act || lab.held)
    cap.current.visible = !inUse && lab.held !== item.id && item.tilt < 0.01 && item.pos[1] < item.home[1] + 0.05
  })
  return (
    <group>
      <Liquid item={item} />
      <Shell kind="bottle" />
      <mesh position={[0, 0.3, 0]} renderOrder={5}>
        <cylinderGeometry args={[0.264, 0.264, 0.36, 32, 1, true, -1.1, 2.2]} />
        <meshStandardMaterial map={tex} roughness={0.75} />
      </mesh>
      <group ref={cap} position={[0, 0.85, 0]}>
        <mesh>
          <cylinderGeometry args={[0.135, 0.14, 0.13, 28]} />
          <meshStandardMaterial color={item.tag.color} roughness={0.5} />
        </mesh>
        <mesh position={[0, -0.09, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.13, 0.014, 8, 28]} />
          <meshStandardMaterial color={item.tag.color} roughness={0.5} />
        </mesh>
      </group>
    </group>
  )
}

/** flacon compte-gouttes en verre brun */
export function Dropper({ item }) {
  const tex = useMemo(() => labelTexture(item.tag), [item.tag])
  return (
    <group>
      <Shell kind="dropper" amber />
      <mesh position={[0, 0.14, 0]} renderOrder={5}>
        <cylinderGeometry args={[0.134, 0.134, 0.17, 28, 1, true, -1.3, 2.6]} />
        <meshStandardMaterial map={tex} roughness={0.75} />
      </mesh>
      <mesh position={[0, 0.355, 0]}>
        <cylinderGeometry args={[0.06, 0.07, 0.06, 20]} />
        <meshStandardMaterial color="#f3f3f3" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.41, 0]}>
        <coneGeometry args={[0.035, 0.07, 16]} />
        <meshStandardMaterial color="#f3f3f3" roughness={0.5} />
      </mesh>
    </group>
  )
}

export function Beaker({ item }) {
  const mL = item.cap * 1000
  return (
    <group>
      <Liquid item={item} />
      <Shell kind="beaker" />
      <Scale kind="beaker" cap={item.cap} marks={[0.2, 0.4, 0.6, 0.8, 1].map((f) => [f * mL, String(Math.round(f * mL))])} />
    </group>
  )
}
export function Erlen({ item }) {
  return (
    <group>
      <Liquid item={item} />
      <Shell kind="erlen" />
    </group>
  )
}
export function Tube({ item }) {
  return (
    <group>
      <Liquid item={item} />
      <Shell kind="tube" />
    </group>
  )
}
export function Pipette({ item }) {
  return (
    <group>
      <Liquid item={item} />
      <Shell kind="pipette" />
      {/* trait de jauge */}
      <mesh position={[0, 1.08, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.036, 0.005, 6, 20]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
      {/* poire à pipeter */}
      <mesh position={[0, 1.33, 0]}>
        <cylinderGeometry args={[0.03, 0.045, 0.1, 16]} />
        <meshStandardMaterial color="#a93226" roughness={0.6} />
      </mesh>
      <mesh position={[0, 1.47, 0]} scale={[1, 1.15, 1]}>
        <sphereGeometry args={[0.1, 24, 18]} />
        <meshStandardMaterial color="#c0392b" roughness={0.55} />
      </mesh>
    </group>
  )
}

/** burette : tube gravé, liquide, robinet */
export function BuretteTube({ lab }) {
  const col = useRef()
  const tap = useRef()
  const { bottom, H, r, tip, top } = BURETTE
  const tex = useMemo(
    () =>
      canvasTexture(256, 2048, (g, W, Ht) => {
        g.fillStyle = '#10202c'
        g.font = 'bold 46px system-ui, sans-serif'
        g.textBaseline = 'middle'
        for (let k = 0; k <= 50; k++) {
          const y = 30 + (k * (Ht - 60)) / 50
          g.fillRect(10, y - 2.5, k % 10 === 0 ? 120 : k % 2 === 0 ? 85 : 50, 5)
          if (k % 10 === 0) g.fillText(String(k / 2), 145, y)
        }
      }),
    [],
  )
  const tubeGeo = useMemo(() => lathe([[0.008, tip], [0.014, tip + 0.02], [0.02, tip + 0.1], [0.02, bottom - 0.04], [r + 0.008, bottom], [r + 0.008, top - 0.06], [0.075, top]], 24), []) // eslint-disable-line react-hooks/exhaustive-deps
  useFrame((_, dt) => {
    const f = lab.burette.sol.V / lab.burette.cap
    col.current.visible = f > 1e-4
    col.current.scale.y = Math.max(0.001, f * H)
    col.current.position.y = bottom + (f * H) / 2
    const c = color(lab.burette.sol)
    col.current.material.color.setRGB(...c.rgb.map((x) => x * 0.8), THREE.SRGBColorSpace)
    const want = lab.titr?.open ? 0 : Math.PI / 2
    tap.current.rotation.x += (want - tap.current.rotation.x) * (1 - Math.exp(-dt * 14))
  })
  return (
    <group>
      {/* bande blanche derrière la colonne : lecture facile */}
      <mesh position={[0, bottom + H / 2, 0]}>
        <cylinderGeometry args={[r + 0.002, r + 0.002, H + 0.05, 16, 1, true, Math.PI * 0.6, Math.PI * 0.8]} />
        <meshStandardMaterial color="#f4f7f9" roughness={0.6} side={THREE.DoubleSide} />
      </mesh>
      <mesh ref={col} renderOrder={2}>
        <cylinderGeometry args={[r, r, 1, 18]} />
        <meshStandardMaterial color="#8ec5ff" transparent opacity={0.6} roughness={0.1} />
      </mesh>
      <mesh geometry={tubeGeo} material={glass} renderOrder={4} />
      <mesh position={[0, bottom + H / 2, 0]} renderOrder={5}>
        <cylinderGeometry args={[r + 0.012, r + 0.012, H * (2048 / 1988), 20, 1, true, -0.9, 2.4]} />
        <meshBasicMaterial map={tex} transparent depthWrite={false} />
      </mesh>
      {/* robinet en téflon */}
      <group position={[0, bottom - 0.07, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.035, 0.035, 0.13, 18]} />
          <meshStandardMaterial color="#f2f4f6" roughness={0.4} />
        </mesh>
        <group ref={tap} position={[0, 0, 0.085]} rotation={[0, 0, 0]}>
          <mesh>
            <boxGeometry args={[0.05, 0.2, 0.045]} />
            <meshStandardMaterial color="#1f6fd1" roughness={0.4} />
          </mesh>
        </group>
      </group>
    </group>
  )
}
