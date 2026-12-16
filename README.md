# Biblioteka

[![Kontrola jakości](https://github.com/KunickaBarbara78331/biblioteka/actions/workflows/kontrola.yml/badge.svg)](https://github.com/KunickaBarbara78331/biblioteka/actions/workflows/kontrola.yml)

Katalog fantastyki i science fiction: autorzy, książki i okładki w jednej aplikacji. Projekt zaliczeniowy z przedmiotu Podstawy programowania stron internetowych (Vistula).

**Strona:** https://kunickabarbara78331.github.io/biblioteka/

![Strona główna Biblioteki](docs/zrzut-ekranu.jpg)

## Funkcje

- lista 110 książek z okładkami w widoku kart albo listy (wybór zapamiętywany)
- autorzy w panelu bocznym z liczbą książek, strona autora z rozmytą okładką w tle
- wyszukiwanie po tytule (także bez polskich znaków: „zycz” znajdzie „Ostatnie życzenie”), filtr po autorze, sortowanie i paginacja, a stan zapisany w adresie URL (działają przyciski Wstecz i Dalej oraz linki do konkretnego widoku)
- alfabet polski przy sortowaniu (Ś po S, Ż po Z)
- przeglądanie dla wszystkich, a dodawanie, edycja i usuwanie autorów i książek w trybie edycji, po zalogowaniu (konta zakłada właścicielka, rejestracji nie ma)
- panel redakcji w trybie edycji: historia zmian (kto, kiedy i co zmienił, np. „rok: 1989 → 1990”) z filtrem książki / autorzy i doładowywaniem starszych wpisów
- okna dialogowe z walidacją pól
- podpowiedzi z Open Library przy wpisywaniu tytułu: wybór podpowiedzi uzupełnia tytuł, rok, autora i okładkę, a książki, które już są w katalogu, są oznaczone
- wybór okładki spośród wszystkich wydań książki w Open Library, polskie wydania na początku, przy dodawaniu i przy edycji
- półki „Ulubione” i „Przeczytane”: oznaczenia zapisane w przeglądarce, bez logowania
- losowanie książki do czytania
- tryb jasny i ciemny (domyślnie według ustawień systemu)
- układ dla telefonu

## Technologie

- HTML, CSS i JavaScript bez frameworków i bez kroku budowania
- [Supabase](https://supabase.com): baza PostgreSQL z REST API (PostgREST) i logowanie (Supabase Auth), wywoływane przez `fetch`, bez biblioteki supabase-js
- [Open Library](https://openlibrary.org): dane książek, wyszukiwarka podpowiedzi (`search.json`), wydania (`editions.json`) i okładki
- GitHub Pages: hosting
- GitHub Actions: automatyczna kontrola jakości przy każdym pushu

## Architektura

```
przeglądarka: index.html, css/, js/, img/          (GitHub Pages)
        |              |                               |
        |  logowanie   |  fetch, JSON                  |  fetch, GET: podpowiedzi i okładki
        v              v                               v
Supabase Auth    Supabase Data API (PostgREST)   Open Library
(token JWT)      klucz publishable,              search.json, editions.json,
                 zapis z tokenem JWT             covers.openlibrary.org
                       |
                       v
PostgreSQL: authors 1 --- N books, polityki RLS,
            wyzwalacze zapisujące historię zmian (audit_log)
```

- **Frontend bez serwera aplikacji.** GitHub Pages wysyła tylko pliki statyczne, cała logika działa w przeglądarce. REST API Supabase powstaje automatycznie z tabel, więc nie ma własnego backendu.
- **Model danych.** `authors (id, name, country)` oraz `books (id, title, year, author_id, cover_id, work_key, title_search)`. Relacja 1:N przez klucz obcy `author_id` z `on delete restrict`: autora z książkami nie da się usunąć, baza zwraca błąd 23503, a strona pokazuje zrozumiały komunikat. Ograniczenia `check` pilnują poprawności danych także wtedy, gdy ktoś pominie formularz. Para `(author_id, title_search)` jest unikalna, więc tej samej książki nie da się dodać dwa razy, także z inną wielkością liter lub bez ogonków („MORT” = „Mort”). Baza odrzuca duplikat błędem 23505 (HTTP 409), a formularz pokazuje komunikat przy tytule. Ten sam tytuł u innego autora jest dozwolony. Kolumny `title` i `name` mają polską collation (`pl-PL-x-icu`), więc sortowanie zna polski alfabet. `work_key` to identyfikator dzieła w Open Library (np. `/works/OL2577482W`), sprawdzany przez `check` wyrażeniem regularnym.
- **Wyszukiwanie bez polskich znaków.** `title_search` to kolumna generowana: baza sama wylicza ją z tytułu (`lower` i rozszerzenie `unaccent` w funkcji `immutable_unaccent`), np. „Ostatnie życzenie” → „ostatnie zyczenie”. Przeglądarka normalizuje wpisany tekst tak samo (`normalize('NFD')`), więc wyniki są te same z ogonkami i bez.
- **Logowanie i uprawnienia.** Czytać może każdy, a zapisywać tylko zalogowani. Logowanie to `POST /auth/v1/token?grant_type=password` z e-mailem i hasłem; Supabase Auth zwraca token JWT (ważny godzinę) i refresh token. Każde zapytanie zapisujące wysyła nagłówek `Authorization: Bearer <token>`, a token wygasający w ciągu minuty jest najpierw odświeżany (`grant_type=refresh_token`). Sesja jest w `localStorage`, więc odświeżenie strony nie wylogowuje. O dostępie decyduje baza, nie strona: rola `anon` (sam klucz publishable) ma tylko `SELECT`, bo prawa `INSERT`, `UPDATE` i `DELETE` są jej odebrane (`revoke`), a polityki RLS pozwalają zapisywać tylko roli `authenticated`. Zapis bez logowania kończy się błędem 401, także wysłany z pominięciem strony, np. curlem. Ukrywanie przycisków (atrybut `data-signed-in` na `<html>` i klasy `signed-in-only` / `signed-out-only`) to tylko wygoda, nie zabezpieczenie.
- **Historia zmian.** Każde dodanie, edycję i usunięcie zapisuje baza, nie strona: wyzwalacze `after insert or update or delete ... for each row` na tabelach `authors` i `books` wywołują funkcję `log_change()`, która wstawia do tabeli `audit_log` operację, czas, e-mail z tokenu (`auth.jwt() ->> 'email'`) i cały wiersz przed zmianą i po niej (`jsonb`). Dzięki temu do historii trafia także zmiana wysłana z pominięciem strony. Edycja, która niczego nie zmienia, nie tworzy wpisu. Panel pobiera po 20 wpisów, a „Pokaż starsze” dociąga kolejne po identyfikatorze (`id=lt.…`), więc wpisy dodane w międzyczasie nie przesuwają listy, jak przy `offset`. Panel to kolejny stan w adresie (`?view=panel`), widoczny tylko po zalogowaniu.
- **Moduły JavaScript.** Kod jest podzielony na moduły ES (`<script type="module">`, `import` / `export`), każdy z jednym zadaniem. Zależności idą w jedną stronę, bez cykli: na dole konfiguracja i funkcje pomocnicze, wyżej widoki (lista książek, autorzy, baner), na górze edytory i `main.js`, który uruchamia stronę. Każdy moduł ma własny zakres, więc nic nie trafia do zmiennych globalnych, a ESLint sprawdza, czy każdy import istnieje i jest używany.
- **Przepływ danych.** Stan widoku (autor, wyszukiwana fraza, półka, sortowanie, strona) trafia do adresu URL (`history.pushState`), z niego powstaje zapytanie do API (`author_id=eq.…`, `title_search=like.*…*`, `order` z wybranego sortowania, `limit` i `offset`, liczba wszystkich wyników z nagłówka `Content-Range`), a odpowiedź jest renderowana przez `createElement` i `textContent`, bez `innerHTML`. Autor jest dołączany do książki w jednym zapytaniu (`select=*,authors(name)`).
- **Podpowiedzi z Open Library.** Pole tytułu to combobox (wzorzec ARIA: `role="combobox"`, `role="listbox"`, `aria-activedescendant`), obsługiwany myszą i klawiaturą. Zapytanie idzie po 400 ms przerwy w pisaniu, a nowsze przerywa starsze (`AbortController`). Open Library szuka całych słów, więc ostatnie, niedokończone słowo jest wysyłane także z gwiazdką: „ostatnie zy” → `title:ostatnie AND (title:zy OR title:zy*)`. Tekst jest dzielony na słowa z liter i cyfr, więc znaki składni wyszukiwarki nie trafiają do zapytania. Dane z zewnętrznego API są wyświetlane przez `textContent`, a numer okładki jest sprawdzany przed zapisem. Autor jest dobierany z katalogu po nazwisku (ta sama normalizacja co w wyszukiwarce). Podpowiedzi, które już są w katalogu, dostają oznaczenie „w katalogu”: jedno zapytanie pobiera książki autorów z listy (`author_id=in.(…)`), a przeglądarka porównuje je według tej samej reguły co baza (autor + tytuł bez wielkości liter i ogonków).
- **Wybór okładki z wydań.** W Open Library jedno dzieło (np. „Ostatnie życzenie”) ma wiele wydań, a każde własną okładkę. Strona pobiera do 100 wydań dzieła (`/works/…/editions.json`), zbiera ich okładki bez powtórzeń i układa je tak: obecna, potem polskie wydania (`languages` = `/languages/pol`), potem pozostałe od najnowszych. Okładki to zwykłe przyciski radio w `fieldset`, więc strzałki i czytnik ekranu działają bez dodatkowego kodu. Dzieło jest znane z wybranej podpowiedzi albo z kolumny `work_key`, a dla książek wpisanych ręcznie strona szuka go po tytule i autorze i pokazuje, co znalazła, bo wyszukiwanie czasem myli dzieła. Okładki ładują się dopiero przy przewijaniu (`loading="lazy"`), a puste obrazki z Covers API są pomijane.
- **Półki w `localStorage`.** Oznaczenia „ulubiona” i „przeczytana” są prywatne dla przeglądarki, więc nie trafiają do bazy. To tablice id w JSON pod kluczami `biblioteka.favorites` i `biblioteka.read`, a w kodzie zbiory `Set`. Uszkodzone dane są pomijane bez błędu. Półka filtruje książki w zapytaniu do bazy (`id=in.(…)`), więc paginacja, licznik wyników, sortowanie i wyszukiwanie działają na półce tak samo jak na całym katalogu.
- **Obsługa błędów i ładowania.** Wszystkie zapytania są asynchroniczne (`async`/`await`), z komunikatem „Ładowanie…”, przerywaniem nieaktualnych zapytań (`AbortController`) i komunikatami błędów dla użytkownika. Po każdej zmianie dane są pobierane ponownie z bazy, więc to, co widać, jest tym, co zapisano.

## Struktura

```
index.html              układ strony

css/base.css            zmienne kolorów, tryb ciemny, typografia, przyciski, pola
css/layout.css          pasek górny, panel autorów, stopka, powiadomienia
css/books.css           lista książek: karty i lista, okładki, półki, menu, paginacja
css/hero.css            baner z wachlarzem okładek i losowaniem
css/author.css          nagłówek strony autora
css/forms.css           okna dialogowe, formularze, podpowiedzi, wybór okładki
css/panel.css           panel redakcji i historia zmian

js/main.js              start strony i przyciski Wstecz / Dalej
js/config.js            adresy Supabase i Open Library, liczba książek na stronie
js/helpers.js           tworzenie elementów, normalizacja tekstu, odmiana liczebników
js/api.js               zapytania do Supabase (fetch), przy zapisie z tokenem
js/auth.js              sesja: logowanie, odświeżanie tokenu, wylogowanie
js/login.js             tryb edycji: okno logowania i pasek „Tryb edycji”
js/state.js             stan widoku i jego zapis w adresie URL
js/ui.js                powiadomienia i wspólna obsługa formularzy w oknach
js/covers.js            okładki z Covers API
js/shelves.js           półki „Ulubione” i „Przeczytane” w localStorage
js/pagination.js        numery stron i zakres wyników
js/books.js             lista książek: zapytanie, renderowanie, menu akcji, widok
js/filters.js           wyszukiwarka, sortowanie i przełącznik półek
js/authors.js           panel autorów i strona autora
js/hero.js              baner i losowanie książki
js/catalog.js           odświeżenie katalogu po zmianie danych
js/author-editor.js     dodawanie, edycja i usuwanie autorów
js/book-editor.js       dodawanie, edycja i usuwanie książek
js/suggestions.js       podpowiedzi tytułów z Open Library
js/cover-picker.js      wybór okładki spośród wydań
js/theme.js             tryb jasny i ciemny
js/panel.js             przełączanie między katalogiem a panelem redakcji
js/history.js           historia zmian: pobieranie, filtr, opis zmian

img/favicon.svg         ikona karty
sql/schema.sql          tabele, ograniczenia, polityki dostępu i historia zmian
sql/seed.sql            dane startowe: 20 autorów i 110 książek
docs/                   zrzut ekranu do README

.github/workflows/kontrola.yml  automatyczna kontrola jakości (GitHub Actions)
package.json                    narzędzia kontroli i skrypty npm (tylko do sprawdzania kodu, strona ich nie potrzebuje)
.nvmrc                          wersja Node.js dla narzędzi, ta sama lokalnie i na GitHubie
.htmlvalidate.json              reguły html-validate
eslint.config.js                reguły ESLint
.pa11yci.json                   stany strony sprawdzane przez pa11y-ci
```

## Uruchomienie

Strona działa od razu pod adresem powyżej. Lokalnie wystarczy dowolny serwer plików, np.:

```
python3 -m http.server 8000
```

i otwarcie http://localhost:8000. Strona używa modułów JavaScript, więc nie zadziała po otwarciu pliku `index.html` prosto z dysku: przeglądarka wczytuje moduły tylko przez HTTP.

Własna baza:

1. W Supabase w SQL Editor uruchom `sql/schema.sql` (tabele, ograniczenia, prawa, polityki RLS i wyzwalacze historii zmian), potem `sql/seed.sql`.
2. W Authentication wyłącz rejestrację („Allow new users to sign up”) i logowanie anonimowe, a w Users dodaj konto (Add user, z „Auto Confirm User”).
3. W `js/config.js` wpisz adres projektu (`SUPABASE_URL`) i klucz publishable (`SUPABASE_KEY`).

## Dostępność

- semantyczny HTML: obszary `header`, `nav`, `main` i `footer`, nagłówki w kolejności, etykiety pól
- obsługa klawiaturą: link „Przejdź do treści”, widoczny fokus, okna `<dialog>` zamykane klawiszem Escape, menu akcji z `aria-expanded`
- komunikaty dla czytników ekranu (`aria-live`), błędy formularzy powiązane z polami (`aria-describedby`, `aria-invalid`)
- kontrast kolorów zgodny z WCAG AA w obu trybach, ograniczenie animacji przy `prefers-reduced-motion`
- audyt [axe-core](https://github.com/dequelabs/axe-core): 0 naruszeń, sprawdzane automatycznie przy każdym pushu

## Kontrola jakości

Przy każdym pushu i pull requeście do `master` GitHub Actions uruchamia dwa zadania (plik `.github/workflows/kontrola.yml`):

| Zadanie | Narzędzie | Co sprawdza |
|---|---|---|
| HTML | [html-validate](https://html-validate.org) | poprawność HTML, wymagane atrybuty, użycie ARIA |
| JavaScript | [ESLint](https://eslint.org) | błędy w kodzie, np. nieużywane zmienne i importy oraz nieznane nazwy |
| CSS | [Stylelint](https://stylelint.io) | błędy w arkuszu, np. nieznane właściwości i powtórzone selektory |
| Dostępność | [pa11y-ci](https://github.com/pa11y/pa11y-ci) z silnikiem axe | WCAG 2 AA w pięciu stanach strony: katalog, tryb ciemny z listą, strona autora, pusta półka, okno logowania z błędami |

Świadome wyjątki w regułach:
- `prefer-native-element` nie dotyczy `listbox`: podpowiedzi z miniaturami okładek nie da się zrobić natywnym `<select>`,
- `empty-heading` wyłączone: nagłówek autora wypełnia JavaScript, a do tego czasu cała sekcja jest ukryta,
- `no-descending-specificity` wyłączone: reguła zgłasza selektory, które nigdy nie trafiają w ten sam element (np. `.fan .cover` i `.books.grid .cover`),
- przypadki, których axe nie umie rozstrzygnąć (tekst na gradiencie, okładce lub półprzezroczystym tle), są ostrzeżeniami, a nie błędami (`levelCapWhenNeedsReview`); sprawdzone ręcznie w obu trybach,
- test dostępności działa bez animacji (`--force-prefers-reduced-motion`), żeby kontrast nie był mierzony w połowie przejścia kolorów przy zmianie motywu i otwieraniu okna.

Lokalnie (Node.js w wersji z `.nvmrc`, Google Chrome):

```
PUPPETEER_SKIP_DOWNLOAD=true npm ci
npm run lint
python3 -m http.server 8080 &
npm run test:a11y
```

## Bezpieczeństwo

- **Klucz publishable jest jawny z założenia**, bo każda przeglądarka wysyła go do API. Sekretny klucz (secret / service_role) omija RLS i nigdy nie trafia do przeglądarki.
- **Dwie warstwy w bazie:** prawa do tabel (`grant` / `revoke`) mówią, jakie operacje rola może wykonać w ogóle, a polityki RLS, których wierszy dotyczą. Bez `revoke` sama polityka RLS przy `UPDATE` i `DELETE` od niezalogowanego nie zwraca błędu, tylko zmienia 0 wierszy.
- **Polityki:** `select` dla `anon` i `authenticated`, a `insert`, `update` i `delete` tylko dla `authenticated`, po jednej polityce na operację (każda odpowiada jednej metodzie HTTP).
- **Kto ma konto:** rejestracja jest wyłączona, konta zakłada właścicielka w panelu Supabase. Logowanie anonimowe też jest wyłączone, bo anonimowy użytkownik dostaje rolę `authenticated`.
- **Historia zmian tylko do odczytu:** `audit_log` ma RLS i jedną politykę `select` dla `authenticated`. Rola `anon` nie ma do niej żadnych praw (401), a zalogowani nie mogą dopisać, zmienić ani usunąć wpisu (403). Wpisy tworzy tylko funkcja wyzwalacza: ma `security definer`, czyli działa z prawami właściciela bazy, i `set search_path = ''`, więc używa wyłącznie pełnych nazw (`public.audit_log`). Zmiany zrobione w panelu Supabase też trafiają do historii, bez e-maila (na stronie: „panel Supabase”).
- **Token po wylogowaniu:** wylogowanie unieważnia refresh token, ale wydany już token JWT działa do końca ważności (do godziny), bo API sprawdza tylko jego podpis i datę.
- **Możliwe rozszerzenia:** właściciel rekordu (kolumna `created_by` i polityka `using (created_by = auth.uid())`) albo tabela redaktorów, gdyby rejestracja była otwarta.

Dane startowe można w każdej chwili odtworzyć: `truncate books, authors restart identity;`, a potem `sql/seed.sql`.

## Źródła

Dane i okładki: [Open Library](https://openlibrary.org) (dane na licencji CC0, okładki przez Covers API). Dane w Open Library tworzy społeczność: okładki zostały przejrzane, a 21 z nich wymieniono ręcznie na właściwe. Lata wydania pochodzą z Open Library i czasem wskazują późniejsze wydanie zamiast pierwszego.

## Autorka

Barbara Kunicka
