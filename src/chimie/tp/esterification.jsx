import TPLayout from '../TPLayout.jsx'
import Plot from '../../components/Plot.jsx'
import { react } from '../chem.js'
import { call, drip, home, move, place, pour, refill, refillAnim } from '../lab.js'
import { PLATE_Y, SHELF_Y } from '../Bench.jsx'

export const meta = {
  id: 'tp-esterification',
  title: 'TP : étude de la réaction d’estérification',
  level: '4e année (Bac) · Chimie',
  sections: 'Maths · Sc. Exp. · Sc. Tech.',
  chapter: 'Équilibre chimique : estérification et hydrolyse',
}

/*
 * CH3COOH + C2H5OH ⇌ CH3COOC2H5 + H2O   (K = 4, lente, catalysée par H2SO4)
 * Mélange équimolaire 0,10 mol + 0,10 mol réparti dans 3 tubes, au bain-marie à 80 °C.
 * À l'instant t : trempe, puis dosage de l'acide restant par la soude (phénolphtaléine).
 */
const CB = 2.0
const N0 = 0.1 / 3 // mol d'acide au départ dans chaque tube
const TIMES = [5, 15, 60] // min
const fr = (v, d = 2) => v.toFixed(d).replace('.', ',')
const ratio = (ve) => Math.max(0, 1 - (CB * ve) / 1000 / N0)

function model(cat) {
  const s = { V: 0.0115, T: 80, n: { AcOH: 0.1, EtOH: 0.1, ...(cat ? { H2SO4: 3e-4 } : {}) } }
  const pts = [[0, 0]]
  for (let m = 1; m <= 70; m++) {
    react(s, 60)
    pts.push([m, s.n.Ester / 0.1])
  }
  return pts
}

function makeDef(key) {
  const cat = key === 'avec'
  const curve = model(cat)
  const S = { x: 0.35, z: 0.1 }
  const PLATE = [S.x, PLATE_Y, S.z], RACK = [-1.2, 0, 0.75], BATH = [2.3, 0.05, 0.3], ICE = [1.45, 0.04, 0.85]
  const T = ['T1', 'T2', 'T3']
  const near = (l) => { const n = l.items.dos.sol.n; return (((n.AcOH ?? 0) + 2 * (n.H2SO4 ?? 0) - (n.NaOH ?? 0)) / CB) * 1000 }
  const backToRack = (k) => place(T[k], [BATH[0] + 0.27 * (k - 1), BATH[1] + 0.05, BATH[2]], 0.7)
  const free = (id) => call((l) => { l.items[id].with = null })
  const cool = (id) => call((l) => Object.assign(l.items[id].sol, { T: 2, quenched: true }))
  const wait = (k) => ({ type: 'wait', until: TIMES[k] * 60, text: 'Les tubes chauffent à 80 °C : l’ester se forme.', button: `Attendre t = ${TIMES[k]} min` })
  const titrate = (k) => ({
    type: 'titrate', mode: 'color', into: 'dos', stopLabel: 'C’est rose !', near, max: () => 24.9,
    text: 'Verse la soude jusqu’à ce que la solution devienne rose.',
    why: 'Équivalence : la soude a consommé tout l’acide restant.',
    onStop: (l, ve) => l.data.rows.push({ t: TIMES[k], ve }),
  })
  const again = (k) => [
    wait(k),
    {
      text: `Trempe le tube ${k + 1} dans l’eau glacée. La suite s’enchaîne toute seule.`, take: T[k], to: ICE, toLabel: 'Eau glacée', focus: 'dos', speed: 1.6,
      why: 'Tube versé, indicateur ajouté, burette remise à zéro : prêt à doser.',
      run: () => [
        call((l) => { l.items.dos.sol = { V: 0, T: 20, n: {} } }), free(T[k]), move(T[k], () => ICE, 0.8, 0.5), cool(T[k]), { d: 0.5 },
        pour(T[k], 'dos', undefined, 1), backToRack(k), drip('pp', 'dos', 2), home('pp'), refillAnim(),
      ],
    },
    titrate(k),
  ]
  return {
    data: { rows: [] },
    burette: { ...S, from: 'soude' },
    fixtures: { shelf: { x: -2.2, z: -0.7, w: 2.7 }, baths: [{ x: BATH[0], z: BATH[2] - 0.05, r: 0.36, h: 0.42, T: 80, wide: 1.55 }, { x: ICE[0], z: ICE[2], r: 0.24, h: 0.34, ice: true }] },
    items: [
      { id: 'soude', kind: 'bottle', label: 'Soude', the: 'la soude', stock: true, home: [-3.2, SHELF_Y, -0.7], sol: { V: 0.25, T: 20, n: { NaOH: CB * 0.25 } }, tag: { name: 'Soude', formula: 'Na⁺ + OH⁻', conc: '2,00 mol/L', color: '#2f6db3' } },
      { id: 'acide', kind: 'bottle', label: 'Acide éthanoïque', the: 'l’acide éthanoïque', stock: true, home: [-2.55, SHELF_Y, -0.7], sol: { V: 0.25, T: 20, n: { AcOH: (0.1 / 0.0057) * 0.25 } }, tag: { name: 'Acide éthanoïque', formula: 'CH₃COOH', conc: 'pur', color: '#d6402f' } },
      { id: 'alcool', kind: 'bottle', label: 'Éthanol', the: 'l’éthanol', stock: true, home: [-1.9, SHELF_Y, -0.7], sol: { V: 0.25, T: 20, n: { EtOH: (0.1 / 0.0058) * 0.25 } }, tag: { name: 'Éthanol', formula: 'C₂H₅OH', conc: 'pur', color: '#e8590c' } },
      ...(cat ? [{ id: 'h2so4', kind: 'dropper', label: 'Acide sulfurique', the: 'l’acide sulfurique', stock: true, home: [-1.35, SHELF_Y, -0.7], sol: { V: 0.02, T: 20, n: { H2SO4: 0.04 } }, tag: { name: 'Acide sulfurique', formula: 'H₂SO₄', color: '#c92a2a' } }] : []),
      { id: 'pp', kind: 'dropper', label: 'Phénolphtaléine', the: 'la phénolphtaléine', stock: true, home: [-1.02, SHELF_Y, -0.7], sol: { V: 0.02, T: 20, n: { PP: 1 } }, tag: { name: 'Phénolphtaléine', color: '#d6336c' } },
      { id: 'mix', kind: 'erlen', label: 'Mélange', the: 'l’erlenmeyer', cap: 0.022, home: [-2.45, 0, 0.6] },
      { id: 'rack', kind: 'rack', label: 'Tubes', the: 'le portoir', home: RACK },
      ...T.map((id, k) => ({ id, kind: 'tube', label: `Tube ${k + 1}`, the: `le tube ${k + 1}`, cap: 0.0052, home: [RACK[0] + 0.27 * (k - 1), 0.05, RACK[2]], with: 'rack', offset: [0.27 * (k - 1), 0.05, 0] })),
      { id: 'dos', kind: 'erlen', label: 'Erlenmeyer de dosage', the: 'l’erlenmeyer', cap: 0.045, home: PLATE },
    ],
    steps: [
      { text: 'Verse 5,7 mL d’acide éthanoïque dans l’erlenmeyer.', why: '5,7 mL d’acide pur, c’est 0,10 mol.', take: 'acide', to: 'mix', run: () => [pour('acide', 'mix', 0.0057, 1.2), home('acide')] },
      { text: 'Ajoute 5,8 mL d’éthanol.', why: '0,10 mol aussi : le mélange est équimolaire.', take: 'alcool', to: 'mix', run: () => [pour('alcool', 'mix', 0.0058, 1.2), home('alcool')] },
      ...(cat ? [{ text: 'Ajoute 3 gouttes d’acide sulfurique.', why: 'C’est le catalyseur : il accélère la réaction.', take: 'h2so4', to: 'mix', run: () => [drip('h2so4', 'mix'), home('h2so4')] }] : []),
      { text: 'Répartis le mélange dans les 3 tubes.', take: 'mix', to: 'T1', run: (l) => { const v = l.items.mix.sol.V / 3; return [pour('mix', 'T1', v, 0.9), pour('mix', 'T2', v, 0.9), pour('mix', 'T3', undefined, 0.9), home('mix')] } },
      { text: 'Remplis la burette avec la soude.', why: 'Burette pleine, réglée sur zéro.', take: 'soude', to: 'burette', run: () => [pour('soude', 'burette', 0.025, 2), home('soude')], after: refill },
      { text: 'Mets les tubes dans le bain-marie à 80 °C.', why: 'Le chronomètre part à t = 0. Il n’avance que quand tu le décides.', take: 'rack', to: BATH, toLabel: 'Bain-marie', run: () => place('rack', BATH, 1), after: (l) => { l.chrono = l.t; T.forEach((id) => (l.items[id].bathT = 80)) } },
      wait(0),
      { text: 'Trempe le tube 1 dans l’eau glacée.', why: 'Le froid bloque la réaction à cet instant.', take: 'T1', to: ICE, toLabel: 'Eau glacée', run: () => [free('T1'), place('T1', ICE), cool('T1')] },
      { text: 'Verse le tube 1 dans l’erlenmeyer, sous la burette.', take: 'T1', to: 'dos', run: () => [pour('T1', 'dos', undefined, 1.2), backToRack(0)] },
      { text: 'Ajoute 2 gouttes de phénolphtaléine.', why: 'Incolore dans l’acide, elle devient rose dès qu’il y a trop de soude.', take: 'pp', to: 'dos', run: () => [drip('pp', 'dos', 2), home('pp')] },
      titrate(0),
      ...again(1),
      ...again(2),
      cat
        ? { type: 'answer', text: 'La courbe devient horizontale : c’est l’équilibre. Quel est le taux d’avancement final x/n₀ ?', symbol: 'τf', unit: '', min: 0, max: 1, step: 0.01, start: 0.2, solution: () => 0.67, check: (l, v) => ({ ok: Math.abs(v - 0.667) < 0.035, text: v < 0.667 ? 'Plus haut : regarde où la courbe s’aplatit.' : 'Plus bas : la réaction s’arrête avant.' }) }
        : { type: 'answer', text: 'Sans catalyseur, quel taux d’avancement x/n₀ lis-tu à t = 60 min ?', symbol: 'τ', unit: '', min: 0, max: 1, step: 0.01, start: 0.6, solution: () => curve[60][1], check: (l, v) => ({ ok: Math.abs(v - curve[60][1]) < 0.035, text: 'Lis la hauteur du dernier point rouge.' }) },
      { type: 'done', text: cat ? 'Bravo ! τf = 2/3 : la réaction est limitée, avec K = (2/3)² ÷ (1/3)² = 4.' : 'Sans acide sulfurique, on est très loin de l’équilibre après une heure : le catalyseur change la vitesse, pas l’état final.' },
    ],
    hud: (l) => <>Temps : <b>{l.chrono == null ? '–' : Math.round((l.t - l.chrono) / 60) + ' min'}</b><br />Soude versée : <b>{fr(l.burette.delivered * 1000)} mL</b></>,
    chart: (l) => {
      const { rows } = l.data
      const s = l.steps[l.i]
      return (
        <Plot title="Taux d’avancement x/n₀ en fonction du temps" xLabel="t (min)" yLabel="x/n₀" xMin={0} xMax={70} yMin={0} yMax={1}
          curves={rows.length > 2 ? [{ pts: curve, color: '#3e9bff' }] : []}
          points={rows.map((r) => ({ x: r.t, y: ratio(r.ve), r: 4.5, color: '#d6402f' }))}
          hlines={s.type === 'answer' ? [{ v: l.answer.v, label: s.symbol, color: '#e0a000' }] : s.type === 'done' && cat ? [{ v: 2 / 3, label: '2/3', color: '#30a46c' }] : []} />
      )
    },
    table: (l) => l.data.rows.length > 0 && (
      <table className="chem-table">
        <thead><tr><th>t (min)</th><th>VE (mL)</th><th>x/n₀</th></tr></thead>
        <tbody>{l.data.rows.map((r) => <tr key={r.t}><td>{r.t}</td><td>{fr(r.ve)}</td><td>{fr(ratio(r.ve))}</td></tr>)}</tbody>
      </table>
    ),
  }
}

const course = (
  <>
    <h2>Le cours en bref</h2>
    <div className="course-grid">
      <section>
        <h3>Estérification et hydrolyse</h3>
        <p className="eq">CH₃COOH + C₂H₅OH ⇌ CH₃COOC₂H₅ + H₂O</p>
        <p>Les deux réactions inverses (estérification, hydrolyse de l’ester) sont lentes et limitées. Elles conduisent à un <b>équilibre dynamique</b>.</p>
      </section>
      <section>
        <h3>Loi d’action de masse</h3>
        <p className="eq">K = [ester]·[eau] / ([acide]·[alcool]) = 4</p>
        <p>Pour un mélange équimolaire d’un acide et d’un alcool primaire, le taux d’avancement final vaut 2/3 (67 %).</p>
      </section>
      <section>
        <h3>Facteurs cinétiques</h3>
        <p>Le chauffage (bain-marie) et l’acide sulfurique (catalyseur) accélèrent l’atteinte de l’équilibre, sans changer sa composition.</p>
        <p>La trempe dans l’eau glacée bloque la réaction avant le dosage.</p>
      </section>
      <section>
        <h3>À toi de tester</h3>
        <ul>
          <li>Compare les trois tubes (5, 15 et 60 min) : quand la réaction est-elle la plus rapide ?</li>
          <li>Choisis « Sans » catalyseur : que devient l’évolution ?</li>
          <li>Calcule K à partir de ton dernier tube.</li>
        </ul>
      </section>
    </div>
  </>
)

export default function EsterTP() {
  return <TPLayout meta={meta} makeDef={makeDef} course={course} variantTitle="Catalyseur" variants={[{ id: 'avec', label: 'Avec H₂SO₄' }, { id: 'sans', label: 'Sans' }]} />
}
