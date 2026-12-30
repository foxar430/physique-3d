/*
 * Géométries et matériaux « de labo » qui remplacent ceux de three dans les scènes de physique
 * (via extend de r3f, donc sans toucher au JSX des expériences) :
 *  - arêtes légèrement arrondies, qui accrochent la lumière comme un vrai objet ;
 *  - nombre de facettes adapté à la taille de l'objet et au niveau de qualité ;
 *  - matériaux simplifiés en qualité légère, légères traces d'usage en qualité élevée.
 */
import { extend } from '@react-three/fiber'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

/** Solide de révolution à arêtes nettes. pts : [rayon, y], profil parcouru de bas en haut côté extérieur. */
export function crispLathe(pts, n = 40) {
  const pos = [], nor = [], uv = [], idx = []
  for (let j = 1; j < pts.length; j++) {
    const [r0, y0] = pts[j - 1], [r1, y1] = pts[j]
    const l = Math.hypot(r1 - r0, y1 - y0) || 1
    const nr = (y1 - y0) / l, ny = (r0 - r1) / l
    const b = pos.length / 3
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a)
      pos.push(r0 * s, y0, r0 * c, r1 * s, y1, r1 * c)
      nor.push(nr * s, ny, nr * c, nr * s, ny, nr * c)
      uv.push(i / n, 0, i / n, 1)
      if (i < n) { const k = b + 2 * i; idx.push(k, k + 2, k + 1, k + 2, k + 3, k + 1) }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setIndex(idx)
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  return g
}

function bevelCylinder(rt, rb, h, n) {
  const b = Math.min(0.014, 0.16 * Math.min(rt, rb, h))
  const pos = [], nor = [], uv = [], idx = []
  const slope = (rb - rt) / h
  const k = 1 / Math.hypot(1, slope)
  // anneaux : rayon, y, normale (radiale, verticale), v
  const rings = [
    [rt - b, h / 2, 0, 1, 1], [rt, h / 2 - b, k, slope * k, 1],
    [rb, -h / 2 + b, k, slope * k, 0], [rb - b, -h / 2, 0, -1, 0],
  ]
  for (const [r, y, nr, ny, v] of rings)
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a)
      pos.push(r * s, y, r * c); nor.push(nr * s, ny, nr * c); uv.push(i / n, v)
    }
  const w = n + 1
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < n; i++) {
      const a = j * w + i, d = a + w
      idx.push(a, d, a + 1, d, d + 1, a + 1)
    }
  const g = new THREE.BufferGeometry()
  g.addGroup(0, idx.length, 0)
  for (const top of [1, -1]) {
    const start = idx.length
    const c0 = pos.length / 3
    const r = (top > 0 ? rt : rb) - b
    pos.push(0, (top * h) / 2, 0); nor.push(0, top, 0); uv.push(0.5, 0.5)
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a)
      pos.push(r * s, (top * h) / 2, r * c); nor.push(0, top, 0); uv.push(c * 0.5 + 0.5, s * 0.5 * top + 0.5)
      if (i < n) top > 0 ? idx.push(c0 + 1 + i, c0 + 2 + i, c0) : idx.push(c0 + 2 + i, c0 + 1 + i, c0)
    }
    g.addGroup(start, idx.length - start, top > 0 ? 1 : 2)
  }
  g.setIndex(idx)
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  return g
}

/* bruit de valeur 3D : fait varier un peu la rugosité et la teinte (traces, poussière) */
const NOISE = /* glsl */ `
varying vec3 vLabP;
float labH(vec3 p){ p = fract(p * 0.3183099 + .1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float labN(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(labH(i),labH(i+vec3(1,0,0)),f.x),mix(labH(i+vec3(0,1,0)),labH(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(labH(i+vec3(0,0,1)),labH(i+vec3(1,0,1)),f.x),mix(labH(i+vec3(0,1,1)),labH(i+vec3(1,1,1)),f.x),f.y),f.z); }
`
function wear(sh) {
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vLabP;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLabP = position * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));')
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\n' + NOISE)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      float labW = 0.65 * labN(vLabP * 5.0) + 0.35 * labN(vLabP * 19.0) - 0.5;
      roughnessFactor = clamp(roughnessFactor * (1.0 + 0.7 * labW) + 0.05 * labW, 0.04, 1.0);
      diffuseColor.rgb *= 1.0 + 0.10 * labW;`)
}
class WornStandard extends THREE.MeshStandardMaterial {
  onBeforeCompile(sh) { wear(sh) }
  customProgramCacheKey() { return 'lab-wear' }
}
class WornPhysical extends THREE.MeshPhysicalMaterial {
  onBeforeCompile(sh) { wear(sh) }
  customProgramCacheKey() { return 'lab-wear' }
}

/** Par défaut, tout objet reçoit les ombres. */
class LabMesh extends THREE.Mesh {
  constructor(g, m) {
    super(g, m)
    this.receiveShadow = true
  }
}

function makeClasses(tier) {
  const low = tier === 'low'
  const round = (n, r) => (low ? Math.min(n, r < 0.03 ? 8 : 20) : r > 0.25 ? Math.max(n, tier === 'high' ? 64 : 40) : r > 0.03 ? Math.max(n, tier === 'high' ? 32 : 24) : n)

  class Box extends THREE.BufferGeometry {
    constructor(w = 1, h = 1, d = 1, a = 1, b = 1, c = 1) {
      super()
      const m = Math.min(w, h, d)
      const plain = low || m < 0.035 || a > 1 || b > 1 || c > 1
      return plain ? new THREE.BoxGeometry(w, h, d, a, b, c) : new RoundedBoxGeometry(w, h, d, 1, Math.min(0.022, m * 0.12))
    }
  }
  class Cylinder extends THREE.BufferGeometry {
    constructor(rt = 1, rb = 1, h = 1, n = 32, hs = 1, open = false, t0 = 0, tl = Math.PI * 2) {
      super()
      const r = Math.max(rt, rb)
      const full = tl > 6.28
      const k = full ? round(n, r) : n
      if (low || open || !full || hs > 1 || Math.min(rt, rb) < 0.03 || h < 0.02) return new THREE.CylinderGeometry(rt, rb, h, k, hs, open, t0, tl)
      return bevelCylinder(rt, rb, h, k)
    }
  }
  class Sphere extends THREE.SphereGeometry {
    constructor(r = 1, w = 32, h = 16, ...rest) {
      const tiny = tier !== 'high' && r < 0.05 // billes instanciées par centaines
      if (tiny) { w = Math.min(w, low ? 8 : 10); h = Math.min(h, low ? 6 : 8) }
      const k = low ? Math.min(w, 20) : r > 0.05 ? Math.max(w, tier === 'high' ? 40 : 28) : w
      super(r, k, low ? Math.min(h, 14) : r > 0.05 ? Math.max(h, Math.round(k * 0.6)) : h, ...rest)
    }
  }
  return {
    Mesh: LabMesh,
    BoxGeometry: Box,
    CylinderGeometry: Cylinder,
    SphereGeometry: Sphere,
    MeshStandardMaterial: tier === 'high' ? WornStandard : THREE.MeshStandardMaterial,
    // le vernis coûte un second calcul de reflet par pixel : supprimé en qualité légère
    MeshPhysicalMaterial: tier === 'high' ? WornPhysical : low ? THREE.MeshStandardMaterial : THREE.MeshPhysicalMaterial,
  }
}
const cache = {}
/** À appeler pendant le rendu, avant la création des enfants de la scène. */
export const useLabCatalogue = (tier) => extend((cache[tier] ??= makeClasses(tier)))
