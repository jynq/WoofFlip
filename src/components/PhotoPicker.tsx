import { useState, type ChangeEvent, type ReactNode } from 'react'
import { errorCode } from '../hooks/queries'
import { useI18n } from '../i18n'
import { preparePicture } from '../lib/picture'
import { Icon } from './Icon'
import { useToast } from './toast'

type Props = { onPick: (picture: Blob) => void; className?: string; children?: ReactNode }

/** Picks a photo and hands over a smaller copy without location and other hidden data. */
export function PhotoPicker({ onPick, className = 'pick', children }: Props) {
  const { t } = useI18n()
  const toast = useToast()
  const [reading, setReading] = useState(false)

  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setReading(true)
    try {
      onPick(await preparePicture(file))
    } catch (error) {
      toast(t.errors[errorCode(error)])
    } finally {
      setReading(false)
    }
  }
  return (
    <>
      <input id="file" type="file" accept="image/*" className="vh" onChange={pick} disabled={reading} />
      <label htmlFor="file" className={className}>
        {!children && <Icon name="photo" size={44} />}
        {reading ? t.ui.loading : (children ?? t.add.pick)}
      </label>
    </>
  )
}
