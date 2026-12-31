import { useState, type ChangeEvent } from 'react'
import { KINDS, type NewPhoto } from '../backend/types'
import { Check, Field, Segments } from '../components/fields'
import { Icon } from '../components/Icon'
import { Picture } from '../components/Picture'
import { Screen } from '../components/Shell'
import { useToast } from '../components/toast'
import { EMPTY_PHOTO, useDrafts, type PhotoDraft } from '../hooks/drafts'
import { errorCode, useAction } from '../hooks/queries'
import { go, href } from '../hooks/useRoute'
import { useI18n } from '../i18n'
import { preparePicture } from '../lib/picture'

export function Add() {
  const { t } = useI18n()
  const toast = useToast()
  const { photo: draft, setPhoto: setDraft } = useDrafts()
  const [reading, setReading] = useState(false)
  const change = (part: Partial<PhotoDraft>) => setDraft((old) => ({ ...old, ...part }))
  const ready = draft.picture !== null && draft.owns && draft.licence
  const petWetOffered = draft.kind === 'dog' && draft.breed.trim() !== '' && !draft.hasPeople

  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setReading(true)
    try {
      const picture = await preparePicture(file)
      if (draft.preview) URL.revokeObjectURL(draft.preview)
      // These consents are about one particular photo, so a new one starts without them.
      change({
        picture,
        preview: URL.createObjectURL(picture),
        owns: false,
        licence: false,
        hasPeople: false,
        petWet: false,
      })
    } catch (error) {
      toast(t.errors[errorCode(error)])
    } finally {
      setReading(false)
    }
  }

  const publish = useAction((backend, photo: NewPhoto) => backend.addPhoto(photo), {
    done: (status) => (status === 'live' ? t.add.added : t.add.waiting),
    after: () => {
      if (draft.preview) URL.revokeObjectURL(draft.preview)
      setDraft(EMPTY_PHOTO)
      go('/me', { replace: true })
    },
  })
  const submit = () => {
    if (!ready || !draft.picture) return toast(t.add.need)
    const { preview: _, ...photo } = draft
    publish.mutate({
      ...photo,
      picture: draft.picture,
      name: draft.name.trim() || t.add.unnamed,
      description: draft.description.trim(),
      petWet: petWetOffered && draft.petWet,
    })
  }

  return (
    <Screen title={t.add.title} tab="add">
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <div className={draft.preview ? 'picker full' : 'picker'}>
          {draft.preview && (
            <Picture card={{ image: draft.preview, name: t.add.preview, description: '' }} className="wide" eager />
          )}
          <input id="file" type="file" accept="image/*" className="vh" onChange={pick} disabled={reading} />
          <label htmlFor="file" className={draft.preview ? 'pill' : 'pick'}>
            {!draft.preview && <Icon name="photo" size={44} />}
            {reading ? t.ui.loading : draft.preview ? t.add.pickOther : t.add.pick}
          </label>
        </div>
        <Segments
          label={t.add.kind}
          options={KINDS}
          names={t.kinds}
          value={draft.kind}
          onChange={(kind) => change({ kind })}
        />
        <Field
          id="pet-name"
          label={t.add.name}
          placeholder={t.add.nameHint}
          value={draft.name}
          maxLength={40}
          onChange={(name) => change({ name })}
        />
        {draft.kind === 'dog' && (
          <Field
            id="breed"
            label={t.add.breed}
            placeholder={t.add.breedHint}
            value={draft.breed}
            maxLength={40}
            onChange={(breed) => change({ breed })}
          />
        )}
        <Field
          id="description"
          label={t.add.description}
          placeholder={t.add.descriptionHint}
          value={draft.description}
          maxLength={120}
          onChange={(description) => change({ description })}
        />
        <fieldset className="panel">
          <legend className="vh">{t.add.consents}</legend>
          <Check checked={draft.owns} onChange={(owns) => change({ owns })}>
            {t.add.owns}
          </Check>
          <Check checked={draft.licence} onChange={(licence) => change({ licence })}>
            {t.add.licence}
          </Check>
          <Check
            checked={draft.hasPeople}
            onChange={(hasPeople) => change({ hasPeople, petWet: false })}
            note={t.add.ifApplies}
          >
            {t.add.people}
          </Check>
          {petWetOffered && (
            <Check checked={draft.petWet} onChange={(petWet) => change({ petWet })} note={t.add.optional}>
              {t.add.petWet}
            </Check>
          )}
          <a className="link" href={href('/terms')}>
            {t.legal.terms}
          </a>
        </fieldset>
        {!ready && <p className="small dim center">{t.add.need}</p>}
        <button type="submit" className="cta" aria-disabled={!ready} disabled={publish.isPending}>
          {t.add.publish}
        </button>
      </form>
    </Screen>
  )
}
