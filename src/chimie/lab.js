import { EMPTY, clone, take, mix, react, pH, color } from './chem.js'
import { VESSELS, BURETTE, surface } from './vessels.js'

/**
 * Paillasse guidée (sans React). Un TP est une suite d'étapes ; à chaque instant, une seule action est attendue.
 *
 * Étape « geste » : { text, why, take, to, run(lab) → segments }  — glisser `take` vers `to` (ou cliquer dessus)
 * Étape « wait »  : { type:'wait', until (s) }                    — avancer le temps
 * Étape « titrate » : { type:'titrate', into, mode:'curve'|'color', near(lab) → mL restant avant VE, max(lab) }
 * Étape « answer » : { type:'answer', min, max, step, unit, solution(lab), check(lab, v) }
 * Un segment = { d (s), start, step(p 0→1), end }. Toutes les positions sont celles du fond de l'objet.
 */

export const DROP = 0.00005 // 0,05 mL

export function createLab(def) {
  const lab = {
    t: 0, version: 0, items: {}, def, steps: def.steps, i: 0,
    burette: def.burette ? { cap: 0.025, delivered: 0, sol: EMPTY(), x: 0, z: 0, ...def.burette } : null,
    stirring: false, chrono: null, held: null, act: null, wait: null, titr: null,
    stream: null, drops: [], toast: null, data: structuredClone(def.data ?? {}), history: [],
  }
  for (const it of def.items) {
    const o = { cap: 0.25, tilt: 0, ...it, sol: it.sol ? clone(it.sol) : EMPTY(), home: [...it.home], pos: [...it.home] }
    lab.items[it.id] = o
  }
  enter(lab)
  return lab
}

export const step = (lab) => lab.steps[lab.i]
export const say = (lab, text, level = 'ok') => {
  lab.toast = { text, level, id: Math.random(), until: performance.now() + (level === 'ok' ? 4500 : 5500) }
  lab.version++
}

function enter(lab) {
  const s = step(lab)
  s?.enter?.(lab)
  const { i, t, chrono, stirring, items, burette, data } = lab
  lab.history.push(structuredClone({ i, t, chrono, stirring, items, burette, data }))
  lab.titr = s?.type === 'titrate' ? { open: false, auto: false, snap: clone(lab.items[s.into].sol), over: false } : null
  if (s?.type === 'answer') lab.answer = { v: s.start ?? (s.min + s.max) / 2, verdict: null }
  lab.version++
}
/** revient au début de l'étape précédente (objets, volumes et mesures compris) */
export function undo(lab) {
  if (lab.history.length < 2) return
  lab.history.pop()
  const h = structuredClone(lab.history.pop())
  for (const id in h.items) {
    const o = lab.items[id]
    for (const k in o) if (!(k in h.items[id])) delete o[k]
    Object.assign(o, h.items[id])
  }
  Object.assign(lab.burette, h.burette)
  Object.assign(lab, { i: h.i, t: h.t, chrono: h.chrono, stirring: h.stirring, data: h.data, held: null, act: null, wait: null, stream: null, drops: [], toast: null })
  enter(lab)
}
export function next(lab) {
  const s = step(lab)
  s?.after?.(lab)
  if (s?.why) say(lab, s.why)
  if (lab.i < lab.steps.length - 1) lab.i++
  enter(lab)
}

/* ------------------------------ prise en main ------------------------------ */

/** point visé d'une cible : bord supérieur */
export function targetPoint(lab, to) {
  if (to === 'burette') return [lab.burette.x, BURETTE.top, lab.burette.z]
  if (Array.isArray(to)) return [to[0], to[1] + 0.3, to[2]]
  const o = lab.items[to]
  return [o.pos[0], o.pos[1] + VESSELS[o.kind].h * 0.9, o.pos[2]]
}
export const isGesture = (s) => !!s?.run

export function grab(lab, id) {
  if (lab.act || lab.wait) return false
  const s = step(lab)
  if (!isGesture(s) || s.take !== id) {
    const o = lab.items[id]
    o.shake = 0.4
    if (isGesture(s)) say(lab, `Pas maintenant : prends d’abord ${lab.items[s.take].the}.`, 'warn')
    return false
  }
  lab.held = id
  lab.items[id].goal = [...lab.items[id].pos]
  lab.version++
  return true
}
/** lâché loin de la cible : l'objet retourne à sa place, sans rien casser */
export function drop(lab) {
  const o = lab.items[lab.held]
  lab.held = null
  if (o) lab.act = { segs: [move(o.id, () => o.home, 0.4)], i: 0, t: 0, back: true }
  lab.version++
}
/** exécute le geste de l'étape en cours */
export function perform(lab) {
  const s = step(lab)
  if (lab.act || lab.wait) return
  lab.held = null
  if (isGesture(s)) lab.act = { segs: s.run(lab).flat(9), i: 0, t: 0, speed: s.speed ?? 1 }
  else if (s.type === 'wait') {
    const from = lab.t
    lab.wait = { from, to: lab.chrono + s.until, el: 0, dur: 3.2 }
  } else if (s.type === 'titrate') lab.titr.auto = lab.titr.open = true
  else if (s.type === 'answer') {
    lab.answer = { v: Math.round(s.solution(lab) / s.step) * s.step, verdict: null }
  }
  lab.version++
}

/* --------------------------------- segments --------------------------------- */

const ease = (p) => p * p * (3 - 2 * p)
const lerp3 = (a, b, p) => a.map((x, i) => x + (b[i] - x) * p)

/** déplacement en cloche jusqu'à to() ; redresse l'objet */
export const move = (id, to, d = 0.6, lift = 0) => ({
  d,
  start(l) { this.a = [...l.items[id].pos]; this.b = to(l); this.t0 = l.items[id].tilt; this.h = lift || Math.min(0.5, Math.hypot(this.b[0] - this.a[0], this.b[2] - this.a[2]) * 0.25) },
  step(l, p) {
    const o = l.items[id], q = ease(p)
    o.pos = lerp3(this.a, this.b, q)
    o.pos[1] += this.h * 4 * q * (1 - q)
    o.tilt = this.t0 * (1 - q)
  },
})
export const home = (id, d = 0.6) => move(id, (l) => l.items[id].home, d)
export const call = (fn) => ({ d: 0, end: fn })
export const pause = (d) => ({ d })

/** position telle que le bec soit juste au-dessus de la cible, pour l'inclinaison th */
function pourPose(o, tgt, th) {
  const v = VESSELS[o.kind]
  const c = Math.cos(th), s = Math.sin(th)
  return [tgt[0] - 0.03 - (v.spout * c + v.h * s), tgt[1] + 0.13 - (-v.spout * s + v.h * c), tgt[2]]
}
const rim = (l, to) => {
  if (to === 'burette') return [l.burette.x, BURETTE.top, l.burette.z]
  const o = l.items[to]
  return [o.pos[0], o.pos[1] + VESSELS[o.kind].h, o.pos[2]]
}
/** transvase le volume dv (L) */
function transfer(l, from, to, dv) {
  const a = l.items[from]
  let out
  if (a.stock) out = portion(a.sol, dv)
  else {
    const r = take(a.sol, dv)
    out = r.out
    a.sol = r.rest
    if (a.sol.V < 1e-8) a.sol = EMPTY()
  }
  if (to === 'burette') l.burette.sol = mix(l.burette.sol, out)
  else l.items[to].sol = mix(l.items[to].sol, out)
}
/** copie d'un réactif ramenée au volume v (concentrations inchangées) */
export function portion(sol, v) {
  const f = v / sol.V
  const n = {}
  for (const k in sol.n) n[k] = sol.n[k] * f
  return { V: v, T: sol.T, n }
}
const rgbOf = (sol) => color(sol.V > 1e-7 ? sol : { V: 1, n: {} })
function flowTo(l, from, to, x, y, z) {
  const s = l.items[from].sol
  l.stream = { x, y, z, y1: levelY(l, to), c: rgbOf(s) }
}
export function levelY(l, to) {
  if (to === 'burette') return BURETTE.bottom + (l.burette.sol.V / l.burette.cap) * BURETTE.H
  const o = l.items[to]
  return o.pos[1] + surface(o.kind, o.sol.V / o.cap).y
}

/** verser V litres (tout si V est omis) de `from` dans `to`, puis se redresser */
export function pour(from, to, V, d = 1.6) {
  const lean = (a, b, dur) => ({
    d: dur,
    start(l) { this.tgt = rim(l, to); this.a = [...l.items[from].pos]; this.t0 = l.items[from].tilt },
    step(l, p) {
      const o = l.items[from]
      const q = ease(p)
      const th = a(o) + (b(o) - a(o)) * q
      const pose = pourPose(o, this.tgt, th)
      // première phase : on rejoint la pose en douceur
      o.pos = a(o) === 0 ? lerp3(this.a, pose, Math.min(1, q * 1.6)) : pose
      o.tilt = th
    },
  })
  const full = (o) => VESSELS[o.kind].tilt
  return [
    move(from, (l) => pourPose(l.items[from], rim(l, to), 0), 0.55),
    lean(() => 0, full, 0.45),
    {
      d,
      start(l) { this.V = V ?? l.items[from].sol.V; this.p = 0; this.tgt = rim(l, to) },
      step(l, p) {
        const o = l.items[from]
        transfer(l, from, to, this.V * (p - this.p))
        this.p = p
        o.tilt = full(o) + (o.stock ? 0 : 0.25 * p)
        o.pos = pourPose(o, this.tgt, o.tilt)
        if (o.sol.V > 1e-7) flowTo(l, from, to, this.tgt[0] - 0.02, this.tgt[1] + 0.13, this.tgt[2])
      },
      end(l) { l.stream = null },
    },
    lean((o) => o.tilt, () => 0.001, 0.4),
  ]
}

/** remplir une pipette (ou une éprouvette posée sous le flacon) : V = capacité */
export function suck(tool, from, d = 1.3) {
  const over = (l, dy) => { const r = rim(l, from); return [r[0], r[1] + dy, r[2]] }
  return [
    move(tool, (l) => over(l, 0.12), 0.55),
    move(tool, (l) => [over(l, 0)[0], l.items[from].pos[1] + 0.06, over(l, 0)[2]], 0.4, 1e-6),
    {
      d,
      start() { this.p = 0 },
      step(l, p) { transfer(l, from, tool, l.items[tool].cap * (p - this.p)); this.p = p },
    },
    move(tool, (l) => over(l, 0.15), 0.4, 1e-6),
  ]
}
/** vider la pipette dans un récipient */
export function drain(tool, to, d = 1.3) {
  return [
    move(tool, (l) => { const r = rim(l, to); return [r[0], r[1] - 0.06, r[2]] }, 0.6, 0.45),
    {
      d,
      start(l) { this.V = l.items[tool].sol.V; this.p = 0 },
      step(l, p) {
        const o = l.items[tool]
        transfer(l, tool, to, this.V * (p - this.p))
        this.p = p
        if (o.sol.V > 1e-7) flowTo(l, tool, to, o.pos[0], o.pos[1], o.pos[2])
      },
      end(l) { l.stream = null },
    },
    move(tool, (l) => { const r = rim(l, to); return [r[0], r[1] + 0.15, r[2]] }, 0.25, 1e-6),
  ]
}
/** n gouttes d'un flacon compte-gouttes */
export function drip(from, to, n = 3) {
  const pose = (l) => {
    const r = rim(l, to), v = VESSELS.dropper, th = v.tilt
    return [r[0] - v.h * Math.sin(th), r[1] + 0.12 - v.h * Math.cos(th), r[2]]
  }
  return [
    move(from, (l) => { const p = pose(l); return [p[0], p[1] + 0.1, p[2]] }, 0.6),
    { d: 0.4, start(l) { this.a = [...l.items[from].pos]; this.b = pose(l) }, step(l, p) { const o = l.items[from]; o.tilt = VESSELS.dropper.tilt * ease(p); o.pos = lerp3(this.a, this.b, ease(p)) } },
    ...Array.from({ length: n }, () => ({
      d: 0.4,
      start(l) {
        const r = rim(l, to)
        addDrop(l, r[0], r[1] + 0.1, r[2], levelY(l, to), rgbOf(l.items[from].sol))
      },
      end(l) { l.items[to].sol = mix(l.items[to].sol, portion(l.items[from].sol, DROP)) },
    })),
  ]
}
function addDrop(l, x, y, z, y1, c) {
  l.drops.push({ x, y, z, y1, c, v: 0 })
  if (l.drops.length > 8) l.drops.shift()
}
/** poser un objet à un nouvel endroit, qui devient sa place */
export const place = (id, spot, d = 0.8) => [move(id, () => spot, d, 0.45), call((l) => { l.items[id].home = [...spot] })]

/* --------------------------------- burette --------------------------------- */

/** la burette se remplit de nouveau jusqu'au zéro */
export const refillAnim = () => ({
  d: 0.7,
  start(l) { this.v0 = l.burette.sol.V },
  step(l, p) { const b = l.burette; b.sol = portion(l.items[b.from].sol, this.v0 + (b.cap - this.v0) * p); b.delivered = b.cap - b.sol.V },
  end: refill,
})

export function refill(lab) {
  const b = lab.burette
  b.sol = portion(lab.items[b.from].sol, b.cap)
  b.delivered = 0
}
function deliver(lab, into, v) {
  const b = lab.burette
  v = Math.min(v, b.sol.V)
  if (v <= 0) return
  const { out, rest } = take(b.sol, v)
  b.sol = rest
  b.delivered += v
  const o = lab.items[into]
  o.sol = mix(o.sol, out)
  lab.version++
}
export function oneDrop(lab) {
  const s = step(lab)
  if (!lab.titr || lab.titr.open) return
  addDrop(lab, lab.burette.x, BURETTE.tip, lab.burette.z, levelY(lab, s.into), color(lab.burette.sol))
  deliver(lab, s.into, DROP * 2)
  afterFlow(lab, s)
}
function afterFlow(lab, s) {
  s.onFlow?.(lab)
  if (lab.burette.delivered * 1000 >= s.max(lab) - 1e-6) {
    lab.titr.open = false
    if (s.mode === 'curve') return next(lab)
    lab.titr.over = true
    lab.titr.auto = false
    say(lab, 'Tu as versé trop de solution : recommence ce dosage.', 'warn')
  }
}
function titrate(lab, dt) {
  const s = step(lab), T = lab.titr
  if (!T?.open) return
  const rem = s.near(lab)
  const slow = rem < 1.2 && rem > -0.9
  const rate = slow ? (s.mode === 'curve' ? 0.4 : 0.25) : 1.7 // mL/s : goutte à goutte près de l'équivalence
  deliver(lab, s.into, (rate / 1000) * dt)
  const { x, z } = lab.burette
  const y1 = levelY(lab, s.into)
  if (slow) {
    T.acc = (T.acc ?? 0) + dt
    if (T.acc > 0.22) { T.acc = 0; addDrop(lab, x, BURETTE.tip, z, y1, color(lab.burette.sol)) }
  } else lab.stream = { x, y: BURETTE.tip, z, y1, c: color(lab.burette.sol), thin: true }
  afterFlow(lab, s)
  if (lab.titr === T && T.auto && s.mode === 'color' && s.near(lab) <= -0.03) stopTitration(lab)
}
/** dosage coloré : l'élève annonce le changement de couleur */
export function stopTitration(lab) {
  const s = step(lab)
  lab.titr.open = lab.titr.auto = false
  const rem = s.near(lab)
  if (rem > 0.05) return say(lab, 'La couleur n’a pas encore changé : continue à verser.', 'warn')
  if (rem < -0.8) {
    lab.titr.over = true
    return say(lab, 'Trop tard, tu as dépassé l’équivalence : recommence ce dosage.', 'warn')
  }
  s.onStop(lab, Math.round(lab.burette.delivered * 1000 * 20) / 20)
  next(lab)
}
export function redoTitration(lab) {
  lab.items[step(lab).into].sol = clone(lab.titr.snap)
  refill(lab)
  lab.titr = { ...lab.titr, open: false, auto: false, over: false }
  lab.toast = null
  lab.version++
}
export function answer(lab, v) {
  const s = step(lab)
  lab.answer = { v, verdict: s.check(lab, v) }
  lab.version++
  if (lab.answer.verdict.ok) next(lab)
}

/* --------------------------------- temps --------------------------------- */

export function tick(lab, dt) {
  lab.stream = null
  let sim = 0 // la réaction n'avance que pendant les attentes : on manipule sans se presser
  if (lab.wait) {
    const w = lab.wait
    w.el += dt
    const goal = w.el >= w.dur ? w.to : w.from + (w.to - w.from) * ease(w.el / w.dur)
    sim = Math.max(0, goal - lab.t)
    lab.version++
  }
  lab.t += sim
  for (const id in lab.items) {
    const o = lab.items[id]
    if (o.bathT && !o.sol.quenched) o.sol.T = o.bathT
    if (!o.stock && o.sol.V > 0) react(o.sol, sim)
    if (o.shake > 0) o.shake = Math.max(0, o.shake - dt)
    if (o.with) { // sonde plongée, tubes sur portoir : solidaires d'un autre objet
      const m = lab.items[o.with]
      o.pos = m.pos.map((x, i) => x + o.offset[i])
    }
  }
  if (lab.wait && lab.wait.el >= lab.wait.dur) {
    lab.wait = null
    next(lab)
  }
  if (lab.held) {
    const o = lab.items[lab.held]
    const k = 1 - Math.exp(-dt * 22)
    o.pos = lerp3(o.pos, o.goal, k)
  }
  let left = dt * (lab.act?.speed ?? 1)
  while (lab.act && left >= 0) {
    const A = lab.act, g = A.segs[A.i]
    if (!A.on) { A.on = true; g.start?.(lab) }
    A.t += left
    const p = g.d > 0 ? Math.min(1, A.t / g.d) : 1
    g.step?.(lab, p)
    if (p < 1) break
    g.end?.(lab)
    left = Math.max(0, A.t - g.d)
    A.i++; A.t = 0; A.on = false
    if (A.i >= A.segs.length) {
      lab.act = null
      if (!A.back) next(lab)
      lab.version++
      break
    }
  }
  if (lab.act) lab.version++
  titrate(lab, dt)
  for (const d of lab.drops) { d.v += 9 * dt; d.y -= d.v * dt }
  lab.drops = lab.drops.filter((d) => d.y > d.y1)
}

export const readPH = (lab, id) => pH(lab.items[id].sol)
