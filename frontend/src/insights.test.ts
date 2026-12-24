import { expect, it } from 'vitest'
import { csv } from './Insights'
import type { Summary } from './api/http'

const row = { id: 'a', supplier: 'Atlas; "SA"', contrat: 'CTR-FR-001', status: 'Écart justifié', types: [0, 0, 0], amount: 296850, devise: 'EUR', pieces: ['invoice'], date: '2026-12-23T10:00:00Z' } as unknown as Summary

it('écrit un tableau que le tableur lit tel quel', () => {
  const [head, line] = csv([row]).split('\r\n')
  expect(head.startsWith('\uFEFF"Fournisseur"')).toBe(true)
  expect(line).toContain('"Atlas; ""SA"""')
  expect(line).toContain('"2968,50"')
  expect(csv([{ ...row, amount: null }]).split('\r\n')[1]).toContain('"";"EUR"')
})

it('neutralise un nom de fournisseur écrit comme une formule', () => {
  expect(csv([{ ...row, supplier: '=1+1' }])).toContain(`"'=1+1"`)
})
