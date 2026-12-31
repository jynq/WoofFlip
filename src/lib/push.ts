export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

/** iPhones and iPads allow notifications only for apps opened from the Home Screen. */
export const needsHomeScreen = () =>
  !pushSupported() &&
  (/iPhone|iPad/.test(navigator.userAgent) ||
    (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1))

export async function currentPush() {
  if (!pushSupported()) return null
  const worker = await navigator.serviceWorker.getRegistration()
  return (await worker?.pushManager.getSubscription()) ?? null
}

/** Asks for permission. Resolves to null when the person says no. */
export async function subscribePush(key: string) {
  if ((await Notification.requestPermission()) !== 'granted') return null
  await navigator.serviceWorker.register('./sw.js')
  const { pushManager } = await navigator.serviceWorker.ready
  // One made for an earlier server key would never get anything.
  await (await pushManager.getSubscription())?.unsubscribe()
  return pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
}
