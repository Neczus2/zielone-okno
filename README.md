# Zielone Okno

Demo aplikacji do planowania ładowania samochodu elektrycznego.

## Endpointy

- `GET /api/health` sprawdza stan usługi.
- `GET /api/energy-mix` zwraca miks dla dziś, jutra i pojutrza według czasu londyńskiego.
- `GET /api/charging-window?hours=3` wybiera ciągłe okno od 1 do 6 pełnych godzin o najwyższym średnim udziale czystej energii w prognozie na jutro i pojutrze. Przy braku pełnego okna zwraca `422`.
- `GET /api/chargers` zwraca listę ładowarek. Po podaniu obu parametrów `from` i `to` w formacie ISO 8601 z sekundami i przesunięciem UTC zwraca także pole `available`.
- `POST /api/auth/register` i `POST /api/auth/login` przyjmują `{ username, password }` i zwracają token ważny 7 dni.
- `GET /api/reservations` zwraca własne rezerwacje, `POST /api/reservations` przyjmuje `{ chargerId, startsAt, hours }`, a `DELETE /api/reservations/:id` anuluje własną rezerwację. Te endpointy wymagają nagłówka `Authorization: Bearer <token>`.
- `GET /api/chargers/:id/availability?from&to` zwraca zajęte terminy. Po podaniu tokenu własne terminy mają `isOwn: true`.

Wersja demo nie obsługuje resetu hasła, wysyłania e-maili ani limitu prób logowania.

Frontend przechowuje token sesji w localStorage, żeby zachować logowanie po odświeżeniu. To kompromis wersji demo. Kod JavaScript uruchomiony w tej samej domenie w wyniku XSS może odczytać token.

## Baza danych

Utwórz projekt w Supabase. W SQL Editor uruchom na nowej bazie kolejno `apps/api/db/001_init.sql` i `apps/api/db/check_constraints.sql`. Pierwszy skrypt zakłada tabele i dodaje stanowiska A–D. Drugi sprawdza ograniczenia i wycofuje dane testowe.

W ustawieniach połączenia Supabase wybierz **Transaction pooler** (port 6543). Backend weryfikuje SSL certyfikatem CA. Usuń z adresu parametr `sslmode`, jeśli Supabase go dodał.

Przed wdrożeniem analityki uruchom w SQL Editor `apps/api/db/002_reservation_clean_share.sql`. Skrypt można uruchomić ponownie. Istniejące rezerwacje zachowają pusty udział czystej energii.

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

## Vercel

Utwórz dwa projekty z tego samego repozytorium. Ustaw katalog główny `apps/api` dla Expressa i `apps/web` dla Vite. W projekcie API ustaw `DATABASE_URL`, `JWT_SECRET` i `CORS_ORIGIN` (origin frontendu). W projekcie web ustaw `VITE_API_URL` na adres API.
