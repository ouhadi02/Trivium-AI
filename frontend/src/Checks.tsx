import { useState, type ReactNode } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import type { AuditReport, ContractCitation } from './api/schemas'
import { order, type Control, type PageKey } from './controls'
import { contractCheck, exactFormula, explain, sentence } from './findings'
import { Crop, type PageImage } from './pages'

const heads: Record<PageKey, string> = { purchase_order: 'Commandé', goods_received_note: 'Reçu', invoice: 'Facturé' }

type Props = {
  rows: Control[]
  report: Pick<AuditReport, 'contract_penalties'>
  currency: string | null
  /** Identifiant de chaque pièce, pour montrer la valeur imprimée. */
  ids: Partial<Record<PageKey, string>>
  load: PageImage
  open?: (citation: ContractCitation) => ReactNode
}

/** Le contrôle : d’abord ce qui ne va pas, avec sa preuve ; ensuite, replié, ce qui concorde. */
export default function Checks({ rows, report, currency, ids, load, open }: Props) {
  const gaps = rows.filter(r => r.finding), unsure = rows.filter(r => !r.finding && r.tone === 'grey'), fine = rows.filter(r => !r.finding && r.tone === 'green')
  const [opened, setOpened] = useState<string | undefined>(gaps[0]?.id)
  return <div className="checks">
    <h2>{gaps.length ? `${gaps.length} écart${gaps.length > 1 ? 's' : ''} trouvé${gaps.length > 1 ? 's' : ''}` : 'Aucun écart trouvé'}</h2>
    {!gaps.length && <p className="all-good"><Check size={18}/>Les valeurs comparées sont les mêmes sur les trois pièces.</p>}
    {gaps.map(row => {
      const on = opened === row.id, title = row.detail ? `${row.name}, ${row.detail}` : row.name
      return <section key={row.id} className="check" data-tone={row.tone} aria-label={title}>
        <button type="button" className="check-head" aria-expanded={on} onClick={() => setOpened(on ? undefined : row.id)}>
          <span className="check-title"><b>{row.name}</b>{row.detail && <small>{row.detail}</small>}</span>
          <strong>{row.gap}</strong><span className="badge" data-tone={row.tone}>{row.verdict}</span><ChevronDown size={18}/>
        </button>
        {on && <Proof {...{ row, report, currency, ids, load, open }}/>}
      </section>
    })}
    {!!unsure.length && <Lines title={`${unsure.length} contrôle${unsure.length > 1 ? 's' : ''} impossible${unsure.length > 1 ? 's' : ''} : une valeur manque`} rows={unsure} open/>}
    {!!fine.length && <Lines title={`${fine.length} contrôle${fine.length > 1 ? 's' : ''} sans écart`} rows={fine} open={!gaps.length}/>}
  </div>
}

const Lines = ({ title, rows, open }: { title: string; rows: Control[]; open?: boolean }) => <details className="fine" open={open}>
  <summary>{title}</summary>
  <div className="scroll"><table><thead><tr><th scope="col">Contrôle</th>{order.map(k => <th scope="col" key={k}>{heads[k]}</th>)}<th scope="col">Résultat</th></tr></thead>
    <tbody>{rows.map(r => <tr key={r.id}><th scope="row">{r.name}{r.detail && <small>{r.detail}</small>}</th>
      {order.map(k => <td key={k}>{r.cells[k]?.text ?? '–'}</td>)}<td className={r.tone}>{r.tone === 'green' ? 'Concorde' : r.verdict}</td></tr>)}</tbody></table></div>
</details>

function Proof({ row, report, currency, ids, load, open }: Omit<Props, 'rows'> & { row: Control }) {
  const f = row.finding!
  const check = contractCheck(report.contract_penalties?.[f.discrepancy_id])
  const [main, ...others] = f.contract_analysis?.citations ?? []
  const quote = (c: ContractCitation) => <div key={c.clause_number + c.page + c.quote}><blockquote>« {c.quote} »</blockquote>
    <p className="where">Article {c.clause_number}, page {c.page} {open?.(c)}</p></div>
  return <div className="proof">
    <p className="told">{explain(f)}</p>
    <dl className="printed">{order.map(k => {
      const cell = row.cells[k], id = ids[k]
      return cell && <div key={k}><dt>{heads[k]}</dt><dd>{cell.text}</dd>
        {cell.place && id && <Crop load={load} piece={id} page={cell.place.page} zone={cell.place} alt={`${heads[k]} : ${cell.text}, tel qu’imprimé`}/>}</div>
    })}</dl>
    <div className="why">
      <div><h3>Le calcul</h3><pre>{exactFormula(f, currency)}</pre></div>
      <div><h3>Ce que dit le contrat</h3>
        {main ? quote(main) : <p>{f.contract_analysis ? 'Aucun article applicable retrouvé.' : 'Cet écart se constate sans le contrat.'}</p>}
        {!!others.length && <details><summary>{others.length > 1 ? `${others.length} autres articles` : 'Un autre article'}</summary>{others.map(quote)}</details>}</div>
    </div>
    <p className="conclusion"><b>{row.verdict}.</b> {check}{f.contract_analysis?.status === 'ambiguous' && ' ' + sentence(f.contract_analysis.reasoning_summary)}</p>
  </div>
}
