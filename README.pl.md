# WoofFlip

[English](README.md) | **Polski**

Przesuwaj zdjęcia zwierząt, głosuj na najlepsze i rób z nich memy. Aplikacja webowa w React i TypeScript z zapleczem w Supabase, po polsku i angielsku.

**Strona:** https://woofflip.jyn.com.pl/

## Funkcje

- Talia dnia z 20 kartami: w prawo „Woof!”, w lewo „Nuda”. Demo działa bez konta
- Edytor memów z trzema stylami, przesuwaniem i zmianą wielkości tekstu oraz naklejkami
- Memy z własnego zdjęcia bez konta; zdjęcie nie opuszcza urządzenia
- Udostępnianie z linkiem i adres aplikacji na każdym zapisanym obrazku
- Opcjonalne powiadomienia na telefon o przeróbkach, najwyżej raz dziennie
- Memy są przypięte do oryginału, a jego autor dowiaduje się o nowych
- Przy usuwaniu zdjęcia właściciel decyduje, czy znikną też memy
- Zgłoszenia, blokowanie i kolejka moderacji
- Motyw jasny i ciemny

## Demo i pełna wersja

Bez konta aplikacja działa jako demo: ma przykładowe zdjęcia, a wszystko, co dodasz, zostaje w przeglądarce. Pełna wersja, z prawdziwymi zdjęciami i głosami, jest dla zaproszonych. Wymaga dwóch ustawień Supabase z pliku `.env.example`. Bez nich powstaje samo demo.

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
npm ci --prefix sender
npm run test:db         # czyści zdjęcia w lokalnej bazie
```

## Uruchomienie pełnej wersji

Zapleczem jest Supabase na własnym serwerze, który może obsługiwać kilka aplikacji. Na serwerze muszą już być:

- schemat `woofflip`, udostępniony w API
- funkcja `private.is_member(app)`, która wie, kto ma zaproszenie do której aplikacji. Jej wzór jest w `00000000000000_local_base.sql`, pliku tylko dla lokalnych baz

Potem:

1. Uruchom po kolei pozostałe pliki z `supabase/migrations`.
2. Dodaj na GitHubie zmienne repozytorium `VITE_SUPABASE_URL` i `VITE_SUPABASE_PUBLISHABLE_KEY`, a potem uruchom workflow ponownie.
3. Wysyłaj zaproszenia w postaci `https://woofflip.jyn.com.pl/#invite=KOD`, gdzie kod to `hashed_token` z linku z zaproszeniem. Przy zapomnianym haśle użyj `#recovery=KOD`. Aplikacja nie wysyła e-maili.
4. Nadaj sobie rolę moderatora: `insert into woofflip_private.admins select id from woofflip_private.profiles where nick = 'twoj-nick';` Każde nowe zdjęcie czeka na moderatora.

### Zdjęcia startowe

Nowa baza dostaje zdjęcia i memy z demo, żeby pierwsze osoby miały na co głosować. Przy zdjęciach widać autora i licencję, a memy są podpisane „WoofFlip”. Ponowne uruchomienie niczego nie dubluje.

```bash
SUPABASE_URL=... SUPABASE_SECRET_KEY=... node supabase/starter/add.ts > starter.sql   # wysyła pliki
psql ... -v ON_ERROR_STOP=1 -f starter.sql
```

Uruchamiaj to przy serwerze, bo tajny klucz nie może go opuścić. Każde zdjęcie moderator może usunąć w aplikacji.

### Powiadomienia na telefon

Program z katalogu `sender` pyta serwer o nowości i wysyła powiadomienia. Korzysta z publicznego API z własnym tokenem, który pozwala wywoływać tylko przygotowane dla niego funkcje, i nawiązuje tylko połączenia wychodzące. Trzymaj jego kontener z dala od sieci bazy. Dopóki nie uruchomi się pierwszy raz, aplikacja ukrywa przełącznik.

1. Zbuduj obraz: `docker build -t woofflip-sender sender`
2. Raz przygotuj ustawienia z tabeli poniżej. Oba polecenia wypisują sekrety, więc kieruj wynik prosto do chronionego pliku:
   - `docker run --rm woofflip-sender node keys.ts` tworzy dwa klucze VAPID. Późniejsza zmiana kluczy wyłącza powiadomienia na wszystkich urządzeniach.
   - `docker run --rm -e JWT_SECRET woofflip-sender node token.ts` tworzy token ważny 5 lat. Sekret JWT serwera jest potrzebny tylko w tej chwili.
3. Uruchom obraz z tymi ustawieniami:

| Ustawienie                                 | Wartość                       |
| ------------------------------------------ | ----------------------------- |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | Takie same jak w aplikacji    |
| `SENDER_TOKEN`                             | Token                         |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`    | Klucze                        |
| `VAPID_SUBJECT`                            | `https://woofflip.jyn.com.pl` |

Dostęp odbierzesz poleceniem `revoke woofflip_sender from authenticator;`.

Na iPhonie i iPadzie powiadomienia działają dopiero po dodaniu aplikacji do ekranu początkowego.

## Struktura

| Ścieżka                         | Zawartość                                                           |
| ------------------------------- | ------------------------------------------------------------------- |
| `src/backend`                   | Jeden interfejs w dwóch wersjach: `supabase.ts` i `demo`            |
| `src/screens`, `src/components` | Interfejs aplikacji                                                 |
| `src/i18n`                      | Teksty interfejsu, regulamin i polityka prywatności w każdym języku |
| `supabase/migrations`           | Tabele i funkcje, w których są wszystkie zasady                     |
| `sender`                        | Program, który wysyła powiadomienia na telefon                      |

Zmiany w `main` są publikowane na GitHub Pages.

Przykładowe zdjęcia pochodzą z Flickr i mają wolne licencje, głównie [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/). Autorzy i licencje są wymienieni w aplikacji i w `src/backend/demo/samples.ts`.

© 2026 Łukasz Filip Jyn. Wszelkie prawa zastrzeżone.
