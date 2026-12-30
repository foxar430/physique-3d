/*
 * Verrerie : profils intérieurs [rayon, y] du bas vers le haut (unités de scène, 1 ≈ 10 cm).
 *  full : hauteur du liquide quand le récipient contient `cap` ; spout : rayon du bec ;
 *  tilt : inclinaison (rad) pour verser.
 */
const arc = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n))

export const VESSELS = {
  beaker: { h: 0.8, r: 0.34, full: 0.7, spout: 0.36, tilt: 1.25, profile: [[0, 0.015], [0.3, 0.015], [0.335, 0.05], [0.34, 0.09], [0.34, 0.8]] },
  erlen: { h: 0.84, r: 0.35, full: 0.58, spout: 0.13, tilt: 1.45, profile: [[0, 0.015], [0.31, 0.015], [0.345, 0.045], [0.35, 0.09], [0.335, 0.15], [0.15, 0.6], [0.125, 0.67], [0.12, 0.72], [0.12, 0.84]] },
  tube: { h: 0.8, r: 0.075, full: 0.6, spout: 0.08, tilt: 1.6, profile: [...arc(6, (u) => [0.075 * Math.sin((u * Math.PI) / 2), 0.085 - 0.075 * Math.cos((u * Math.PI) / 2)]), [0.075, 0.8]] },
  bottle: { h: 0.84, r: 0.25, full: 0.6, spout: 0.11, tilt: 1.3, profile: [[0, 0.015], [0.22, 0.015], [0.245, 0.045], [0.25, 0.08], [0.25, 0.52], [0.235, 0.59], [0.19, 0.645], [0.13, 0.68], [0.11, 0.71], [0.11, 0.84]] },
  dropper: { h: 0.42, r: 0.12, full: 0.24, spout: 0.0, tilt: 2.5, profile: [[0, 0.01], [0.11, 0.01], [0.12, 0.04], [0.12, 0.24], [0.1, 0.285], [0.055, 0.31], [0.05, 0.34]] },
  pipette: { h: 1.3, r: 0.09, full: 1.08, spout: 0, tilt: 0, profile: [[0.008, 0], [0.012, 0.02], [0.026, 0.14], [0.026, 0.46], [0.06, 0.52], [0.085, 0.58], [0.09, 0.64], [0.085, 0.7], [0.06, 0.76], [0.026, 0.82], [0.026, 1.3]] },
}

/* objets sans liquide : seules leurs dimensions servent */
VESSELS.probe = { h: 1.05, r: 0.05, solid: true }
VESSELS.rack = { h: 0.85, r: 0.42, solid: true }

/** table volume → hauteur, calculée une fois par type de récipient */
const tables = {}
function table(kind) {
  if (tables[kind]) return tables[kind]
  const { profile: p } = VESSELS[kind]
  const ys = [p[0][1]], vs = [0], rs = [p[0][0]]
  for (let i = 1; i < p.length; i++) {
    const [r0, y0] = p[i - 1], [r1, y1] = p[i]
    for (let k = 1; k <= 8; k++) {
      const a = r0 + ((r1 - r0) * (k - 1)) / 8, b = r0 + ((r1 - r0) * k) / 8
      ys.push(y0 + ((y1 - y0) * k) / 8)
      rs.push(b)
      vs.push(vs[vs.length - 1] + ((y1 - y0) / 8) * ((a * a + a * b + b * b) / 3))
    }
  }
  return (tables[kind] = { ys, vs, rs })
}
const interp = (xs, fs, x) => {
  let i = 1
  while (i < xs.length - 1 && xs[i] < x) i++
  const d = xs[i] - xs[i - 1]
  return fs[i - 1] + (d > 0 ? Math.min(1, Math.max(0, (x - xs[i - 1]) / d)) : 1) * (fs[i] - fs[i - 1])
}
/** hauteur et rayon de la surface pour un remplissage f = V/cap */
export function surface(kind, f) {
  const t = table(kind)
  const vFull = interp(t.ys, t.vs, VESSELS[kind].full)
  const y = interp(t.vs, t.ys, Math.max(0, f) * vFull)
  return { y, r: interp(t.ys, t.rs, y) }
}

export const BURETTE = { bottom: 1.02, H: 1.3, r: 0.042, tip: 0.86, top: 2.44 }
