import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Download } from 'lucide-react'
import { pieces, type Detail, type HttpApi, type Summary } from './api/http'
import { controls, order, type PageKey } from './controls'
import { date } from './model'
import { usePages } from './pages'
import { pieceOrder } from './Pieces'
import { amount } from './remote'
import Scene from './Scene'
import { groupOf, groupOrder, groups, labelOf, reason } from './states'

const sums = (rows: Summary[]) => rows.reduce((sum, r) => sum + (r.amount ?? 0), 0)

/** Combien d’argent dans chaque situation. Une barre par devise : des euros et des dirhams ne s’additionnent pas. */
export function Money({ rows }: { rows: Summary[] }) {
  const read = rows.filter(r => r.amount != null)
  const currencies = [...new Set(read.map(r => r.devise))]
  if (!read.length) return <p>Les montants apparaîtront après la lecture des factures.</p>
  return <div className="money">{currencies.map(devise => {
    const mine = read.filter(r => r.devise === devise), total = sums(mine)
    const parts = groupOrder.map(g => ({ g, value: sums(mine.filter(r => groupOf(r.status) === g)) })).filter(p => p.value)
    return <section key={devise}>
      <h3>{amount({ amount: total, devise }, 'symbol')}<small>{mine.length} facture{mine.length > 1 && 's'}</small></h3>
      <div className="stack-bar" aria-hidden="true">{parts.map(({ g, value }) => <i key={g} data-tone={groups[g].tone} style={{ flexGrow: value }}
        title={`${groups[g].label} : ${amount({ amount: value, devise }, 'symbol')}`}/>)}</div>
      <ul>{parts.map(({ g, value }) => <li key={g} data-tone={groups[g].tone}><i/><span>{groups[g].label}</span><b>{amount({ amount: value, devise }, 'symbol')}</b></li>)}</ul>
    </section>
  })}</div>
}

/** Les fournisseurs dont une facture au moins est à contester. */
export function Suppliers({ rows }: { rows: Summary[] }) {
  const found = [...new Set(rows.map(r => r.supplier))].map(name => {
    const mine = rows.filter(r => r.supplier === name)
    return { name, all: mine.length, bad: mine.filter(r => groupOf(r.status) === 'contester').length }
  }).filter(s => s.bad).sort((a, b) => b.bad - a.bad || a.name.localeCompare(b.name, 'fr'))
  if (!found.length) return <p>Aucun fournisseur concerné.</p>
  return <ul className="suppliers">{found.slice(0, 5).map(s => <li key={s.name}><Link to={'/dossiers?fournisseur=' + encodeURIComponent(s.name)}>{s.name}</Link>
    <span><b>{s.bad}</b> sur {s.all}</span></li>)}</ul>
}

/** Ce que la lecture a signalé comme incertain, dossier par dossier. Une valeur douteuse n’est jamais devinée. */
export function Doubts({ rows }: { rows: Summary[] }) {
  const all = rows.reduce((n, r) => n + r.fields, 0), doubtful = rows.reduce((n, r) => n + r.uncertain, 0)
  if (!all) return <p>Aucune valeur lue pour le moment.</p>
  return <>
    <p className="tally"><b>{doubtful}</b> sur {all.toLocaleString('fr-FR')} valeurs lues sont à relire.</p>
    <ul className="suppliers">{rows.filter(r => r.uncertain).sort((a, b) => b.uncertain - a.uncertain).slice(0, 5).map(r => <li key={r.id}>
      <Link to={'/dossiers/' + r.id}>{r.supplier}</Link><span>{r.uncertain} valeur{r.uncertain > 1 && 's'}</span></li>)}</ul>
  </>
}

/** Le dossier le plus pressé, avec ses vraies pages : l’écart se voit avant même d’ouvrir le dossier. */
export function Spotlight({ api, row }: { api: HttpApi; row: Summary }) {
  const load = usePages(api)
  const [data, setData] = useState<{ item: Detail; rows: ReturnType<typeof controls> } | null>()
  const read = useCallback(async () => {
    const { item, report } = await api.detail(row.id)
    if (!report) return null
    const pages = Object.fromEntries(await Promise.all(order.map(async k => {
      const doc = item.documents.find(d => d.type === k)
      return [k, doc ? await api.extraction(doc.id).catch(() => null) : null] as const
    })))
    return { item, rows: controls(pages, report, item.devise) }
  }, [api, row.id])
  useEffect(() => {
    let live = true
    read().then(d => { if (live) setData(d) }, () => { if (live) setData(null) })
    return () => { live = false }
  }, [read])
  const gap = data?.rows.find(r => r.finding && order.some(k => r.cells[k]?.place))
  const ids = useMemo(() => Object.fromEntries(order.map(k => [k, data?.item.documents.find(d => d.type === k)?.id])) as Partial<Record<PageKey, string>>, [data])
  if (data === null || data && !gap) return null
  return <section className="spotlight" aria-label="Le plus urgent">
    <div className="line"><h2>Le plus urgent</h2><span>{amount(row, 'symbol')}</span></div>
    <p><b>{row.supplier}</b>{gap && <> : {gap.name.toLowerCase()} {gap.gap}</>}</p>
    <div className="spot-stage">{gap && <Scene row={gap} rows={data!.rows} ids={ids} load={load} brief/>}</div>
    <Link className="primary gold" to={'/dossiers/' + row.id}>Ouvrir le dossier<ArrowRight size={16}/></Link>
  </section>
}

const cell = (v: string) => `"${(/^[=+\-@]/.test(v) ? "'" + v : v).replaceAll('"', '""')}"`
export function csv(rows: Summary[]) {
  const lines = rows.map(r => [r.supplier, r.contrat ?? '', labelOf(r.status), reason(r), r.amount == null ? '' : (r.amount / 100).toFixed(2).replace('.', ','), r.devise ?? '',
    r.pieces ? pieceOrder.filter(k => r.pieces!.includes(k)).map(k => pieces[k]).join(', ') : '', date(r.date)])
  return '\uFEFF' + [['Fournisseur', 'Contrat', 'Situation', 'Motif', 'Montant HT', 'Devise', 'Pièces', 'Créé le'], ...lines].map(l => l.map(cell).join(';')).join('\r\n')
}
/** Le tableau tel qu’il est affiché, pour un tableur. */
export const Export = ({ rows }: { rows: Summary[] }) => <button type="button" disabled={!rows.length} onClick={() => {
  const link = document.createElement('a')
  link.download = 'dossiers-trivium.csv'
  link.href = URL.createObjectURL(new Blob([csv(rows)], { type: 'text/csv' }))
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}}><Download size={16}/>Exporter</button>
