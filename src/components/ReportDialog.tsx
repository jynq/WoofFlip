import { useState } from 'react'
import { useBackend } from '../backend'
import { REPORT_REASONS, type Card, type ReportReason } from '../backend/types'
import { useAction } from '../hooks/queries'
import { useI18n } from '../i18n'
import { Dialog } from './Dialog'
import { Check } from './fields'

export function ReportDialog({ card, onClose, onDone }: { card: Card; onClose: () => void; onDone?: () => void }) {
  const { t } = useI18n()
  const { demo } = useBackend()
  const [reason, setReason] = useState<ReportReason | null>(null)
  const [note, setNote] = useState('')
  const [block, setBlock] = useState(false)
  const send = useAction(
    async (backend) => {
      if (!reason) return
      // Blocking goes first: reported content may already be hidden from the next request.
      if (block) await backend.blockAuthor(card)
      await backend.report(card, reason, note.trim())
    },
    {
      done: demo ? t.report.doneDemo : t.report.done,
      after: () => {
        onClose()
        onDone?.()
      },
    },
  )

  return (
    <Dialog title={t.report.title} onClose={onClose}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          send.mutate()
        }}
      >
        <fieldset className="panel">
          <legend className="vh">{t.report.title}</legend>
          {REPORT_REASONS.map((r) => (
            <label key={r} className="check">
              <input type="radio" name="reason" required checked={r === reason} onChange={() => setReason(r)} />
              <span>{t.report.reasons[r]}</span>
            </label>
          ))}
        </fieldset>
        <div className="field">
          <label htmlFor="note">{t.report.note}</label>
          <textarea id="note" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
        {card.author && (
          <Check checked={block} onChange={setBlock}>
            {t.report.block}
          </Check>
        )}
        <button type="submit" className="cta" disabled={send.isPending}>
          {t.report.submit}
        </button>
      </form>
    </Dialog>
  )
}
