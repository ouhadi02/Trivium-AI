import { useCallback, useMemo, useState, useEffect } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowRight, Check, ChevronRight, Copy } from 'lucide-react'
import { choices, pieces, type Account, type Detail, type HttpApi, type Kind, type Piece } from './api/http'
import type { AuditReport, Invoice, PurchaseOrder } from './api/schemas'
import { Talk } from './Assistant'
import Checks from './Checks'
import { controls, order, type PageKey, type Pages } from './controls'
import { names } from './fields'
import { disputed, explain, labels, letter, overcharged, penalty, reserve, shown, summary, verdicts } from './findings'
import { date } from './model'
import { usePages } from './pages'
import { amount, missing, Remote, useAction } from './remote'
import { pieceOrder } from './Pieces'
import Reading from './Reading'
import ReviewPanel from './ReviewPanel'
import { labelOf, toneOf } from './states'

type Props = { api: HttpApi; account: Account }
type Data = Awaited<ReturnType<HttpApi['detail']>>
type StepKey = 'pieces' | 'controle' | 'rapport' | 'decision'

/** Un dossier avance toujours dans le même ordre. */
const STEPS: readonly { key: StepKey; label: string }[] = [
  { key: 'pieces', label: 'Pièces' },
  { key: 'controle', label: 'Contrôle' },
  { key: 'rapport', label: 'Rapport et courrier' },
  { key: 'decision', label: 'Décision' },
]

export default function Case(props: Props) {
  const id = useParams().id!
  return <Dossier key={id} id={id} {...props}/>
}

const plural = (n: number, one: string, many = one + 's') => `${n} ${n > 1 ? many : one}`

/** Ce qu’il faut savoir et faire en ouvrant le dossier. */
function outlook({ item, progress, history, report }: Data, decider: boolean): { tone: string; title: string; text: string; step: StepKey; action: string } {
  const absent = (Object.keys(pieces) as Kind[]).filter(kind => !item.documents.some(d => d.type === kind))
  if (item.status === 'Erreur de traitement')
    return { tone: 'red', title: 'Le traitement n’a pas abouti', text: progress.erreur ?? 'Relancez le contrôle.', step: 'pieces', action: 'Voir les pièces' }
  if (absent.length)
    return { tone: 'blue', title: absent.length === 4 ? 'Ajoutez les quatre pièces' : `Il manque ${plural(absent.length, 'pièce')}`,
      text: 'À importer : ' + absent.map(kind => pieces[kind].toLowerCase()).join(', ') + '.', step: 'pieces', action: 'Ajouter les pièces' }
  if (!report)
    return { tone: 'blue', title: item.obsolete ? 'Une pièce a changé : le contrôle est à refaire' : 'Les quatre pièces sont là',
      text: 'Lancez le contrôle : il compare les pièces et cherche les articles du contrat.', step: 'pieces', action: 'Voir les pièces' }
  const doubtful = progress.lecture?.reduce((sum, l) => sum + l.a_verifier, 0) ?? 0
  const decided = history.decisions.filter(d => d.report_version === item.version).at(-1)
  if (decided)
    return { tone: 'green', title: 'Décision enregistrée : ' + choices[decided.decision].toLowerCase(), text: decided.motif, step: 'decision', action: 'Voir la décision' }
  const found = disputed(report)
  const next = decider ? { step: 'decision' as const, action: 'Passer à la décision' } : { step: 'rapport' as const, action: found.length ? 'Préparer le courrier' : 'Lire le rapport' }
  if (found.length)
    return { tone: 'red', title: `Ne payez pas encore\u00a0: ${plural(found.length, 'écart')} à contester`, text: 'Regardez la preuve de chaque écart ci-dessous, puis ' + (decider ? 'prenez votre décision.' : 'envoyez le courrier proposé au fournisseur.'), ...next }
  if (report.findings.length)
    return { tone: 'amber', title: plural(report.findings.length, 'écart permis', 'écarts permis') + ' par le contrat',
      text: 'La facture peut être acceptée. Relisez l’article cité avant de décider.', ...next }
  if (item.status === 'À vérifier')
    return { tone: 'amber', title: 'Une vérification est nécessaire', text: 'Aucun écart relevé, mais une information n’est pas assez sûre.', step: 'rapport', action: 'Lire les réserves' }
  return { tone: 'green', title: 'Tout concorde, la facture peut être approuvée', text: 'Commande, réception et facture donnent les mêmes valeurs.' + (doubtful ? ` ${plural(doubtful, 'valeur lue reste', 'valeurs lues restent')} à vérifier dans les pièces.` : ''), ...next }
}

type Loaded = Data & { read: Pages }

/** Ce qu’il faut retenir du dossier, les montants en jeu et la prochaine chose à faire. */
function Outcome({ data, decider, go }: { data: Loaded; decider: boolean; go: (step: StepKey) => void }) {
  const { item, report, progress } = data
  const view = outlook(data, decider)
  const extra = report ? overcharged(report) : 0
  const rate = report && penalty(report)
  const doubtful = progress.lecture?.reduce((sum, l) => sum + l.a_verifier, 0) ?? 0
  return <section className="outcome" data-tone={view.tone} aria-label="Situation du dossier">
    <div className="outcome-main"><h2>{view.title}</h2><p>{view.text}</p>
      <button type="button" className="primary" onClick={() => go(view.step)}>{view.action}<ArrowRight size={16}/></button></div>
    {report && <dl>
      <div><dt>Montant de la facture, HT</dt><dd>{amount(item, 'symbol')}</dd></div>
      {extra > 0 && <div data-tone="red"><dt>Facturé en trop, HT</dt><dd>{amount({ amount: extra, devise: item.devise }, 'symbol')}</dd></div>}
      {rate && <div data-tone="red"><dt>Pénalité de retard due</dt><dd>{rate} %</dd></div>}
      <div data-tone={doubtful ? 'amber' : undefined}><dt>Valeurs lues à vérifier</dt><dd>{doubtful}</dd></div>
    </dl>}
  </section>
}

function Dossier({ id, api, account }: Props & { id: string }) {
  const [revision, refresh] = useState(0)
  const { run, busy, notice } = useAction()
  const load = useCallback(async (): Promise<Loaded> => {
    const data = await api.detail(id)
    // Une pièce illisible ne doit pas cacher les autres.
    const read = await Promise.all(order.map(async kind => {
      const doc = data.report && data.item.documents.find(d => d.type === kind)
      return [kind, doc ? await api.extraction(doc.id).catch(() => null) : null] as const
    }))
    return { ...data, read: Object.fromEntries(read) }
  }, [api, id, revision])

  return <>
    {notice}
    <Remote load={load} keep>{data => <Body {...{ api, account, data, busy }} refresh={() => refresh(n => n + 1)}
      change={(label, action) => run(label, async () => {
        try { await action() }
        finally { refresh(n => n + 1) }
      })}/>}</Remote>
  </>
}

function Body({ api, account, data, busy, refresh, change }: Props & {
  data: Loaded; busy: boolean; refresh: () => void; change: (label: string, action: () => Promise<unknown>) => void
}) {
  const { item, progress, history, report, read } = data
  const [chosenStep, setStep] = useState<StepKey>()
  const [reading, setReading] = useState<Piece>()
  const writer = account.permissions.includes('dossiers:traitement')
  const decider = account.permissions.includes('dossiers:decision')
  const step = report ? chosenStep ?? 'controle' : 'pieces'
  const rows = useMemo(() => report ? controls(read, report, item.devise) : [], [read, report, item.devise])
  const done: Partial<Record<StepKey, boolean>> = {
    pieces: progress.avancement.pieces === progress.avancement.attendues, controle: !!report, rapport: !!report,
    decision: history.decisions.some(d => d.report_version === item.version),
  }
  const load = usePages(api)
  const ids = Object.fromEntries(order.map(k => [k, item.documents.find(d => d.type === k)?.id])) as Partial<Record<PageKey, string>>
  const contract = item.documents.find(d => d.type === 'contract')
  const next = STEPS[STEPS.findIndex(s => s.key === step) + 1]
  const go = (to: StepKey) => { setStep(to); document.querySelector('.steps')?.scrollIntoView?.({ block: 'start' }) }

  return <>
    {reading && <Reading api={api} piece={reading} close={() => setReading(undefined)}/>}
    <nav className="crumbs" aria-label="Fil d’Ariane"><Link to="/dossiers">Dossiers</Link><ChevronRight size={14}/><span>{item.supplier}</span></nav>
    <header className="head"><div><h1>{item.supplier}</h1>
      <p>{item.contrat ? 'Contrat ' + item.contrat : 'Sans contrat'}, dossier créé le {date(item.date)}</p></div>
      <span className="badge big" data-tone={toneOf(item.status)}>{labelOf(item.status)}</span></header>
    <Outcome data={data} decider={decider} go={go}/>
    <ol className="steps" aria-label="Étapes du dossier">{STEPS.map((s, i) => {
      const locked = !report && s.key !== 'pieces'
      return <li key={s.key} data-done={done[s.key] || undefined}><button type="button" aria-label={s.label} aria-current={step === s.key ? 'step' : undefined} disabled={locked}
        title={locked ? 'Disponible après le contrôle' : undefined} onClick={() => setStep(s.key)}><i aria-hidden="true">{done[s.key] ? <Check size={14}/> : i + 1}</i>{s.label}</button></li>
    })}</ol>

    {step === 'controle' && report && <>
      {rows.length ? <Checks rows={rows} report={report} currency={item.devise} ids={ids} load={load}
        open={contract && (c => <PdfModalButton api={api} id={contract.id} title="Ouvrir le contrat" page={c.page}/>)}/>
        : <div className="sheet"><h2>Aucune ligne à comparer</h2><p>Les pièces ne contiennent pas de ligne lisible. Ouvrez l’étape Pièces pour vérifier leur lecture.</p></div>}
      <section className="sheet"><Talk api={api} scope={{ dossier: item.id }} title="Une question sur ce dossier ?"/></section>
      <p className="more">Pour aller plus loin : <Link to={'/dossiers/' + item.id + '/parcours'}>le détail du traitement</Link> et <Link to={'/journal?dossier_id=' + item.id}>le journal du dossier</Link>.</p>
    </>}

    {step === 'pieces' && <div className="sheet">
      <div className="heading">
        <h2>Les quatre pièces <small>{progress.avancement.pieces} sur {progress.avancement.attendues}</small></h2>
        <button disabled={busy} onClick={refresh}>Actualiser</button>
      </div>
      {progress.avertissements.map(w => <p key={w} role="alert">{w}</p>)}
      <ul className="piece-list">
        {pieceOrder.map(kind => {
          const doc = item.documents.find(d => d.type === kind)
          const lines = doc && progress.lecture?.find(l => l.id === doc.id)
          return <li key={kind} data-piece={kind} data-absent={!doc || undefined}>
            <div><b>{pieces[kind]}</b><small>{doc?.nom ?? 'En attente'}</small></div>
            <p>{lines && lines.lues + lines.a_verifier > 0 && <span className={lines.a_verifier ? 'amber' : 'green'}>
              {plural(lines.lues, 'valeur lue', 'valeurs lues')}{lines.a_verifier > 0 && `, ${lines.a_verifier} à vérifier`}</span>}</p>
            <div className="flow">
              {doc && kind !== 'contract' && <button type="button" onClick={() => setReading(doc)}>Voir la lecture</button>}
              {doc && <PdfModalButton api={api} id={doc.id} title={doc.nom}/>}
              {writer && <label className="file">{doc ? 'Remplacer' : 'Importer'} le PDF
                <input type="file" name={kind} aria-label={`${doc ? 'Remplacer' : 'Importer'} : ${pieces[kind]}`} accept="application/pdf,.pdf" disabled={busy} onChange={e => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (file) change('Lecture en cours : ' + pieces[kind], () => api.upload(item.id, kind, file))
                }}/></label>}
            </div>
          </li>
        })}
      </ul>
      {writer && <button className="primary" disabled={busy || progress.avancement.pieces !== progress.avancement.attendues}
        onClick={() => change('Contrôle en cours', async () => { await api.audit(item.id); setStep('controle') })}>{report ? 'Relancer le contrôle' : 'Lancer le contrôle'}</button>}
    </div>}

    {step === 'rapport' && report && <Report api={api} item={item} report={report}/>}

    {step === 'decision' && <>
      {!decider && <div className="sheet" role="status">
        La personne qui prépare un dossier ne peut pas l’approuver. Choisissez le rôle <b>Approbateur</b> dans
        le menu pour enregistrer une décision.
      </div>}
      <ReviewPanel api={api} item={item} history={history} refresh={refresh}
        allowed={!!report && !busy && item.status !== 'Erreur de traitement' && decider && item.affectation_id === account.id}/>
    </>}
    {report && <p className="onward">{next ? <button type="button" onClick={() => go(next.key)}>Continuer : {next.label.toLowerCase()}<ArrowRight size={16}/></button>
      : <Link className="button" to="/cockpit">Revenir au tableau de bord<ArrowRight size={16}/></Link>}</p>}
  </>
}

function PdfModalButton({ api, id, title, page }: { api: HttpApi; id: string; title: string; page?: number }) {
  const [blob, setBlob] = useState<Blob>()
  const { run, notice, busy } = useAction()
  return <>
    <button disabled={busy} onClick={() => run('Ouverture', async () => setBlob(await api.pdf(id)))}>
      {page == null ? 'Ouvrir le PDF' : `${title}, p. ${page}`}
    </button>
    {notice}
    {blob && <Viewer blob={blob} title={title} page={page} close={() => setBlob(undefined)}/>}
  </>
}

function Viewer({ blob, title, page, close }: { blob: Blob; title: string; page?: number; close: () => void }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    const source = URL.createObjectURL(blob)
    setUrl(source + (page == null ? '' : '#page=' + page))
    return () => URL.revokeObjectURL(source)
  }, [blob, page])
  return <dialog ref={el => { if (el && !el.open) el.showModal() }} onCancel={close}>
    <div className="heading"><b>{title}{page != null && `, page ${page}`}</b>
      <button onClick={close}>Fermer</button></div>
    {url && <iframe title={title} src={url}/>}
  </dialog>
}

/** La synthèse n'est attribuée à un modèle que si le rapport en nomme un vrai. */
export function Synthesis({ report }: { report: AuditReport }) {
  const model = String(report.metadata?.tolerance_config?.model_info ?? '')
  if (!report.executive_summary || !model.startsWith('ollama:')) return null
  return <section className="synthesis" aria-label="Synthèse">
    <h2>Synthèse</h2>
    <p>{summary(report)}</p>
    <small>Rédigée avec {model.slice(7)} à partir des écarts calculés par les règles. À relire avant toute décision.</small>
  </section>
}

/** Brouillon à relire : la plateforme n’envoie jamais de courrier. */
function Letter({ api, item, report }: { api: HttpApi; item: Detail; report: AuditReport }) {
  const [copied, setCopied] = useState(false)
  const load = useCallback(async () => {
    const read = async (kind: Kind) => {
      const doc = item.documents.find(d => d.type === kind)
      return doc ? (await api.extraction(doc.id).catch(() => null))?.document : null
    }
    const [invoice, order] = await Promise.all([read('invoice'), read('purchase_order')])
    return {
      invoice: (invoice as Invoice | null)?.invoice_number?.value,
      order: (order as PurchaseOrder | null)?.po_number?.value,
    }
  }, [api, item])
  if (!disputed(report).length) return null
  return <Remote load={load}>{numbers => {
    const text = letter(report, numbers, item.devise)
    return text && <section className="sheet letter">
      <div className="heading"><h2>Courrier proposé au fournisseur</h2>
        <button type="button" onClick={() => navigator.clipboard.writeText(text.subject + '\n\n' + text.body).then(() => setCopied(true), () => {})}>
          <Copy size={15}/>{copied ? 'Copié' : 'Copier'}</button></div>
      <p><b>Objet : {text.subject}</b></p>
      <div className="letter-body">{text.body}</div>
      <small>Brouillon écrit à partir des écarts calculés et des clauses citées. À relire : rien n’est envoyé.</small>
    </section>
  }}</Remote>
}

function Report({ api, item, report }: { api: HttpApi; item: Detail; report: AuditReport }) {
  const { run, notice, busy } = useAction()
  const contract = item.documents.find(d => d.type === 'contract')
  function download(format: 'json' | 'csv') {
    run('Téléchargement', async () => {
      const blob = await api.export(item.id, item.version, format)
      const link = document.createElement('a')
      link.download = 'rapport-' + item.id + '-v' + item.version + '.' + format
      link.href = URL.createObjectURL(blob)
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(link.href), 1000)
    })
  }
  return <><Letter api={api} item={item} report={report}/><section className="sheet" id="rapport">
    <div className="heading">
      <h2>Rapport <small>version {item.version}</small></h2>
      <div className="flow">{(['json', 'csv'] as const).map(f =>
        <button disabled={busy} key={f} onClick={() => download(f)}>Exporter {f.toUpperCase()}</button>)}</div>
    </div>
    {notice}
    <Synthesis report={report}/>
    {report.findings.map(f => <article key={f.discrepancy_id} data-finding={f.type}>
      <h2>{labels[f.type] ?? f.type}{f.line_reference && ', ' + f.line_reference}</h2>
      <p>{explain(f)}</p>
      {f.contract_analysis && <p><b>{verdicts[f.contract_analysis.status] ?? f.contract_analysis.status}</b></p>}
      <dl className="flow">{Object.entries(f.deltas).map(([k, v]) =>
        <div key={k}><dt>{labels[k] ?? k}</dt><dd>{shown(k, v, item.devise)}</dd></div>)}</dl>
      <div className="flow">{f.document_evidence.map((ref, i) => {
        const doc = item.documents.find(d => d.id === ref.document_id)
        return doc ? <PdfModalButton key={i} api={api} id={doc.id} title={pieces[doc.type]} page={ref.page}/> :
          <p key={i}>Pièce {missing}, p. {ref.page ?? missing}</p>
      })}</div>
      {f.contract_analysis?.citations.length ? f.contract_analysis.citations.map((c, i) =>
        <blockquote key={i}><b>Article {c.clause_number ?? missing}, page {c.page ?? missing}</b>
          <p>{c.quote ?? missing}</p>
          {contract && report.contract_id === item.contrat && <PdfModalButton api={api} id={contract.id} title="Contrat" page={c.page}/>}
        </blockquote>) : <p>Aucune clause applicable retrouvée.</p>}
    </article>)}
    {!!report.limitations.length && <div className="reserves"><h2>À vérifier</h2><ul>{[...new Set(report.limitations.map(l =>
      reserve(l, item.documents, report.findings, pieces, names)))].map(l => <li key={l}>{l}</li>)}</ul></div>}
  </section></>
}
