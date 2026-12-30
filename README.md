# Dapit

A map of every place in Cebu that understands what you need. Rooms, jobs, food, services, events and places to visit, with room for anything you add later. "Dapit" is Bisaya for "place".

## Run it on your PC

You need [Node.js](https://nodejs.org) 22.9 or newer. Check with `node -v`.

1. Open this folder in VS Code, then open Terminal, New Terminal.
2. `npm install` (once, takes a minute or two)
3. `npm run fast`
4. Open http://localhost:3000

**Two ways to start it.** `npm run fast` builds Dapit first and then runs the finished version, so pages open right away. The first start takes a minute or so, the next ones a second. Use it to look at Dapit, to show it, and to test it on your phone. `npm run dev` is for changing the code: you see every change at once, but each page is built the moment you first open it, so it always feels slow. Never judge Dapit's speed by `npm run dev`.

There is no database to install. The app keeps its data in a `.data` folder. It starts with 16 real Cebu places with photos and nothing made up. On your PC, the first account you create is the admin.

**Every place in Cebu.** The first time you open the map, Dapit downloads a list of more than 50,000 real places (shops, hotels, schools, clinics, beaches) in the background. A bar on the map shows how far it is. It happens once, and the list is kept in `data/cebu-places.json.gz`. If the internet stops halfway, run `npm run places` yourself: it shows every step. Run it again once a month to get new places.

**Practice mode.** `npm run practice` starts a second Dapit full of made-up people, rooms and jobs, in its own `.data-practice` folder. Break anything you like there: your real data is not touched. Stop the normal one first (Ctrl+C), because both use port 3000. To try both sides of a chat, sign in as Ana in your normal window and as Maria in a private window. The sign-in page has buttons for them.

## Dapi's voice

Dapi speaks with its own voice, made on your computer by **Kokoro**, a free and open speech model. It costs nothing, and the sentences are not sent to any company. The first time you open Directions, the voice is downloaded (92 MB, once) and kept in `data/voice`. Until it is ready, your browser's voice helps out.

- **Choose who speaks:** Ate or Kuya, in English or Bisaya.
- **Hear any sentence:** `npm run voice -- "Turn left right after the Jollibee."` saves it as `dapi.wav`.
- **Online:** Vercel is too small for this voice, so there your visitors hear their browser's voice. To keep Dapi's own voice online, put the app on a host that runs a normal Node server with about 1 GB of memory (Railway, Render and Fly.io are examples), or use ElevenLabs, a paid voice service:
  ```
  ELEVENLABS_API_KEY=your-key
  ELEVENLABS_VOICE_ID=your-voice-id
  ```
  Put both in `.env.local`. Each sentence is saved after the first time, so you do not pay for it twice. Check that your plan allows business use.
- **Turn it off:** `VOICE=off` in `.env.local`.

**Talking to Dapi.** During a trip, press **Ask Dapi** and say "There's a Jollibee here, do I turn right?" The browser asks once if it may use the microphone. Chrome, Edge and Safari can listen: they send the sound to Google, Microsoft or Apple to turn it into text. In Firefox you type instead. Browsers allow the microphone only on `localhost` and on `https://` addresses.

Your PC has no GPS, so use **Preview** there. The arrows button jumps to the next turn. For a real trip, open the live site on your phone: browsers share your position only on `https://` addresses.

## Traffic and weather

- **Usual traffic** works by itself. Dapit knows how busy each hour of the week usually is, and which roads are known as slow. The numbers come from two studies of Cebu's roads, plus a guess for the rest, so they are **not** live. They are all in `lib/traffic.ts`.
- **Live traffic** is optional and free to start. Make an account at developer.tomtom.com, copy your key, and put this in `.env.local`:
  ```
  TOMTOM_KEY=your-key
  ```
  Then the roads on the map turn orange and red with what is happening now, and arrival times use it. In December 2026 the free plan covered 50,000 map tiles a day without a card. Check the current limits and terms before you open the site to many people.
- **Reports.** During a real trip, press the triangle to report traffic, a flood, an accident, a closed road or road works. Others see it, and it goes away by itself or when people say it is gone.
- **Weather** comes from the Norwegian Meteorological Institute, free, without a key.
- The other cars in the driving view are not real cars. There are more of them where it is usually busy.

## Tagbo

Add where everyone starts, and Dapit finds places that are fair for all of you. **Let friends add themselves** makes a link. That link works for friends only when Dapit is online: `localhost` is your own computer. Friends need no account, they see each other's area but not the exact spot, and everything is deleted after three days.

## Put it online

1. **GitHub.** Create an empty repository, then in the terminal:
   ```
   git init
   git add .
   git commit -m "First version of Dapit"
   git branch -M main
   git remote add origin https://github.com/YOUR-NAME/YOUR-REPO.git
   git push -u origin main
   ```
2. **Database.** Create a free Postgres database, for example at neon.com, and copy its connection address. Use the "pooled" one if you are offered a choice. It starts with `postgresql://`.
3. **Vercel.** Choose Add New, Project, and pick the repository. Before you press Deploy, open Environment Variables and add:
   - `DATABASE_URL`: the address from step 2
   - `CONTACT_EMAIL`: your email, which the free map search service asks for
   - `ELEVENLABS_API_KEY` and `ELEVENLABS_VOICE_ID` (optional): Dapi's own AI voice
   - `TOMTOM_KEY` (optional): live traffic
   - `RESEND_API_KEY` and `MAIL_FROM` (optional): turns on "Forgot password" and email confirmation. Get the key at resend.com. You need your own domain name there to email everyone, not only yourself
4. Check that `data/cebu-places.json.gz` is in your repository. The live site cannot download it by itself. If it is missing, open the Actions tab on GitHub, choose "Get the places of Cebu", and press "Run workflow". (Or run `npm run places` on your PC, then commit and push.)
5. Press Deploy. The tables are created on the first visit. The online site starts with the 16 real Cebu places, the big list, and no made-up people.
6. **Make yourself admin.** Create your account on the live site. Then, on your PC, copy `.env.example` to `.env.local`, paste the same `DATABASE_URL` in it, and run:
   ```
   npm run make-admin -- you@email.com
   ```
   Clear `DATABASE_URL` in `.env.local` afterwards, or `npm run dev` will change the live data.

Never upload `.env.local`. It holds the key to your database. `.gitignore` already keeps it out.

## The Android app

`ANDROID.md` shows how to make `dapit.apk`, step by step, and how to put the download on both websites. Dapit has to be online first.

## The logo

A map pin that is also the front of a jeepney. Everything is in `public/logo`: `dapit-mark.svg` (only the pin), `dapit-logo.svg` (with the name), `dapit-logo-on-dark.svg` for black backgrounds, and `dapit-mark.png` for apps that do not take SVG. SVG files stay sharp at any size, so use those for printing. Before you register it as yours, let IPOPHL or a lawyer check that nothing similar exists.

## Updating from an older version

1. Stop the app (Ctrl+C in the terminal).
2. In your Dapit folder, delete the folders `app`, `components`, `lib`, `scripts` and `public`. Delete the hidden folder `.next` too, if you see it. **Keep `.data`** (your accounts and listings), `data` (the list of places and Dapi's voice) and `.env.local`, if you have them.
3. Copy everything from the new zip into the folder and choose "Replace" when asked.
4. Run `npm install`, then `npm run fast`. The database upgrades itself the first time you open the site.

   **Coming from version 3 or older:** this also deletes the made-up people (Maria, Ana, "Admin" and the others), their listings and your chats with them. Your own accounts and listings stay, and your oldest account becomes the admin. If you posted something of your own while signed in as Maria or Ana, it goes with them. A copy of everything from before is kept in `.data/before-cleanup`: to go back, delete `.data/db`, rename `before-cleanup` to `db`, and keep `cleaned.txt`.
5. If the site is online, push the change to GitHub. Vercel updates it, and the online database upgrades itself too.

If you changed any code yourself, commit it to Git first. Then you can compare the two versions and bring your changes back.

## The landing page

It is a separate small website in its own zip (`dapit-landing`). Its README shows how to connect it to the app: one line in `settings.js`.

## Before real people use it

- **Turn on email** (step 3), or nobody can reset a forgotten password.
- **Write a privacy notice and terms.** You will hold names, emails and messages. In the Philippines the Data Privacy Act (RA 10173) applies, so read the National Privacy Commission's guidance.
- **Test the directions on real streets, as a passenger.** Landmarks come from OpenStreetMap. Some will be missing or closed, and you can fix those yourself on openstreetmap.org.
- **Have a native speaker check the Bisaya.** The sentences are in `lib/nav.ts`.
- **Look different, stay different.** Do not add other companies' logos, icons, colors or map pictures. Saying "turn left at Jollibee" only names a place people can see, but using its logo is another matter. Before you grow big, ask a lawyer and check the name "Dapit" with IPOPHL.
- **Keep the jeepney fare current.** It is in `lib/site.ts`, as of September 2026.
- **Reports need a person.** Someone has to open the Admin page often.

## When it grows

| Today | Change it when | Change it to |
| --- | --- | --- |
| Photos sit in the database | They pass a few hundred MB | Vercel Blob, Cloudflare R2 or S3. Only `app/api/photos` changes |
| Chat asks for new messages every 3 seconds | Hundreds of people chat at once | A live connection such as Ably or Supabase Realtime. Only `components/Chat.tsx` and `app/api/messages` change |
| Text search with `ilike` | Tens of thousands of listings | Postgres full-text search, in `lib/listings.ts` |
| Every new listing is checked against every alert | More than a few thousand alerts | A background job. Only `tellAlerts` in `lib/notices.ts` changes |
| Directions come from a free service run by OpenStreetMap volunteers | Before you earn money with the site, or at more than one route a second | Your own OSRM server or a paid one. Set `ROUTER_URL`, or change `findRoute` in `lib/route.ts` |
| Every place in Cebu sits in memory | You cover the whole Philippines | A search service such as Typesense or Meilisearch. Only `lib/atlas.ts` changes |
| Tagbo asks the same free road service for everyone's travel times | Together with directions, above | The same change covers both: `findMiddle` in `lib/meet.ts` uses `ROUTER_URL` too |
| Free address search | More than one search a second | A paid geocoder. Only `app/api/geocode` changes |

**Credits you must keep.** Streets: © OpenStreetMap contributors, served by OpenFreeMap. The list of places: Overture Maps Foundation, overturemaps.org, which combines open data from Meta and Microsoft (CDLA Permissive 2.0), Foursquare (Apache 2.0) and others. Both credits are already on the map, in the small i button. Dapi's voice: Kokoro-82M by hexgrad (Apache 2.0). English pronunciation: espeak-ng through the phonemizer package (GPL 3), which runs only on your server. Weather: MET Norway (CC BY 4.0), named in the Cebu right now card. Live traffic, if you turn it on: TomTom, named in Directions. The driving view uses three.js (MIT). Font: Hanken Grotesk (SIL Open Font License).

The photos in `public/places` come from Wikimedia Commons and Wikipedia, made smaller. Each one shows its photographer and license in the app. They are listed in `lib/favorites.ts`.
