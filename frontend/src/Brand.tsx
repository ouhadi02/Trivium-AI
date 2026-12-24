import { Link } from 'react-router-dom'

/** La marque : trois pièces et une preuve, quatre carrés. */
export const Mark = ({ size = 28 }: { size?: number }) => <svg className="mark-logo" width={size} height={size} viewBox="0 0 28 28" aria-hidden="true">
  <rect width="12.5" height="12.5" rx="1.5" className="m1"/><rect x="15.5" width="12.5" height="12.5" rx="1.5" className="m2"/>
  <rect y="15.5" width="12.5" height="12.5" rx="1.5" className="m3"/><rect x="15.5" y="15.5" width="12.5" height="12.5" rx="1.5" className="m4"/>
</svg>

export const Brand = () => <Link className="brand" to="/"><Mark/>Trivium AI</Link>

const shades = ['#3d6a8f', '#8eabc3', '#b4532a', '#eef3f7', '#f6b28b', '#d39b3a']
/** Le motif de la charte : une mosaïque de petits carrés, toujours la même. */
export function Mosaic({ columns, rows }: { columns: number; rows: number }) {
  const cells = Array.from({ length: columns * rows }, (_, i) => {
    const x = i % columns, y = Math.floor(i / columns), roll = (x * 73 + y * 151 + x * y * 37 + 11) % 101
    // Dense à droite, clairsemée à gauche.
    return roll < 12 + 58 * x / columns ? { x, y, fill: shades[roll % shades.length], soft: roll % 3 > 0 } : null
  })
  return <svg className="mosaic" viewBox={`0 0 ${columns * 10} ${rows * 10}`} preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
    {cells.map(c => c && <rect key={c.x + '-' + c.y} x={c.x * 10 + 1} y={c.y * 10 + 1} width="8" height="8" rx=".6" fill={c.fill} opacity={c.soft ? .28 : .9}/>)}</svg>
}
