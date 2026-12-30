/* Matériel de TP partagé par les expériences de mécanique. */
import { forwardRef, useImperativeHandle, useMemo } from 'react'
import * as THREE from 'three'
import { useQuality } from '../../lib/quality.js'
import { crispLathe } from './geometry.js'
import { rulerTexture, woodTexture } from './textures.js'

export const steel = { color: '#c9ced6', metalness: 0.95, roughness: 0.22 }
export const brass = { color: '#cf9f45', metalness: 0.92, roughness: 0.24 }
export const cast = { color: '#2d3138', metalness: 0.35, roughness: 0.55 } // fonte peinte

export const WoodMaterial = ({ color = '#b98a58', repeat }) => {
  const map = useMemo(() => {
    const t = woodTexture()
    if (!repeat) return t
    const c = t.clone()
    c.repeat.set(...repeat)
    return c
  }, [repeat?.[0], repeat?.[1]]) // eslint-disable-line react-hooks/exhaustive-deps
  return <meshStandardMaterial color={color} map={map} roughness={0.62} />
}

/** Vis moletée. */
export function Knob({ position, rotation, r = 0.045, color = '#1b1d21' }) {
  return (
    <group position={position} rotation={rotation}>
      <mesh position={[0, 0.05, 0]}>
        <cylinderGeometry args={[r, r * 0.85, 0.05, 10]} />
        <meshStandardMaterial color={color} roughness={0.6} />
      </mesh>
      <mesh>
        <cylinderGeometry args={[0.014, 0.014, 0.1, 8]} />
        <meshStandardMaterial {...steel} />
      </mesh>
    </group>
  )
}

/** Noix de serrage entre une tige verticale et une tige horizontale (selon x). */
export function BossHead({ position }) {
  return (
    <group position={position}>
      <mesh castShadow>
        <boxGeometry args={[0.15, 0.17, 0.15]} />
        <meshStandardMaterial color="#5c646f" metalness={0.75} roughness={0.42} />
      </mesh>
      <Knob position={[0, 0.02, 0.09]} rotation={[Math.PI / 2, 0, 0]} />
    </group>
  )
}

/**
 * Potence : pied en fonte sur patins, tige inox et, si `arm` est donné,
 * un bras horizontal { y, length } (length < 0 : vers la gauche) serré par une noix.
 */
export function Stand({ position = [0, 0, 0], height = 1.5, arm, base = [0.62, 0.46] }) {
  const [w, d] = base
  return (
    <group position={position}>
      <mesh position={[0, 0.055, 0]} castShadow>
        <boxGeometry args={[w, 0.06, d]} />
        <meshStandardMaterial {...cast} />
      </mesh>
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b], i) => (
        <mesh key={i} position={[a * (w / 2 - 0.06), 0.0125, b * (d / 2 - 0.06)]}>
          <cylinderGeometry args={[0.035, 0.04, 0.025, 12]} />
          <meshStandardMaterial color="#101113" roughness={0.95} />
        </mesh>
      ))}
      <mesh position={[0, 0.12, 0]}>
        <cylinderGeometry args={[0.055, 0.075, 0.09, 20]} />
        <meshStandardMaterial {...cast} />
      </mesh>
      <mesh position={[0, height / 2 + 0.04, 0]} castShadow>
        <cylinderGeometry args={[0.03, 0.03, height - 0.08, 16]} />
        <meshStandardMaterial {...steel} />
      </mesh>
      {arm && (
        <>
          <BossHead position={[0, arm.y, 0]} />
          <mesh position={[arm.length / 2 - Math.sign(arm.length) * 0.06, arm.y, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.022, 0.022, Math.abs(arm.length) + 0.12, 14]} />
            <meshStandardMaterial {...steel} />
          </mesh>
          <mesh position={[arm.length, arm.y, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.031, 0.031, 0.05, 14]} />
            <meshStandardMaterial color="#15171a" roughness={0.8} />
          </mesh>
        </>
      )}
    </group>
  )
}

/** Poulie à gorge, d'axe z, avec des trous (la rotation se voit). */
export const Pulley = forwardRef(function Pulley({ r = 0.12, width = 0.05, color = '#d3d7dc' }, ref) {
  const geo = useMemo(() => {
    const w = width / 2
    return crispLathe([[0, -w * 0.6], [r * 0.82, -w * 0.6], [r * 0.9, -w], [r * 1.12, -w], [r * 1.12, -w * 0.7], [r, 0], [r * 1.12, w * 0.7], [r * 1.12, w], [r * 0.9, w], [r * 0.82, w * 0.6], [0, w * 0.6]], 48)
  }, [r, width])
  return (
    <group ref={ref}>
      <mesh geometry={geo} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <meshStandardMaterial color={color} metalness={0.8} roughness={0.32} side={THREE.DoubleSide} />
      </mesh>
      {[1, -1].map((s) => [0, 1, 2, 3, 4].map((k) => (
        <mesh key={s + '' + k} position={[r * 0.52 * Math.cos(k * 1.2566), r * 0.52 * Math.sin(k * 1.2566), s * (width * 0.3 + 0.001)]} rotation={[0, s > 0 ? 0 : Math.PI, 0]}>
          <circleGeometry args={[r * 0.17, 16]} />
          <meshStandardMaterial color="#23262b" roughness={0.9} />
        </mesh>
      )))}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[r * 0.2, r * 0.2, width * 1.5, 16]} />
        <meshStandardMaterial {...brass} />
      </mesh>
    </group>
  )
})

/** Masse à crochet ; l'origine est le point d'accrochage (haut du crochet). */
export const HOOK = 0.1
export function HookMass({ r = 0.09, h = 0.15, color = '#cf9f45' }) {
  const geo = useMemo(() => {
    const b = Math.min(0.014, r * 0.15)
    const g = Math.min(0.012, r * 0.12)
    return crispLathe([
      [0, 0], [r * 0.3, 0], [r * 0.34, -b], [r - b, -b], [r, -2 * b], [r, -h * 0.42], [r - g, -h * 0.45], [r - g, -h * 0.52], [r, -h * 0.55], [r, -h + b], [r - b, -h], [0, -h],
    ].reverse())
  }, [r, h])
  return (
    <group>
      <mesh position={[0, -0.035, 0]} rotation={[0, 0, -0.6]}>
        <torusGeometry args={[0.028, 0.0075, 8, 20, 4.6]} />
        <meshStandardMaterial {...steel} />
      </mesh>
      <mesh position={[0, -0.082, 0]}>
        <cylinderGeometry args={[0.0075, 0.0075, 0.04, 8]} />
        <meshStandardMaterial {...steel} />
      </mesh>
      <mesh geometry={geo} position={[0, -HOOK, 0]} castShadow>
        <meshStandardMaterial color={color} metalness={0.88} roughness={0.28} />
      </mesh>
    </group>
  )
}

/**
 * Ressort à boudin selon +x : spires d'extrémité jointives et fil de section constante
 * (on recalcule les abscisses au lieu d'étirer la géométrie). ref.current.setLength(L)
 */
export const Spring = forwardRef(function Spring({ turns = 14, radius = 0.17, wire = 0.018, length = 2, color = '#cfd6de' }, ref) {
  const { tier } = useQuality()
  const data = useMemo(() => {
    const per = tier === 'low' ? 12 : 20
    const ns = turns * per, nr = tier === 'low' ? 5 : 8
    const pos = new Float32Array((ns + 1) * (nr + 1) * 3), nor = new Float32Array(pos.length)
    const u = new Float32Array((ns + 1) * (nr + 1)), dx = new Float32Array(u.length), idx = []
    let k = 0
    for (let i = 0; i <= ns; i++) {
      const a = (i / per) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a)
      for (let j = 0; j <= nr; j++, k++) {
        const b = (j / nr) * Math.PI * 2, rr = Math.cos(b), ax = Math.sin(b)
        nor.set([ax, rr * c, rr * s], 3 * k)
        pos.set([0, (radius + wire * rr) * c, (radius + wire * rr) * s], 3 * k)
        u[k] = i / per
        dx[k] = wire * ax
        if (i < ns && j < nr) idx.push(k, k + 1, k + nr + 1, k + 1, k + nr + 2, k + nr + 1)
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
    g.setIndex(idx)
    const END = 1.5, pitch = wire * 2.05
    let last = null
    const setLength = (L) => {
      if (last !== null && Math.abs(L - last) < 1e-5) return
      last = L
      const e = Math.min(pitch, L / turns) // pas des spires d'extrémité
      const mid = (L - 2 * END * e) / (turns - 2 * END)
      for (let q = 0; q < u.length; q++) {
        const t = u[q]
        pos[3 * q] = dx[q] + (t < END ? t * e : t > turns - END ? L - (turns - t) * e : END * e + (t - END) * mid)
      }
      g.attributes.position.needsUpdate = true
    }
    setLength(length)
    return { g, setLength }
  }, [turns, radius, wire, tier]) // eslint-disable-line react-hooks/exhaustive-deps
  useImperativeHandle(ref, () => ({ setLength: data.setLength }), [data])
  return (
    <mesh geometry={data.g} frustumCulled={false} castShadow>
      <meshStandardMaterial color={color} metalness={0.92} roughness={0.24} side={THREE.DoubleSide} />
    </mesh>
  )
})

/** Dynamomètre à ressort. Origine : anneau du haut ; `F` lue sur une échelle de 0 à `max` N. */
export function Dynamometer({ F, max = 5, length = 0.7, r = 0.065 }) {
  const span = length * 0.72
  const y0 = -0.08 - length * 0.18
  const y = y0 - Math.min(1, F / max) * span * 0.9
  const spring = useMemo(() => {
    class H extends THREE.Curve {
      getPoint(t, o = new THREE.Vector3()) {
        const a = t * 16 * Math.PI * 2
        return o.set(0.024 * Math.cos(a), -t, 0.024 * Math.sin(a))
      }
    }
    return new THREE.TubeGeometry(new H(), 220, 0.0045, 5)
  }, [])
  const sL = Math.max(0.03, -0.09 - y)
  const bottom = -0.08 - length
  return (
    <group>
      <mesh position={[0, -0.03, 0]}>
        <torusGeometry args={[0.03, 0.007, 8, 20]} />
        <meshStandardMaterial {...steel} />
      </mesh>
      {[-0.08, bottom].map((yy) => (
        <mesh key={yy} position={[0, yy, 0]} castShadow>
          <cylinderGeometry args={[r * 1.12, r * 1.12, 0.05, 24]} />
          <meshStandardMaterial color="#c0392b" roughness={0.45} />
        </mesh>
      ))}
      <mesh position={[0, -0.08 - length / 2, 0]}>
        <cylinderGeometry args={[r, r, length, 28, 1, true]} />
        <meshPhysicalMaterial color="#eaf5ff" transparent opacity={0.22} roughness={0.05} clearcoat={1} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      {/* échelle blanche graduée au fond du tube */}
      <mesh position={[0, -0.08 - length / 2, 0]}>
        <cylinderGeometry args={[r * 0.93, r * 0.93, length * 0.94, 20, 1, true, Math.PI * 0.62, Math.PI * 0.76]} />
        <meshStandardMaterial color="#f6f3ea" roughness={0.7} side={THREE.DoubleSide} />
      </mesh>
      {Array.from({ length: 11 }, (_, k) => (
        <mesh key={k} position={[0, y0 - (k / 10) * span * 0.9, -r * 0.88]}>
          <boxGeometry args={[k % 5 === 0 ? 0.07 : 0.04, 0.005, 0.004]} />
          <meshBasicMaterial color="#222" />
        </mesh>
      ))}
      <mesh geometry={spring} position={[0, -0.09, 0]} scale={[1, sL, 1]}>
        <meshStandardMaterial {...steel} />
      </mesh>
      <mesh position={[0, y, 0]}>
        <cylinderGeometry args={[r * 0.8, r * 0.8, 0.018, 20]} />
        <meshStandardMaterial color="#e5484d" roughness={0.4} />
      </mesh>
      <mesh position={[0, (y + bottom - 0.12) / 2, 0]}>
        <cylinderGeometry args={[0.008, 0.008, y - bottom + 0.12, 8]} />
        <meshStandardMaterial {...steel} />
      </mesh>
    </group>
  )
}

/** Réglet en bois posé à plat, centré, long de `length` unités. */
export function Ruler({ length, from, to, width = 0.24, origin, ...props }) {
  return (
    <group {...props}>
      <mesh>
        <boxGeometry args={[length * 1.0417, 0.03, width]} />
        <meshStandardMaterial color="#d9b777" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.0165, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[length * 1.0417, width]} />
        <meshStandardMaterial map={rulerTexture(from, to, { origin })} roughness={0.55} />
      </mesh>
    </group>
  )
}

/** Bouton rotatif d'appareil : jupe, repère blanc et graduations sérigraphiées. Axe +z. */
export function Dial({ position, r = 0.07, turn = 0.6, dark = false, ticks = true }) {
  return (
    <group position={position}>
      {ticks && Array.from({ length: 9 }, (_, k) => {
        const a = -2.2 + (k * 4.4) / 8
        return (
          <mesh key={k} position={[Math.sin(a) * r * 1.45, Math.cos(a) * r * 1.45, 0.002]} rotation={[0, 0, -a]}>
            <planeGeometry args={[r * 0.09, r * 0.28]} />
            <meshBasicMaterial color={dark ? '#c9d1da' : '#3a3f47'} />
          </mesh>
        )
      })}
      <mesh position={[0, 0, 0.012]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[r * 1.15, r * 1.2, 0.022, 28]} />
        <meshStandardMaterial color="#17191d" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0, 0.045]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[r * 0.82, r * 0.92, 0.06, 28]} />
        <meshStandardMaterial color="#aab1ba" metalness={0.75} roughness={0.32} />
      </mesh>
      <group rotation={[0, 0, -turn]}>
        <mesh position={[0, r * 0.5, 0.0765]}>
          <planeGeometry args={[r * 0.14, r * 0.6]} />
          <meshBasicMaterial color="#e5484d" />
        </mesh>
      </group>
    </group>
  )
}

/** Coffret d'appareil (façade vers +z) : tôle, façade encadrée, pieds, ouïes et poignée. Posé sur y = 0. */
export function Cabinet({ w, h, d, color = '#ccd0d5', face = '#e6e8ea', handle = true }) {
  const f = 0.05
  return (
    <group>
      <mesh position={[0, f + h / 2, 0]}>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color={color} metalness={0.2} roughness={0.5} />
      </mesh>
      <mesh position={[0, f + h / 2, d / 2 + 0.004]}>
        <boxGeometry args={[w * 0.955, h * 0.93, 0.02]} />
        <meshStandardMaterial color={face} roughness={0.55} />
      </mesh>
      {[-1, 1].map((a) => [-1, 1].map((b) => (
        <mesh key={a + '' + b} position={[a * (w / 2 - 0.12), f / 2, b * (d / 2 - 0.12)]}>
          <cylinderGeometry args={[0.05, 0.045, f, 14]} />
          <meshStandardMaterial color="#111215" roughness={0.95} />
        </mesh>
      )))}
      {/* ouïes d'aération sur le dessus et les côtés */}
      {Array.from({ length: 7 }, (_, k) => (
        <mesh key={k} position={[0, f + h + 0.001, -d * 0.32 + k * 0.05]}>
          <boxGeometry args={[w * 0.45, 0.004, 0.018]} />
          <meshStandardMaterial color="#16181c" roughness={1} />
        </mesh>
      ))}
      {[-1, 1].map((a) => Array.from({ length: 5 }, (_, k) => (
        <mesh key={a + '' + k} position={[a * (w / 2 + 0.001), f + h * 0.62 + k * 0.045, -d * 0.12]}>
          <boxGeometry args={[0.004, 0.016, d * 0.4]} />
          <meshStandardMaterial color="#16181c" roughness={1} />
        </mesh>
      )))}
      {handle && (
        <group position={[0, f + h, d * 0.22]}>
          {[-1, 1].map((a) => (
            <mesh key={a} position={[a * w * 0.3, 0.04, 0]}>
              <boxGeometry args={[0.05, 0.08, 0.05]} />
              <meshStandardMaterial color="#1c1f24" roughness={0.7} />
            </mesh>
          ))}
          <mesh position={[0, 0.085, 0]}>
            <boxGeometry args={[w * 0.6 + 0.05, 0.036, 0.07]} />
            <meshStandardMaterial color="#1c1f24" roughness={0.7} />
          </mesh>
        </group>
      )}
    </group>
  )
}

/** Prise BNC (axe +z). */
export function Bnc({ position, color }) {
  return (
    <group position={position} rotation={[Math.PI / 2, 0, 0]}>
      <mesh>
        <cylinderGeometry args={[0.05, 0.05, 0.02, 6]} />
        <meshStandardMaterial {...steel} />
      </mesh>
      <mesh position={[0, 0.04, 0]}>
        <cylinderGeometry args={[0.034, 0.034, 0.08, 20]} />
        <meshStandardMaterial {...(color ? { color, roughness: 0.4 } : steel)} />
      </mesh>
    </group>
  )
}
