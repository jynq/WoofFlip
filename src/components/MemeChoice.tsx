import { useBackend } from '../backend'
import { useI18n } from '../i18n'

export function MemeChoice({ keep, onChange }: { keep: boolean; onChange: (keep: boolean) => void }) {
  const { t } = useI18n()
  const { demo } = useBackend()
  return (
    <fieldset className="panel choice">
      <legend>{t.remove.question}</legend>
      <label className="check">
        <input type="radio" name="keep" checked={!keep} onChange={() => onChange(false)} />
        <span>
          <strong>{t.remove.all}</strong>
          {t.remove.allText}
        </span>
      </label>
      <label className="check">
        <input type="radio" name="keep" checked={keep} onChange={() => onChange(true)} />
        <span>
          <strong>{t.remove.keep}</strong>
          {t.remove.keepText} {!demo && t.remove.keepReview}
        </span>
      </label>
    </fieldset>
  )
}
