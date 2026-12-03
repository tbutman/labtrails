// Versioned, local interchange format. No network or AI.
import { validateExtraction, type Extraction, type Specimen } from './schema'
import { toProposedRows, type ProposedResultRow } from './proposals'
import { readPrintedDate } from './dates'
import type { UserAlias } from '../match/match'

export type StructuredGroup = { source: string; reportDate: string; receiptDate: string; extraction: Extraction; notes: string[] }
function object(v: unknown): Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('Expected a JSON object.')
  return v as Record<string, unknown>
}
function text(v: unknown, key: string, required = false, max = 200): string {
  if (!required && (v === undefined || v === null)) return ''
  if (typeof v !== 'string' || v.length > max || (required && !v.trim())) throw new Error(`Invalid ${key}.`)
  return v.trim()
}
function date(v: unknown, key: string): string {
  const s = text(v, key)
  if (s && (!/^\d{4}-\d{2}-\d{2}$/.test(s) || readPrintedDate(s).candidates.length !== 1)) throw new Error(`Invalid ${key}. Use YYYY-MM-DD.`)
  return s
}
// Numeric cells use decimal points and no grouping. Reject ambiguous separators rather than guess.
function numericText(v: unknown, key: string, required = false): string {
  const s = text(v, key, required)
  if (/\d,\d/.test(s) || /\d\s+\d/.test(s) || /\d+\.\d+\.\d+/.test(s)) throw new Error(`Invalid ${key}: use decimal points without digit grouping.`)
  return s.replace(/^\+(?=\d)/, '')
}
export function parseStructuredJson(raw: unknown): StructuredGroup[] {
  const root = object(raw)
  if (root.schemaVersion !== 1 || !Array.isArray(root.reports) || !root.reports.length || root.reports.length > 10000) throw new Error('Expected schemaVersion 1 and a non-empty reports array.')
  let total = 0
  return root.reports.map((item, i) => {
    const r = object(item)
    if (!Array.isArray(r.results) || !r.results.length || r.results.length > 300) throw new Error(`Report ${i + 1}: expected 1–300 results.`)
    total += r.results.length
    if (total > 10000) throw new Error('Maximum 10,000 results per file.')
    const sample = date(r.sampleDate, 'sampleDate')
    const notes: string[] = []
    const extraction: Extraction = {
      sampleDate: sample ? { printed: sample, guessedFormat: 'YMD' } : null,
      lab: text(r.lab, 'lab') || null, fastingPrinted: null,
      rows: r.results.map(item => {
        const row = object(item)
        const name = text(row.nameAsPrinted, 'nameAsPrinted', true)
        const note = text(row.note, 'note', false, 10000)
        if (note) notes.push(`${name}: ${note}`)
        return { nameAsPrinted: name, valuePrinted: numericText(row.valuePrinted, 'valuePrinted', true), unitPrinted: text(row.unitPrinted, 'unitPrinted') || null, rangePrinted: numericText(row.rangePrinted, 'rangePrinted') || null, flagPrinted: text(row.flagPrinted, 'flagPrinted') || null, suggestedMarkerId: 'unknown', confidence: 'low', page: 1, samplePrinted: null, specimen: 'other' }
      }),
    }
    const checked = validateExtraction(extraction)
    if (!checked || checked.dropped || checked.errors.length) throw new Error(`Invalid extraction in report ${i + 1}.`)
    return { source: text(r.source, 'source', false, 1000) || `Report ${i + 1}`, reportDate: date(r.reportDate, 'reportDate'), receiptDate: date(r.receiptDate, 'receiptDate'), extraction: checked.extraction, notes }
  })
}
export function structuredProposals(group: StructuredGroup, specimen: Specimen, aliases: UserAlias[] = []): ProposedResultRow[] {
  return toProposedRows({ ...group.extraction, rows: group.extraction.rows.map(r => ({ ...r, specimen })) }, aliases)
}
