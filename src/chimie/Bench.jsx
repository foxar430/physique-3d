import { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Html, RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { grab, drop, perform, step, targetPoint, isGesture, readPH } from './lab.js'
import { VESSELS, BURETTE } from './vessels.js'
import { Beaker, Bottle, BuretteTube, Dropper, Erlen, Pipette, Tube, glass } from './Glassware.jsx'
import { Table } from '../components/three/Lab.jsx'
import { BossHead, Cabinet, Dial, WoodMaterial, steel } from '../components/three/props.jsx'
import { Lead } from '../components/three/Wire.jsx'
import { useQuality } from '../lib/quality.js'

function Probe() {
  return (
    <group>
      <mesh position={[0, 0.05, 0]} material={glass}>
        <sphereGeometry args={[0.042, 18, 14]} />
      </mesh>
      <mesh position={[0, 0.45, 0]}>
        <cylinderGeometry args={[0.04, 0.04, 0.75, 20]} />
        <meshStandardMaterial color="#cfe0ea" roughness={0.25} metalness={0.1} />
      </mesh>
      <mesh position={[0, 0.9, 0]}>
        <cylinderGeometry args={[0.055, 0.05, 0.2, 20]} />
        <meshStandardMaterial color="#1c1f24" roughness={0.5} />
      </mesh>
    </group>
  )
}

/** portoir en inox pour 3 tubes */
function TubeRack() {
  return (
    <group>
      {[0.04, 0.46].map((y) => (
        <mesh key={y} position={[0, y, 0]}>
          <boxGeometry args={[0.86, 0.025, 0.24]} />
          <meshStandardMaterial {...steel} roughness={0.35} />
        </mesh>
      ))}
      {[-0.41, 0.41].map((x) => (
        <mesh key={x} position={[x, 0.25, 0]}>
          <boxGeometry args={[0.025, 0.44, 0.24]} />
          <meshStandardMaterial {...steel} roughness={0.35} />
        </mesh>
      ))}
    </group>
  )
}

const VIEW = { beaker: Beaker, erlen: Erlen, tube: Tube, bottle: Bottle, dropper: Dropper, pipette: Pipette, probe: Probe, rack: TubeRack }

/** ombre douce au pied d'un objet : l'ancre sur la table, à tous les niveaux de qualité */
let blobTex
function Blob({ item }) {
  const m = useRef()
  blobTex ??= (() => {
    const c = document.createElement('canvas')
    c.width = c.height = 64
    const g = c.getContext('2d')
    const gr = g.createRadialGradient(32, 32, 4, 32, 32, 32)
    gr.addColorStop(0, 'rgba(0,0,0,0.75)')
    gr.addColorStop(0.55, 'rgba(0,0,0,0.35)')
    gr.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = gr
    g.fillRect(0, 0, 64, 64)
    return new THREE.CanvasTexture(c)
  })()
  const s = VESSELS[item.kind].r * 3
  useFrame(() => {
    // sur l'étagère ou le plateau tant qu'il est à sa place, sinon sur la table
    const base = Math.hypot(item.pos[0] - item.home[0], item.pos[2] - item.home[2]) < 0.1 ? item.home[1] : 0
    const up = item.pos[1] - base
    m.current.visible = !item.with && up < 1
    m.current.position.set(item.pos[0], base + 0.004, item.pos[2])
    m.current.material.opacity = 0.55 * Math.max(0, 1 - up)
  })
  return (
    <mesh ref={m} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
      <planeGeometry args={[s, s]} />
      <meshBasicMaterial map={blobTex} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  )
}

/** objet : on le glisse vers sa cible, ou on clique simplement dessus */
function Item({ lab, item, onChange }) {
  const g = useRef()
  const { camera, gl, controls } = useThree()
  const View = VIEW[item.kind]
  const v = VESSELS[item.kind]
  const extra = item.kind === 'pipette' ? 0.16 : 0 // la poire dépasse du tube

  useFrame(({ clock }) => {
    g.current.position.set(...item.pos)
    if (item.shake > 0) g.current.position.x += 0.04 * Math.sin(clock.elapsedTime * 50) * (item.shake / 0.4)
    g.current.rotation.z = -item.tilt
  })

  const down = (e) => {
    e.stopPropagation()
    if (!grab(lab, item.id)) return onChange()
    if (controls) controls.enabled = false
    document.body.style.cursor = 'grabbing'
    const rect = gl.domElement.getBoundingClientRect()
    const x0 = e.clientX, y0 = e.clientY
    let far = 0
    // on déplace l'objet dans le plan vertical qui fait face à la caméra : il suit exactement la souris
    const n = camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize()
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, new THREE.Vector3(...item.pos))
    const ray = new THREE.Raycaster(), hit = new THREE.Vector3(), ndc = new THREE.Vector2()
    const grip = new THREE.Vector3()
    const at = (ev) => {
      ndc.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((ev.clientY - rect.top) / rect.height) * 2)
      ray.setFromCamera(ndc, camera)
      return ray.ray.intersectPlane(plane, hit)
    }
    if (at(e.nativeEvent ?? e)) grip.copy(hit).sub(new THREE.Vector3(...item.pos))
    const stop = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      document.body.style.cursor = ''
      if (controls) controls.enabled = true
      onChange()
    }
    const move = (ev) => {
      far = Math.max(far, Math.hypot(ev.clientX - x0, ev.clientY - y0))
      if (far < 6 || !at(ev)) return
      item.goal = [hit.x - grip.x, Math.max(0.02, hit.y - grip.y), hit.z - grip.z]
      // aimant : dès que la souris (ou le haut de l'objet) passe près de la cible, le geste se fait tout seul
      const t = new THREE.Vector3(...targetPoint(lab, step(lab).to)).project(camera)
      const o = new THREE.Vector3(item.goal[0], item.goal[1] + v.h * 0.8, item.goal[2]).project(camera)
      const px = (q) => [((q.x + 1) / 2) * rect.width + rect.left, ((1 - q.y) / 2) * rect.height + rect.top]
      const [tx, ty] = px(t), [ox, oy] = px(o)
      const reach = Math.max(70, rect.height * 0.15)
      if (Math.min(Math.hypot(tx - ev.clientX, ty - ev.clientY), Math.hypot(tx - ox, ty - oy)) < reach) {
        perform(lab)
        stop()
      }
    }
    const up = () => {
      far < 6 ? perform(lab) : drop(lab)
      stop()
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    onChange()
  }

  return (
    <>
      <group ref={g} position={item.pos}>
        <View item={item} lab={lab} />
        {!item.fixed && (
          <mesh
            position={[0, v.h / 2 + extra, 0]}
            visible={false}
            onPointerDown={down}
            onPointerOver={(e) => {
              e.stopPropagation()
              lab.hover = item.id
              if (!lab.held) document.body.style.cursor = step(lab).take === item.id ? 'grab' : 'help'
            }}
            onPointerOut={() => {
              if (lab.hover === item.id) lab.hover = null
              if (!lab.held) document.body.style.cursor = ''
            }}
          >
            <cylinderGeometry args={[Math.max(0.17, v.r + 0.08), Math.max(0.17, v.r + 0.08), v.h + 0.2 + 2 * extra, 10]} />
            <meshBasicMaterial />
          </mesh>
        )}
      </group>
      {item.kind !== 'probe' && item.kind !== 'pipette' && <Blob item={item} />}
    </>
  )
}

/** guide : flèche sur l'objet à prendre, pointillés animés jusqu'à la cible, anneau sur la cible */
const N = 9
function Guide({ lab }) {
  const arrow = useRef()
  const dots = useRef()
  const ring = useRef()
  const names = [useRef(), useRef(), useRef()]
  const groups = [useRef(), useRef(), useRef()]
  const m = useMemo(() => new THREE.Matrix4(), [])
  useFrame(({ clock }) => {
    const s = step(lab)
    const on = isGesture(s) && !lab.act && !lab.wait
    const t = clock.elapsedTime
    arrow.current.visible = on && !lab.held
    dots.current.visible = ring.current.visible = on
    const text = (i, txt, p) => {
      const el = names[i].current
      if (!el) return
      el.style.display = txt ? '' : 'none'
      if (txt) {
        if (el.textContent !== txt) el.textContent = txt
        groups[i].current.position.set(...p)
      }
    }
    const h = lab.hover && !lab.act && !lab.held && !(on && lab.hover === s.take) ? lab.items[lab.hover] : null
    text(2, h?.label, h ? [h.pos[0], h.pos[1] + VESSELS[h.kind].h + 0.18, h.pos[2]] : null)
    if (!on) {
      text(0, '')
      text(1, '')
      return
    }
    const o = lab.items[s.take]
    const a = [o.pos[0], o.pos[1] + VESSELS[o.kind].h + (o.kind === 'pipette' ? 0.35 : 0.12), o.pos[2]]
    const b = targetPoint(lab, s.to)
    arrow.current.position.set(a[0], a[1] + 0.18 + 0.06 * Math.sin(t * 5), a[2])
    ring.current.position.set(b[0], b[1] + 0.03, b[2])
    ring.current.scale.setScalar(1 + 0.12 * Math.sin(t * 4))
    const top = Math.max(a[1], b[1]) + 0.35
    for (let i = 0; i < N; i++) {
      const p = (i + ((t * 1.4) % 1)) / N
      const y = (1 - p) * (1 - p) * a[1] + 2 * p * (1 - p) * top + p * p * b[1]
      const k = 0.4 + 0.6 * Math.sin(Math.PI * p)
      m.makeScale(k, k, k).setPosition(a[0] + (b[0] - a[0]) * p, y + 0.05, a[2] + (b[2] - a[2]) * p)
      dots.current.setMatrixAt(i, m)
    }
    dots.current.instanceMatrix.needsUpdate = true
    text(0, lab.held ? '' : o.label, [a[0], a[1] + 0.48, a[2]])
    text(1, s.toLabel ?? (s.to === 'burette' ? 'Burette' : lab.items[s.to]?.label ?? ''), [b[0] + (s.to === 'burette' ? 0.45 : 0), b[1] + 0.24, b[2]])
  })
  return (
    <group>
      <mesh ref={arrow} rotation={[Math.PI, 0, 0]}>
        <coneGeometry args={[0.09, 0.2, 20]} />
        <meshBasicMaterial color="#ffd23f" toneMapped={false} />
      </mesh>
      <instancedMesh ref={dots} args={[null, null, N]} frustumCulled={false}>
        <sphereGeometry args={[0.028, 10, 8]} />
        <meshBasicMaterial color="#ffd23f" toneMapped={false} />
      </instancedMesh>
      <mesh ref={ring} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.2, 0.014, 8, 40]} />
        <meshBasicMaterial color="#30d158" toneMapped={false} />
      </mesh>
      {groups.map((r, i) => (
        <group key={i} ref={r}>
          <Html center zIndexRange={[10, 0]}>
            <span ref={names[i]} className={'chem-tag ' + ['take', 'to', ''][i]} style={{ display: 'none' }} />
          </Html>
        </group>
      ))}
    </group>
  )
}

/** filet et gouttes */
function Flow({ lab }) {
  const jet = useRef()
  const drops = useRef()
  const m = useMemo(() => new THREE.Matrix4(), [])
  const c = useMemo(() => new THREE.Color(), [])
  const tint = (q) => c.setRGB(...q.rgb.map((x) => x * 0.9), THREE.SRGBColorSpace)
  useFrame(() => {
    const s = lab.stream
    jet.current.visible = !!s && s.y - s.y1 > 0.01
    if (jet.current.visible) {
      jet.current.position.set(s.x, (s.y + s.y1) / 2, s.z)
      const w = s.thin ? 0.4 : 1
      jet.current.scale.set(w, s.y - s.y1, w)
      jet.current.material.color.copy(tint(s.c))
    }
    for (let i = 0; i < 8; i++) {
      const d = lab.drops[i]
      const k = d ? 1 : 0
      m.makeScale(k, k * 1.3, k).setPosition(d?.x ?? 0, d?.y ?? 0, d?.z ?? 0)
      drops.current.setMatrixAt(i, m)
      if (d) drops.current.setColorAt(i, tint(d.c))
    }
    drops.current.instanceMatrix.needsUpdate = true
    if (drops.current.instanceColor) drops.current.instanceColor.needsUpdate = true
  })
  return (
    <>
      <mesh ref={jet} visible={false} renderOrder={3}>
        <cylinderGeometry args={[0.02, 0.012, 1, 10]} />
        <meshStandardMaterial transparent opacity={0.8} roughness={0.05} />
      </mesh>
      <instancedMesh ref={drops} args={[null, null, 8]} frustumCulled={false}>
        <sphereGeometry args={[0.02, 12, 10]} />
        <meshStandardMaterial roughness={0.05} />
      </instancedMesh>
    </>
  )
}

/** statif, noix, pince et burette au-dessus de l'agitateur magnétique */
export const PLATE_Y = 0.2
function Station({ lab }) {
  const { x, z } = lab.burette
  const bar = useRef()
  useFrame((_, d) => {
    const o = Object.values(lab.items).find((q) => (q.kind === 'beaker' || q.kind === 'erlen') && Math.hypot(q.pos[0] - x, q.pos[2] - z) < 0.05 && q.pos[1] < 0.3)
    bar.current.visible = !!o
    if (!o) return
    bar.current.position.set(o.pos[0], o.pos[1] + 0.045, o.pos[2])
    if (o.sol.V > 0.005) bar.current.rotation.y += d * 14
  })
  return (
    <group>
      <group position={[x, 0, z]}>
        {/* agitateur */}
        <RoundedBox args={[0.95, 0.15, 0.85]} radius={0.04} position={[0, 0.095, 0]}>
          <meshStandardMaterial color="#e4e8ec" roughness={0.45} />
        </RoundedBox>
        <mesh position={[0, 0.185, 0]}>
          <cylinderGeometry args={[0.38, 0.39, 0.03, 40]} />
          <meshStandardMaterial color="#fbfcfd" roughness={0.25} />
        </mesh>
        <Dial position={[0.28, 0.095, 0.428]} r={0.04} ticks={false} />
        <mesh position={[-0.3, 0.095, 0.428]}>
          <sphereGeometry args={[0.014, 10, 8]} />
          <meshStandardMaterial color="#1f8f4a" emissive="#2dff7a" emissiveIntensity={1.4} />
        </mesh>
        {/* statif derrière */}
        <mesh position={[-0.3, 0.03, -0.55]}>
          <boxGeometry args={[0.75, 0.06, 0.42]} />
          <meshStandardMaterial color="#2d3138" metalness={0.35} roughness={0.55} />
        </mesh>
        <mesh position={[-0.3, 1.32, -0.55]}>
          <cylinderGeometry args={[0.028, 0.028, 2.6, 16]} />
          <meshStandardMaterial {...steel} />
        </mesh>
        <BossHead position={[-0.3, 1.75, -0.55]} />
        <Lead points={[[-0.3, 1.75, -0.55], [-0.02, 1.75, -0.06]]} radius={0.018} />
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.06, 1.75, 0]} rotation={[0, s * 0.25, 0]}>
            <boxGeometry args={[0.022, 0.1, 0.16]} />
            <meshStandardMaterial color="#c0392b" roughness={0.7} />
          </mesh>
        ))}
        <BuretteTube lab={lab} />
      </group>
      <mesh ref={bar} rotation={[0, 0, Math.PI / 2]} renderOrder={1}>
        <capsuleGeometry args={[0.022, 0.13, 6, 12]} />
        <meshStandardMaterial color="#ffffff" roughness={0.35} />
      </mesh>
    </group>
  )
}

function PHMeter({ lab, pos, watch }) {
  const el = useRef()
  const wire = useRef()
  const probe = lab.items.probe
  const geo = useMemo(() => new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(25 * 3), 3)), [])
  useFrame(() => {
    const p = probe.with ? readPH(lab, watch) : null
    const txt = p == null ? '– –' : p.toFixed(2)
    if (el.current && el.current.textContent !== txt) el.current.textContent = txt
    // câble souple entre l'appareil et la sonde
    const a = [pos[0], 0.4, pos[2] - 0.2], b = [probe.pos[0], probe.pos[1] + 1, probe.pos[2]]
    for (let i = 0; i < 25; i++) {
      const u = i / 24
      const sag = 4 * u * (1 - u) * 0.35
      geo.attributes.position.setXYZ(i, a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u + sag, a[2] + (b[2] - a[2]) * u)
    }
    geo.attributes.position.needsUpdate = true
  })
  return (
    <group>
      <group position={pos} rotation={[0, -0.25, 0]}>
        <Cabinet w={0.85} h={0.5} d={0.55} color="#dfe3e7" face="#2a3038" handle={false} />
        <mesh position={[0, 0.36, 0.292]}>
          <planeGeometry args={[0.66, 0.26]} />
          <meshStandardMaterial color="#0e1a12" emissive="#0d3d1a" emissiveIntensity={0.8} roughness={0.2} />
        </mesh>
        <Html position={[0, 0.36, 0.3]} center distanceFactor={4.8} zIndexRange={[5, 0]}>
          <div className="vm-screen"><small>pH</small><b ref={el}>– –</b></div>
        </Html>
        {[-0.2, 0, 0.2].map((x) => (
          <mesh key={x} position={[x, 0.14, 0.295]}>
            <boxGeometry args={[0.1, 0.06, 0.02]} />
            <meshStandardMaterial color={x ? '#5a636e' : '#2f9e44'} roughness={0.5} />
          </mesh>
        ))}
      </group>
      <line ref={wire} geometry={geo} frustumCulled={false}>
        <lineBasicMaterial color="#15171a" />
      </line>
    </group>
  )
}

/** cristallisoir d'eau glacée, ou bain-marie en inox avec thermostat */
function Bath({ x, z, r = 0.5, h = 0.42, ice, T, wide = 1 }) {
  const cubes = useMemo(() => Array.from({ length: ice ? 9 : 0 }, (_, i) => { const a = i * 2.4, q = r * (0.45 + 0.42 * ((i * 0.37) % 1)); return [q * Math.cos(a), h * 0.72 + 0.02 * (i % 3), q * Math.sin(a), i * 1.3] }), [ice, r, h])
  return (
    <group position={[x, 0, z]}>
      {ice ? (
        <group>
          <mesh position={[0, h / 2, 0]} material={glass} renderOrder={6}>
            <cylinderGeometry args={[r, r * 0.97, h, 48, 1, true]} />
          </mesh>
          <mesh position={[0, h, 0]} rotation={[Math.PI / 2, 0, 0]} material={glass}>
            <torusGeometry args={[r, 0.013, 8, 48]} />
          </mesh>
          <mesh position={[0, h * 0.37, 0]} renderOrder={5}>
            <cylinderGeometry args={[r * 0.97, r * 0.95, h * 0.72, 40]} />
            <meshStandardMaterial color="#a9d8f2" transparent opacity={0.35} roughness={0.08} depthWrite={false} />
          </mesh>
          {cubes.map(([cx, cy, cz, a], i) => (
            <mesh key={i} position={[cx, cy, cz]} rotation={[a, a * 0.7, a * 0.3]}>
              <boxGeometry args={[0.12, 0.1, 0.12]} />
              <meshStandardMaterial color="#f1faff" transparent opacity={0.72} roughness={0.12} />
            </mesh>
          ))}
        </group>
      ) : (
        <group scale={[wide, 1, 1]}>
          {[[0, r, 2 * r, 0.04], [0, -r, 2 * r, 0.04], [r, 0, 0.04, 2 * r], [-r, 0, 0.04, 2 * r]].map(([a, b, w, d], i) => (
            <mesh key={i} position={[a, h / 2, b]}>
              <boxGeometry args={[w + 0.04, h, d + 0.0]} />
              <meshStandardMaterial color="#c3c9d0" metalness={0.85} roughness={0.35} />
            </mesh>
          ))}
          <mesh position={[0, h * 0.4, 0]} renderOrder={5}>
            <boxGeometry args={[2 * r, h * 0.76, 2 * r]} />
            <meshStandardMaterial color="#8fcbea" transparent opacity={0.4} roughness={0.06} depthWrite={false} />
          </mesh>
          <mesh position={[0, 0.16, r + 0.024]}>
            <boxGeometry args={[0.62 / wide, 0.2, 0.02]} />
            <meshStandardMaterial color="#1b1e23" roughness={0.5} />
          </mesh>
          <Dial position={[0.17 / wide, 0.16, r + 0.035]} r={0.045} dark ticks={false} />
          <Html position={[-0.1 / wide, 0.16, r + 0.05]} center distanceFactor={4.8} zIndexRange={[5, 0]}>
            <div className="vm-screen hot"><b>{T} °C</b></div>
          </Html>
        </group>
      )}
    </group>
  )
}

/** support percé où les pipettes tiennent debout */
function PipetteStand({ at }) {
  return (
    <group position={[at[0], 0, at[2]]}>
      <mesh position={[0, 0.025, 0]}>
        <cylinderGeometry args={[0.2, 0.22, 0.05, 32]} />
        <meshStandardMaterial color="#2d3138" roughness={0.5} />
      </mesh>
      <mesh position={[-0.15, 0.45, 0]}>
        <cylinderGeometry args={[0.018, 0.018, 0.85, 12]} />
        <meshStandardMaterial {...steel} />
      </mesh>
      <mesh position={[0, 0.4, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.05, 0.016, 8, 24]} />
        <meshStandardMaterial color="#d5dade" roughness={0.5} />
      </mesh>
      <mesh position={[-0.1, 0.4, 0]}>
        <boxGeometry args={[0.1, 0.025, 0.04]} />
        <meshStandardMaterial color="#d5dade" roughness={0.5} />
      </mesh>
    </group>
  )
}

/** étagère des réactifs : les étiquettes restent visibles derrière la verrerie */
export const SHELF_Y = 0.42
function Shelf({ x, z, w }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, SHELF_Y - 0.025, 0]}>
        <boxGeometry args={[w, 0.05, 0.62]} />
        <WoodMaterial color="#b98a58" repeat={[w / 2.5, 0.3]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (w / 2 - 0.06), (SHELF_Y - 0.05) / 2, 0]}>
          <boxGeometry args={[0.05, SHELF_Y - 0.05, 0.56]} />
          <meshStandardMaterial color="#2d3138" metalness={0.35} roughness={0.55} />
        </mesh>
      ))}
    </group>
  )
}

export default function Bench({ lab, onChange }) {
  const { fixtures: f = {} } = lab.def
  const { tier } = useQuality()
  const gl = useThree((s) => s.gl)
  gl.localClippingEnabled = true
  return (
    <group key={tier}>
      <Table size={[7.4, 0.14, 2.7]} position={[0, -0.07, 0.05]} color="#d5dde1" />
      {f.shelf && <Shelf {...f.shelf} />}
      {f.holders?.map((at, i) => <PipetteStand key={i} at={at} />)}
      {f.phmeter && <PHMeter lab={lab} {...f.phmeter} />}
      {f.baths?.map((b, i) => <Bath key={i} {...b} />)}
      {lab.burette && <Station lab={lab} />}
      {Object.values(lab.items).map((it) => <Item key={it.id} lab={lab} item={it} onChange={onChange} />)}
      <Guide lab={lab} />
      <Flow lab={lab} />
    </group>
  )
}
