# Make the Android app (dapit.apk)

An Android app is a file that ends in `.apk`. For a website like Dapit, you do not have to write an app from zero. The file is a small shell that opens your **live** website full screen, with its own icon and no address bar. Google calls this a Trusted Web Activity.

The good part: when you update the website, the app is updated too. You only make a new file when the name or the icon changes.

**You need first:** Dapit online, with an address that starts with `https://` (README.md, "Put it online"). It does not work with `localhost`, because that is only your own computer.

## 1. Make the file (about 10 minutes, free)

1. Open **https://www.pwabuilder.com**. Paste the address of your **app** (not the landing page) and press **Start**. It reads `app/manifest.ts`, where the name and the icons already are.
2. It shows a report. Suggestions are fine to skip. Press **Package for stores**, then choose **Android**.
3. Look at these settings before you continue:
   - **Package ID:** the name Android knows your app by, for example `app.dapit.cebu`. Choose well: you can never change it later.
   - **App name** and **Short name:** `Dapit`.
   - **Signing key:** let it create a **new** one.
4. Press **Generate** and download the zip. Unzip it. Names can differ a little, but inside are:

| File | What it is |
| --- | --- |
| a file ending in `.apk` | The app. This is what people download |
| a file ending in `.aab` | The same app, only for the Google Play store |
| `assetlinks.json` | The proof that the app and the website are both yours |
| `signing.keystore` and `signing-key-info.txt` | Your key and its passwords |

**Save the key and its passwords in two safe places, and never put them on GitHub.** Android accepts an update only when it is signed with the same key. Lose it, and everybody has to delete the app and install it again.

## 2. Remove the address bar

Without this step the app works, but it shows a browser bar on top.

1. Open `assetlinks.json` with Notepad. You need two things: `package_name`, and the long code in `sha256_cert_fingerprints` (32 pairs with `:` between them).
2. In Vercel, open your app, then Settings, Environment Variables, and add:
   - `ANDROID_PACKAGE`: the package name
   - `ANDROID_SHA256`: the long code
3. Redeploy. Then open `https://YOUR-APP/.well-known/assetlinks.json`. You should see both values. An empty `[]` means one of them is missing or has a typo.

## 3. Put the download on your websites

1. Rename the `.apk` to `dapit.apk` and put it in the folder of the **landing page**, next to `settings.js`.
2. In `settings.js` write `window.DAPIT_APK = "dapit.apk";` and push it to GitHub.
3. For the button inside the app (Help, "Get the Android app"), add one more variable in Vercel: `ANDROID_APK` = `https://YOUR-LANDING-PAGE/dapit.apk`, and redeploy.

## 4. Try it on your own phone first

1. Open your landing page on the phone and press **Download for Android**.
2. Open the file. Android asks if this browser may install apps. Allow it for this one.
3. It may warn that it does not know the app. That is normal for a new app outside the Play store.
4. Check: no address bar, the icon, Find me, the microphone, and a short trip as a passenger.

## Something is wrong?

| What you see | Why |
| --- | --- |
| An address bar on top | Step 2. Check the address, then delete the app and install it again |
| "App not installed" | An older one with a different key is on the phone. Delete that one first |
| PWABuilder cannot find the manifest | Open `https://YOUR-APP/manifest.webmanifest`. If you do not see text with "Dapit" in it, the site is not online yet |

## A newer version of the file

Go through step 1 again, with the **same package ID**, a **higher version number**, and **your saved key** (choose "Use mine").

## Google's new rule in 2027

Google is starting to ask who made an app, also for apps from your own website. It began on September 30, 2026 in Brazil, Indonesia, Singapore and Thailand, and Google says the rest of the world follows in 2027, without an exact date yet. From then on you can choose:

- **Full:** you show an ID to Google once, and everybody can install it as before.
- **Limited, for students and hobbyists:** free and without an ID, for a small number of phones.
- **Do nothing:** people can still install it, but through extra steps with warnings.

Read the current rules before you share the app widely: https://developer.android.com/developer-verification

## Not ready for all this?

It also works without a file. Open Dapit in Chrome on Android, press the three dots, and choose **Add to Home screen** or **Install app**. You get the same icon and the same full screen.
