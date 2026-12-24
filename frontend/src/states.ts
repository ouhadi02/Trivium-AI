import { pieces, type Kind, type Summary } from './api/http'
import { pieceOrder } from './Pieces'

export type Group = 'contester' | 'verifier' | 'traiter' | 'approuver'
export type Tone = 'red' | 'amber' | 'blue' | 'green'

/** Les quatre situations possibles d’un dossier, de la plus pressée à la moins pressée. */
export const groups: Record<Group, { label: string; text: string; tone: Tone }> = {
  contester: { label: 'À contester', text: 'Le contrat ne permet pas l’écart trouvé.', tone: 'red' },
  verifier: { label: 'À vérifier', text: 'Une information n’est pas assez sûre.', tone: 'amber' },
  traiter: { label: 'À traiter', text: 'Une pièce manque ou le contrôle reste à lancer.', tone: 'blue' },
  approuver: { label: 'Prêts à approuver', text: 'Tout concorde, ou le contrat permet l’écart.', tone: 'green' },
}
export const groupOrder = Object.keys(groups) as Group[]

/** Les statuts du service, dits simplement. */
const states: Record<string, { label: string; group: Group }> = {
  'À traiter': { label: 'À traiter', group: 'traiter' },
  'À vérifier': { label: 'À vérifier', group: 'verifier' },
  'Conforme — à approuver': { label: 'Conforme', group: 'approuver' },
  'Écart contractuellement justifié': { label: 'Écart permis par le contrat', group: 'approuver' },
  'Écart non justifié détecté': { label: 'Écart à contester', group: 'contester' },
  'Erreur de traitement': { label: 'Erreur de traitement', group: 'verifier' },
}
export const labelOf = (status: string) => states[status]?.label ?? status
export const groupOf = (status: string): Group => states[status]?.group ?? 'traiter'
export const toneOf = (status: string): Tone => groups[groupOf(status)].tone

const gaps = ['Prix trop élevé', 'Quantité trop élevée', 'Livraison en retard']

/** Pourquoi ce dossier est dans cette situation, en quelques mots. */
export function reason(row: Pick<Summary, 'status' | 'types'> & { pieces?: Kind[] }): string {
  const found = gaps.filter((_, i) => row.types[i] > 0).map((g, i) => i ? g[0].toLowerCase() + g.slice(1) : g).join(', ')
  if (row.status === 'Erreur de traitement') return 'Le contrôle n’a pas abouti, il faut le relancer'
  switch (groupOf(row.status)) {
    case 'contester': return found || 'Écart relevé'
    case 'verifier': return found || 'Une valeur ou une clause reste incertaine'
    case 'approuver': return found ? found + ', permis par le contrat' : 'Commande, réception et facture concordent'
    default: {
      const absent = row.pieces ? pieceOrder.filter(k => !row.pieces!.includes(k)) : []
      return absent.length ? 'Il manque : ' + absent.map(k => pieces[k].toLowerCase()).join(', ') : 'Le contrôle reste à lancer'
    }
  }
}
