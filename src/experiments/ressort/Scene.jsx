import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import { Table } from '../../components/three/Lab.jsx'
import { Ruler, Spring, brass, cast, steel } from '../../components/three/props.jsx'

const WALL_X = -2.4
const EQ_X = 0.6 // position d'équilibre (centre du solide)
const SCALE = 10 // 1 m réel = 10 unités → 10 cm = 1 unité
const Y = 0.35

function Arrow({ color, aref }) {
  // flèche unitaire selon +x ; échelle et sens réglés dans useFrame
  return (
    <group ref={aref}>
      <mesh position={[0.5, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <cylinderGeometry args={[0.035, 0.035, 1, 10]} />
        <meshBasicMaterial color={color} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[1, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <coneGeometry args={[0.09, 0.22, 14]} />
        <meshBasicMaterial color={color} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}

export default function SpringScene({ sim }) {
  const spring = useRef()
  const body = useRef()
  const hook = useRef()
  const fArrow = useRef()
  const vArrow = useRef()

  useFrame(() => {
    const s = sim.stateRef.current
    const p = sim.paramsRef.current
    const side = 0.25 + 0.35 * Math.cbrt(p.m / 1000) // taille du solide selon m
    const cx = EQ_X + s.x * SCALE
    body.current.position.x = cx
    body.current.scale.setScalar(side)
    const left = cx - side / 2
    spring.current.setLength(Math.max(left - WALL_X - 0.06, 0.05))
    hook.current.position.x = left

    // force de rappel T = −k·x (rouge), vitesse v (verte)
    const F = -p.k * s.x
    const fl = Math.min(Math.abs(F) * 0.6, 2.2)
    fArrow.current.visible = fl > 0.03
    fArrow.current.position.set(cx, Y + side / 2 + 0.25, 0)
    fArrow.current.scale.set(Math.sign(F) * fl || 1, 1, 1)
    const vl = Math.min(Math.abs(s.v) * 2.2, 1.6)
    vArrow.current.visible = vl > 0.03
    vArrow.current.position.set(cx, Y + side / 2 + 0.55, 0)
    vArrow.current.scale.set(Math.sign(s.v) * vl || 1, 1, 1)
  })

  return (
    <group>
      <Table size={[7.4, 0.16, 3]} position={[0, -0.08, 0]} />
      {/* rail en aluminium : semelle, deux glissières et embouts */}
      <mesh position={[0, 0.02, 0]}>
        <boxGeometry args={[6, 0.04, 0.72]} />
        <meshStandardMaterial color="#a4acb5" metalness={0.85} roughness={0.36} />
      </mesh>
      {[-0.27, 0.27].map((z) => (
        <mesh key={z} position={[0, 0.055, z]}>
          <boxGeometry args={[6, 0.04, 0.07]} />
          <meshStandardMaterial color="#c3cad2" metalness={0.92} roughness={0.22} />
        </mesh>
      ))}
      <mesh position={[3.02, 0.06, 0]}>
        <boxGeometry args={[0.06, 0.12, 0.76]} />
        <meshStandardMaterial color="#1b1e23" roughness={0.7} />
      </mesh>

      {/* support fixe : équerre en fonte vissée sur la table */}
      <mesh position={[WALL_X - 0.08, 0.5, 0]}>
        <boxGeometry args={[0.12, 1, 0.8]} />
        <meshStandardMaterial {...cast} />
      </mesh>
      <mesh position={[WALL_X - 0.4, 0.05, 0]}>
        <boxGeometry args={[0.7, 0.1, 0.8]} />
        <meshStandardMaterial {...cast} />
      </mesh>
      <mesh position={[WALL_X - 0.27, 0.3, 0]} rotation={[0, 0, 0.75]}>
        <boxGeometry args={[0.08, 0.62, 0.08]} />
        <meshStandardMaterial {...cast} />
      </mesh>
      {[-0.28, 0.28].map((z) => (
        <mesh key={z} position={[WALL_X - 0.58, 0.115, z]}>
          <cylinderGeometry args={[0.05, 0.05, 0.035, 6]} />
          <meshStandardMaterial {...steel} />
        </mesh>
      ))}
      <mesh position={[WALL_X, Y, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.2, 0.2, 0.04, 28]} />
        <meshStandardMaterial {...steel} />
      </mesh>

      {/* ressort */}
      <group position={[WALL_X + 0.02, Y, 0]}>
        <Spring ref={spring} />
      </group>

      {/* solide : bloc verni, attaché au ressort par une rondelle */}
      <group ref={body} position={[EQ_X, Y, 0]}>
        <mesh castShadow>
          <boxGeometry args={[1, 1, 1]} />
          <meshPhysicalMaterial color="#d5383c" roughness={0.38} clearcoat={0.7} clearcoatRoughness={0.2} />
        </mesh>
        {/* repère du centre d'inertie */}
        <mesh position={[0, 0, 0.503]}>
          <ringGeometry args={[0.07, 0.1, 28]} />
          <meshStandardMaterial color="#fff" roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.505, 0]}>
          <cylinderGeometry args={[0.2, 0.2, 0.06, 28]} />
          <meshStandardMaterial {...brass} />
        </mesh>
      </group>
      <mesh ref={hook} position={[EQ_X, Y, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.2, 0.2, 0.05, 28]} />
        <meshStandardMaterial {...steel} />
      </mesh>

      {/* règle graduée en cm, origine à la position d'équilibre */}
      <Ruler position={[EQ_X, 0.02, 0.72]} length={3} from={-15} to={15} origin width={0.34} />
      <Html position={[EQ_X + 1.9, 0.08, 0.8]} center className="lbl tiny" zIndexRange={[10, 0]}>
        x (cm)
      </Html>

      {/* repère d'équilibre */}
      <mesh position={[EQ_X, 0.9, -0.62]}>
        <boxGeometry args={[0.015, 1.7, 0.015]} />
        <meshBasicMaterial color="#e0a000" />
      </mesh>

      <Arrow color="#ff6b6b" aref={fArrow} />
      <Arrow color="#4cd17a" aref={vArrow} />
    </group>
  )
}
