# Zielone Okno

Demo aplikacji do planowania ładowania samochodu elektrycznego. Frontend React z TypeScriptem, API Express na Node.js i Supabase Postgres są rozdzielone w monorepo npm workspaces.

## Funkcje i decyzje

- Kalendarz pokazuje cztery stanowiska i prognozę co 30 minut. Oś używa lokalnego czasu kierowcy, a dzień prognozy jest liczony w strefie Londynu.
- Porównanie wyszukuje inne wolne okno o tej samej długości w wybranym dniu. Baza zapobiega nakładaniu się rezerwacji, również kiedy dwa zapisy dotrą równocześnie.
- Własne rezerwacje można filtrować, grupować oraz eksportować do pliku `.ics`. Analityka pokazuje wykorzystanie polecanego okna i pozwala pobrać historię wybranego okresu w CSV.
- Analityka używa udziału czystej energii zapisanego przy rezerwacji. Średnia jest ważona czasem, a status polecanego okna odnosi się do wyniku „Najczystsze okno” w chwili zapisu.

## Endpointy

- `GET /api/health` sprawdza stan usługi.
- `GET /api/energy-mix` zwraca miks dla dziś, jutra i pojutrza według czasu londyńskiego.
- `GET /api/charging-window?hours=3` wybiera ciągłe okno od 1 do 6 pełnych godzin o najwyższym średnim udziale czystej energii w prognozie na jutro i pojutrze. Przy braku pełnego okna zwraca `422`.
- `GET /api/chargers` zwraca listę ładowarek. Po podaniu obu parametrów `from` i `to` w formacie ISO 8601 z sekundami i przesunięciem UTC zwraca także pole `available`.
- `POST /api/auth/register` i `POST /api/auth/login` przyjmują `{ username, password }` i zwracają token ważny 7 dni.
- `GET /api/charging-plan` przyjmuje długość i granice zakresu. Opcjonalne `excludeStart` pozwala pominąć wybrany start przy szukaniu alternatywy.
- `GET /api/reservations` zwraca własne rezerwacje z zapisaną prognozą, `POST /api/reservations` przyjmuje `{ chargerId, startsAt, hours }` i opcjonalne `comparisonStartsAt`, a `DELETE /api/reservations/:id` anuluje własną rezerwację. Te endpointy wymagają nagłówka `Authorization: Bearer <token>`.
- `GET /api/analytics?period=30` zwraca podsumowanie i historię zakończonych rezerwacji aktualnego użytkownika. Przyjmuje okres 3, 7, 14, 30 dni lub `all`.
- `GET /api/chargers/:id/availability?from&to` zwraca zajęte terminy. Po podaniu tokenu własne terminy mają `isOwn: true`.

Wersja demo nie obsługuje resetu hasła, wysyłania e-maili ani limitu prób logowania.

Frontend przechowuje token sesji w localStorage, żeby zachować logowanie po odświeżeniu. To kompromis wersji demo. Kod JavaScript uruchomiony w tej samej domenie w wyniku XSS może odczytać token.

## Baza danych

Utwórz projekt w Supabase. W SQL Editor uruchom na nowej bazie kolejno `apps/api/db/001_init.sql` i `apps/api/db/check_constraints.sql`. Pierwszy skrypt zakłada tabele i dodaje stanowiska A–D. Drugi sprawdza ograniczenia i wycofuje dane testowe.

W ustawieniach połączenia Supabase wybierz **Transaction pooler** (port 6543). Backend weryfikuje SSL certyfikatem CA. Usuń z adresu parametr `sslmode`, jeśli Supabase go dodał.

Przed wdrożeniem nowego API uruchom kolejno `apps/api/db/002_reservation_clean_share.sql` i `apps/api/db/003_reservation_recommendation.sql`. Skrypty można uruchomić ponownie. Starsze wpisy zachowują zapisaną prognozę, jeśli była dostępna. Zgodność z rekomendacją i prognoza pierwotnego terminu są zapisywane dla nowych rezerwacji.

## Uruchomienie lokalne

Potrzebujesz Node.js 24 i npm. W katalogu głównym uruchom:

```sh
npm install
```

Skopiuj `apps/api/.env.example` do `apps/api/.env` i uzupełnij `DATABASE_URL` oraz `JWT_SECRET`. W osobnych terminalach uruchom `npm run dev:api` i `npm run dev:web`. Otwórz http://localhost:5173. Listę ładowarek zwraca `GET http://localhost:3000/api/chargers`.

| Aplikacja | Zmienna | Wartość lokalna |
|---|---|---|
| `apps/api` | `DATABASE_URL` | Wymagana, adres Supabase transaction pooler |
| `apps/api` | `JWT_SECRET` | Własna losowa wartość do podpisywania tokenów |
| `apps/api` | `CORS_ORIGIN` | `http://localhost:5173` |
| `apps/web` | `VITE_API_URL` | `http://localhost:3000` |

`npm run typecheck` sprawdza obie aplikacje. `npm run build` buduje frontend. `npm test` uruchamia testy Vitest.

Testy skupiają się na ciągłości prognozy, zmianie czasu, konfliktach rezerwacji i zachowaniu wyboru w interfejsie. W tych miejscach błąd może wskazać niewykonalny termin lub utrudnić jego poprawienie. Analityka sprawdza też sposób liczenia średniej i rozróżnienie brakujących danych.

## Vercel

Utwórz dwa projekty z tego samego repozytorium. Ustaw katalog główny `apps/api` dla Expressa i `apps/web` dla Vite. W projekcie API ustaw `DATABASE_URL`, `JWT_SECRET` i `CORS_ORIGIN` (origin frontendu). W projekcie web ustaw `VITE_API_URL` na adres API.

Podgląd gałęzi `feat/analityka-rekomendacji` wysyła żądania `/api/*` na własną domenę. Reguła w `apps/web/vercel.json` przekazuje je do podglądu API tej samej gałęzi. Otwórz adres gałęzi po zalogowaniu do Vercela z dostępem do obu projektów. Podgląd API potrzebuje własnej konfiguracji połączenia z bazą z wykonanymi migracjami.
