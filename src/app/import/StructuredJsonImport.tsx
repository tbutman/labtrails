import { useState } from 'react'
import { ReviewPanel } from '../../core/review/ReviewPanel'
import type { ConfirmedRow } from '../../core/review/model'
import { alreadySavedRows } from '../../labs/extraction/duplicates'
import { structuredProposals, parseStructuredJson, type StructuredGroup } from '../../labs/extraction/structuredJson'
import { recordsFromConfirmed, type ConfirmedResultRow, type ProposedResultRow } from '../../labs/extraction/proposals'
import type { Specimen } from '../../labs/extraction/schema'
import type { Alias, Report, Result } from '../../labs/types'
import { EXTRACTION_COLUMNS } from '../extractionColumns'
import { useProfileData } from '../profileContext'
import { useSession, useStore } from '../sessionContext'
import '../../core/import/import.css'

export function StructuredJsonImport({ aliases, onFinish }: { aliases: Alias[]; onFinish: () => void }) {
  const store = useStore()
  const { profile } = useProfileData()
  const { core, saveCore, changed } = useSession()
  const [groups, setGroups] = useState<StructuredGroup[]>([])
  const [index, setIndex] = useState(0)
  const [specimen, setSpecimen] = useState<Specimen | ''>('')
  const [rows, setRows] = useState<ProposedResultRow[] | null>(null)
  const [duplicates, setDuplicates] = useState(0)
  const [lab, setLab] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)
  const group = groups[index]

  async function load(file: File) {
    setBusy(true)
    setError('')
    try {
      if (file.size > 10 * 1024 * 1024) throw new Error('JSON file is larger than 10 MB.')
      setGroups(parseStructuredJson(JSON.parse(await file.text())))
      setIndex(0)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not read the file.')
    } finally { setBusy(false) }
  }

  async function prepare() {
    if (!group || !specimen) return
    setBusy(true)
    setError('')
    try {
      const proposed = structuredProposals(group, specimen, aliases)
      const reports = (await store.list<Report>('reports')).filter(r => r.profileId === profile.id)
      const ids = new Set(reports.map(r => r.id))
      const results = (await store.list<Result>('results')).filter(r => ids.has(r.reportId))
      const existing = alreadySavedRows(proposed, reports, results)
      setDuplicates(existing.length)
      setRows(proposed.filter(r => !existing.includes(r)))
    } catch { setError('Could not prepare the review.') }
    finally { setBusy(false) }
  }

  function next() {
    setRows(null)
    setSpecimen('')
    setLab(null)
    setDuplicates(0)
    setError('')
    setIndex(i => i + 1)
  }

  async function save(confirmed: ConfirmedRow[]) {
    if (saveFailed) return
    setError('')
    try {
      const { reports, results } = recordsFromConfirmed(confirmed.map(r => ({ ...r, value: String(r.value ?? '') })) as unknown as ConfirmedResultRow[], {
        profileId: profile.id, lab: (lab ?? group.extraction.lab ?? '').trim() || null, profile,
        now: new Date().toISOString(), newId: () => crypto.randomUUID(),
      })
      for (const r of reports) await store.put('reports', r)
      for (const r of results) await store.put('results', r)
      await saveCore({ ...core, changesSinceBackup: core.changesSinceBackup + 1 })
      changed()
      next()
    } catch {
      // A store may fail after some writes. Do not retry blindly and create duplicates.
      setSaveFailed(true)
      changed()
      setError('Saving failed. Some records may already be saved. Return to Reports and check before importing again.')
    }
  }

  return <section className="stack">
    <h2>Import structured JSON locally</h2>
    <p>Choose a version 1 structured JSON file. No AI or API key is used. Compare every result with the original report before saving.</p>
    {error && <p role="alert" className="error">{error}</p>}
    {saveFailed ? <button className="button" onClick={onFinish}>Return to reports</button> : !groups.length ? <label className="field">Structured JSON file<input type="file" accept=".json,application/json" disabled={busy} onChange={e => { const f = e.target.files?.[0]; if (f) void load(f) }} /></label> : !group ? <><p role="status">All groups reviewed.</p><button className="button primary" onClick={onFinish}>Return to reports</button></> : <>
      <h3>Report {index + 1} of {groups.length}</h3>
      <p>{group.source}</p>
      <p>Report date: {group.reportDate || 'Unknown'} · Receipt date: {group.receiptDate || 'Unknown'}</p>
      {!group.extraction.sampleDate && <p className="callout">No collection date was exported. Enter the actual sample date for every row before saving.</p>}
      {!!group.notes.length && <details><summary>Additional source information (not saved)</summary>{group.notes.map((note, i) => <p key={i}>{note}</p>)}</details>}
      <label className="field">Lab (optional)<input value={lab ?? group.extraction.lab ?? ''} onChange={e => setLab(e.target.value)} /></label>
      {rows === null ? <>
        <label className="field">Sample type<select value={specimen} onChange={e => setSpecimen(e.target.value as Specimen | '')}><option value="">Choose from the original report</option><option value="blood">Blood / serum / plasma</option><option value="urine">Urine</option><option value="other">Other or mixed (adjust each row)</option></select></label>
        <button className="button primary" disabled={!specimen || busy} onClick={() => void prepare()}>Review results</button>
      </> : <>
        {!!duplicates && <p className="callout">{duplicates} matching results already saved; excluded from this review.</p>}
        {rows.length ? <ReviewPanel key={index} columns={EXTRACTION_COLUMNS} proposed={rows.map(r => ({ ...r, page: undefined }))} onConfirm={save} onCancel={next} /> : <button className="button" onClick={next}>Next report</button>}
      </>}
    </>}
  </section>
}
