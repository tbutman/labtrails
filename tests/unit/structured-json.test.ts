import { describe, expect, it } from 'vitest'
import { structuredProposals, parseStructuredJson } from '../../src/labs/extraction/structuredJson'
import { recordsFromConfirmed } from '../../src/labs/extraction/proposals'

const row = { nameAsPrinted: 'Hemoglobin', valuePrinted: '5.123', unitPrinted: 'g/dL', rangePrinted: '4.100 - 6.200', flagPrinted: '-' }
const report = { source: 'fictional.pdf', reportDate: '2025-01-03', sampleDate: '2025-01-02', receiptDate: '2025-01-02', lab: 'Example Laboratory', results: [row] }
const file = (...reports: unknown[]) => ({ schemaVersion: 1, reports })

describe('structured JSON', () => {
  it('preserves decimals, comparators and qualitative results', () => {
    const groups = parseStructuredJson(file({ ...report, results: [row, { ...row, valuePrinted: '< 0.123' }, { ...row, valuePrinted: 'Negative' }] }, report))
    expect(groups.map(g => g.extraction.rows.length)).toEqual([3, 1])
    expect(groups[0].extraction.lab).toBe('Example Laboratory')
    const saved = recordsFromConfirmed(structuredProposals(groups[0], 'blood').map(r => r.values), { profileId: 'p', now: '2025-01-03', newId: () => 'id' })
    expect(saved.results[0].value).toBe(5.123)
    expect(saved.results[0].range?.low).toBe(4.1)
    expect(saved.results[1].value).toBe(0.123)
    expect(saved.results[1].comparator).toBe('<')
    expect(saved.results[2].textValue).toBe('Negative')
  })
  it('does not substitute a receipt or report date for a sample date', () => {
    const [group] = parseStructuredJson(file({ ...report, sampleDate: null }))
    expect(structuredProposals(group, 'other')[0].values.date).toBe('')
  })
  it('rejects invalid input without silently dropping rows', () => {
    expect(() => parseStructuredJson([row])).toThrow()
    expect(() => parseStructuredJson({ ...file(report), schemaVersion: 2 })).toThrow()
    expect(() => parseStructuredJson(file({ ...report, sampleDate: '2025-02-30' }))).toThrow()
    expect(() => parseStructuredJson(file({ ...report, results: Array.from({ length: 301 }, () => row) }))).toThrow()
    expect(() => parseStructuredJson(file({ ...report, results: [{ ...row, valuePrinted: '5,123' }] }))).toThrow()
  })
})
