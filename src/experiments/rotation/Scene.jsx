import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import { crispLathe } from '../../components/three/geometry.js'
import { Table } from '../../components/three/Lab.jsx'
import { HookMass, Pulley, Stand, brass, steel } from '../../components/three/props.jsx'
import { R_DRUM, H } from './model.js'

const K = 2 // unités par mètre
const AY = 2.6 // hauteur de la tige tournante
const DY = 2.2 // hauteur du tambour
const PX = 1.9 // poulie
const PR = 0.12

export default function RotationScene({ sim }) {
  const p = sim.paramsRef.current
  const rotor = useRef()
  const mass = useRef()
  const vert = useRef()
  const pulley = useRef()
  const d = (p.d / 100) * K
  const rD = R_DRUM * K * 2.5 // tambour dessiné un peu plus gros
  const massSize = 0.08 + 0.12 * Math.cbrt(p.m / 200)
  const yTop = DY - PR - 0.05

  const drum = useMemo(
    () => crispLathe([[0, -0.07], [rD + 0.03, -0.07], [rD + 0.03, -0.045], [rD - 0.012, -0.03], [rD - 0.012, 0.03], [rD + 0.03, 0.045], [rD + 0.03, 0.07], [0, 0.07]], 48),
    [rD],
  )

  useFrame(() => {
    const s = sim.stateRef.current
    rotor.current.rotation.y = -s.th
    pulley.current.rotation.z = -(s.fall * K) / PR
    const y = yTop - 0.25 - s.fall * K
    mass.current.position.y = y
    vert.current.scale.y = Math.max(yTop - y, 0.01)
    vert.current.position.y = (yTop + y) / 2
  })

  return (
    <group>
      <Table size={[7, 0.16, 3.4]} position={[0.6, -0.08, 0]} />
      {/* socle + axe vertical */}
      <Stand height={AY} base={[1.1, 1.1]} />
      <mesh position={[0, DY - 0.12, 0]}>
        <cylinderGeometry args={[0.07, 0.07, 0.08, 24]} />
        <meshStandardMaterial {...brass} />
      </mesh>
      <group ref={rotor}>
        {/* tambour à gorge */}
        <mesh geometry={drum} position={[0, DY, 0]} castShadow>
          <meshPhysicalMaterial color="#b8372f" roughness={0.4} clearcoat={0.6} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[0, DY, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[rD - 0.004, 0.016, 8, 48]} />
          <meshStandardMaterial color="#f0e8d2" roughness={0.9} />
        </mesh>
        {/* tige + masselottes */}
        <mesh position={[0, AY, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.025, 0.025, 1.3, 16]} />
          <meshStandardMaterial {...steel} />
        </mesh>
        <mesh position={[0, AY, 0]}>
          <cylinderGeometry args={[0.08, 0.08, 0.1, 24]} />
          <meshStandardMaterial color="#3a3f47" metalness={0.6} roughness={0.35} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * d, AY, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.09, 0.09, 0.12, 28]} />
            <meshStandardMaterial {...brass} />
          </mesh>
        ))}
        {/* repère pour voir la rotation */}
        <mesh position={[0.65, AY, 0]}>
          <sphereGeometry args={[0.03, 12, 8]} />
          <meshBasicMaterial color="#e5484d" />
        </mesh>
      </group>
      {/* fil horizontal tambour → poulie */}
      <mesh position={[PX / 2, DY, rD]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.006, 0.006, PX, 6]} />
        <meshStandardMaterial color="#f5efe0" />
      </mesh>
      {/* poulie sur potence */}
      <Stand position={[PX + 0.36, 0, rD]} height={DY + 0.12} arm={{ y: DY - PR, length: -0.3 }} base={[0.6, 0.7]} />
      <group position={[PX, DY - PR, rD]}>
        <Pulley ref={pulley} r={PR} />
        {[-0.05, 0.05].map((z) => (
          <mesh key={z} position={[0.05, 0, z]}>
            <boxGeometry args={[0.2, 0.06, 0.014]} />
            <meshStandardMaterial color="#5c646f" metalness={0.75} roughness={0.4} />
          </mesh>
        ))}
      </group>
      {/* fil vertical + masse */}
      <mesh ref={vert} position={[PX + PR, yTop, rD]}>
        <cylinderGeometry args={[0.006, 0.006, 1, 6]} />
        <meshStandardMaterial color="#f5efe0" />
      </mesh>
      <group ref={mass} position={[PX + PR, yTop - 0.25, rD]}>
        <HookMass r={massSize * 0.6} h={massSize} />
        <Html position={[0.35, -massSize / 2, 0]} center zIndexRange={[10, 0]}><span className="lbl tiny">m = {p.m} g</span></Html>
      </group>
      <Html position={[0, AY + 0.35, 0]} center zIndexRange={[10, 0]}><span className="lbl tiny">masselottes à d = {p.d} cm</span></Html>
      <Html position={[PX + 0.6, yTop - 0.25 - H * K, rD]} center zIndexRange={[10, 0]}><span className="lbl tiny">sol (h = {H} m)</span></Html>
      <mesh position={[PX + PR, yTop - 0.25 - H * K - massSize - 0.12, rD]}>
        <boxGeometry args={[0.6, 0.02, 0.6]} />
        <meshStandardMaterial color="#3a2c20" />
      </mesh>
    </group>
  )
}
