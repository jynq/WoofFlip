import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { App } from './App'
import { wantsServer } from './backend'
import { createDemoBackend } from './backend/demo/demo'
import { AppError, type Backend } from './backend/types'
import { Providers } from './Providers'
import type { Lang } from './i18n'
import { takeLinkCode } from './lib/linkCode'
import { drawMeme } from './lib/memePicture'

vi.mock('./lib/picture', () => ({ preparePicture: async (file: Blob) => file }))
vi.mock('./lib/memePicture', () => ({ drawMeme: vi.fn(async () => new Blob(['meme'])) }))

function start(hash = '', lang: Lang = 'en') {
  location.hash = hash
  document.documentElement.lang = lang
  const backend = createDemoBackend(() => document.documentElement.lang as Lang)
  render(
    <Providers backend={backend} initialLang={lang}>
      <App />
    </Providers>,
  )
  return { user: userEvent.setup(), backend }
}

async function join(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByLabelText('Nickname'), 'tester')
  await user.click(screen.getByLabelText('I am 16 or older.'))
  await user.click(screen.getByRole('button', { name: 'Create account' }))
}

describe('App', () => {
  it('votes with the buttons and takes a vote back', async () => {
    const { user } = start()
    await screen.findByText('0 of 20 today')
    const first = screen.getByRole('link', { name: /see the photo/ }).textContent
    await user.click(screen.getByRole('button', { name: 'Woof!' }))
    await screen.findByText('1 of 20 today')
    await user.click(screen.getByRole('button', { name: 'Undo vote' }))
    await screen.findByText('0 of 20 today')
    expect(screen.getByRole('link', { name: /see the photo/ })).toHaveTextContent(first!)
  })

  it('switches language, also for the sample texts', async () => {
    const { user } = start('/photo/grump')
    await screen.findByText(/Someone sat in his chair/)
    await user.click(screen.getByRole('button', { name: 'Przełącz na polski' }))
    await screen.findByText(/Ktoś usiadł na jego fotelu/)
    expect(document.documentElement.lang).toBe('pl')
    expect(localStorage.getItem('woofflip-lang')).toBe('pl')
  })

  it('remembers the theme', async () => {
    document.documentElement.dataset.theme = 'light'
    const { user } = start()
    await user.click(await screen.findByRole('button', { name: 'Turn on dark theme' }))
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(localStorage.getItem('woofflip-theme')).toBe('dark')
    expect(screen.getByRole('button', { name: 'Turn on light theme' })).toBeVisible()
  })

  it('keeps a meme while its author creates an account', async () => {
    const { user } = start('/photo/grump/meme')
    await user.type(await screen.findByLabelText('Top text'), 'My meme')
    await user.click(screen.getByRole('button', { name: 'Publish meme' }))
    await join(user)
    expect(await screen.findByLabelText('Top text')).toHaveValue('My meme')
    await user.click(screen.getByRole('button', { name: 'Publish meme' }))
    expect(await screen.findByText('3 memes')).toBeVisible()
    expect(screen.getByText('My meme')).toBeInTheDocument()
  })

  it('adds a photo with consents and deletes it', async () => {
    const { user } = start('/add')
    await join(user)
    const publish = await screen.findByRole('button', { name: 'Add photo' })
    await user.click(publish)
    expect(screen.getByRole('status')).toHaveTextContent('tick the first two consents')

    await user.upload(screen.getByLabelText('Choose a photo'), new File(['x'], 'dog.jpg', { type: 'image/jpeg' }))
    await user.type(screen.getByLabelText('Name'), 'Burek')
    expect(screen.queryByLabelText(/pet-wet/)).toBeNull()
    await user.type(screen.getByLabelText(/Breed/), 'beagle')
    await user.click(screen.getByLabelText(/pet-wet/))
    await user.click(screen.getByLabelText(/This is my photo/))
    await user.click(screen.getByLabelText(/I agree that others/))
    await user.click(publish)

    await user.click(await screen.findByRole('link', { name: 'Delete photo' }))
    expect(await screen.findByText(/Nobody has made a meme from it.*pet-wet too/)).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Delete photo' }))
    expect(await screen.findByText('You have no photos here yet.')).toBeVisible()
  })

  it('reports a photo and can block its author', async () => {
    const { user, backend } = start('/photo/trio')
    await user.click(await screen.findByRole('button', { name: 'Report' }))
    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByLabelText('An animal is being harmed'))
    await user.click(within(dialog).getByLabelText(/this person’s content/))
    await user.click(within(dialog).getByRole('button', { name: 'Send report' }))
    await waitFor(async () => expect((await backend.mine()).blocked).toEqual(['psia.mama']))
    await waitFor(() => expect(location.hash).toBe('#/'))
  })

  it('shows a way back from an unknown address', async () => {
    start('/photo/nothing')
    expect(await screen.findByRole('link', { name: 'Back to voting' })).toHaveAttribute('href', '#/')
  })

  it('adds, moves and removes a sticker, and publishes a meme without any text', async () => {
    const { user, backend } = start('/photo/grump/meme')
    await user.click(await screen.findByRole('button', { name: 'Crown' }))
    fireEvent.change(screen.getByRole('slider', { name: 'Size' }), { target: { value: '1.5' } })
    fireEvent.change(screen.getByRole('slider', { name: 'Turn' }), { target: { value: '-20' } })
    await user.click(screen.getByRole('button', { name: 'Right' }))
    screen.getAllByRole('button', { name: 'Crown' })[0].focus()
    await user.keyboard('{ArrowDown}')
    await user.click(screen.getByRole('button', { name: 'Bow' }))
    await user.click(screen.getByRole('button', { name: 'Remove sticker' }))
    await user.click(screen.getByRole('button', { name: 'Publish meme' }))
    await join(user)
    await user.click(await screen.findByRole('button', { name: 'Publish meme' }))
    await screen.findByText('Meme published')
    const [meme] = (await backend.mine()).memes
    expect(meme.meme?.layout?.stickers).toMatchObject([{ name: 'crown', size: 1.5, turn: -20 }])
    expect(await screen.findByRole('img', { name: 'Crown' })).toBeInTheDocument()
  })

  it('makes a meme from an own photo without an account', async () => {
    const { user, backend } = start('/join?next=%2Fadd')
    await user.click(await screen.findByRole('link', { name: 'Make a meme without an account' }))
    await user.upload(screen.getByLabelText('Choose a photo'), new File(['x'], 'dog.jpg', { type: 'image/jpeg' }))
    const download = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    await user.click(screen.getByRole('button', { name: 'Download meme' }))
    expect(screen.getByRole('status')).toHaveTextContent('Write something or add a sticker.')
    await user.type(screen.getByLabelText('Top text'), 'Mine')
    await user.click(screen.getByRole('button', { name: 'Download meme' }))
    await waitFor(() => expect(download).toHaveBeenCalledOnce())
    download.mockRestore()
    await user.click(screen.getByRole('button', { name: 'Copy link' }))
    expect(await navigator.clipboard.readText()).toBe('https://woofflip.jyn.com.pl/')
    expect((await backend.viewer()).nick).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Add this photo to WoofFlip' }))
    await join(user)
    expect(await screen.findByRole('img', { name: 'Photo preview' })).toBeInTheDocument()
  })

  it('names who took a photo, with the right licence, also on the saved picture', async () => {
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const { user } = start('/photo/grump')
    expect(await screen.findByRole('link', { name: 'Nick Ellis' })).toHaveAttribute(
      'href',
      'https://www.flickr.com/photos/nickellis74/3800538245',
    )
    expect(screen.getByRole('link', { name: 'CC BY 2.0' })).toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: 'Download meme' })[0])
    await waitFor(() =>
      expect(drawMeme).toHaveBeenLastCalledWith(expect.anything(), expect.anything(), {
        watermark: 'woofflip.jyn.com.pl · Photo: Nick Ellis, CC BY 2.0',
      }),
    )
    cleanup()
    start('/photo/porch')
    expect(await screen.findByRole('link', { name: 'CC0 1.0' })).toBeInTheDocument()
  })

  it('shares the picture together with a link to the photo', async () => {
    const share = vi.fn<(data: ShareData) => Promise<void>>().mockResolvedValue()
    Object.assign(navigator, { share, canShare: () => true })
    try {
      const { user } = start('/photo/grump')
      await user.click((await screen.findAllByRole('button', { name: 'Share' }))[0])
      await waitFor(() => expect(share).toHaveBeenCalledOnce())
      const [{ files, text }] = share.mock.calls[0]
      expect(files?.[0].type).toBe('image/jpeg')
      expect(text).toContain('https://woofflip.jyn.com.pl/#/photo/grump')
    } finally {
      Object.assign(navigator, { share: undefined, canShare: undefined })
    }
  })

  it('shows the way in to invited people only when there is a server', async () => {
    const { user } = start('/me')
    await screen.findByText('Create an account to add photos and publish memes.')
    expect(screen.queryByRole('link', { name: /invitation/ })).toBeNull()
    cleanup()
    vi.stubEnv('VITE_SUPABASE_URL', 'https://server.test')
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'key')
    try {
      expect(wantsServer()).toBe(false)
      start('/photo/someone-elses')
      await user.click(await screen.findByRole('link', { name: 'Sign in' }))
      expect(location.hash).toBe('#/sign-in?next=%2Fphoto%2Fsomeone-elses')
      expect(wantsServer()).toBe(true)
    } finally {
      vi.unstubAllEnvs()
    }
  })
})

describe('full version', () => {
  const nobody = { signedIn: false, access: false, nick: null as string | null, admin: false, unread: 0 }

  function startFull(viewer: typeof nobody, hash = '') {
    const state = { viewer }
    const backend = {
      ...createDemoBackend(() => 'en'),
      demo: false,
      viewer: vi.fn(async () => state.viewer),
      openLink: vi.fn(async () => {
        state.viewer = { ...nobody, signedIn: true, access: true }
      }),
      setPassword: vi.fn(async () => {}),
      chooseNick: vi.fn(async (nick: string) => {
        state.viewer = { ...state.viewer, nick }
      }),
      deleteData: vi.fn(async () => {}),
      signOut: vi.fn(async () => {}),
    } satisfies Backend
    location.hash = hash
    document.documentElement.lang = 'en'
    const linkCode = takeLinkCode()
    render(
      <Providers backend={backend} initialLang="en">
        <App linkCode={linkCode} />
      </Providers>,
    )
    return { user: userEvent.setup(), backend }
  }

  it('takes an invited person from the link to the deck', async () => {
    const { user, backend } = startFull(nobody, 'invite=abc_DEF-123')
    expect(location.hash).toBe('#/')
    expect(backend.openLink).not.toHaveBeenCalled()
    backend.setPassword.mockRejectedValueOnce(new AppError('weak_password'))
    await user.type(await screen.findByLabelText('Password'), 'long enough password')
    await user.click(screen.getByRole('button', { name: 'Save password' }))
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('too weak'))
    await user.click(screen.getByRole('button', { name: 'Save password' }))
    await join(user)
    expect(await screen.findByText('0 of 20 today')).toBeVisible()
    expect(backend.openLink).toHaveBeenCalledExactlyOnceWith({ type: 'invite', code: 'abc_DEF-123' })
    expect(backend.setPassword).toHaveBeenCalledTimes(2)
  })

  it('turns away an account without an invitation', async () => {
    const { user, backend } = startFull({ ...nobody, signedIn: true })
    expect(await screen.findByText('This account has no invitation to WoofFlip.')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(backend.signOut).toHaveBeenCalledOnce()
  })

  it('confirms that the data is gone', async () => {
    const { user, backend } = startFull({ ...nobody, signedIn: true, access: true, nick: 'tester' }, '/me')
    await user.click(await screen.findByRole('button', { name: 'Delete my data' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete my data' }))
    expect(await screen.findByText(/Your email and password stay/)).toBeVisible()
    expect(backend.deleteData).toHaveBeenCalledOnce()
    expect(backend.signOut).toHaveBeenCalledOnce()
  })
})
