# WoofFlip

[English](README.md) | **Polski**

Przesuwaj zdjęcia zwierząt, głosuj na najlepsze i rób z nich memy. Aplikacja webowa w React i TypeScript z zapleczem w Supabase, po polsku i angielsku.

**Strona:** https://woofflip.jyn.com.pl/

## Funkcje

- Talia dnia z 20 kartami: w prawo „Woof!”, w lewo „Nuda”. Głosować można bez konta
- Edytor memów z trzema stylami, przesuwaniem i zmianą wielkości tekstu oraz naklejkami
- Memy z własnego zdjęcia bez konta; zdjęcie nie opuszcza urządzenia
- Udostępnianie z linkiem i adres aplikacji na każdym zapisanym obrazku
- Opcjonalne powiadomienia na telefon o przeróbkach, najwyżej raz dziennie (tylko pełna wersja)
- Memy są przypięte do oryginału, a jego autor dowiaduje się o nowych
- Przy usuwaniu zdjęcia właściciel decyduje, czy znikną też memy
- Zgłoszenia, blokowanie, kolejka moderacji i opcjonalny automatyczny filtr
- Motyw jasny i ciemny

## Demo i pełna wersja

Bez ustawień Supabase aplikacja działa jako demo: ma przykładowe zdjęcia, a wszystko, co dodasz, zostaje w przeglądarce. Z ustawieniami korzysta z prawdziwych kont, głosów i zdjęć.

## Instalacja

Wymaga Node.js 22.12 lub nowszego.

```bash
git clone https://github.com/jynq/WoofFlip.git
cd WoofFlip
npm install
npm run dev
```

## Sprawdzanie i budowanie

```bash
npm run lint
npm test
npm run build
```

## Lokalne zaplecze

Wymaga Dockera i `psql`.

```bash
npm run db -- start     # wypisze adres API i klucz publishable
cp .env.example .env    # wklej tam oba
npm run test:db         # czyści zdjęcia w lokalnej bazie
```

## Uruchomienie z Supabase

1. Utwórz projekt, a potem uruchom `npm run db -- link`, `npm run db -- db push` i `npm run db -- functions deploy`.
2. W Authentication włącz logowanie anonimowe, ustaw adres aplikacji jako site URL i dodaj go do redirect URLs. Skonfiguruj własny SMTP, bo wymagają go e-maile do zmiany hasła.
3. Dodaj na GitHubie zmienne repozytorium `VITE_SUPABASE_URL` i `VITE_SUPABASE_PUBLISHABLE_KEY`, a potem uruchom workflow ponownie.
4. Załóż konto w aplikacji i nadaj mu rolę moderatora w edytorze SQL: `insert into private.admins select id from public.profiles where nick = 'twoj-nick';`
5. Opcjonalny filtr: `npm run db -- secrets set OPENAI_API_KEY=...`. Bez niego każde nowe zdjęcie czeka na moderatora.
6. Opcjonalne powiadomienia na telefon: uruchom `npx web-push generate-vapid-keys`, a potem `npm run db -- secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=https://woofflip.jyn.com.pl`. Bez kluczy aplikacja informuje, że powiadomienia są niedostępne.

## Struktura

| Ścieżka                         | Zawartość                                                           |
| ------------------------------- | ------------------------------------------------------------------- |
| `src/backend`                   | Jeden interfejs w dwóch wersjach: `supabase.ts` i `demo`            |
| `src/screens`, `src/components` | Interfejs aplikacji                                                 |
| `src/i18n`                      | Teksty interfejsu, regulamin i polityka prywatności w każdym języku |
| `supabase/migrations`           | Tabele i funkcje, w których są wszystkie zasady                     |
| `supabase/functions`            | Usuwanie konta, filtr dodawanych zdjęć i powiadomienia              |

Zmiany w `main` są publikowane na GitHub Pages.

Przykładowe zdjęcia mają licencję [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/). Ich autorzy są wymienieni w aplikacji i w `src/backend/demo/samples.ts`.

© 2026 Łukasz Filip Jyn. Wszelkie prawa zastrzeżone.
