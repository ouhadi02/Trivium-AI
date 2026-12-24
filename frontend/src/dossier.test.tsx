import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { HttpApi } from './api/http'
import { Pieces } from './Pieces'
import { groupOf, labelOf, reason } from './states'
import { HealthView } from './System'

beforeEach(() => { URL.createObjectURL = vi.fn(() => 'blob:page'); URL.revokeObjectURL = vi.fn() })
afterEach(cleanup)

it('dit quelles pièces manquent, pas seulement par la couleur', () => {
  render(<Pieces types={['invoice', 'purchase_order']}/>)
  expect(screen.getByRole('img').getAttribute('aria-label')).toBe('Il manque : bon de réception, contrat')
  cleanup()
  render(<Pieces types={['invoice', 'purchase_order', 'goods_received_note', 'contract']}/>)
  expect(screen.getByRole('img', { name: 'Les quatre pièces sont là' })).toBeTruthy()
})

it('dit la situation et sa raison en mots simples', () => {
  const row = { types: [1, 0, 1], pieces: undefined }
  expect(labelOf('Écart non justifié détecté')).toBe('Écart à contester')
  expect(reason({ ...row, status: 'Écart non justifié détecté' })).toBe('Prix trop élevé, livraison en retard')
  expect(reason({ ...row, status: 'Écart contractuellement justifié' })).toContain('permis par le contrat')
  expect(reason({ types: [0, 0, 0], status: 'À traiter', pieces: ['invoice', 'purchase_order', 'goods_received_note'] })).toBe('Il manque : contrat')
  expect(groupOf('Conforme — à approuver')).toBe('approuver')
  expect(groupOf('Erreur de traitement')).toBe('verifier')
})

it('affiche la base et la place libre, si le serveur les donne', async () => {
  const show = (health: object) => render(<MemoryRouter><HealthView api={{ health: async () => ({ services: [], ...health }) } as unknown as HttpApi}/></MemoryRouter>)
  show({ base: { disponible: true, delai_ms: 0 }, stockage: { disponible: true, libre_go: 31.5 } })
  expect(await screen.findByText('31,5 Go')).toBeTruthy()
  expect(screen.getByText('moins de 1 ms')).toBeTruthy()
  cleanup()
  show({})
  expect(await screen.findByRole('heading', { name: 'État du système' })).toBeTruthy()
  expect(screen.queryByText('Base et fichiers')).toBeNull()
})
