import TPLayout from '../TPLayout.jsx'
import Plot from '../../components/Plot.jsx'
import { react } from '../chem.js'
import { call, drain, drip, home, move, place, pour, refill, refillAnim, step, suck } from '../lab.js'
import { PLATE_Y, SHELF_Y } from '../Bench.jsx'

export const meta = {
  id: 'tp-cinetique',
  title: 'TP : suivi cinétique de l’oxydation des ions iodure',
  level: '4e année (Bac) · Chimie',
  sections: 'Maths · Sc. Exp.',
  chapter: 'Cinétique chimique : avancement, vitesse, facteurs cinétiques',
}

/*
 * S2O8²⁻ + 2 I⁻ → 2 SO4²⁻ + I2   (lente)
 * Prélèvement de 10 mL, trempe dans l'eau glacée, puis dosage du diiode formé :
 * I2 + 2 S2O3²⁻ → 2 I⁻ + S4O6²⁻ (rapide) ; à l'équivalence n(I2) = C·VE / 2.
 * Mélange : 50 mL de KI 0,40 mol/L + 50 mL de K2S2O8 0,040 mol/L → xmax = 2,0 mmol.
 */
const C_THIO = 0.02
const VPREL = 0.01
const xOf = (ve) => ((C_THIO * ve) / 2) * 10 // mmol dans les 100 mL de mélange
const fr = (v, d = 2) => v.toFixed(d).replace('.', ',')
const clock = (t) => (t >= 60 ? `${Math.floor(t / 60)} min${t % 60 ? ' ' + Math.round(t % 60) + ' s' : ''}` : `${Math.round(t)} s`)

/** conditions : température, catalyseur, instants des prélèvements (s), fin de l'axe des temps */
const COND = {
  normal: { T: 20, times: [180, 480, 960], end: 1200 },
  chaud: { T: 40, times: [60, 140, 280], end: 360 },
  fer: { T: 20, fe: true, times: [20, 45, 90], end: 120 },
}

/** courbe x(t) du modèle : sert de courbe lissée une fois les trois points obtenus */
function model({ T, fe, end }) {
  const s = { V: 0.1, T, n: { I_: 0.02, S2O8: 0.002, ...(fe ? { Fe: 1e-6 } : {}) } }
  const pts = [[0, 0]]
  let half = null
  for (let t = 1; t <= end; t++) {
    react(s, 1)
    const x = s.n.I2 * 1000
    if (half == null && x >= 1) half = t
    if (t % Math.round(end / 60) === 0) pts.push([t, x])
  }
  return { pts, half }
}

function makeDef(key) {
  const K = COND[key]
  const M = model(K)
  const S = { x: 0.35, z: 0.1 }
  const PLATE = [S.x, PLATE_Y, S.z], ICE = [-1.0, 0.03, 0.6]
  const hot = K.T > 20
  const R = [2.0, hot ? 0.05 : 0, 0.45]
  const near = (l) => ((2 * (l.items.erlen.sol.n.I2 ?? 0) - (l.items.erlen.sol.n.S2O3 ?? 0)) / C_THIO) * 1000
  const cool = call((l) => Object.assign(l.items.erlen.sol, { T: 2, quenched: true }))
  const titrate = (k) => ({
    type: 'titrate', mode: 'color', into: 'erlen', stopLabel: 'C’est décoloré !', near, max: () => 24.9,
    text: 'Verse le thiosulfate jusqu’à ce que le bleu disparaisse.',
    why: 'Équivalence : tout le diiode du prélèvement a réagi.',
    onStop: (l, ve) => l.data.rows.push({ t: K.times[k], ve }),
  })
  // 2e et 3e prélèvements : un seul geste enchaîne la trempe, l'amidon et la burette
  const again = (k) => [
    { type: 'wait', until: K.times[k], text: 'La réaction continue dans le bécher : il brunit.', button: `Attendre t = ${clock(K.times[k])}` },
    {
      text: `Prélèvement n° ${k + 1} : prends 10 mL dans le bécher. La suite s’enchaîne toute seule.`, take: 'pip', to: 'becher', focus: 'erlen', speed: 1.7,
      why: 'Trempe, amidon, burette remise à zéro : prêt à doser.',
      run: () => [
        move('erlen', () => ICE, 0.6, 0.4), call((l) => Object.assign(l.items.erlen, { sol: { V: 0, T: 2, n: {} }, home: ICE })),
        suck('pip', 'becher'), drain('pip', 'erlen'), cool, home('pip'), place('erlen', PLATE), drip('amidon', 'erlen', 2), home('amidon'), refillAnim(),
      ],
    },
    titrate(k),
  ]
  return {
    data: { rows: [] },
    burette: { ...S, from: 'thio' },
    fixtures: { shelf: { x: -2.1, z: -0.7, w: 2.85 }, holders: [[1.2, 0, 0.75]], baths: [{ x: ICE[0], z: ICE[2], r: 0.52, h: 0.34, ice: true }, ...(hot ? [{ x: R[0], z: R[2], r: 0.5, h: 0.36, T: K.T }] : [])] },
    items: [
      { id: 'thio', kind: 'bottle', label: 'Thiosulfate de sodium', the: 'le thiosulfate', stock: true, home: [-3.2, SHELF_Y, -0.7], sol: { V: 0.25, T: 20, n: { S2O3: C_THIO * 0.25 } }, tag: { name: 'Thiosulfate', formula: '2 Na⁺ + S₂O₃²⁻', conc: '0,020 mol/L', color: '#2f9e44' } },
      { id: 'ki', kind: 'bottle', label: 'Iodure de potassium', the: 'l’iodure de potassium', stock: true, home: [-2.55, SHELF_Y, -0.7], sol: { V: 0.25, T: K.T, n: { I_: 0.4 * 0.25 } }, tag: { name: 'Iodure de K', formula: 'K⁺ + I⁻', conc: '0,40 mol/L', color: '#e0a000' } },
      { id: 'pers', kind: 'bottle', label: 'Peroxodisulfate de potassium', the: 'le peroxodisulfate', stock: true, home: [-1.9, SHELF_Y, -0.7], sol: { V: 0.25, T: K.T, n: { S2O8: 0.04 * 0.25 } }, tag: { name: 'Peroxodisulfate', formula: '2 K⁺ + S₂O₈²⁻', conc: '0,040 mol/L', color: '#7c4dff' } },
      { id: 'amidon', kind: 'dropper', label: 'Empois d’amidon', the: 'l’amidon', stock: true, home: [-1.3, SHELF_Y, -0.7], sol: { V: 0.02, T: 20, n: { AMIDON: 1 } }, tag: { name: 'Amidon', color: '#5c7cfa' } },
      ...(K.fe ? [{ id: 'fer', kind: 'dropper', label: 'Ions fer II (catalyseur)', the: 'le catalyseur', stock: true, home: [-0.95, SHELF_Y, -0.7], sol: { V: 0.02, T: 20, n: { Fe: 0.002 } }, tag: { name: 'Fer II', formula: 'catalyseur', color: '#a5772d' } }] : []),
      { id: 'pip', kind: 'pipette', label: 'Pipette 10 mL', the: 'la pipette', cap: VPREL, home: [1.2, 0.05, 0.75] },
      { id: 'becher', kind: 'beaker', label: 'Mélange réactionnel', the: 'le bécher', cap: 0.15, home: R, bathT: hot ? K.T : undefined },
      { id: 'erlen', kind: 'erlen', label: 'Erlenmeyer glacé', the: 'l’erlenmeyer', cap: 0.05, home: ICE },
    ],
    steps: [
      { text: 'Remplis la burette avec le thiosulfate.', why: 'Burette pleine, réglée sur zéro.', take: 'thio', to: 'burette', run: () => [pour('thio', 'burette', 0.025, 2), home('thio')], after: refill },
      { text: 'Verse 50 mL d’iodure de potassium dans le bécher.', why: 'La dose s’arrête toute seule à 50 mL.', take: 'ki', to: 'becher', run: () => [pour('ki', 'becher', 0.05), home('ki')] },
      ...(K.fe ? [{ text: 'Ajoute quelques gouttes de catalyseur (ions fer II).', take: 'fer', to: 'becher', run: () => [drip('fer', 'becher'), home('fer')] }] : []),
      { text: 'Ajoute 50 mL de peroxodisulfate : la réaction démarre.', why: 'Le chronomètre part à t = 0. Il n’avance que quand tu le décides.', take: 'pers', to: 'becher', run: () => [pour('pers', 'becher', 0.05), home('pers')], after: (l) => (l.chrono = l.t) },
      { type: 'wait', until: K.times[0], text: 'Laisse la réaction se faire : le diiode formé colore le bécher.', button: `Attendre t = ${clock(K.times[0])}` },
      { text: 'Prélève 10 mL du mélange avec la pipette.', take: 'pip', to: 'becher', run: () => [suck('pip', 'becher'), home('pip')] },
      { text: 'Vide la pipette dans l’erlenmeyer glacé.', why: 'C’est la trempe : le froid bloque la réaction à cet instant.', take: 'pip', to: 'erlen', run: () => [drain('pip', 'erlen'), cool, home('pip')] },
      { text: 'Place l’erlenmeyer sous la burette.', take: 'erlen', to: PLATE, toLabel: 'Agitateur', run: () => place('erlen', PLATE) },
      { text: 'Ajoute 2 gouttes d’amidon : le diiode devient bleu.', take: 'amidon', to: 'erlen', run: () => [drip('amidon', 'erlen', 2), home('amidon')] },
      titrate(0),
      ...again(1),
      ...again(2),
      { type: 'answer', text: 'Le temps de demi-réaction t½ est l’instant où x = xmax/2 = 1 mmol. Place le trait à cet instant.', symbol: 't½', unit: 's', min: 0, max: K.end, step: K.end / 120 >= 5 ? 5 : 1, start: Math.round(K.end * 0.75), solution: () => M.half, check: (l, v) => ({ ok: Math.abs(v - M.half) < Math.max(3, M.half * 0.1), text: v < M.half ? 'Trop tôt : à cet instant x est encore sous 1 mmol.' : 'Trop tard : x a déjà dépassé 1 mmol.' }) },
      { type: 'done', text: `Bravo ! t½ ≈ ${M.half} s ${K.fe ? 'avec le catalyseur' : `à ${K.T} °C`}. Change les conditions pour comparer.` },
    ],
    hud: (l) => <>Temps : <b>{l.chrono == null ? '–' : clock(l.t - l.chrono)}</b><br />Thiosulfate versé : <b>{fr(l.burette.delivered * 1000)} mL</b></>,
    chart: (l) => {
      const { rows } = l.data
      return (
        <Plot title="Avancement x en fonction du temps" xLabel="t (s)" yLabel="x (mmol)" xMin={0} xMax={K.end} yMin={0} yMax={2.2}
          curves={rows.length > 2 ? [{ pts: M.pts, color: '#3e9bff' }] : []}
          points={rows.map((r) => ({ x: r.t, y: xOf(r.ve), r: 4.5, color: '#d6402f' }))}
          hlines={[{ v: 2, label: 'xmax', color: '#8a8f98' }, { v: 1, label: 'xmax/2', color: '#e0a000' }]}
          vlines={step(l).type === 'answer' ? [{ v: l.answer.v, label: 't½', color: '#e0a000' }] : []} />
      )
    },
    table: (l) => l.data.rows.length > 0 && (
      <table className="chem-table">
        <thead><tr><th>t (s)</th><th>VE (mL)</th><th>x (mmol)</th></tr></thead>
        <tbody>{l.data.rows.map((r) => <tr key={r.t}><td>{r.t}</td><td>{fr(r.ve)}</td><td>{fr(xOf(r.ve))}</td></tr>)}</tbody>
      </table>
    ),
  }
}

const course = (
  <>
    <h2>Le cours en bref</h2>
    <div className="course-grid">
      <section>
        <h3>La réaction étudiée</h3>
        <p className="eq">S₂O₈²⁻ + 2 I⁻ → 2 SO₄²⁻ + I₂</p>
        <p>Réaction lente et totale. Le diiode formé colore la solution en jaune-brun. On suit sa quantité au cours du temps.</p>
      </section>
      <section>
        <h3>Méthode chimique</h3>
        <ul>
          <li>Prélèvement à l’instant t, <b>trempe</b> dans l’eau glacée : dilution et refroidissement bloquent la réaction.</li>
          <li>Dosage par le thiosulfate : I₂ + 2 S₂O₃²⁻ → 2 I⁻ + S₄O₆²⁻. L’empois d’amidon (bleu avec I₂) rend l’équivalence visible.</li>
          <li>n(I₂) = C·V<sub>E</sub>/2, et x(t) = n(I₂) formé dans tout le mélange.</li>
        </ul>
      </section>
      <section>
        <h3>Vitesse et facteurs cinétiques</h3>
        <p className="eq">v = dx/dt (pente de la tangente)</p>
        <p>La vitesse diminue au cours du temps (les réactifs s’épuisent). Elle augmente avec la température, la concentration des réactifs et en présence d’un catalyseur (ions Fe²⁺).</p>
        <p>Temps de demi-réaction t<sub>½</sub> : x(t<sub>½</sub>) = x<sub>max</sub>/2.</p>
      </section>
      <section>
        <h3>À toi de tester</h3>
        <ul>
          <li>Choisis « 40 °C » dans les conditions et refais le TP : que devient t<sub>½</sub> ?</li>
          <li>Choisis « 20 °C + catalyseur » : combien de fois la réaction est-elle plus rapide ?</li>
        </ul>
      </section>
    </div>
  </>
)

export default function CinetiqueTP() {
  return <TPLayout meta={meta} makeDef={makeDef} course={course} variantTitle="Conditions" variants={[{ id: 'normal', label: '20 °C' }, { id: 'chaud', label: '40 °C' }, { id: 'fer', label: '20 °C + catalyseur' }]} />
}
