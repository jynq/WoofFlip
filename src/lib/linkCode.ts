/** A one-time link made by the operator: an invitation, or a new password for someone who forgot theirs. */
export type LinkCode = { type: 'invite' | 'recovery'; code: string }

/** Takes the code out of the address, so it stays out of the history and out of anything that gets shared. */
export function takeLinkCode(): LinkCode | null {
  const [, type, code] = /^#(invite|recovery)=([\w-]+)$/.exec(location.hash) ?? []
  if (!code) return null
  history.replaceState(null, '', '#/')
  return { type: type as LinkCode['type'], code }
}
