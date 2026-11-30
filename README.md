# Zielone Okno

Demo aplikacji do planowania ładowania samochodu elektrycznego. Etap 1 sprawdza połączenie frontendu z API.

## Uruchomienie lokalne

Potrzebujesz Node.js 24 i npm. W katalogu głównym uruchom:

```sh
npm install
```

W osobnych terminalach uruchom `npm run dev:api` i `npm run dev:web`. Otwórz http://localhost:5173.

Zmienne lokalne mają domyślne wartości. Aby je zmienić, skopiuj `.env.example` do `.env` w odpowiedniej aplikacji.

| Aplikacja | Zmienna | Domyślnie |
|---|---|---|
| `apps/api` | `CORS_ORIGIN` | `http://localhost:5173` |
| `apps/web` | `VITE_API_URL` | `http://localhost:3000` |

`npm run typecheck` sprawdza obie aplikacje. `npm run build` buduje frontend.

## Vercel

Utwórz dwa projekty z tego samego repozytorium. Ustaw katalog główny `apps/api` dla Expressa i `apps/web` dla Vite. W projekcie API ustaw `CORS_ORIGIN` na origin frontendu, a w projekcie web ustaw `VITE_API_URL` na adres API.
