# Angel Collection — standalone shop (GitHub Pages)

A free static website for Mama's boutique in Mikocheni, Dar es Salaam.
No Muse bar, no sign-in, no install needed to shop.

## Files
- `index.html` — the shop page (Swahili first, English toggle)
- `app.js` — shop, cart, checkout, owner area, PWA install
- `images.js` — the real product photos + M-Pesa QR, embedded (self-contained)
- `products.json` — the live product list + shop settings (this is what customers see)
- `manifest.json`, `sw.js`, `icon.svg` — "Weka app" (Add to Home Screen)

## How customers buy
Browse → add to cart → checkout (name, phone, town/city, full address) →
send the order on WhatsApp → Mama replies with the TOTAL (dress + delivery;
delivery is NOT free) → customer pays that total with M-Pesa (QR or
50612917, ANGEL COLLECTION MIKOCHENI — works from any network or bank) →
customer confirms payment on WhatsApp → Mama sends the dress.

## How Mama manages the shop
- ONE link only — the same link customers use.
- Tap the "Angel Collection" name at the top 5 times quickly → lock screen.
- First time she sets her own 6-digit PIN. After that: fingerprint/face
  (where the phone supports it) or the PIN. 5 wrong tries = 15-minute lockout.
- If she forgets her PIN: type the secret word in the plain box under the
  numbers (no label on purpose) and set a new PIN. Only the word's hash is
  stored in `app.js` — the word itself is never in this repo.
- She edits products in the owner area. Because Google Sheets is not
  connected yet, edits are sent to Collin on WhatsApp (one tap) and he puts
  them in `products.json`; GitHub Pages rebuilds in a minute or two and
  customers see them. Once Google Sheets is connected, the site can read the
  product list live from the Sheet instead.

## Discounts (Punguzo)
Mama can set a sale price or a discount % on any product in the owner area
(edit product → "Bei ya punguzo" or "Punguzo %"). The shop then shows the
old price struck through, the sale price, a "-20%" badge, and a "Punguzo"
filter appears. No discounts are applied to start with — only the black
ruffle gown has a real price (TZS 525,000); everything else is
"Bei: uliza WhatsApp". Never invent sale prices.

## Updating products (for Collin / Muse)
Edit `products.json` and push. Prices: only the black ruffle gown has a
stated price (TZS 525,000); the rest show "Bei: uliza WhatsApp" — never
invent prices. No fake reviews, no opening hours.
