# WoofFlip

**English** | [Polski](README.pl.md)

Swipe animal photos, vote for the best ones and turn them into memes. A React and TypeScript web app with a Supabase backend, in Polish and English.

**Live:** https://woofflip.jyn.com.pl/

## Features

- A daily deck of 20 cards: right is "Woof!", left is "Meh". The demo needs no account
- Meme editor with three styles, movable and resizable text, and stickers
- Memes from your own photo without an account; the photo never leaves the device
- Sharing with a link, and the address of the app on every saved picture
- Optional phone notifications about remixes, once a day at most (not running yet)
- Memes stay attached to the original photo, and its author hears about new ones
- Deleting a photo lets the owner decide whether its memes go too
- Reports, blocking and a moderation queue
- Light and dark theme

## Demo and full version

Without an account the app is a demo: sample photos, and everything you add stays in your browser. The full version, with real photos and votes, is for invited people. It needs the two Supabase settings from `.env.example`. A build without them is only the demo.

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

## Running the full version

The backend is a self-hosted Supabase that can serve several apps. The server must already have:

- the `woofflip` schema, exposed in the API
- the function `private.is_member(app)`, which tells who was invited to which app. `00000000000000_local_base.sql` shows its shape and is for local databases only

Then:

1. Run the remaining files from `supabase/migrations`, in order.
2. Add the repository variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` on GitHub and run the workflow again.
3. Send invitations as `https://woofflip.jyn.com.pl/#invite=CODE`, where the code is the `hashed_token` of an invite link. For a forgotten password use `#recovery=CODE`. The app sends no e-mails.
4. Make yourself a moderator: `insert into woofflip_private.admins select id from woofflip_private.profiles where nick = 'your-nick';` Every new photo waits for a moderator.

Phone notifications are built into the app but stay hidden, because the server does not send them yet.

## Structure

| Path                            | Contents                                                  |
| ------------------------------- | --------------------------------------------------------- |
| `src/backend`                   | One interface with two versions: `supabase.ts` and `demo` |
| `src/screens`, `src/components` | The interface                                             |
| `src/i18n`                      | Interface texts, terms and privacy policy per language    |
| `supabase/migrations`           | Tables and the functions that hold every rule             |

Pushes to `main` are published to GitHub Pages.

The sample photos are licensed under [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/). Their authors are listed in the app and in `src/backend/demo/samples.ts`.

© 2026 Łukasz Filip Jyn. All rights reserved.
