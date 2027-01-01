import { useQuery } from '@tanstack/react-query'
import { useBackend } from '../backend'
import { useAction } from '../hooks/queries'
import { useI18n } from '../i18n'
import { currentPush, needsHomeScreen, pushSupported, subscribePush } from '../lib/push'
import { Check } from './fields'
import { useToast } from './toast'

/** Off until someone turns it on, and each device decides for itself. */
export function PushSetting() {
  const { t, lang } = useI18n()
  const toast = useToast()
  const backend = useBackend()
  const key = useQuery({ queryKey: ['push', 'key'], queryFn: () => backend.pushKey(), staleTime: Infinity })
  const on = useQuery({ queryKey: ['push', 'on'], queryFn: async () => Boolean(await currentPush()) })
  const change = useAction(
    async (_, wanted: boolean) => {
      if (wanted) {
        const subscription = await subscribePush(key.data!)
        if (!subscription) return 'blocked'
        try {
          await backend.savePush(subscription.toJSON(), lang)
        } catch (error) {
          await subscription.unsubscribe()
          throw error
        }
        return 'on'
      }
      const subscription = await currentPush()
      if (subscription) {
        await backend.removePush(subscription.endpoint)
        await subscription.unsubscribe()
      }
      return 'off'
    },
    { after: (result) => toast(t.push[result]) },
  )

  // Without a key there is nobody to send them.
  if (!key.data || on.isPending) return null
  if (!pushSupported()) return <p className="small dim">{needsHomeScreen() ? t.push.homeScreen : t.push.unsupported}</p>
  return (
    <fieldset disabled={change.isPending}>
      <Check
        checked={on.data ?? false}
        onChange={(wanted) => change.mutate(wanted)}
        note={change.isPending ? t.push.busy : t.push.note}
      >
        {t.push.label}
      </Check>
    </fieldset>
  )
}
