import { useRef, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { hasServer, useBackend } from '../backend'
import type { Backend } from '../backend/types'
import { Check, Field } from '../components/fields'
import { Screen } from '../components/Shell'
import { useAction } from '../hooks/queries'
import { go, href, signInHref } from '../hooks/useRoute'
import { useI18n } from '../i18n'
import type { LinkCode } from '../lib/linkCode'

/** The next screen may be for members only, so it has to know about the new account from the start. */
function useRefreshViewer() {
  const queries = useQueryClient()
  return async (backend: Backend) => queries.setQueryData(['viewer'], await backend.viewer())
}

/** Picks a nickname: the whole account in the demo, and the last step after an invitation. */
export function Account({ next }: { next: string }) {
  const { t } = useI18n()
  const { demo } = useBackend()
  const refreshViewer = useRefreshViewer()
  const [nick, setNick] = useState('')
  const [adult, setAdult] = useState(false)
  const join = useAction(
    async (backend) => {
      await backend.chooseNick(nick.trim(), adult)
      await refreshViewer(backend)
    },
    { after: () => go(next, { replace: true }) },
  )

  return (
    <Screen title={demo ? t.account.joinTitle : t.account.chooseNickTitle} back={demo ? '/' : undefined}>
      <p>{demo ? t.account.demoText : t.account.chooseNickText}</p>
      {demo && next === '/add' && (
        <a className="ghost" href={href('/meme')}>
          {t.quick.noAccount}
        </a>
      )}
      <Form onSubmit={() => join.mutate()} submit={t.account.join} busy={join.isPending}>
        <Field
          id="nick"
          label={t.account.nick}
          hint={t.account.nickHint}
          value={nick}
          onChange={setNick}
          minLength={3}
          maxLength={20}
          autoComplete="nickname"
          autoCapitalize="none"
          spellCheck={false}
          required
        />
        <div className="panel">
          <Check checked={adult} onChange={setAdult} required>
            {t.account.adult}
          </Check>
        </div>
        <p className="small">{t.account.adultWhy}</p>
        <p className="small">
          {t.account.accept} <a href={href('/terms')}>{t.legal.terms}</a>,{' '}
          <a href={href('/privacy')}>{t.legal.privacy}</a>
        </p>
      </Form>
      {demo && hasServer() && (
        <a className="link" href={signInHref()}>
          {t.account.haveAccount}
        </a>
      )}
      {!demo && <SignOut />}
    </Screen>
  )
}

export function SignIn({ next }: { next: string }) {
  const { t } = useI18n()
  const refreshViewer = useRefreshViewer()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const signIn = useAction(
    async (backend) => {
      await backend.signIn(email.trim(), password)
      await refreshViewer(backend)
    },
    { after: () => go(next, { replace: true }) },
  )
  return (
    <Screen title={t.account.signInTitle} back="/">
      <p>{t.account.signInText}</p>
      <Form onSubmit={() => signIn.mutate()} submit={t.account.signIn} busy={signIn.isPending}>
        <Field
          id="email"
          type="email"
          label={t.account.email}
          value={email}
          onChange={setEmail}
          autoComplete="username"
          required
        />
        <PasswordField value={password} onChange={setPassword} />
      </Form>
      <p className="small">{t.account.forgot}</p>
    </Screen>
  )
}

/** Opens from a one-time link. The code is used only on submit, so a link preview cannot use it up. */
export function LinkPassword({ link, onDone }: { link: LinkCode; onDone: () => void }) {
  const { t } = useI18n()
  const refreshViewer = useRefreshViewer()
  const [password, setPassword] = useState('')
  const opened = useRef(false)
  const invited = link.type === 'invite'
  const save = useAction(
    async (backend) => {
      // When only the password was refused, the code is already used and the session is there.
      if (!opened.current) await backend.openLink(link)
      opened.current = true
      await backend.setPassword(password)
      await refreshViewer(backend)
    },
    { done: invited ? undefined : t.account.passwordSaved, after: onDone },
  )
  return (
    <Screen title={invited ? t.account.inviteTitle : t.account.newPasswordTitle}>
      {invited && <p>{t.account.inviteText}</p>}
      <Form onSubmit={() => save.mutate()} submit={t.account.savePassword} busy={save.isPending}>
        <PasswordField value={password} onChange={setPassword} isNew />
      </Form>
    </Screen>
  )
}

/** For someone who can sign in to another app on the server, but was not invited here. */
export function NoAccess() {
  const { t } = useI18n()
  return (
    <Screen title={t.account.noAccessTitle}>
      <p>{t.errors.no_access}</p>
      <SignOut />
    </Screen>
  )
}

function SignOut() {
  const { t } = useI18n()
  const signOut = useAction((backend) => backend.signOut())
  return (
    <button type="button" className="link" disabled={signOut.isPending} onClick={() => signOut.mutate()}>
      {t.account.signOut}
    </button>
  )
}

type FormProps = { onSubmit: () => void; submit: string; busy: boolean; children: ReactNode }

function Form({ onSubmit, submit, busy, children }: FormProps) {
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit()
      }}
    >
      {children}
      <button type="submit" className="cta" disabled={busy}>
        {submit}
      </button>
    </form>
  )
}

function PasswordField({
  value,
  onChange,
  isNew = false,
}: {
  value: string
  onChange: (value: string) => void
  isNew?: boolean
}) {
  const { t } = useI18n()
  const [shown, setShown] = useState(false)
  return (
    <>
      <Field
        id={isNew ? 'new-password' : 'password'}
        type={shown ? 'text' : 'password'}
        label={t.account.password}
        hint={isNew ? t.account.passwordHint : undefined}
        value={value}
        onChange={onChange}
        autoComplete={isNew ? 'new-password' : 'current-password'}
        minLength={isNew ? 10 : undefined}
        required
      />
      <Check checked={shown} onChange={setShown}>
        {t.account.showPassword}
      </Check>
    </>
  )
}
