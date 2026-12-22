# Want List

A personal wishlist web app. Keep track of things you want to buy, wait for sales, save up, or keep them aside while you decide.

## What's inside

| File | What it does |
|---|---|
| `index.html` | The page itself |
| `styles.css` | The look |
| `app.js` | Everything the app does, including the gallery and keyboard shortcuts |
| `cloud.js` | Google sign-in and saving each person's list to Firebase |
| `privacy.html`, `terms.html` | Privacy and terms pages |
| `manifest.webmanifest`, `icons/` | Lets people add the app to their phone's home screen |
| `api/preview.js` | A small Vercel function that reads a product link and returns its photo, name and price |
| `favicon.svg` | The heart icon in the browser tab |

Vercel hosts all of this for free. It runs the `api` folder as a function by itself, with no build settings and no package.json needed.

## Product photos, names and prices

When you paste a product link, the app asks `/api/preview` to read the store page and fill in the details. Most stores share this information, but some (often Amazon and Myntra) block automated requests. When that happens, the function asks Microlink (microlink.io, free for about 50 lookups a day) for the photo. If nothing comes back, type the name and price yourself. You can also paste a photo link under **More details → Photo link**: right-click the product photo and choose "Copy image address".

Store icons come from Google's public favicon service.

## Keyboard shortcuts

N add a find · / search · J / K next or previous find · Esc close the find · V list or grid · 1–5 switch tabs · F my finds · W wardrobe · H keepsakes · C sale calendar · G gallery · B bought · S settings · T top bar or side bar · D light or dark · ? all shortcuts

## Light and dark

Use the moon or sun button at the top, press D, or choose Light, Dark or Auto in Settings. Auto follows your device.

## Where your data lives

People sign in with Google. Each person's list is saved in Firebase (Firestore) under `users/{their id}`, so it's the same on their phone and laptop, and the Firestore rules let only them read it. Uploaded photos are kept as small separate documents. A copy stays on the device, so the app opens quickly and works offline.

To try the app without signing in (one device only), open it with `?local=1` on the end of the address.

## Sale dates

The sale calendar starts with the usual Indian sale seasons, using estimated dates. Edit them in **Sale calendar** once the real dates are announced.
