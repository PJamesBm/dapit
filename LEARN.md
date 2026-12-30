# How Dapit works

Read this with the code open beside it. Each part names the file to look at.

## The big idea

A website like this has three layers.

1. **The browser** shows things and reacts to taps. These files start with `"use client"`.
2. **The server** decides things: who you are, what you may see, what gets saved.
3. **The database** remembers things.

The rule that matters most: **never trust the browser.** Anyone can change what their browser sends. So the server checks everything again, even if the form already checked it.

## The folders

| Folder | What is in it |
| --- | --- |
| `app/` | One folder for each page. `app/saved/page.tsx` is the page at `/saved` |
| `app/actions/` | What happens when someone presses Save, Send or Delete |
| `app/api/` | Addresses that answer with data instead of a page |
| `components/` | Pieces of screen used on many pages |
| `app/jeep.css`, `map.css`, `go.css`, `tagbo.css`, `motion.css` | The look of the menu, of the map, of driving, of Tagbo, and everything that moves |
| `lib/` | The thinking: search, ranking, trust, accounts, database |
| `scripts/places.mjs`, `data/` | Downloads every place in Cebu, and the list it makes |

## Follow one search

You type "barato nga kwarto duol sa Lahug".

1. `lib/understand.ts` reads the sentence. It looks for words it knows, takes each one out, and writes down what it means: *barato* is "cheapest first", *kwarto* is "rooms", *duol sa Lahug* is a circle around Lahug. Whatever is left over becomes a normal text search.
2. The result is one object called `f` (filters), kept in `components/Explore.tsx`. `partsOf` turns it into the yellow buttons on top of the results that you can take away.
3. When `f` changes, the browser asks the server for `/api/listings?kind=stay&sort=price_asc&near=...`.
4. `lib/filters.ts` turns that address back into filters. Anything strange is ignored.
5. `searchListings` in `lib/listings.ts` builds the database question piece by piece. At the same time, `lib/atlasSearch.ts` looks through every place in Cebu.
6. The answer goes to the panel and the map together, so they always match.

There is no AI in step 1. It is a list of words, so it is free, fast, and you can fix it when it gets something wrong.

**Try it:** open `lib/understand.ts`, find the line with `barato`, and add another word that means cheap. Then search with your word.

## Every place in Cebu

Google Maps does not let you copy its places. So Dapit uses **Overture Maps**: a free, open list of about 99 million places, made by companies like Meta, Microsoft, Foursquare and TomTom. You may use it in your own product, even one that earns money, as long as you name them.

1. **Getting it: `scripts/places.mjs`.** The whole world is many gigabytes, but the files are sorted by area. The end of each file has a list of contents that says which piece covers which area. So Dapit reads that list first, and then downloads only the pieces that touch Cebu. The outline of the province is in `lib/cebu.mjs`.
2. **Searching it: `lib/atlas.ts`.** 50,000 places sounds like a lot, but it fits in memory, and looking through all of them takes a few hundredths of a second. When you type "bayfront hotel north reclamation", every word gets a weight. Rare words count more: "bayfront" says much more than "hotel". So the right hotel wins, even when one of your words is not in its name. `closest` fixes small spelling mistakes.
3. **Kinds of places: `lib/placeTypes.ts`.** The words *botika*, *gasolinahan* and *simbahan* are in the `wanted` list there. This file also has the icon of each group.
4. **Drawing it: `loadPlaces` in `components/MapView.tsx`.** Each time the map stops moving, the browser asks only for the part you see. The map itself hides names that would overlap.
5. **Making it yours: `pageFor` in `app/actions/social.ts`.** A place from the list has no page on Dapit. The first time someone saves or reviews it, it gets one. After that it can have reviews, like any listing.

**Places in the wrong town.** The list said Kawasan Falls was in the middle of Cebu City. `lib/tidy.ts` catches this: when the name or the address says Badian and the pin stands in the city, 60 km away, the place is hidden. It is better to miss one place than to send somebody to the wrong end of the island. The same file hides twins, the same shop listed twice.

The honest part: open lists have mistakes. Some places closed, some have a wrong category, some new ones are missing, and there are no photos, opening hours or star ratings. That is where your users come in: every review and every report makes Dapit better than the list it started from.

**Try it:** in `lib/placeTypes.ts`, add a line to `wanted` for something people in Cebu search for, such as *lugawan* or *vulcanizing*. Then search for it.

## One list for everything: `lib/kinds.ts`

The old version had Eat, Stay and Work written in more than ten files. Now there is one list, and everything reads it: the big buttons under the ask bar, the icons on the pins, the form, the search, the details page.

**Try it:** add a "lost" kind for lost and found. Copy the whole `event` block, paste it below, and change:

```ts
lost: { ...the same boxes..., sign: "Lost", one: "Lost and found", many: "lost things", icon: "M12 21s7-6.5 7-12a7 7 0 1 0-14 0c0 5.5 7 12 7 12zM12 6v4M12 13v.5", words: "lost|found|nawala|nakaplagan" },
```

Save, open `/post`, and it is there, with its own button (add it to `board` in `components/Explore.tsx` too). The `icon` is a drawing written as a path: letters are moves of a pen, numbers are where it goes. You did not touch any other file. This idea is called a **registry**, and it is why Dapit can keep growing.

## The menu is a jeepney

When you get on a jeepney, you say where you want to go. Dapit works the same way, so its menu is one.

| Part | What it does | Where |
| --- | --- | --- |
| The windows | One button each, with a picture **and** a word | `links` in `components/Header.tsx` |
| The windshield | You: sign in, your listings, settings | the same file |
| The side | Where you type. The map page puts its ask bar in there | `createPortal` in `components/Explore.tsx` |
| The headlight | Press it and talk | `speakIt` in the same file |
| The sign on the roof | The name, and Help | `components/Help.tsx` |

There is no picture of a jeepney anywhere. It is made of plain boxes in `app/jeep.css`: a yellow box, dark boxes for windows, circles for wheels. The slanted windshield is one line, `clip-path`, which cuts a corner off a box. That keeps it sharp on every screen, and it weighs almost nothing.

It moves for a reason too. When you open another page, `going` in `Header.tsx` is true for 0.9 seconds: the wheels turn, and it pulls off.

**Try it:** in `jeep.css`, find `.side` and change the white stripe to red. Or add a window: one more line in `links`.

## The logo

"Dapit" means place, and the sign for a place is a pin. Look again and it is also the front of a jeepney. One shape, two meanings: that is what people remember.

It is one drawing in `components/Logo.tsx`: a yellow outline, two windows, two lights, three lines. The test for a logo is small, not big: if you still know it at 16 pixels, on the tab of the browser, it is good. That is why it has so few parts.

Android cuts icons into circles, squares or drops, so `app/manifest.ts` names three kinds: `any`, `maskable` (with extra space around, so nothing important is cut) and `monochrome` (one color, for phones where all icons follow the wallpaper).

## The beta note

`components/Beta.tsx`. It says what is not good yet, before people find out by themselves. That is honest, and it works: people forgive a problem you told them about. Pressing the button writes `beta = 1` in `localStorage`, a small memory in the browser, so the note comes only once on every device. To see it again, open Dapit in a private window. When Dapit is ready, delete one line in `Header.tsx`: `<Beta />`.

## Made for people who do not use apps much

Think of your lola, or a driver with one free hand. These rules are in the whole app:

1. **Every button has a word.** A picture alone is a guess. "Find me" is clearer than a circle with a dot.
2. **Things stay where they are.** The menu is in the same place on every page, and it comes along when you scroll.
3. **The first time, Dapit asks first.** "Kumusta! What do you need?" with big buttons. After that it only shows when you press the ask bar. Look for `hello` in `Explore.tsx`.
4. **You do not have to type.** Press the headlight and say it.
5. **Help is always on the roof**, and says in one line what every button does. It also has **Bigger letters**.

Bigger letters is one line of CSS: `[data-big="1"] { font-size: 118%; }`. It works because sizes are written in `rem`, which means "compared to the size of the page's letters", and not in pixels.

**Try it:** give your phone to somebody who has never seen Dapit. Ask them to find a pharmacy, and say nothing. Where they stop and look, there is your next improvement. No tool finds problems better than this.

## The first screen

You see the map, the jeepney, and three buttons at the side. Everything else opens under the jeepney when you ask for something.

The pins you see first come from `shelves` in `lib/listings.ts`. A trip or a save counts 3 points, a good review adds more, and simply opening a place adds a little. The number of opens and trips is stored for each place and day, never with a name, so Dapit knows what is popular but not who went where.

When a place is new and nobody has gone yet, the 16 Cebu places in `lib/favorites.ts` fill it. Their photos are free ones from Wikimedia, kept in `public/places`. Free does not mean "no rules": the license asks us to name the photographer, so `Credit` in `components/ui.tsx` shows the name under the photo. Keep that line.

**Try it:** put a photo of your own in `public/places` and use it for a new place in `lib/favorites.ts`.

## The look

Black roads with a yellow line, on white. That is the whole idea, and it comes from what Dapit is about: the way to a place. The main roads on the map, the road under the jeepney on the other pages and the lines in Tagbo are all the same thing. Three rules keep it clean:

1. **Yellow means one thing: this matters.** The page you are on, what you searched for, the Directions button. When everything is yellow, nothing is.
2. **Black is for what you press or picked.**
3. **All else is white or grey.** The photos and the map bring the other colors.

The colors have names at the top of `app/globals.css`, such as `--yellow` and `--ink`. Every page uses the names, so one change there changes the whole site.

**Try it:** change `--yellow` to `#7be0ad` and save.

## The map

`components/MapView.tsx` draws it with MapLibre. Streets come from OpenFreeMap, and the colors are ours, in `lib/mapStyle.ts`. It has two sets: light and dark.

Look at the function `tidy()`. When two price tags would overlap, it turns the lower-ranked one into a dot. Places without a price are not tags: they are small icons drawn in the map itself (the `named` layer), so the map hides names that have no room.

**Try it:** change a `water:` color in `lib/mapStyle.ts` to another color and save.

## "Best for you"

`lib/match.ts` gives each listing points:

- up to 40 for being near your home, school or work
- 25 for fitting your budget or pay
- 20 for food or job types you like
- a few for good reviews and a verified owner

There is no AI here. It is adding and subtracting, which means the site can always say *why* something is on top.

**Try it:** change the 40 to 5, start practice mode, sign in as Ana, and watch the order change.

## Tagbo: a fair place in the middle

Everybody knows the group chat: "Asa ta?" "Bahala mo." Tagbo answers it. The thinking is in `lib/meet.ts`, about 60 lines.

1. **What is fair?** Not the exact middle on the map: one friend may sit in traffic while another has an empty road. Dapit looks at the friend with the **longest** trip and makes that trip as short as it can. That is `fair` in the file: 65% for the longest trip, 35% for the average.
2. **Where to look.** It lays a grid of 15 by 15 points between everyone, and keeps the fairest one.
3. **Which places.** It takes the restaurants (or cafes, malls, beaches) around that point from the big list, and only one for every few streets, so you get real choices.
4. **How long, really.** One question to the road service gives every friend's trip to the best 24 places at once. That is called a **table**. Then the usual traffic of that hour is added.

When you share it, friends open a link and add themselves. There is no account, so how does Dapit know which one is you? The first time, your browser gets a long random **secret** and sends it along with every change. The others see only your area, because the server never sends them your exact spot. Look at `readMeet`.

**Try it:** in `lib/meetTypes.ts`, add a line to `wants`, such as `study: { label: "Study", types: /library|coworking/ }`. Add `"study"` to the `Want` type above it, and it is on the page.

## Directions with landmarks

Four steps, in `lib/route.ts` and `lib/nav.ts`:

1. **The road.** A free service answers "how do I get from A to B" with a line and a list of turns.
2. **The landmarks.** We read the shops, schools and churches along that line from the same map tiles you see on screen.
3. **The choice.** For every turn, `landmarkFor` gives points to each place nearby. Famous names like Jollibee get the most, far places lose points. The winner must be close enough to see.
4. **The words.** Is the landmark before the corner, at it, or after it? On the left or the right? `makeCues` turns that into sentences, and decides how many meters early each one is said.

Knowing left from right is the fun part. We split the distance to the landmark in two: how far *along* our road, and how far to the *side*. A positive side number means right.

**Try it:** open `lib/nav.ts`, find `Okay, let's go to`, and change what Dapi says. Then add your favorite places to the `famous` list.

While driving, `components/Go.tsx` runs a function called `beat` about 60 times a second. It moves you, turns the camera, and checks if a sentence is due. If your GPS is off the road 4 times in a row, it asks for a new way.

## The road you see while driving

It is drawn by two programs in the same picture.

1. **The city: `driveStyle` in `lib/mapStyle.ts`.** The same free map tiles as before, but the roads get their **real width in meters**. First the sidewalks, then the asphalt on top, then the paint: white at the sides, dashes between the lanes, a yellow double line in the middle. Houses stand up as tall as the map says, with windows and roofs.
2. **You: `lib/scene.ts`.** Three.js adds what stands and moves on that road: your jeepney, car, motorcycle or bike, the yellow way in your lane, the arrow painted before a turn, lamps, trees where the map says park, and the other cars. Everything is made of simple boxes in the function `vehicle`.
3. **The light: `sunAt` in `lib/sky.ts`.** It calculates where the sun is over Cebu right now. Up: day. Low: dusk. Gone: night, with lit windows and headlights.

Hundreds of lamps and trees cost almost nothing, because of a trick called **instancing**: "draw this one tree, at these 400 spots", in a single go. And everything farther than about a kilometer does not exist yet. It is built while you drive.

**Try it:** open `/go?light=dusk`, start a preview, and compare it with `light=night`. Then find `kind === "jeepney"` in `scene.ts` and give your jeepney another color.

## Traffic without a traffic service

`lib/traffic.ts`. The free road service answers as if every road were empty, so it said "1 hour 11" for a trip that takes much longer at 5 in the afternoon.

1. **How busy is it?** `week` is a list of 24 numbers, one for each hour, from 0 (empty) to 1 (worst). Saturday and Sunday have their own.
2. **How fast can you go?** `speeds` says it for the city, the towns around it and the rest of the island: empty road and worst hour.
3. **Which road?** `busyRoads` are the ones everybody complains about.
4. **Drive it in your head.** `drive` goes through the route in pieces of 500 meters, *with the clock running*: leave at 4:30 and the last pieces are already in rush hour.
5. **When should you leave?** `departures` does the same for every half hour. Those are the bars.

These are usual days, not today. The screen says so, and so should you when you show it to people. With a TomTom key, `lib/live.ts` replaces the guess with what is happening now.

**Try it:** you know these roads. Change the numbers in `busyRoads` until the times feel right for a trip you make often.

## A voice that sounds like a person

1. **The words come first.** `makeCues` in `lib/nav.ts` has two or three ways to say each thing, the way a friend in the next seat would: "Watch for the Petron, it's coming up on your right." Reading the same sentence every time is what makes a voice sound like a machine.
2. **From letters to sounds.** `scripts/sounds.mjs` turns a sentence into phonetic signs. English words go through a pronunciation library. Bisaya words and local names go through our own rules, because an English reader says "bunny lad" for Banilad.
3. **From sounds to speech.** `scripts/voice.mjs` runs the speech model. It is a separate small program, so the website stays fast while it works. `lib/voice.ts` starts it and passes sentences to it.
4. **On time.** While you drive, the next three sentences are already being made (`prepare` in `lib/speaker.ts`). An answer to your question jumps to the front of the line.

**Try it:** you speak Bisaya better than any program. Read the Bisaya sentences in `lib/nav.ts` and fix what sounds strange. If a word is stressed wrong, add it to `stress` in `scripts/sounds.mjs`, then listen: `npm run voice -- "Liko sa wala dinhi."`

## Talking back

"There's a Jollibee here, do I turn right?" There is no AI service behind the answer. That is on purpose: a chatbot can make things up, and a wrong yes on the road is dangerous. `lib/ask.ts` does this instead:

1. `places` looks for the Jollibee you mean, only beside the road you are on. It knows that phones sometimes write "jolly bee".
2. It checks if one of your real turns is right there, and if it goes the way you said.
3. Both are true: "Yes, turn right just after it." The turn is at a later Jollibee: "No, not this one. We turn right at the next Jollibee." You left the route: it says so, instead of guessing.

It also understands "is there traffic?", "how far?", "what's next?", "what street is this?", "is there a gas station?" and "did I miss the turn?", in English and Bisaya.

**Try it:** add your own question near the end of `answer`. For example, when someone says "I'm hungry", let it name the next food place on the road.

## One bug worth remembering

Version 6 crashed with "Style is not done loading" when the dark map was on. The map was told to change its look, and one line later to hide a layer, while the new look was still loading. The fix is one small flag, `styled` in `components/MapView.tsx`: false while the look loads, true when it is in, and everything else waits for it. Most bugs like this are about **order**: two things that each work, but not at the same moment.

## What makes it fast

Measure first, then change. I timed the old and the new version the same way, and the surprise was: the finished app was already quick. The slow part was `npm run dev`, which builds every page the moment you open it. On my machine the map opened in 4.6 seconds that way, and in 1.6 with `npm run fast`.

- `instrumentation.ts` reads the big list when Dapit starts, so the first visitor does not wait for it.
- Big libraries come only when needed. The 3D one is loaded when somebody drives, never on the first screen. Look for `import("@/lib/scene")`.
- The driving view counts its own pictures per second. Below 26, it draws a little less sharp, so an older laptop keeps up.

## Animations

The rule here: **a movement must tell you something.** The panel drops down from the jeepney, so you know where it came from. A pin grows when you choose it, so your eye finds it.

1. **CSS**, in `app/motion.css`. Each `@keyframes` describes one movement: `pinin` is a pin appearing, `growup` is the panel, `rise` is a row of results.
2. **On the map**, in `MapView.tsx`. Look for `fly` (the camera travels to a place), `ripple` (the ring around it) and `--wait`: pins appear in a wave, because each one waits longer the farther it is from the middle of the screen.

**Try it:** in `motion.css`, change `scale(0.5)` in `pinin` to `scale(4)`.

Some people get dizzy from movement. If your computer has animations turned off, Dapit keeps still too. "Less movement" in Help changes that.

## Fair price

`fairPrice` in `lib/listings.ts` compares a room with similar ones within 3 km. It uses the **median**, the one in the middle when you line them up by price. An average would be pulled up by one very expensive condo. With fewer than 4 rooms to compare, it says nothing.

## Alerts

When someone posts a listing, `tellAlerts` in `lib/notices.ts` runs each saved search again, but only against that one new listing. It runs inside `after()`, which means "send the page first, do this next", so the person posting never waits.

## Accounts

`lib/auth.ts` handles these.

- **Passwords are hashed.** A hash is a one-way scramble. To check your password, the server scrambles what you typed and compares the two results. The hash cannot be turned back into the password.
- **Sessions.** After you sign in, your browser gets a long random code in a cookie. `httpOnly` means scripts on the page cannot read it.
- **Limits.** `tooMany()` counts tries, so nobody can guess passwords all day.

## Keeping people honest

- `lib/trust.ts` calculates the trust score, and profiles show every line of it.
- You can review a landlord or employer only after **both** of you have sent a message. See `haveTalked` in `lib/listings.ts`. Food places, events and places to visit are open to everyone: see `openReviews` in `lib/kinds.ts`.
- New accounts can post 3 listings in their first week, because scammers post many at once. See `saveListing` in `app/actions/listings.ts`.
- Three different people reporting one listing puts a warning on it. An admin decides the rest.
- Owners can hide the exact spot of a room. The server moves the public point by 80 to 200 meters, and other people's browsers never receive the real one.
- Street notes fade out when three more people say "not anymore" than "still true".
- Password links work once and only for an hour. The database keeps a fingerprint of the link, not the link. See `lib/mail.ts`.
- Your saved places are private, and they stay out of the page address, so sharing a link does not share your home.

## Two attacks this code stops

**SQL injection.** Someone types database commands into a search box. We never glue typed text into a query. It travels separately as `$1`, `$2`. See `lib/db.ts`.

**Script injection (XSS).** Someone names their listing `<script>...</script>`. React shows it as plain text instead of running it. Avoid `dangerouslySetInnerHTML` and you keep that protection.

## Six things to change yourself

From easiest to hardest:

1. The site name, in `lib/site.ts`.
2. A real place you love, in `lib/favorites.ts`. Copy a line, change the first number to something like "my-1", and find the coordinates on openstreetmap.org.
3. Add your barangay to the list of areas, also in `lib/site.ts`. Right-click a place on openstreetmap.org and choose "Show address" to get its coordinates.
4. Add a cuisine or a kind of street note, in `lib/options.ts`. The filter and the form both pick it up.
5. Change the main color: `--yellow` in `app/globals.css`.
6. Add a "pets allowed" choice for rooms. You will touch `lib/types.ts`, `components/ListingForm.tsx`, `app/actions/listings.ts`, and the facts list in `app/listing/[id]/page.tsx`. When you finish that, you understand how the whole app fits together.

**Changing the database:** add a new entry at the end of the list in `lib/schema.ts`. Never edit an old entry, because databases that already ran it will not run it again.
