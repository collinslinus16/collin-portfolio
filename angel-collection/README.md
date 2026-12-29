# Angel Collection — standalone shop (GitHub Pages)

A free static website for the Angel Collection boutique in Mikocheni,
Dar es Salaam. No Muse bar, no sign-in, no install needed to shop.
Live: https://collinslinus16.github.io/collin-portfolio/angel-collection/

## Files
- `index.html` — the shop page (Swahili first, English toggle)
- `app.js` — shop, cart, checkout, owner area, PWA install
- `images.js` — the real product photos + M-Pesa QR, embedded (self-contained)
- `mpesa-qr.jpg` — the M-Pesa TIPS QR code (also embedded in images.js)
- `products.json` — fallback product list + shop settings (only used if the
  Google Sheet cannot be read)
- `manifest.json`, `sw.js`, `icon.svg` — "Weka app" (Add to Home Screen)

## How customers buy
Browse → add to cart → checkout (name, phone, town/city, full address).
The M-Pesa payment box is shown right there in the cart, BEFORE the
WhatsApp order button: QR code, number 50612917, ANGEL COLLECTION
MIKOCHENI, works from all networks and banks (TIPS). The customer sends
the order on WhatsApp → Angel Collection replies with the TOTAL
(dress + delivery; delivery is NOT free) → customer pays that total
with M-Pesa → customer confirms payment on WhatsApp → Angel Collection
sends the dress. The customer never pays before the total is confirmed.

## How the shop is managed — Google Sheet (live)
Product list: "Angel Collection Products" Google Sheet, owned by Collin's
Google account, shared with Mama as editor:
https://docs.google.com/spreadsheets/d/1oBkIdGLPD3CuEDkZrniJRUTGgQqcaGDyUureDGmDewY/edit
- Tab "Products": photo URL, name, category (Women/Men/Children/Shoes),
  price in TZS (blank = "Bei: uliza WhatsApp"), sizes, stock, video URL,
  sale price, discount %, Mpya (new) flag, descriptions, size note.
- Tab "Settings": key/value rows (tiktokUrl for the TikTok LIVE button).
- The site reads the Sheet LIVE (gviz). When Mama edits a row in the
  Google Sheets app on her phone, the shop updates by itself in a few
  minutes. If the Sheet cannot be read, the shop falls back to
  `products.json`. Nobody needs to send changes to Collin any more.

## Owner area (one link only — the same link customers use)
- Tap the "Angel Collection" name at the top 5 times quickly → lock screen.
  (pointerdown + click, 3-second window, touch-action manipulation —
  works at normal human tapping speed.)
- First time she sets her own 6-digit PIN. After that: fingerprint/face
  (where the phone supports it) or the PIN. 5 wrong tries = 15-minute lockout.
- If she forgets her PIN: type the secret word in the plain box under the
  numbers (no label on purpose) and set a new PIN. Only the word's SHA-256
  hash is stored in `app.js` — the word itself is never in this repo.
- In the owner area she sees the live product list and a button that opens
  the Google Sheet to edit it. Settings (TikTok link, change PIN, change
  secret word, fingerprint) are in the owner Settings tab.

## Discounts (Punguzo)
The owner can set a sale price or a discount % on any product in the Sheet
("sale price" or "discount %" columns). The shop then shows the old price
struck through, the sale price, a "-20%" badge, and a "Punguzo" filter
appears. No discounts are applied to start with — only the black ruffle
gown has a real price (TZS 525,000); everything else is
"Bei: uliza WhatsApp". Never invent sale prices.

## Branding
The shop uses only the business name "Angel Collection" everywhere —
customer-facing text and owner-area labels. No family nicknames, no
personal names as the business name. (The GitHub Pages address still
contains the account name; a custom domain is the only way to change
that, and no domain has been bought.)

## Updating the site (for Collin / Muse)
Edit the files here and push to `collinslinus16/collin-portfolio`,
folder `angel-collection/`, branch `main`. GitHub Pages rebuilds in a
minute or two. Prices: only the black ruffle gown has a stated price
(TZS 525,000); the rest show "Bei: uliza WhatsApp" — never invent
prices. No fake reviews, no opening hours.
