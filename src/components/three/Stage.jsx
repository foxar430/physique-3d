import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer } from '@react-three/drei'
import * as THREE from 'three'
import { SETTINGS, lowerQuality } from '../../lib/quality.js'
import { useLabCatalogue } from './geometry.js'
import { fadeMask, floorTexture, grassTexture, skyTexture } from './textures.js'

export const FLOOR_Y = -2.6

const SKIES = {
  lab: [[0, '#12161c'], [0.34, '#232b35'], [0.5, '#3a4653'], [0.56, '#2a323c'], [1, '#14181e']],
  dark: [[0, '#0b0d11'], [0.5, '#1a1f27'], [1, '#0b0d11']],
  outdoor: [[0, '#173a63'], [0.38, '#4d7ba6'], [0.5, '#a9c0cd'], [0.53, '#40573f'], [1, '#22321f']],
}

/** Décor : fond dégradé et sol (deux appels de dessin en tout). */
function Room({ kind }) {
  const sky = skyTexture(kind, SKIES[kind])
  const out = kind === 'outdoor'
  const ground = out ? grassTexture() : floorTexture()
  if (out) ground.repeat.set(14, 14)
  return (
    <group userData={{ decor: true }}>
      <mesh renderOrder={-10} frustumCulled={false}>
        <sphereGeometry args={[60, 24, 24]} />
        <meshBasicMaterial map={sky} side={THREE.BackSide} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, out ? -0.01 : FLOOR_Y, 0]} renderOrder={-9} receiveShadow>
        <planeGeometry args={out ? [70, 70] : [26, 26]} />
        <meshStandardMaterial map={ground} alphaMap={out ? fadeMask() : null} color={kind === 'dark' ? '#666' : '#fff'} transparent roughness={out ? 1 : 0.55} depthWrite={false} />
      </mesh>
    </group>
  )
}

/** Mesure les images par seconde ; deux mesures basses de suite → un cran de moins. */
function PerfGuard() {
  const s = useRef({ t: 0, n: 0, warm: 0, bad: 0 })
  useFrame((_, dt) => {
    const m = s.current
    if (dt > 0.3) return // onglet en arrière-plan ou scène hors de l'écran
    m.warm += dt
    if (m.warm < 2) return // compilation des shaders
    m.t += dt
    m.n++
    if (m.t < 2) return
    m.bad = m.n / m.t < 34 ? m.bad + 1 : 0
    m.t = m.n = 0
    if (m.bad >= 2) lowerQuality()
  })
  return null
}

/** Les objets pleins projettent une ombre, même si l'expérience ne le précise pas. */
function AutoShadows({ root }) {
  const next = useRef(0)
  useFrame(({ clock }) => {
    if (clock.elapsedTime < next.current) return
    next.current = clock.elapsedTime + 1
    root.current?.traverse((o) => {
      if (!o.isMesh || o.userData.shadowSet) return
      o.userData.shadowSet = true
      const m = o.material
      if (m?.isMeshStandardMaterial && !m.transparent) o.castShadow = true
    })
  })
  return null
}

function Shadows({ on }) {
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    gl.shadowMap.enabled = on
    gl.shadowMap.needsUpdate = true
  }, [gl, on])
  return null
}

/** Éclairage, reflets et décor communs à toutes les expériences de physique. */
export default function Stage({ tier, room = 'lab', children }) {
  useLabCatalogue(tier)
  const q = SETTINGS[tier]
  const root = useRef()
  const dim = room === 'dark' || room === 'space'
  const sun = useMemo(() => (room === 'outdoor' ? '#fff1d6' : '#fff6ea'), [room])
  return (
    <group key={tier}>
      <Shadows on={q.shadows} />
      <PerfGuard />
      {q.shadows && <AutoShadows root={root} />}
      <color attach="background" args={['#14171c']} />
      <hemisphereLight args={['#dfe9f5', '#4a3d30', dim ? 0.45 : 0.7]} />
      <directionalLight
        position={[4, 8, 5]}
        intensity={dim ? 1.3 : 2}
        color={sun}
        castShadow={q.shadows}
        shadow-mapSize={[q.shadowMap || 512, q.shadowMap || 512]}
        shadow-camera-left={-7}
        shadow-camera-right={7}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
        shadow-camera-far={24}
        shadow-bias={-0.0004}
        shadow-normalBias={0.015}
        shadow-radius={tier === 'high' ? 5 : 3}
      />
      <directionalLight position={[-5, 3, -4]} intensity={0.5} color="#bcd4ff" />
      {/* reflets de studio procéduraux, calculés une seule fois */}
      <Environment resolution={q.env} frames={1}>
        <color attach="background" args={['#5d6874']} />
        <Lightformer form="rect" intensity={2.4} position={[0, 6, 2]} rotation-x={Math.PI / 2} scale={[9, 2, 1]} />
        <Lightformer form="rect" intensity={1.8} position={[0, 6, -3]} rotation-x={Math.PI / 2} scale={[9, 1.2, 1]} />
        <Lightformer form="rect" intensity={1.6} position={[-6, 2, 0]} rotation-y={Math.PI / 2} scale={[3, 4, 1]} color="#dbe9ff" />
        <Lightformer form="rect" intensity={1.2} position={[-6, 2, 4]} rotation-y={Math.PI / 2} scale={[3, 4, 1]} color="#dbe9ff" />
        <Lightformer form="rect" intensity={0.8} position={[6, 2, -2]} rotation-y={-Math.PI / 2} scale={[8, 3, 1]} color="#ffe9cf" />
        <Lightformer form="rect" intensity={0.35} position={[0, -5, 0]} rotation-x={-Math.PI / 2} scale={[12, 12, 1]} color="#a5835e" />
      </Environment>
      {room !== 'space' && <Room kind={room} />}
      <group ref={root}>{children}</group>
    </group>
  )
}
