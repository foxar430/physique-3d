import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import Bench from './Bench.jsx'
import Stage from '../components/three/Stage.jsx'
import { SceneBoundary } from '../components/ExperimentLayout.jsx'
import { SETTINGS, TIERS, TIER_LABEL, setQuality, useQuality } from '../lib/quality.js'
import { answer, createLab, isGesture, oneDrop, perform, redoTitration, step, stopTitration, targetPoint, tick, undo } from './lab.js'

/** fait avancer la paillasse à chaque image et rafraîchit l'interface ~8 fois/s */
function Ticker({ lab, refresh }) {
  const last = useRef({ v: -1, t: 0 })
  useFrame(({ clock }, delta) => {
    tick(lab, Math.min(delta, 0.05))
    if (lab.toast && performance.now() > lab.toast.until) {
      lab.toast = null
      lab.version++
    }
    if (lab.version !== last.current.v && clock.elapsedTime - last.current.t > 0.12) {
      last.current = { v: lab.version, t: clock.elapsedTime }
      refresh()
    }
  })
  return null
}

/** vue d'ensemble au repos ; gros plan sur la cible pendant un geste ou un dosage */
const TARGET = [0, 0.85, 0]
function FocusCamera({ lab, zoomOn }) {
  const { camera, controls, size } = useThree()
  const st = useMemo(() => ({ back: true, near: false, pos: new THREE.Vector3(), tgt: new THREE.Vector3(...TARGET), p: new THREE.Vector3(), t: new THREE.Vector3() }), [])
  const wide = Math.max(1, 1.75 / (size.width / size.height))
  useEffect(() => {
    st.pos.set(0, 0.85 + 2.0 * wide, 5.7 * wide)
    st.tgt.set(...TARGET)
    st.back = true
  }, [wide, st])
  useFrame((_, dt) => {
    if (!controls || lab.held) return // la vue ne bouge jamais pendant qu'on tient un objet
    const s = step(lab)
    const k = 1 - Math.exp(-Math.min(dt, 0.05) * 3)
    let F = null
    if (zoomOn.current) {
      if (s.type === 'titrate') F = [lab.burette.x, 0.72, lab.burette.z, 2.5]
      else if (lab.act && !lab.act.back && isGesture(s)) {
        const g = targetPoint(lab, s.focus ?? s.to)
        F = [g[0], s.to === 'burette' ? 1.9 : 0.7, g[2], s.to === 'burette' ? 3.6 : 3]
      }
    }
    if (F) {
      if (!st.near) {
        if (!st.back) st.pos.copy(camera.position), st.tgt.copy(controls.target)
        st.near = true
      }
      const d = F[3] * Math.min(1.5, wide)
      st.t.set(F[0], F[1], F[2])
      st.p.set(F[0] + 0.1 * d, F[1] + 0.3 * d, F[2] + 0.95 * d)
    } else if (st.near || st.back) {
      st.near = false
      st.back = true
      st.t.copy(st.tgt)
      st.p.copy(st.pos)
    } else return
    camera.position.lerp(st.p, k)
    controls.target.lerp(st.t, k)
    controls.update()
    if (!F && camera.position.distanceTo(st.pos) < 0.03) st.back = false
  })
  // l'élève reprend la main sur la caméra : on ne la ramène plus de force
  useEffect(() => {
    if (!controls) return
    const f = () => (st.back = false)
    controls.addEventListener('start', f)
    return () => controls.removeEventListener('start', f)
  }, [controls, st])
  return null
}

const num = (v, step) => v.toFixed(step >= 1 ? 0 : step >= 0.1 ? 1 : step >= 0.01 ? 2 : 3).replace('.', ',')

/** commandes de l'étape en cours : jamais plus de trois boutons */
function Actions({ lab, s, refresh }) {
  const go = (f) => () => (f(lab), refresh())
  if (s.type === 'titrate') {
    const T = lab.titr
    if (T.over) return <button className="primary" onClick={go(redoTitration)}>↺ Refaire ce dosage</button>
    return (
      <>
        <button className={T.open ? '' : 'primary'} onClick={() => ((T.open = !T.open), (T.auto = false), refresh())}>{T.open ? '⏸ Fermer le robinet' : '▶ Ouvrir le robinet'}</button>
        <button disabled={T.open} onClick={go(oneDrop)}>+ 2 gouttes</button>
        {s.mode === 'color' && lab.burette.delivered > 0 && <button className={T.open ? 'primary' : ''} onClick={go(stopTitration)}>{s.stopLabel}</button>}
      </>
    )
  }
  if (s.type === 'answer') {
    const { v, verdict } = lab.answer
    return (
      <>
        <label className="chem-range">
          <b>{s.symbol} = {num(v, s.step)} {s.unit}</b>
          <input type="range" aria-label={s.symbol} min={s.min} max={s.max} step={s.step} value={v} onChange={(e) => ((lab.answer = { v: +e.target.value, verdict: null }), refresh())} />
        </label>
        <button className="primary" onClick={() => (answer(lab, lab.answer.v), refresh())}>Vérifier</button>
        {verdict && !verdict.ok && <p className="chem-verdict">{verdict.text}</p>}
      </>
    )
  }
  if (s.type === 'wait') return <button className="primary" disabled={!!lab.wait} onClick={go(perform)}>⏩ {s.button}</button>
  return null
}

const autoLabel = (s) => (s.type === 'titrate' ? 'Doser à ma place' : s.type === 'answer' ? 'Montre-moi' : isGesture(s) ? 'Faire à ma place' : null)

/**
 * Gabarit d'un TP de chimie : une seule consigne à la fois, sous la paillasse 3D.
 *  makeDef(variant) → { items, burette, fixtures, steps, hud(lab), chart(lab), table(lab) } (voir lab.js)
 *  variants : [{ id, label }]
 */
export default function TPLayout({ meta, makeDef, variants, variantTitle, course }) {
  const [run, setRun] = useState({ variant: variants[0].id, n: 0 })
  return <Session key={run.variant + run.n} {...{ meta, makeDef, variants, variantTitle, course, run }} start={(variant) => setRun((r) => ({ variant, n: r.n + 1 }))} />
}

function Session({ meta, makeDef, variants, variantTitle, course, run, start }) {
  const lab = useMemo(() => createLab(makeDef(run.variant)), []) // eslint-disable-line react-hooks/exhaustive-deps
  if (import.meta.env.DEV) window.__lab = lab // tests en local
  const [, setV] = useState(0)
  const refresh = () => setV((v) => v + 1)
  const zoomOn = useRef(true)
  const [zoom, setZoom] = useState(true)
  const { choice, tier } = useQuality()
  const quality = SETTINGS[tier]
  const box = useRef(null)
  const stage = useRef(null)
  const [onScreen, setOnScreen] = useState(true)
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting))
    io.observe(stage.current)
    return () => (io.disconnect(), (document.body.style.cursor = ''))
  }, [])
  const s = step(lab)
  const total = lab.steps.length - 1
  const busy = !!(lab.act || lab.wait)
  const done = s.type === 'done'
  const auto = autoLabel(s)

  return (
    <div className="exp chem">
      <header className="exp-head">
        <a href="#/" className="back">← Expériences</a>
        <div>
          <h1>{meta.title}</h1>
          <p className="tags">
            <span>{meta.level}</span>
            <span>{meta.sections}</span>
            <span>{meta.chapter}</span>
          </p>
        </div>
      </header>

      <div className="exp-grid" ref={box}>
        <section className="stage" ref={stage} aria-label="Paillasse 3D">
          <SceneBoundary>
            <Canvas camera={{ position: [0, 3.2, 7], fov: 40 }} shadows={quality.shadows} dpr={quality.dpr} frameloop={onScreen ? 'always' : 'never'} gl={{ powerPreference: 'high-performance' }}>
              <Suspense fallback={null}>
                <Stage tier={tier}>
                  <Bench lab={lab} onChange={refresh} />
                </Stage>
                <Ticker lab={lab} refresh={refresh} />
                <FocusCamera lab={lab} zoomOn={zoomOn} />
                <OrbitControls makeDefault target={TARGET} enablePan={false} minDistance={2} maxDistance={16} maxPolarAngle={1.5} />
              </Suspense>
            </Canvas>
          </SceneBoundary>
          <div className="hud">{lab.def.hud(lab)}</div>
          {lab.toast && <div key={lab.toast.id} role="status" className={'chem-toast ' + lab.toast.level}>{lab.toast.text}</div>}
        </section>

        <section className={'chem-dock' + (done ? ' done' : '')} aria-label="Étape en cours">
          <div className="chem-bar" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={lab.i}><i style={{ width: (100 * lab.i) / total + '%' }} /></div>
          <div className="chem-step">
            <small>{done ? 'Terminé' : `Étape ${lab.i + 1} sur ${total}`}</small>
            <p>{typeof s.text === 'function' ? s.text(lab) : s.text}</p>
            {isGesture(s) && <small>Glisse l’objet fléché vers le cercle vert, ou clique simplement dessus.</small>}
          </div>
          <div className="chem-actions">
            <Actions lab={lab} s={s} refresh={refresh} />
            {auto && !lab.titr?.over && <button className={isGesture(s) ? 'primary' : 'link'} disabled={busy || lab.titr?.auto} onClick={() => (perform(lab), refresh())}>{auto}</button>}
            {done && <button className="primary" onClick={() => start(run.variant)}>↺ Recommencer</button>}
          </div>
        </section>

        <aside className="panel">
          <div className="sim-buttons">
            <button disabled={lab.i === 0} onClick={() => (undo(lab), refresh())}>↶ Étape précédente</button>
            <button onClick={() => start(run.variant)} title="Recommencer le TP">↺</button>
            <button onClick={() => (document.fullscreenElement ? document.exitFullscreen?.() : box.current?.requestFullscreen?.())} title="Plein écran (projection en classe)">⛶</button>
          </div>
          <h2>Mesures</h2>
          {lab.def.chart(lab)}
          {lab.def.table?.(lab)}
          <h2>{variantTitle}</h2>
          <div className="chips">
            {variants.map((v) => <button key={v.id} className={v.id === run.variant ? 'on' : ''} onClick={() => start(v.id)}>{v.label}</button>)}
          </div>
          <label className="check"><input type="checkbox" checked={zoom} onChange={() => ((zoomOn.current = !zoom), setZoom(!zoom))} /> Zoom automatique</label>
          <label className="quality">
            <span>Qualité 3D</span>
            <select value={choice} onChange={(e) => setQuality(e.target.value)}>
              <option value="auto">Auto{choice === 'auto' ? ` (${TIER_LABEL[tier].toLowerCase()})` : ''}</option>
              {TIERS.map((t) => <option key={t} value={t}>{TIER_LABEL[t]}</option>)}
            </select>
          </label>
        </aside>
      </div>

      <article className="course">{course}</article>
    </div>
  )
}
