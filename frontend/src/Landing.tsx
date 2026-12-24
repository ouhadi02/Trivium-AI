import { useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, FileText, Gavel, ScanSearch, UserCheck } from 'lucide-react'
import type { Portfolio } from './api'
import { Brand, Mosaic } from './Brand'
import Checks from './Checks'
import { controls, order } from './controls'
import type { PageImage } from './pages'

/** Les quatre étapes d’un contrôle, toujours dans cet ordre. */
const steps = [
  [FileText, 'Déposer', 'Vous ajoutez quatre PDF : la commande, la réception, la facture et le contrat. Même scannés.'],
  [ScanSearch, 'Comparer', 'La plateforme lit chaque pièce, puis compare prix, quantités et dates par un calcul exact.'],
  [Gavel, 'Justifier', 'Pour chaque écart, elle cherche l’article du contrat qui le permet ou l’interdit, et le cite.'],
  [UserCheck, 'Décider', 'Une personne lit les preuves et tranche. Rien n’est payé ni envoyé sans elle.'],
] as const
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
  const { docs, report } = data
  const rows = useMemo(() => controls(docs, report, 'EUR'), [docs, report])
  const found = gaps(values), wrong = found.filter(g => g.off).length, agrees = found.every(g => g.value === 'Concorde')
  const price = rows.find(r => r.finding?.type === 'price_variance')!
  const citation = price.finding!.contract_analysis!.citations[0]

  /** L’encoche sur le trait marque ce que le contrat admet. */
  const slider = (label: string, key: keyof typeof start, max: number, by: number, i: number, limit: number) => {
    const at = (n: number) => `${(n - agreed[key]) / (max - agreed[key]) * 100}%`
    return <label>{label}
      <span data-off={found[i].off || undefined}>{found[i].value}<small>{found[i].answer}</small></span>
      <input type="range" min={agreed[key]} max={max} step={by} value={values[key]} data-off={found[i].off || undefined}
        style={{ '--p': at(values[key]), '--seuil': at(limit) } as CSSProperties} onChange={e => setValues({ ...values, [key]: Number(e.target.value) })}/></label>
  }

  return <main className="landing" tabIndex={-1}>
    <header className="mast"><Brand/>
      <nav aria-label="Sur cette page"><a href="#fonctionnement">Fonctionnement</a><a href="#exemple">Exemple</a><a href="#essai">Essayer</a><a href="#mesures">Résultats</a></nav>
      {tools}<Link className="primary" to={home}>Ouvrir la plateforme</Link></header>

    <section className="hero"><Mosaic columns={44} rows={18}/>
      <div className="hero-text">
        <h1>Payez la bonne facture, preuve à l’appui</h1>
        <p>Trivium AI compare la commande, la réception et la facture. Quand elles ne disent pas la même chose, elle ouvre le contrat et montre l’article qui tranche.</p>
        <div className="calls"><Link className="primary light" to={home}>Ouvrir la plateforme<ArrowRight size={18}/></Link><a href="#exemple">Voir un exemple</a></div>
      </div>
      <figure className="hero-card" aria-label="Exemple de contrôle">
        <figcaption>Roulement à billes, prix unitaire</figcaption>
        <dl><div><dt>Commandé</dt><dd>{price.cells.purchase_order?.text} €</dd></div><div data-off><dt>Facturé</dt><dd>{price.cells.invoice?.text} €</dd></div><div><dt>Écart</dt><dd>{gaps(start)[0].value}</dd></div></dl>
        <blockquote>« {citation.quote} »</blockquote><small>Contrat, article {citation.clause_number}, page {citation.page}</small>
        <p className="badge big" data-tone="red">Écart à contester</p>
      </figure>
    </section>

    <section className="band" id="fonctionnement"><h2>Un contrôle en quatre étapes</h2>
      <ol className="chevrons">{steps.map(([Icon, name, text], i) => <li key={name}><div><Icon size={20}/><b>{i + 1}. {name}</b></div><p>{text}</p></li>)}</ol>
    </section>

    <section className="band pale" id="exemple"><h2>Chaque écart est montré avec sa preuve</h2>
      <p>Voici le résultat d’un vrai contrôle, sur un dossier fictif : la valeur imprimée sur chaque pièce, le calcul, puis l’article du contrat.</p>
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

    <section className="band navy" id="mesures"><h2>Des résultats mesurés, limites comprises</h2>
      <ul className="measures">{measures.map(([n, text]) => <li key={n}><strong>{n}</strong><span>{text}</span></li>)}</ul>
      <Link to="/qualite">Voir toutes les mesures et leurs limites</Link>
    </section>

    <footer className="foot"><Brand/><p>Projet du module Technologies avancées de l’IA, ENSA Al Hoceima, 2026-2027. Les dossiers présentés sont fictifs.</p></footer>
  </main>
}
