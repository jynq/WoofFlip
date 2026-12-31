# WoofFlip

**English** | [Polski](README.pl.md)

Swipe animal photos, vote for the best ones and turn them into memes. A React and TypeScript web app with a Supabase backend, in Polish and English.

**Live:** https://woofflip.jyn.com.pl/

## Features

- A daily deck of 20 cards: right is "Woof!", left is "Meh". Voting needs no account
- Meme editor with three styles, movable and resizable text, and stickers
- Memes from your own photo without an account; the photo never leaves the device
- Sharing with a link, and the address of the app on every saved picture
- Optional phone notifications about remixes, once a day at most (full version only)
- Memes stay attached to the original photo, and its author hears about new ones
- Deleting a photo lets the owner decide whether its memes go too
- Reports, blocking, a moderation queue and an optional automatic filter
- Light and dark theme

## Demo and full version

Without Supabase settings the app runs as a demo: sample photos, and everything you add stays in your browser. With the settings it uses real accounts, votes and uploads.

## Installation

Requires Node.js 22.12 or newer.

```bash
git clone https://github.com/jynq/WoofFlip.git
cd WoofFlip
npm install
npm run dev
```

## Checks and build

```bash
npm run lint
npm test
npm run build
```

## Local backend

Requires Docker and `psql`.

```bash
npm run db -- start     # prints the API URL and the publishable key
cp .env.example .env    # paste both there
npm run test:db         # clears the photos in the local database
```

## Going live with Supabase

1. Create a project, then run `npm run db -- link`, `npm run db -- db push` and `npm run db -- functions deploy`.
2. In Authentication turn on anonymous sign-ins, set the site URL to the address of the app and add it to the redirect URLs. Configure custom SMTP, because password reset e-mails need it.
3. Add the repository variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` on GitHub and run the workflow again.
4. Create your account in the app, then make it a moderator in the SQL editor: `insert into private.admins select id from public.profiles where nick = 'your-nick';`
5. Optional filter: `npm run db -- secrets set OPENAI_API_KEY=...`. Without it every new photo waits for a moderator.
6. Optional phone notifications: run `npx web-push generate-vapid-keys`, then `npm run db -- secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=https://woofflip.jyn.com.pl`. Without the keys the app says that notifications are unavailable.

## Structure

| Path                            | Contents                                                  |
| ------------------------------- | --------------------------------------------------------- |
| `src/backend`                   | One interface with two versions: `supabase.ts` and `demo` |
| `src/screens`, `src/components` | The interface                                             |
| `src/i18n`                      | Interface texts, terms and privacy policy per language    |
| `supabase/migrations`           | Tables and the functions that hold every rule             |
| `supabase/functions`            | Account deletion, the upload filter and notifications     |

Pushes to `main` are published to GitHub Pages.

The sample photos are licensed under [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/). Their authors are listed in the app and in `src/backend/demo/samples.ts`.

© 2026 Łukasz Filip Jyn. All rights reserved.
