import TPLayout from '../TPLayout.jsx'
import Plot from '../../components/Plot.jsx'
import { drain, drip, home, place, pour, readPH, refill, step, suck } from '../lab.js'
import { PLATE_Y, SHELF_Y } from '../Bench.jsx'

export const meta = {
  id: 'tp-dosage',
  title: 'TP : dosage pH-métrique d’un acide par la soude',
  level: '4e année (Bac) · Chimie',
  sections: 'Maths · Sc. Exp. · Sc. Tech.',
  chapter: 'Réactions acide-base : variation du pH au cours d’un dosage',
}

const CB = 0.1 // mol/L
const VA = 0.02 // L
const ACIDS = {
  AcOH: { name: 'Acide éthanoïque', formula: 'CH₃COOH', ind: { id: 'ind', n: { PP: 1 }, name: 'Phénolphtaléine', the: 'la phénolphtaléine', color: '#d6336c', turn: 'devient rose' } },
  HCl: { name: 'Acide chlorhydrique', formula: 'H₃O⁺ + Cl⁻', ind: { id: 'ind', n: { BBT: 1 }, name: 'Bleu de bromothymol', the: 'le bleu de bromothymol', color: '#2f9e44', turn: 'passe du jaune au bleu' } },
}
const fr = (v, d = 2) => v.toFixed(d).replace('.', ',')

function makeDef(key) {
  const A = ACIDS[key]
  // concentration inconnue, tirée au hasard à chaque séance : VE entre 14 et 19 mL
  const Ca = 0.07 + 0.0025 * Math.floor(Math.random() * 11)
  const VE = ((Ca * VA) / CB) * 1000
  const S = { x: 0.35, z: 0.1 }
  const note = (lab) => {
    const v = lab.burette.delivered * 1000
    const pts = lab.data.points
    const gap = Math.abs(v - VE) < 1 ? 0.15 : 0.8
    if (!pts.length || v - pts[pts.length - 1][0] >= gap) pts.push([v, readPH(lab, 'becher')])
  }
  return {
    data: { points: [] },
    burette: { ...S, from: 'soude' },
    fixtures: { shelf: { x: -2.3, z: -0.7, w: 2.3 }, holders: [[-1.05, 0, 0.55], [1.45, 0, 0.45]], phmeter: { pos: [2.35, 0, -0.15], watch: 'becher' } },
    items: [
      { id: 'acide', kind: 'bottle', label: A.name, the: 'l’acide', stock: true, home: [-3.05, SHELF_Y, -0.7], sol: { V: 0.25, T: 20, n: { [key]: Ca * 0.25 } }, tag: { name: A.name, formula: A.formula, conc: 'Ca = ?', color: '#d6402f' } },
      { id: 'soude', kind: 'bottle', label: 'Soude', the: 'la soude', stock: true, home: [-2.35, SHELF_Y, -0.7], sol: { V: 0.25, T: 20, n: { NaOH: CB * 0.25 } }, tag: { name: 'Soude', formula: 'Na⁺ + OH⁻', conc: '0,100 mol/L', color: '#2f6db3' } },
      { id: 'ind', kind: 'dropper', label: A.ind.name, the: A.ind.the, stock: true, home: [-1.6, SHELF_Y, -0.7], sol: { V: 0.02, T: 20, n: A.ind.n }, tag: { name: A.ind.name, color: A.ind.color } },
      { id: 'pip', kind: 'pipette', label: 'Pipette 20 mL', the: 'la pipette', cap: VA, home: [-1.05, 0.05, 0.55] },
      { id: 'becher', kind: 'beaker', label: 'Bécher', the: 'le bécher', cap: 0.1, home: [-2.2, 0, 0.6] },
      { id: 'probe', kind: 'probe', label: 'Sonde pH', the: 'la sonde', home: [1.45, 0.05, 0.45] },
    ],
    steps: [
      { text: 'Prélève 20 mL d’acide avec la pipette.', why: 'La pipette jaugée mesure exactement 20,0 mL.', take: 'pip', to: 'acide', run: () => [suck('pip', 'acide'), home('pip')] },
      { text: 'Vide la pipette dans le bécher.', take: 'pip', to: 'becher', run: () => [drain('pip', 'becher'), home('pip')] },
      { text: 'Place le bécher sous la burette.', why: 'L’agitateur magnétique mélange la solution en continu.', take: 'becher', to: [S.x, PLATE_Y, S.z], toLabel: 'Agitateur', run: () => place('becher', [S.x, PLATE_Y, S.z]) },
      { text: 'Remplis la burette avec la soude.', why: 'Burette pleine, réglée sur zéro.', take: 'soude', to: 'burette', run: () => [pour('soude', 'burette', 0.025, 2), home('soude')], after: refill },
      { text: 'Plonge la sonde du pH-mètre dans le bécher.', take: 'probe', to: 'becher', run: () => [place('probe', [S.x + 0.2, PLATE_Y + 0.03, S.z + 0.02], 1)], after: (l) => Object.assign(l.items.probe, { with: 'becher', offset: [0.2, 0.03, 0.02] }) },
      { text: `Ajoute 3 gouttes d’indicateur (${A.ind.name.toLowerCase()}).`, take: 'ind', to: 'becher', run: () => [drip('ind', 'becher'), home('ind')], after: note },
      { type: 'titrate', mode: 'curve', into: 'becher', text: `Verse la soude et regarde le pH. La solution ${A.ind.turn} à l’équivalence.`, why: 'Le pH a fait un saut : l’équivalence est au milieu de ce saut.', near: (l) => VE - l.burette.delivered * 1000, max: () => Math.min(25, VE + 6), onFlow: note },
      { type: 'answer', text: 'Place le trait au milieu du saut de pH pour lire le volume à l’équivalence.', why: 'Bien lu !', symbol: 'VE', unit: 'mL', min: 0, max: 25, step: 0.1, start: 5, solution: () => VE, after: (l) => (l.data.ve = l.answer.v), check: (l, v) => ({ ok: Math.abs(v - VE) < 0.45, text: v < VE ? 'Trop à gauche : le saut de pH est plus loin.' : 'Trop à droite : le saut de pH est avant.' }) },
      { type: 'answer', text: (l) => `À l’équivalence, Ca × Va = Cb × VE. Calcule Ca avec Va = 20 mL, Cb = 0,100 mol/L et VE = ${fr(l.data.ve ?? VE, 1)} mL.`, symbol: 'Ca', unit: 'mol/L', min: 0.03, max: 0.15, step: 0.001, start: 0.03, solution: () => Ca, check: (l, v) => ({ ok: Math.abs(v - Ca) < 0.004, text: 'Pas encore : Ca = Cb × VE ÷ Va, avec les deux volumes en mL.' }) },
      { type: 'done', text: `Bravo ! L’acide a une concentration Ca = ${fr(Ca, 4)} mol/L (VE = ${fr(VE, 1)} mL).` },
    ],
    hud: (l) => <>Soude versée : <b>{fr(l.burette.delivered * 1000)} mL</b><br />pH : <b>{l.items.probe.with ? fr(readPH(l, 'becher')) : '–'}</b></>,
    chart: (l) => {
      const s = step(l)
      const pts = l.data.points
      return (
        <Plot title="pH en fonction du volume de soude" xLabel="Vb (mL)" yLabel="pH" xMin={0} xMax={25} yMin={0} yMax={14}
          curves={[{ pts, color: '#3e9bff' }]}
          points={pts.length ? [{ x: pts[pts.length - 1][0], y: pts[pts.length - 1][1], r: 4, color: '#3e9bff' }] : []}
          vlines={s.symbol === 'VE' ? [{ v: l.answer.v, label: 'VE', color: '#e0a000' }] : l.data.ve ? [{ v: l.data.ve, label: 'VE', color: '#30a46c' }] : []} />
      )
    },
  }
}

const course = (
  <>
    <h2>Le cours en bref</h2>
    <div className="course-grid">
      <section>
        <h3>Principe du dosage</h3>
        <p>On verse progressivement une base forte (soude, Cb connue) dans un volume Va d’acide de concentration inconnue Ca. La réaction de dosage est totale :</p>
        <p className="eq">H₃O⁺ + OH⁻ → 2 H₂O    ou    CH₃COOH + OH⁻ → CH₃COO⁻ + H₂O</p>
        <p>À l’équivalence, les réactifs ont été introduits dans les proportions stœchiométriques : <b>Ca·Va = Cb·VE</b>.</p>
      </section>
      <section>
        <h3>Repérer l’équivalence</h3>
        <ul>
          <li>Saut de pH : point d’inflexion de la courbe (méthode des tangentes parallèles).</li>
          <li>Maximum de la dérivée dpH/dV.</li>
          <li>Virage d’un indicateur coloré dont la zone de virage contient pH<sub>E</sub>.</li>
        </ul>
      </section>
      <section>
        <h3>Acide fort ou faible ?</h3>
        <p>Acide fort + base forte : pH<sub>E</sub> = 7 (indicateur : BBT, 6,0–7,6).</p>
        <p>Acide faible + base forte : pH<sub>E</sub> &gt; 7 (indicateur : phénolphtaléine, 8,2–10). À la demi-équivalence, <b>pH = pKa</b> (4,8 pour l’acide éthanoïque).</p>
      </section>
      <section>
        <h3>Bonnes pratiques</h3>
        <ul>
          <li>Rincer la burette avec la soude et la pipette avec l’acide avant usage.</li>
          <li>Verser lentement (goutte à goutte) au voisinage de l’équivalence.</li>
          <li>Agiter en permanence pour homogénéiser.</li>
        </ul>
      </section>
    </div>
  </>
)

export default function DosageTP() {
  return <TPLayout meta={meta} makeDef={makeDef} course={course} variantTitle="Acide à doser" variants={[{ id: 'AcOH', label: 'Éthanoïque (faible)' }, { id: 'HCl', label: 'Chlorhydrique (fort)' }]} />
}
