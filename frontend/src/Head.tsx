import type { ReactNode } from 'react'

/** Le haut de chaque page : où l’on est, à quoi sert la page, et son action principale. */
export default function Head({ title, text, children }: { title: string; text?: ReactNode; children?: ReactNode }) {
  return <header className="head"><div><h1>{title}</h1>{text && <p>{text}</p>}</div>{children}</header>
}
