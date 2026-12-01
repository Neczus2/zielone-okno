# Zielone Okno

Demo aplikacji do planowania ładowania samochodu elektrycznego. API udostępnia stan usługi i listę ładowarek.

## Baza danych

Utwórz projekt w Supabase. W SQL Editor uruchom na nowej bazie kolejno `apps/api/db/001_init.sql` i `apps/api/db/check_constraints.sql`. Pierwszy skrypt zakłada tabele i dodaje stanowiska A–D. Drugi sprawdza ograniczenia i wycofuje dane testowe.

W ustawieniach połączenia Supabase wybierz **Transaction pooler** (port 6543). Backend weryfikuje SSL certyfikatem CA. Usuń z adresu parametr `sslmode`, jeśli Supabase go dodał.

## Uruchomienie lokalne

Potrzebujesz Node.js 24 i npm. W katalogu głównym uruchom:

```sh
npm install
```

Skopiuj `apps/api/.env.example` do `apps/api/.env` i uzupełnij `DATABASE_URL`. W osobnych terminalach uruchom `npm run dev:api` i `npm run dev:web`. Otwórz http://localhost:5173. Listę ładowarek zwraca `GET http://localhost:3000/api/chargers`.

| Aplikacja | Zmienna | Wartość lokalna |
|---|---|---|
| `apps/api` | `DATABASE_URL` | Wymagana, adres Supabase transaction pooler |
| `apps/api` | `CORS_ORIGIN` | `http://localhost:5173` |
| `apps/web` | `VITE_API_URL` | `http://localhost:3000` |

`npm run typecheck` sprawdza obie aplikacje. `npm run build` buduje frontend.

## Vercel

Utwórz dwa projekty z tego samego repozytorium. Ustaw katalog główny `apps/api` dla Expressa i `apps/web` dla Vite. W projekcie API ustaw `DATABASE_URL` i `CORS_ORIGIN` (origin frontendu). W projekcie web ustaw `VITE_API_URL` na adres API.
