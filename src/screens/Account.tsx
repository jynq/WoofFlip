import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useBackend } from '../backend'
import type { Backend } from '../backend/types'
import { Check, Field } from '../components/fields'
import { Screen } from '../components/Shell'
import { useAction, useViewer } from '../hooks/queries'
import { go, href } from '../hooks/useRoute'
import { useI18n } from '../i18n'
import type { ReactNode } from 'react'

type Mode = 'join' | 'signIn' | 'forgot' | 'confirm'

export function Account({ next }: { next: string }) {
  const { t } = useI18n()
  const { demo } = useBackend()
  const viewer = useViewer().data
  const [mode, setMode] = useState<Mode>('join')
  const [nick, setNick] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [adult, setAdult] = useState(false)
  // Someone can have a sign-in but no nickname yet, for example after confirming their e-mail.
  const needsNick = Boolean(viewer?.signedIn && !viewer.nick)
  const done = () => go(next, { replace: true })
  // The next screen may be for members only, so it has to know about the new account from the start.
  const queries = useQueryClient()
  const refreshViewer = async (backend: Backend) => {
    const fresh = await backend.viewer()
    queries.setQueryData(['viewer'], fresh)
    return fresh
  }

  const join = useAction(
    async (backend) => {
      let result: 'done' | 'confirm' = 'done'
      if (needsNick) await backend.chooseNick(nick.trim(), adult)
      else result = await backend.signUp({ nick: nick.trim(), email: email.trim(), password, adult })
      await refreshViewer(backend)
      return result
    },
    { after: (result) => (result === 'confirm' ? setMode('confirm') : done()) },
  )
  const signIn = useAction(
    async (backend) => {
      await backend.signIn(email.trim(), password)
      return refreshViewer(backend)
    },
    { after: ({ nick: known }) => (known ? done() : setMode('join')) },
  )
  const forgot = useAction((backend) => backend.sendPasswordReset(email.trim()), {
    done: t.account.linkSent,
    after: () => setMode('signIn'),
  })

  const emailField = (
    <Field
      id="email"
      type="email"
      label={t.account.email}
      value={email}
      onChange={setEmail}
      autoComplete="username"
      required
    />
  )

  if (mode === 'signIn' && !needsNick) {
    return (
      <Screen title={t.account.signInTitle} back="/">
        <Form onSubmit={() => signIn.mutate()} submit={t.account.signIn} busy={signIn.isPending}>
          {emailField}
          <PasswordField value={password} onChange={setPassword} />
        </Form>
        <button type="button" className="link" onClick={() => setMode('forgot')}>
          {t.account.forgot}
        </button>
        <button type="button" className="link" onClick={() => setMode('join')}>
          {t.account.noAccount}
        </button>
      </Screen>
    )
  }
  if (mode === 'forgot') {
    return (
      <Screen title={t.account.forgotTitle} back="/">
        <p>{t.account.forgotText}</p>
        <Form onSubmit={() => forgot.mutate()} submit={t.account.sendLink} busy={forgot.isPending}>
          {emailField}
        </Form>
        <button type="button" className="link" onClick={() => setMode('signIn')}>
          {t.ui.back}
        </button>
      </Screen>
    )
  }
  if (mode === 'confirm') {
    return (
      <Screen title={t.account.confirmTitle} back="/">
        <p>{t.account.confirmText}</p>
        <button type="button" className="cta" onClick={() => setMode('signIn')}>
          {t.account.signIn}
        </button>
      </Screen>
    )
  }
  return (
    <Screen title={needsNick ? t.account.chooseNickTitle : t.account.joinTitle} back="/">
      <p>{demo ? t.account.demoText : needsNick ? t.account.chooseNickText : t.account.joinText}</p>
      {next === '/add' && (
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
        {!demo && !needsNick && (
          <>
            {emailField}
            <PasswordField value={password} onChange={setPassword} isNew />
          </>
        )}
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
      {!demo && !needsNick && (
        <button type="button" className="link" onClick={() => setMode('signIn')}>
          {t.account.haveAccount}
        </button>
      )}
    </Screen>
  )
}

export function NewPassword() {
  const { t } = useI18n()
  const [password, setPassword] = useState('')
  const save = useAction((backend) => backend.setPassword(password), {
    done: t.account.passwordSaved,
    after: () => go('/me', { replace: true }),
  })
  return (
    <Screen title={t.account.newPasswordTitle} back="/">
      <Form onSubmit={() => save.mutate()} submit={t.account.savePassword} busy={save.isPending}>
        <PasswordField value={password} onChange={setPassword} isNew />
      </Form>
    </Screen>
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
        minLength={isNew ? 8 : undefined}
        required
      />
      <Check checked={shown} onChange={setShown}>
        {t.account.showPassword}
      </Check>
    </>
  )
}
