# Zielone Okno

Zielone Okno to demo aplikacji do planowania ładowania samochodu elektrycznego. Pokazuje miks energetyczny Wielkiej Brytanii dla trzech dni, wskazuje najczystszy termin ładowania i pozwala rezerwować cztery stanowiska A–D na stacji London, King's Cross.

[Działająca aplikacja](https://zielone-okno-web.vercel.app/) · [Repozytorium](https://github.com/Neczus2/zielone-okno)

## Uruchomienie lokalne

Potrzebujesz Node.js 24, npm i projektu Supabase. Uruchom `npm ci` w katalogu głównym repozytorium.

W SQL Editor projektu Supabase wykonaj po kolei [`001_init.sql`](apps/api/db/001_init.sql), [`002_reservation_clean_share.sql`](apps/api/db/002_reservation_clean_share.sql) i [`003_reservation_recommendation.sql`](apps/api/db/003_reservation_recommendation.sql). Pierwszy skrypt tworzy tabele i dodaje stanowiska A–D. Pozostałe dodają pola do analityki. Ograniczenia bazy można sprawdzić skryptem [`check_constraints.sql`](apps/api/db/check_constraints.sql), który wycofuje dane testowe.

Skopiuj `apps/api/.env.example` do `apps/api/.env` i `apps/web/.env.example` do `apps/web/.env`.

| Aplikacja | Zmienna | Ustawienie lokalne |
| --- | --- | --- |
| API | `DATABASE_URL` | Adres Supabase Transaction pooler na porcie `6543`, bez parametru `sslmode`. |
| API | `JWT_SECRET` | Losowy sekret do podpisywania tokenów. |
| API | `CORS_ORIGIN` | `http://localhost:5173` |
| Web | `VITE_API_URL` | `http://localhost:3000` |

Z katalogu głównego uruchom `npm run dev:api` i `npm run dev:web` w osobnych terminalach. Otwórz [localhost:5173](http://localhost:5173).

Poniższe żądania sprawdzają start API, połączenie z bazą i pobieranie prognozy.

```sh
curl http://localhost:3000/api/health
curl http://localhost:3000/api/chargers
curl http://localhost:3000/api/energy-mix
```

Na stronie możesz od razu obejrzeć kalendarz i miks. Żeby zarezerwować stanowisko, utwórz konto i wybierz wolny termin. Rezerwacje można przejrzeć i anulować w zakładce **Moje rezerwacje**.

## Najważniejsze decyzje

- **Podział na dwie aplikacje.** `apps/web` to React, TypeScript i Vite, a `apps/api` to Node.js 24, Express, TypeScript, Zod i `pg`. npm workspaces pozwala używać jednego lockfile. Wybrałem Vercel, żeby wdrażać obie aplikacje osobno z jednego repozytorium, oraz Supabase, żeby hostować Postgresa z ograniczeniami pilnującymi rezerwacji. Backend łączy się z bazą przez pooler i TLS z weryfikacją certyfikatu CA.
- **Czas i prognoza.** Miks grupuję według dni w `Europe/London`, a godziny w kalendarzu pokazuję w strefie użytkownika. Miks uśrednia dostępne półgodziny i pokazuje braki. Najczystsze okno na jutro i pojutrze wymaga ciągłej prognozy dla 1–6 godzin i może przejść przez północ. Czysta energia to biomasa, energia jądrowa, wodna, wiatrowa i słoneczna. [Carbon Intensity API](https://carbon-intensity.github.io/api-definitions/?shell#get-generation-from-to)
- **Konflikty rezerwacji.** Postgres blokuje nakładające się terminy na tym samym stanowisku także przy równoczesnych zapisach. Terminy, które tylko się stykają, są dozwolone. API zgłasza konflikt jako `409`. Ręczna rezerwacja działa również wtedy, gdy brakuje prognozy.
- **Konta.** Hasła haszuję przy użyciu bcrypt, a sesja korzysta z JWT ważnego 7 dni. Token jest w `localStorage`, żeby sesja działała po odświeżeniu. Przy XSS skrypt uruchomiony w tej samej domenie może go odczytać. W wersji demo pominąłem reset hasła, e-maile i limit prób logowania.

## Dodatki

- Kalendarz na komputer i telefon, z półgodzinnym paskiem prognozy oraz możliwością porównania wybranego terminu z innym wolnym oknem.
- Interfejs PL/EN i zapamiętywany motyw jasny lub ciemny.
- Filtrowanie i grupowanie rezerwacji oraz eksport aktualnych terminów do iCalendar (`.ics`).
- Analityka zakończonych rezerwacji i eksport CSV. Udział czystej energii pochodzi z prognozy zapisanej przy rezerwacji, a średnia jest ważona czasem ładowania. Historia pokazuje też zgodność z rekomendacją z chwili zapisu.

## Testy i build

```sh
npm run typecheck
npm run build
npm test
```

Testy Vitest uruchamiają się bez połączenia z Supabase i Carbon Intensity API. Skupiłem się na ciągłości okna, zmianie czasu, konfliktach terminów i dostępie do własnych rezerwacji. Te błędy mogą prowadzić do wskazania niewykonalnego terminu albo ujawnienia cudzych danych. Testy frontendu sprawdzają też, czy po logowaniu i błędzie zapisu użytkownik zachowuje wybrany termin.

## API

| Operacja | Endpointy |
| --- | --- |
| Stan aplikacji | `GET /api/health` |
| Miks i prognoza | `GET /api/energy-mix`, `GET /api/forecast` |
| Rekomendacje | `GET /api/charging-window?hours=3`, `GET /api/charging-plan?hours&from&to` |
| Stanowiska i dostępność | `GET /api/chargers`, `GET /api/chargers/availability`, `GET /api/chargers/:id/availability` |
| Konto | `POST /api/auth/register`, `POST /api/auth/login` |
| Rezerwacje | `GET /api/reservations`, `POST /api/reservations`, `DELETE /api/reservations/:id` |
| Analityka | `GET /api/analytics?period=30` |

Rezerwacje i analityka wymagają `Authorization: Bearer <token>`. Przy odczycie dostępności token jest opcjonalny i pozwala oznaczyć własne terminy. Zakres zapytania o dostępność to maksymalnie 48 godzin. Daty podawaj w ISO 8601 ze strefą, np. `2026-12-07T10:00:00Z`. JSON przekraczający limit 100 KiB zwraca `413`.
