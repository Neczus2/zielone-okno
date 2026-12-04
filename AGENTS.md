# Zielone Okno

Aplikacja dla kierowcy samochodu elektrycznego: miks energetyczny Wielkiej Brytanii, najczystsze okno ładowania i rezerwacje ładowarek. Zadanie rekrutacyjne, wersja demo.

## Zasady pracy

- Prosty, czytelny kod, który przejmie inny programista. Autor musi umieć wyjaśnić każdą linię.
- Realizuj tylko zakres bieżącego etapu. Nie twórz kodu, plików ani zależności na zapas.
- Bez abstrakcji, które mają jedno użycie. Bez Turborepo, Dockera, bibliotek do stanu i innych narzędzi spoza tego pliku, chyba że prompt o nie prosi.
- Obsługuj błędy, które realnie wystąpią (sieć, walidacja, baza, zewnętrzne API). Nie rozbudowuj rzadkich przypadków.
- TypeScript w trybie `strict`, bez `any`.
- Nazwy w kodzie po angielsku. Teksty interfejsu mają wersję polską i angielską w `apps/web/src/i18n`.
- Sekretów nie ma w repozytorium. Pliki `.env` są ignorowane, w repo tylko `.env.example`.
- Nie wykonuj `git commit` ani `git push` bez prośby.
- Po zmianach uruchom sprawdzenie typów, build i testy (jeśli istnieją). Napisz, co uruchomiłeś i z jakim wynikiem.

## Stos i architektura

- Monorepo na npm workspaces: `apps/web` i `apps/api`, jeden lockfile w katalogu głównym.
- `apps/web`: React, TypeScript, Vite.
- `apps/api`: Node.js 24, Express 5, TypeScript, ESM, Zod, `pg`.
- TypeScript 6.x. Nie używać 7.x (ryzyko błędów buildu na Vercel).
- Baza: Supabase Postgres, dostęp wyłącznie przez backend (connection pooler).
- Testy: Vitest. Daty i strefy czasowe: Luxon.
- Testy frontendu podmieniają fetch na odpowiedzi Response, ustawiają strefę Europe/Warsaw i zamrażają zegar.
- Hosting: Vercel, dwa projekty (katalogi główne `apps/web` i `apps/api`).
- Przepływ frontendu: strony, komponenty, klient API.
- Przepływ backendu: trasy, serwisy, API energii lub baza.
- Zmienne: `DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGIN` (API), `VITE_API_URL` (web).
- Format błędu API: `{ "error": { "code": "...", "message": "..." } }`.

## Baza danych

- Schemat i dane startowe są w `apps/api/db/001_init.sql`. Skrypt `apps/api/db/check_constraints.sql` sprawdza ograniczenia i wycofuje dane testowe.
- Tabele `users`, `chargers` i `reservations` mają włączone RLS bez polityk.
- Migracja `apps/api/db/002_reservation_clean_share.sql` dodaje udział czystej energii z chwili rezerwacji. Dane historyczne i niepełne prognozy pozostają bez wartości.
- Backend łączy się przez Supabase transaction pooler (port 6543) z SSL weryfikowanym przez certyfikat CA. `DATABASE_URL` nie zawiera `sslmode`. Zapytania nie używają nazwanych prepared statements.

## Katalog design/

Tylko inspiracja wizualna. Aplikacja niczego z niego nie importuje, kodu z makiet nie kopiujemy, katalogu nie modyfikujemy. Gdy makieta jest sprzeczna z tym plikiem, obowiązuje ten plik. Docelowy interfejs powstanie w etapach frontendowych.

## Dane energetyczne

- `GET https://api.carbonintensity.org.uk/generation/{from}/{to}`, przedziały półgodzinne, UTC.
- API może zwrócić przedział z poprzedniego dnia i nie zwrócić wszystkich oczekiwanych.
- Dzień przypisujemy po `from` w strefie `Europe/London`. Doba może mieć 46, 48 lub 50 przedziałów.
- Pobieramy z zapasem, braków nie uzupełniamy zerami, zwracamy `availableSlots` i `expectedSlots`.
- Czysta energia: biomass + nuclear + hydro + wind + solar.
- Miks: średnie udziały źródeł i udział czystej energii dla dziś, jutra i pojutrza.
- Najlepsze okno: czas 1-6 pełnych godzin, dane z jutra i pojutrza, 2 x liczba godzin kolejnych w czasie przedziałów, może przejść przez północ. Przy remisie wybieramy wcześniejsze. Wynik: początek, koniec, średni udział czystej energii.

## Rezerwacje i konta

- Jedna stacja (London, King's Cross), stanowiska A, B, C, D, zapisane skryptem w bazie.
- Rezerwacja: 1-6 pełnych godzin, start o :00 lub :30, nie w przeszłości (sprawdza backend).
- Nakładanie na tym samym stanowisku blokuje baza (exclusion constraint). Błąd `23P01` zamieniamy na `409`. Terminy stykające się są dozwolone.
- Konto: nazwa użytkownika (unikalna bez względu na wielkość liter) i hasło. Hash `bcrypt`, po logowaniu token `JWT`.
- `userId` zawsze z tokenu. Próba anulowania cudzej rezerwacji daje `404`.
- Bez resetu hasła, e-maili i limitu prób logowania (ograniczenia wersji demo, do opisania w README).
- Przechowywanie tokenu w localStorage to świadomy kompromis wersji demo ze względu na dostęp do tokenu przy XSS, opisany w README.

## API

| Endpoint | Token | Kody |
|---|---|---|
| `GET /api/health` | nie | 200 |
| `POST /api/auth/register` | nie | 201, 400, 409 |
| `POST /api/auth/login` | nie | 200, 400, 401 |
| `GET /api/energy-mix` | nie | 200, 502 |
| `GET /api/charging-window?hours=3` | nie | 200, 400, 422, 502 |
| `GET /api/charging-plan?hours&from&to` | nie | 200, 400, 502 |
| `GET /api/forecast` | nie | 200, 502 |
| `GET /api/analytics?period=3\|7\|14\|30\|all` | tak | 200, 400, 401 |
| `GET /api/chargers/availability?from&to` | opcjonalny | 200, 400, 401 |
| `GET /api/chargers?from&to` (pole `available`, gdy podano zakres) | nie | 200, 400 |
| `GET /api/chargers/:id/availability?from&to` (z tokenem oznacza własne) | opcjonalny | 200, 400, 401, 404 |
| `GET /api/reservations` | tak | 200, 401 |
| `POST /api/reservations` | tak | 201, 400, 401, 404, 409 |
| `DELETE /api/reservations/:id` | tak | 204, 400, 401, 404 |

- `energy-mix` zwraca `{ days: [{ date, availableSlots, expectedSlots, cleanPercentage, sources: [{ fuel, percentage }] }] }`.
- `charging-window` zwraca `{ hours, start, end, cleanPercentage, availableSlots, expectedSlots }`. Liczniki obejmują jutro i pojutrze.
- `charging-plan` szuka wolnego okna w zakresie do 24 godzin i zwraca `{ plan, reason, forecastUntil }`. Pełną 25-godzinną dobę frontend sprawdza w dwóch nakładających się zakresach.
- `forecast` zwraca `{ slots: [{ start, end, cleanPercentage }] }` dla trzech dni londyńskich.
- `analytics` zwraca `{ count, hours, cleanPercentage, cleanCount, measuredCount, charges: [{ startsAt, hours, cleanPercentage }] }` dla własnych zakończonych rezerwacji. Okresy 3, 7, 14 i 30 dni liczymy wstecz od chwili zapytania. Domyślnie jest to 30 dni, a `all` obejmuje całą historię.
- Średnia jest ważona czasem. `measuredCount` liczy ładowania z zapisaną prognozą, a `cleanCount` te z nich, które miały co najmniej 60% czystej energii. W historii ładowania bez prognozy mają `cleanPercentage: null`.
- `chargers/availability` zwraca listę stanowisk, każde z tablicą `reservations`, w jednym zapytaniu.
- Poprawna prognoza jest przechowywana w pamięci instancji API przez 10 minut. Równoległe żądania współdzielą pobranie.
- `chargers` zwraca `{ chargers: [{ id, name, location }] }`. Pole `available` jest dodawane przy podaniu obu granic zakresu.
- Rejestracja i logowanie zwracają `{ token, user: { id, username } }`.
- Lista własnych rezerwacji zwraca `{ reservations: [{ id, chargerId, chargerName, startsAt, endsAt }] }`. Utworzenie zwraca `{ reservation: { id, chargerId, startsAt, endsAt } }`, a usunięcie zwraca `204` bez treści.
- Dostępność stanowiska zwraca `{ reservations: [{ startsAt, endsAt, isOwn }] }`.

## Interfejs

- Styl jasny i spokojny: grafitowy tekst, głęboka zieleń, limonkowy akcent.
- Zakładki: Kalendarz (główna), Miks energetyczny, Moje rezerwacje, Analityka i logowanie.
- Kalendarz pokazuje jeden dzień na czterech stanowiskach, również na telefonie. Pasek nad siatką pokazuje siedem dat z zaznaczeniem wybranego dnia i dnia najczystszego okna.
- Pasek prognozy jest osobny od bloków rezerwacji i pokazuje udział czystej energii w półgodzinnych przedziałach. Obok legendy widać ładowanie, błąd z ponowieniem lub brak danych w wybranym dniu. Błąd prognozy nie blokuje ręcznej rezerwacji.
- Pola: wolne, "Zajęte", "Twoja rezerwacja". Najlepsze okno to zielona ramka.
- Kalendarz obejmuje całą lokalną dobę na osi rzeczywistych półgodzin, przewija się do okna i dzieli przedziały przez północ. Powtórzone godziny pokazuje z przesunięciem UTC. Strzałki zmieniają datę o jeden dzień, a „Dziś” przywraca dzisiejszą datę i pierwsze siedem dni.
- Poza dziś, jutrem i pojutrzem: "brak prognozy", rezerwacja nadal możliwa.
- Dni miksu liczymy wg Londynu, godziny w kalendarzu pokazujemy w czasie użytkownika (z podpisem).
- Karty najczystszego okna i „Zaplanuj termin” mają osobne wybory długości. Szybka rezerwacja wybiera pierwsze potwierdzone wolne stanowisko. Planer pozwala wskazać stanowisko wolne przez cały wynikowy przedział. Przy zajętości wszystkich stanowisk najczystsze okno widać przy osi czasu wraz z komunikatem.
- Kliknięcie półgodziny lub „Nowa rezerwacja” otwiera wspólny panel dostępny z klawiatury, na telefonie przy dolnej krawędzi. Wybiera się stanowisko, start, a potem długość. Opcje bez wolnej godziny albo kolidujące długości są wyłączone z powodem. Domyślna długość to najdłuższa dostępna do 3 h, a karty przekazują gotowe wartości.
- Panel zaznacza wybór na siatce, pokazuje koniec i średnią czystej energii przy pełnym pokryciu prognozą. Zapis czeka na dostępność dnia rezerwacji. Błąd ma akcję ponowienia, a po konflikcie 409 odświeżamy dane i zachowujemy wybór do korekty w panelu.
- Gość przy zapisie przechodzi do logowania z fokusem na nazwie użytkownika i wraca do panelu z tym samym wyborem. Po anulowaniu fokus wraca do przycisku lub siatki, a po udanym zapisie trafia na komunikat.
- Czytelne komunikaty błędów, np. o zajętym terminie.
- Widok miksu: 3 dni, wskazany najczystszy.
- Analityka pokazuje godziny według lokalnej daty startu ładowania. W krótkich okresach słupek oznacza dzień, a w całej historii tydzień od poniedziałku. Puste okresy pozostają na osi, a pod wykresem jest rozwijana tabela ładowań.
- Kolory interfejsu pochodzą ze zmiennych CSS. Przełącznik w nagłówku zapamiętuje motyw, a domyślnie działa wybór systemowy.
- „Moje rezerwacje” pozwalają pobrać trwające i nadchodzące terminy w pliku .ics.
- Przełącznik PL/EN aktualizuje język dokumentu, formaty dat i liczb oraz teksty eksportu iCalendar. Frontend tłumaczy błędy API według kodu i statusu.
