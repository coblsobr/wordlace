# Wordhoard

A daily word-grid game for Android (and any browser), with friends, private matches and endless random boards.

![Wordhoard screens](docs/screenshots.png)

**Try it on Android:** [download the latest APK](https://github.com/coblsobr/wordlace/releases/latest/download/wordhoard.apk) and open it to install. Random boards work straight away with no account and no server. Daily boards, friends and private matches need the server to be online (see below).

- **Daily board.** Everyone gets the same 4×4 letter grid each day and has 3 minutes to find words by dragging across touching letters (diagonals count, each tile once per word). One try per day.
- **Word stats.** After playing, every word on the board shows the percent of players who found it ("only 12% of players found QUOTA"), so you can see how rare your finds were. You also see the words you missed and your friends' word lists. Tap any word to open it right there: where it is on the board and a short definition.
- **Achievements.** 79 of them in 9 groups (Settings → Achievements), each counted every time you earn it (Winner ×4). Kept under 100 on purpose, and no two are the same feat with a bigger number: a quarter of a board's words without one wrong try, words with a J, a Q, an X and a Z, a word that grows one letter at a time, 50 animals in all, a pair of opposites, 20 words in a minute, holidays, private matches, scoring exactly 42, and "Are you cheating?" for finding every single word. They're listed in `server/src/achievements.ts` (word groups in `themes.ts`) and worked out on the server from saved games, plus a small tally for random boards. Random boards with no timer only count for the five that work with any timer (50 words on a 5×5, 25 words with no wrong tries, an 8-letter word, a 9-letter word, and every word on the board). They're never counted down. Ones earned for the first time are announced on the results page; earning one again only adds to its count.
- **Stats.** Settings shows score, words, share of the board, words a minute, most in a minute, accuracy (tries that were words) and best word for all time, the last 10 games and the last game (next to your usual). They cover every timed game: daily boards, match rounds and random boards (`server/src/records.ts`; random boards leave one line each in `random_games`, and a phone sends in the ones from its history once). Boards with no timer aren't counted.
- **No windfalls.** One good game mustn't unlock a pile of achievements, since scores, word counts, speed and accuracy all peak together. So most add up over many boards (`need` in `achievements.ts`, with a progress bar), either boards (15 words right in a row, on 10 boards) or words (50 animals in all), with the numbers spread out so they don't land together. Themes ask for things one game can't do together: all 3-letter words, only 5+ letters, no two words starting with the same letter, or something that builds up over weeks; only two are simply for playing well (30 points, and half of a 3:00 board). Tests play 30 great first games and a 60-round season and fail if too much unlocks at once. When the rules change, raise `RULES`: the app then catches up quietly, so what past games earn under the new rules isn't credited to the next game.
- **Starting over.** "Reset achievements" in Settings locks everything one player has unlocked and puts them back on the original look. Only games finished after that count (`users.badges_from`); stats and history stay. What they had is kept in `badge_resets`.
- **Unlocking themes.** Everyone starts with the original look; each of the other 19 themes is unlocked by a harder achievement, listed first: 16 of them can be done on standard boards (4×4 at 3:00), two need a 5×5, and one needs the 1:30 timer. All can be earned playing alone, so nobody gets stuck without opponents (a test checks this). The theme picker says how to unlock each one, and holding a theme shows how to unlock it or how and when it was unlocked (the wording is in `shared/themeUnlocks.ts`, so it shows even offline). The theme that was on when this arrived stays unlocked on that phone.
- **Player cards.** Every achievement unlocks a title for your card, and each one that doesn't unlock a theme adds an emblem, a background or both. There are 39 emblems and 35 backgrounds, counting the few everyone has (some of them move); a test keeps both between 20 and 40 and checks that none is left undrawn or unused. Pick yours in Settings → Profile; holding any piece there tries it on the card and says how it's unlocked or when it was, and tapping or holding one on the Achievements page shows your card wearing everything it unlocks. Friends see your emblem and title next to your name, tapping a player shows their card with their numbers, and the winner's card is turned over at the end of a match. The art is drawn in `app/src/cards/` (`emblems.ts`, `styles.ts`); the server only stores ids and checks you've unlocked them.
- **Personal bests.** Settings lists your highest solo (daily) score, best percentage of a board's words, most words on one board, best word (your rarest find), longest word, best private match round and best random board, each linking to its game. A results page that sets one says so.
- **History** (its own tab, or Past boards on a day's results). Daily: every day you played, each reopening its board, your words and the stats (days you didn't play aren't listed). Random: the last 60 random boards you played on this phone, each reopening its board, your words and the ones you missed.
- **Today** is just the daily board and how your friends did on it. When a private match is waiting on you (a round to play or results to see), the Friends tab shows a count.
- **Friends.** Add friends by username. Names don't have to be unique, so every player also has a tag (amy#42) to pick the right one. Today's screen shows how your friends did on today's board. (The server still has today / 7-day / all-time leaderboards for friends or everyone, but the app has no Ranks tab for now.) Streaks, averages and a score histogram are in Settings.
- **Private matches** (on the Friends tab, above your friends). Start a private match with up to 8 friends: add them from your friends list or share its invite code. Each game is played in rounds: everyone plays the same board on their own time. When the last person finishes, the round is scored: **any word two or more players found is crossed off for everyone**, and you only score the words nobody else got. The reveal is told from your sheet: your words go up, then each other player steps up in turn and knocks out the words you both found, each in their own colour and an old-bowling-alley-cartoon style (a bowling ball knocks it over like a pin, a cartoon bomb blows it up, a mallet squashes it flat, or a UFO beams it up, mixed up every round), with a light-bulb marquee as each player steps up, comic-book shouts (STRIKE!, KA-BOOM!, SPLAT!, ZAP!), a sad-trombone GUTTER BALL! when they had none of your words, and STILL STANDING! for the words that score, then your unique words light up and the standings update. Under the standings, "Tried by more than one of you" lists the words two or more of you found and the non-words two or more of you tried, with who tried them. Rounds repeat until someone reaches the target score (25, 50, 75 or 100) and wins the game; a tie at the top plays another round. The same players can then start another game.
- **Real dice.** Every board is rolled with the real letter dice: the 16 in Boggle since 1987 for 4×4, and Big Boggle's 25 for 5×5. So each letter turns up as often as it does in the box (a Z, a Qu, a J, an X and a K are each on about one board in six). A board with few words is shaken again with the same letters in new places, never rolled again, which would make rare letters rarer; only a roll that can't make a playable board at all (a few in a thousand) is. A test compares the letters with the dice (`shared/boards.ts`).
- **Random boards.** Endless practice: a fresh board every time, 4×4 or 5×5, with a 1:30 or 3:00 timer or none at all. Boards are made and checked on the phone, so it works offline, needs no account, and costs the server nothing.

Scoring: 3–4 letters = 1, 5 = 2, 6 = 3, 7 = 5, 8+ = 11. The **Qu** tile counts as two letters. 5×5 boards need 4+ letters.

## How it fits together

```
app/      The game app (React + TypeScript). Installable as a web app, wrapped as an Android app by Capacitor.
server/   The game server (Node + Express + SQLite). Makes boards, checks words, keeps scores, runs private matches.
shared/   Code used by both: rules, scoring, the word solver, the board maker, and the API's data shapes.
android/  The Android Studio project (generated by Capacitor, with Wordhoard's icon and splash screen).
deploy/   Google Cloud setup scripts, and the server address the Android app is built with.
tests/    End-to-end API tests (accounts, daily stats, friends, leaderboards, private match scoring, deadlines, ties, upgrades).
```

The server also serves the built app, so one deployment gives you the API and the web app at the same address.

The game was first called Wordlace, and that name stays on the inside where changing it would break things: the repo, the Android app ID (`com.wordlace.app`, so new builds install over old ones), the server package and the files and service on the server. The old `wordlace.apk` link still works too.

**Every push to `main`** runs the tests and publishes a fresh build as the repo's ["latest" release](https://github.com/coblsobr/wordlace/releases/latest): the Android app (`wordhoard.apk`) and the server package (`wordlace-server.tar.gz`). The links never change, and a server set up with the Google Cloud script installs new versions by itself within about 5 minutes.

## Put the server online for free (Google Cloud)

Google Cloud's free tier includes one small always-on machine, which is plenty for launch and for a few thousand daily players. The setup script stays inside the free limits: an e2-micro machine in Iowa (`us-central1`), a 30 GB standard disk, and the Standard network tier (200 GB/month of free traffic).

1. Go to [console.cloud.google.com](https://console.cloud.google.com), sign in, and create a project (for example "wordlace").
2. Set up billing for the project. Google needs a card for Compute Engine even on the free tier; free-tier use isn't charged. Then add a **budget alert** (Billing → Budgets & alerts, e.g. $1) so you hear about any charge.
3. Open **Cloud Shell** (the `>_` button at the top right) and paste:
   ```bash
   bash <(curl -fsSL https://raw.githubusercontent.com/coblsobr/wordlace/main/deploy/gcp/create-server.sh)
   ```
4. After a few minutes it prints your server's address, like `https://34-123-45-67.sslip.io`. That's the game, live with HTTPS.
5. Put that address in [`deploy/server-url.txt`](deploy/server-url.txt) and push, so the next Android build connects to it automatically. Until then, the app offers random boards only.

What the server does by itself: installs updates from the latest release (and rolls back if a new version won't start), backs up the database every day (the last 14 copies are kept on the machine), and restarts if anything crashes.

Good to know:
- Don't **stop** the machine in the console (restarting is fine). Stopping can give it a new IP address, which changes the `sslip.io` address. Re-running the setup script prints the current address.
- If you buy your own domain, point it at the machine's IP, add a metadata value `wordlace-domain=yourdomain.com` to the machine, and restart it.
- If you outgrow the free machine (roughly 10,000 people playing every day), change its machine type to a bigger one in the console. Nothing else changes.

### Other places it runs

- **Docker anywhere** (Railway, Fly.io, a VPS…): build the `Dockerfile` and mount a persistent volume at `/data`.
- **Render:** `render.yaml` is a ready-made blueprint (New → Blueprint). Its persistent disk needs a paid plan.

Settings (environment variables):

| Variable | Default | What it does |
| --- | --- | --- |
| `PORT` | `8787` | Port to listen on. |
| `DB_PATH` | `./wordlace.sqlite` | Where the database lives. Back this file up. |
| `BOARD_SECRET` | made on first run, saved as `DB_PATH.secret` | Decides the daily boards. Keep it the same forever. |
| `ROUND_DEADLINE_HOURS` | `24` | How long private match players have to play a round before it's scored without them. |
| `TRUST_PROXY` | unset | Set to `1` behind a proxy (Caddy, Render…) so login rate limits see real IPs. |

## Get it on a phone

**Android**
- **APK:** [wordhoard.apk](https://github.com/coblsobr/wordlace/releases/latest/download/wordhoard.apk) (always the newest build). Open it on the phone and allow installs from your browser when asked. New builds install over the old one and keep you logged in.
- **No install:** open your server's address in Chrome, tap ⋮ → **Install app**.
- **Play Store:** you'll need a signed release build with your own private key (`./gradlew bundleRelease`) and a Play developer account. The key in `android/app/wordlace-test.keystore` is public and only for test builds.

**iPhone**
- **No install:** open your server's address in Safari, tap Share → **Add to Home Screen**. Same accounts, friends and private matches as Android players.
- **App Store:** the same code can be packaged with `npx cap add ios`. Building needs a Mac (or a cloud Mac build), and publishing needs the Apple Developer Program.

## Run it on your computer

Needs Node.js 22.13 or newer.

```bash
npm install
npm run dev          # server on :8787, app on http://localhost:5173
npm run seed         # optional: demo players, a week of scores and a private match mid-game
```

To see it as the demo player `amy`, the seed prints a line to paste into the browser console on the app's page. Phones on the same Wi-Fi can open `http://<your-computer's-IP>:5173`.

```bash
npm test             # API tests
npm run typecheck
npm run build        # builds the app + a single-file server into dist/
npm start            # runs the built server (serves the app too) on :8787
```

Android Studio: `VITE_API_URL=https://your-server npm run android:sync`, then `npm run android:open`.

## Built to scale

- Word stats store one counter per word per day (not one row per player per word), so storage stays small: roughly 1–2 GB a year at 10,000 daily players.
- Player counts, ranks and the timeout job use counters and indexes instead of counting rows.
- The "Everyone" leaderboards are cached for 30 seconds to 10 minutes (your own row is always live).
- Responses are gzip-compressed, the app checks for updates less often while you're idle, and saves your words at most every 5 seconds while playing (they're also kept on the phone).
- Random boards run entirely on the phone.
- The server is a single file using SQLite, so growing means a bigger machine, not a rewrite. Past tens of thousands of daily players, the data layer can move to a managed database so several servers can share it.

## Changing things

- **Word list:** the game accepts about 60,000 standard English words (`server/data/words.txt`), from the **12dicts "3of6game"** list: a public-domain list made for word games, with words found in at least 3 of 6 major learner's dictionaries and no proper nouns, abbreviations or obscure Scrabble-only words (no DAN, LUDS, ETA or QAT). Slurs are left out, and so are brand names like JEEP and GOOGLE and exclamations that are just a sound written down, as in Boggle: OOH, AAH, UGH, HUH, OUCH (`server/data/blocklist.txt`). Words that imitate a sound but are ordinary nouns or verbs (MOO, HISS, BUZZ, BOOM) count. Every other word counts, swears and rude words included, but those are never allowed in usernames (`server/data/rude-words.txt` and the npm naughty-words list) and never count as everyday words when picking boards. **Every word must have a definition:** a word with none (AHA, ARTSIER) is left out, so anything you can play you can also look up. Real words that still don't belong in a casual game are left out too, with every form of them (`server/data/obscure.txt`): sol-fa notes and letter names (LAS, LAH, EFF), abbreviations: if a word only looks right in capitals or with a period (NASA, I.D., in. for inch) it doesn't count, so IDS, INS and NTH are out, while acronyms that read as ordinary lowercase words (laser, radar, snafu) count, British slang and spellings few players know (KIP, BERK, GAOL), archaic forms (CHID, CURST), awkward Latin plurals (CAECA, TORSI) and very regional words (GHAT, STOEP). To allow a word add it to `server/data/extra-words.txt` (and give it a definition in `server/data/definitions-extra.txt` if WordNet has none), to ban one add it to `server/data/blocklist.txt`, then run `npm run dict`. Boards already played are saved and never change. Sources and credits: `server/data/WORDLIST-LICENSES.txt`.
- **Definitions:** tapping a word shows a short definition from **Open English WordNet** (CC BY 4.0, based on Princeton WordNet), cut down to one clause, with forms like WALKED pointing at WALK. They're built into `server/data/definitions.txt` (committed, so builds don't need WordNet) and packed into the app as `defs.dat` (about 0.8 MB, loaded the first time you tap a word, and available offline). To fix or add one, edit `server/data/definitions-extra.txt`, then rebuild with WordNet (and rebuild the word list, since it keeps only defined words):
  ```bash
  curl -LO https://raw.githubusercontent.com/nltk/nltk_data/gh-pages/packages/corpora/wordnet2022.zip && unzip wordnet2022.zip
  npm run defs -- wordnet2022
  npm run dict
  ```
  Credits are shown in the app under **Credits** (Settings and welcome screen).
- **Private match size:** `MAX_GROUP_MEMBERS` in `shared/game.ts` (8 now). (In the code a private match is still called a group, and its first-to-N contests are matches.)
- **Daily timer / grid size:** `DAILY_SECONDS` and `DAILY_SIZE` in `shared/game.ts`.
- **Private match options:** `GROUP_TARGETS`, `GROUP_SIZES`, `GROUP_SECONDS` in `shared/game.ts`.
- **First board:** `EPOCH_DAY` in `shared/game.ts` is the first daily board; past boards don't go back further. Set it to your launch date.
- **Look:** players pick from the 20 themes they've unlocked in Settings, listed from the lightest page to the darkest: Manuscript, Groovy, Airmail, Comic Book, Diner, Pocket, Scrapbook, Retro PC, Big Top, Wild West, Original (the default felt table and wooden tiles), Chalkboard, Tiki, Steampunk, Synthwave, Silent Film, Haunted, Arcade, Deco and Terminal. Themes change colours, fonts, shapes and decoration only, never where things are. Fancy fonts are only for titles: tile letters, the word you're spelling, word lists and numbers always use a plainly readable face in every theme (no pixel or blackletter letters that could pass for digits). The original look is `app/src/styles.css`; each other theme is a block of variables plus a few signature rules in `app/src/themes.css`, listed in `app/src/theme.ts` and in the first script in `app/index.html`. To add one, copy a block, change its values, add it to both lists, and give it an achievement with `theme: '<id>'`. Theme fonts are bundled and only the chosen theme's are loaded. App icons are drawn by `scripts/make-icons.mjs` (`npm run icons`).

## Good to know

- Daily boards follow each player's own calendar date, so the new board appears at local midnight.
- Words are checked instantly on the phone using hashes of the board's answers, then checked again by the server. Found words are kept on the phone as you play, so closing the app mid-game doesn't lose them; when the timer runs out the server closes the game with whatever was saved.
- If someone in a private match never plays a round, it's scored without them after 24 hours (they get 0). The host can also end a game early or remove players. If players leave and only one is left, that player wins.
- **Sound effects** (no music; switch in Settings, on by default). Made on the fly with Web Audio, so there are no sound files: a note for each letter you add, tapped or slid, climbing as the word grows, chimes for words, a soft two-note "bwop" for a word that doesn't count, a dice rattle, a calm two-note chime at 30 seconds left and three sharper beeps at 10, a "ba-DUM" with a bell at time's up, and a soft pop for taps on buttons, links, tabs and switches (switches pop up when turned on and down when turned off). Round reveals have their own sounds (`app/src/sound.ts`).
- **Haptic feedback.** A tick for each letter, a tap for a good word, a buzz for a miss, a rattle when the dice roll and a buzz when time runs out. On by default; switch it off in Settings. All of them are kept very light: the Android app plays short, soft pulses through a small built-in plugin (`android/app/src/main/java/com/wordlace/app/BuzzPlugin.java`); browsers that can vibrate get short pulses.
- **No accounts.** Picking a username ties you to that phone: no passwords, no email, no sign-in. Anyone can use any name (several players can be called Amy) except slurs and profanity, which are checked against the same lists that keep them off the boards (`server/src/names.ts`). Friends add you by your username, and you can change it in Settings. If the app is uninstalled or the phone is reset, you just pick a username again.

## Ideas for later

Push notifications ("your turn", "results are in") through Firebase Cloud Messaging, saving random-mode stats to your account, chat or reactions in private matches, private matches against random players, and a server-side profanity filter for usernames.
