import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { RotateCcw } from 'lucide-react'
import { order, type Control, type PageKey, type Place } from './controls'
import { Crop, useImage, type PageImage } from './pages'

export const heads: Record<PageKey, string> = { purchase_order: 'Commandé', goods_received_note: 'Reçu', invoice: 'Facturé' }
/** Part de la hauteur d’une page montrée ici : l’en-tête et le tableau. */
const SHOWN = 56

type Ids = Partial<Record<PageKey, string>>
type Props = { row: Control; rows: Control[]; ids: Ids; load: PageImage; brief?: boolean }

/** Une page réelle : le surligneur passe sur chaque valeur lue, puis la valeur comparée s’encadre. */
function Sheet({ load, piece, page, place, others, onReady }: {
  load: PageImage; piece?: string; page: number; place?: Place | null; others: Place[]; onReady: () => void
}) {
  const image = useImage(load, piece ?? null, page)
  const zones = others.filter(z => z.page === page)
  const low = Math.max(place ? place.top + place.height : 0, ...zones.map(z => z.top + z.height))
  const box = (z: Place): CSSProperties => ({ left: z.left - .6 + '%', top: z.top - .3 + '%', width: z.width + 1.2 + '%', height: z.height + .6 + '%' })
  return <span className="page3d">{image?.url ? <><span className="paper" style={{ transform: `translateY(-${Math.min(100 - SHOWN, Math.max(0, low + 6 - SHOWN))}%)` }}>
    <img src={image.url} alt="" onLoad={onReady}/>
    {zones.map(z => <i key={z.top + '-' + z.left} style={{ ...box(z), animationDelay: .5 + z.top * .013 + 's' }}/>)}
    {place && <b data-mark="" style={box(place)}/>}
  </span><span className="sweep"/></> : <small>{image?.error ? 'Image indisponible' : piece ? 'Chargement…' : 'Pièce absente'}</small>}</span>
}

/**
 * Les pages face à face. Elles se posent, le surligneur les parcourt, puis un fil relie les valeurs comparées.
 * Le résultat est écrit au-dessus de chaque page dès le départ : le mouvement montre, il ne fait pas attendre.
 */
export default function Scene({ row, rows, ids, load, brief }: Props) {
  const stage = useRef<HTMLDivElement>(null)
  const [paths, setPaths] = useState<string[]>([])
  const [take, replay] = useState(0)
  const shown = brief ? order.filter(k => row.cells[k]) : order

  const measure = useCallback(() => {
    const base = stage.current?.getBoundingClientRect()
    if (!base?.width) return
    const at = [...stage.current!.querySelectorAll('[data-mark]')].map(m => m.getBoundingClientRect())
    setPaths(at.slice(1).map((to, i) => {
      const from = at[i], x1 = from.right - base.left, y1 = from.top + from.height / 2 - base.top, x2 = to.left - base.left, y2 = to.top + to.height / 2 - base.top
      const pull = Math.max(24, Math.abs(x2 - x1) * .45)
      return `M${x1} ${y1}C${x1 + pull} ${y1 - 18} ${x2 - pull} ${y2 - 18} ${x2} ${y2}`
    }))
  }, [])
  useEffect(() => {
    if (typeof ResizeObserver !== 'function') return
    const watch = new ResizeObserver(measure)
    watch.observe(stage.current!)
    return () => watch.disconnect()
  }, [measure])

  return <div className="scene" data-tone={row.tone} data-brief={brief || undefined} ref={stage} onAnimationEnd={measure}>
    <dl key={take}>{shown.map(k => {
      const cell = row.cells[k], piece = ids[k]
      return <div key={k} data-off={!cell || undefined}>
        <dt>{heads[k]}</dt><dd className="value">{cell?.text ?? '–'}</dd>
        <dd aria-hidden="true"><Sheet load={load} piece={piece} page={cell?.place?.page ?? 1} place={cell?.place} onReady={measure}
          others={rows.flatMap(r => r !== row && r.cells[k]?.place ? [r.cells[k]!.place!] : [])}/></dd>
        <dd>{cell?.place && piece
          ? <Crop load={load} piece={piece} page={cell.place.page} zone={cell.place} alt={`${heads[k]} : ${cell.text}, tel qu’imprimé`}/>
          : <small>Cette pièce ne porte pas cette valeur.</small>}</dd>
      </div>
    })}</dl>
    <svg key={'fil' + take} aria-hidden="true">{paths.map((d, i) => <path key={i} d={d} pathLength="1"/>)}</svg>
    {!brief && <button type="button" className="replay" onClick={() => replay(n => n + 1)}><RotateCcw size={15}/>Revoir</button>}
  </div>
}
