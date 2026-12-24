import { useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowRight } from 'lucide-react'
import type { Portfolio } from './api'
import { Brand } from './Brand'
import Checks from './Checks'
import { controls, order } from './controls'
import Film from './Film'
import type { PageImage } from './pages'

/** Un arrêt du film par étape. */
const steps = ['Réunir', 'Lire', 'Comparer', 'Justifier', 'Décider']
/** Mesures publiées dans evaluation/results, reprises telles quelles. */
const measures = [
  ['93,5 %', 'des valeurs imprimées lues juste, sur 160 factures jamais vues à l’entraînement'],
  ['46 sur 48', 'écarts jugés correctement par l’agent qui lit les contrats'],
  ['52 sur 61', 'questions bien traitées par l’assistant, sur un jeu de questions figé'],
] as const
const fr = (n: number, digits = 2) => n.toLocaleString('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits })
const start = { price: 12.5, quantity: 110, days: 5 }
const agreed = { price: 11.9, quantity: 100, days: 0 }
const images: PageImage = async piece => `/evidence/${piece}-1.png`

/** Les seuils du contrat de démonstration : articles 4.2, 9 et 8.1. */
function gaps({ price, quantity, days }: typeof start) {
  const rise = (price / agreed.price - 1) * 100, more = quantity - agreed.quantity
  return [
    { off: rise > 3, value: rise < .01 ? 'Concorde' : `+${fr(rise)} %`, answer: rise < .01 ? '' : rise > 3 ? 'refusé, plafond 3 %' : 'admis, plafond 3 %' },
    { off: more > 5, value: more ? `+${more}` : 'Concorde', answer: more ? more > 5 ? 'refusé, tolérance 5 %' : 'admis, tolérance 5 %' : '' },
    { off: days > 0, value: days ? `+${days} jour${days > 1 ? 's' : ''}` : 'Concorde', answer: days ? `pénalité de ${fr(days * .5, 1)} %` : '' },
  ]
}

export default function Landing({ data, home, tools }: { data: Portfolio; home: string; tools: ReactNode }) {
  const [values, setValues] = useState(start)
  const [step, setStep] = useState(0)
  const track = useRef<HTMLDivElement>(null)
  const { docs, report } = data
  const rows = useMemo(() => controls(docs, report, 'EUR'), [docs, report])
  const found = gaps(values), wrong = found.filter(g => g.off).length, agrees = found.every(g => g.value === 'Concorde')
  const citation = rows.find(r => r.finding?.type === 'price_variance')!.finding!.contract_analysis!.citations[0]

  /** L’encoche sur le trait marque ce que le contrat admet. */
  const slider = (label: string, key: keyof typeof start, max: number, by: number, i: number, limit: number) => {
    const at = (n: number) => `${(n - agreed[key]) / (max - agreed[key]) * 100}%`
    return <label>{label}
      <span data-off={found[i].off || undefined}>{found[i].value}<small>{found[i].answer}</small></span>
      <input type="range" min={agreed[key]} max={max} step={by} value={values[key]} data-off={found[i].off || undefined}
        style={{ '--p': at(values[key]), '--seuil': at(limit) } as CSSProperties} onChange={e => setValues({ ...values, [key]: Number(e.target.value) })}/></label>
  }

  const chapter = (i: number, children: ReactNode) => <section className="chapter" id={'etape-' + i} aria-label={steps[i]}
    onFocus={() => { if (step !== i) document.getElementById('etape-' + i)?.scrollIntoView() }}><div className="panel-text">{children}</div></section>
  const open = <Link className="primary gold" to={home}>Ouvrir la plateforme<ArrowRight size={18}/></Link>

  return <main className="landing" tabIndex={-1}>
    <header className="mast"><Brand/>
      <nav aria-label="Sur cette page"><a href="#exemple">Exemple</a><a href="#essai">Essayer</a><a href="#mesures">Résultats</a></nav>
      {tools}<Link className="primary gold" to={home}>Ouvrir<span> la plateforme</span></Link></header>

    <div className="story" ref={track}>
      <Film track={track} step={step} onStep={setStep}/>
      <div className="chapters">
        {chapter(0, <>
          <h1>Trois pièces, une preuve</h1>
          <p>Trivium AI compare la commande, la réception et la facture. Quand elles se contredisent, elle ouvre le contrat et montre l’article qui tranche.</p>
          <div className="calls">{open}<a href="#etape-1">Suivre un contrôle<ArrowDown size={16}/></a></div>
        </>)}
        {chapter(1, <>
          <h2>Chaque valeur est lue à sa place</h2>
          <p>Même sur une page scannée. Un montant, une date ou une quantité garde sa position, et un doute est signalé, jamais deviné.</p>
        </>)}
        {chapter(2, <>
          <h2>Un écart se voit tout de suite</h2>
          <p>Les trois pièces s’alignent, ligne par ligne. Le calcul est exact et ne passe jamais par l’IA.</p>
          <dl className="gaps">{['Prix du roulement', 'Quantité de joints'].map((name, i) => <div key={name}><dt>{name}</dt><dd>{gaps(start)[i].value}<small>{gaps(start)[i].answer}</small></dd></div>)}</dl>
        </>)}
        {chapter(3, <>
          <h2>Le contrat tranche</h2>
          <blockquote>« {citation.quote} »</blockquote>
          <p>Article {citation.clause_number}, page {citation.page}. Sans phrase retrouvée mot pour mot, l’agent n’a pas le droit de conclure.</p>
        </>)}
        {chapter(4, <>
          <h2>Une personne décide</h2>
          <p>La plateforme réunit les preuves et prépare le courrier. Rien n’est payé ni envoyé sans vous.</p>
          <div className="calls">{open}</div>
        </>)}
      </div>
      <nav className="route" aria-label="Étapes du contrôle"><ol>{steps.map((name, i) =>
        <li key={name}><a href={'#etape-' + i} aria-current={step === i ? 'step' : undefined}>{name}</a></li>)}</ol></nav>
    </div>

    <section className="band pale" id="exemple"><h2>Ouvrez un écart, voyez sa preuve</h2>
      <p>Voici le résultat d’un vrai contrôle, sur un dossier fictif : les trois pages, la valeur imprimée, le calcul, puis l’article du contrat.</p>
      <Checks rows={rows} report={report} currency="EUR" load={images} ids={Object.fromEntries(order.map(k => [k, k]))}/>
    </section>

    <section className="band essay" id="essai">
      <div><h2>Essayez : changez la facture</h2>
        <p>Déplacez un curseur. L’encoche marque ce que le contrat permet.</p>
        <div className="sliders">
          {slider('Prix facturé du roulement', 'price', 13, .05, 0, agreed.price * 1.03)}
          {slider('Quantité facturée de joints', 'quantity', 120, 1, 1, agreed.quantity * 1.05)}
          {slider('Retard de livraison', 'days', 12, 1, 2, 0)}
        </div>
        <button type="button" onClick={() => setValues(agrees ? start : agreed)}>{agrees ? 'Remettre les écarts' : 'Tout remettre d’accord'}</button>
      </div>
      <div className="outcome" data-tone={wrong ? 'red' : 'green'} aria-live="polite"><div className="outcome-main">
        <h2>{wrong ? `${wrong} écart${wrong > 1 ? 's' : ''} à contester` : agrees ? 'Tout concorde' : 'Écart permis par le contrat'}</h2>
        <p>{wrong ? 'La facture ne doit pas être payée telle quelle. La plateforme prépare le courrier au fournisseur.' : 'La facture peut être approuvée. La décision reste à une personne.'}</p></div></div>
    </section>

    <section className="band night" id="mesures"><h2>Des résultats mesurés, limites comprises</h2>
      <ul className="measures">{measures.map(([n, text]) => <li key={n}><strong>{n}</strong><span>{text}</span></li>)}</ul>
      <div className="calls">{open}<Link to="/qualite">Voir toutes les mesures et leurs limites</Link></div>
    </section>

    <footer className="foot"><Brand/><p>Projet du module Technologies avancées de l’IA, ENSA Al Hoceima, 2026-2027. Les dossiers présentés sont fictifs.</p></footer>
  </main>
}
