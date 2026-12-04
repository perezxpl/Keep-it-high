# Dedykowany Serwer Matchmakingu (Keep-it-high)

Serwer czasu rzeczywistego (Node.js + WebSocket) obslugujacy matchmaking `SZYBKI MECZ`, pokoje na krotkie kody (`CREATE_ROOM` / `JOIN_ROOM`), widocznosc (`private` / `open`), Join-in-Progress oraz synchronizacje dla maksymalnie **6 graczy na jeden mecz** (TDM, FFA lub Tryb Zombie).

---

## 1. Uruchomienie lokalne

1. W glownym folderze projektu Keep-it-high otworz terminal.
2. Wejdz do katalogu serwera i uruchom go:
   ```bash
   cd server
   npm install
   npm start
   ```
3. Serwer uruchomi sie na porcie `3000` (`ws://localhost:3000`).
4. Test integracyjny serwera:
   ```bash
   node server/test-matchmaking.js
   ```

---

## 2. Protokol komunikatow (Etap 2)

- **Klient -> Serwer:**
  - `CREATE_ROOM` (`name`, `arenaId`, `gameMode`: `'tdm'|'ffa'|'zombie'`, `visibility`: `'private'|'open'`, `botFillEnabled`, `targetBotCount`, `inProgress`) — tworzy pokoj z unikalnym **5-znakowym kodem** (alfabet bez `0/O/1/I`).
  - `JOIN_ROOM` (`code` / `roomId`, `name`, `classId`, `customVisuals`) — dolacza do pokoju po kodzie (lub linku `?room=KOD`); zwraca `ROOM_ERROR` (`ROOM_NOT_FOUND`, `ROOM_CLOSED`, `ROOM_FULL`), gdy pokoj nie istnieje, jest zamkniety lub ma 6/6 graczy.
  - `MATCHMAKE` (`preferredArena`, `mode`, `gameMode`, `searchOnly`) — dopasowuje wylacznie pokoje o widocznosci `'open'` (w tym trwajace z flaga `inProgress: true` dla Join-in-Progress). Nigdy nie laczy z pokojami `'private'`. Gdy `searchOnly: true` i brak otwartego pokoju, zwraca `MATCHMAKE_WAITING` i wpisuje gracza do kolejki na wypadek otwarcia pokoju.
  - `SET_ROOM_VISIBILITY` (`visibility`: `'private'|'open'`) — pozwala hostowi przelaczyc widocznosc na zywo i rozglasza `ROOM_UPDATED`.
  - `PING` (`t`, opcjonalnie `pingMs`: `0..9999`) — lekki pomiar RTT; serwer odpowiada natychmiast tylko nadawcy komunikatem `PONG` (`t`, `serverTime`). Jesli gracz jest w pokoju i przeslal `pingMs`, serwer zapisuje wartosc w `player.pingMs` i dolacza ja w listach graczy (`players`).
  - `start_game`, `return_to_lobby` — ustawiaja flaga `inProgress` na serwerze i sa przekazywane do graczy.
  - `init_sync` (`targetId`) — przy ustawionym `targetId` serwer dostarcza pakiet bezposrednio do dolaczajacego gracza (Join-in-Progress).
- **Serwer -> Klient:**
  - `MATCH_JOINED`, `ROOM_UPDATED`, `ROOM_ERROR`, `MATCHMAKE_WAITING`, `PLAYER_JOINED`, `PLAYER_LEFT`, `ROOM_STATUS`, `PONG`.

---

## 3. Wdrozenie w chmurze za 0 zl (np. na Render.com)

1. Zaloguj sie na darmowe konto na [Render.com](https://render.com).
2. Kliknij **New +** -> **Web Service**.
3. Polacz swoje repozytorium GitHub `perezxpl/Keep-it-high`.
4. Ustaw nastepujace parametry:
   * **Root Directory:** `server`
   * **Runtime:** `Node`
   * **Build Command:** `npm install`
   * **Start Command:** `node index.js`
   * **Instance Type:** `Free` (0 USD)
5. Kliknij **Create Web Service**.
6. Po uruchomieniu otrzymasz publiczny adres serwera SSL: `wss://twoj-projekt.onrender.com`.
