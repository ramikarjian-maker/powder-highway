# Powder Highway family app

Live at https://ramikarjian-maker.github.io/powder-highway/

The site is behind a family password, like the Thanksgiving app. All the trip content (the plan, people,
bookings, confirmation numbers) and the Firebase settings are **encrypted** in `js/data.enc.js`.
Without the password there is nothing readable here. The plaintext source is never committed.

- `index.html`: the app shell, home-screen icon and password screen
- `js/gate.js`: password screen; decrypts the content and starts the app (each phone remembers it)
- `js/app.js`: the app
- `snow.json`: snow forecast and resort reports, refreshed by Claude's Snow desk
- `tools/crypt.py`: encrypt / decrypt the content (`encrypt PASSWORD data.js config.js` / `decrypt PASSWORD js/data.enc.js`)
- `firestore.rules`: database rules for this app's own Firebase project

Passwords are case-insensitive (the app lowercases what people type), so encrypt with a lowercase password.

## Tricks
- Add `?captain=1` to the link once on Rami's phone to turn on Captain mode (pool answers, peeks).
- Shared pool picks, songs, to-dos and flags live in this app's own Firebase project, in collections starting `ph_`. The Thanksgiving app's Firebase is not used.

## Radio episodes (Powder Highway Radio)

Episodes are encrypted MP3s in `radio/`, listed in the `RADIO` array in the (private) `data.js`.

1. `python3 tools/radio.py PASSWORD N path/to/episode-audio --data path/to/private/data.js`
   (re-encodes to 64 kbps mono MP3, encrypts with the family key, writes `radio/epN-<hash>.bin`, fills in file/bytes/secs)
2. `python3 tools/crypt.py encrypt PASSWORD data.js config.js > js/data.enc.new && mv js/data.enc.new js/data.enc.js`
3. Bump `?v=` on `js/data.enc.js` in `index.html`, commit `radio/*.bin` + `js/data.enc.js` + `index.html`, push.
   If the script printed `replaced`, `git rm` the old file.

`sw.js` keeps the app working with no signal; saved episodes live in the phone's `ph-radio-v1` cache.
