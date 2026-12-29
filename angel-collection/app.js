/* Angel Collection — standalone shop (GitHub Pages, no server).
   Swahili first, English toggle. Orders go to WhatsApp; payment is M-Pesa
   AFTER Mama replies with the total (dress + delivery). Delivery is not free.
   Owner area: tap the shop name 5x -> 6-digit PIN (hashed, device-local),
   fingerprint via WebAuthn where supported, 5 wrong tries = 15-min lockout.
   The secret-word reset box is unlabeled on purpose; only its SHA-256 hash
   is stored here — the word itself is never written in this file. */
'use strict';
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const WA_SHOP = '255713626943';
const WA_COLLIN = '14379922993';
const SECRET_WORD_HASH = '5c3a0e12da8dc9c702f30cf24c20165512a4c1851081e0d814535a31e1c9a8e6';
const LS = { lang: 'ac_lang', cart: 'ac_cart_', account: 'ac_account', pin: 'ac_owner_pin', cred: 'ac_owner_cred', lock: 'ac_owner_lock', draft: 'ac_owner_draft' };

const STRINGS = {
sw: { install: 'Weka app', cart: 'Kikapu', heroTitle: 'Vaa kama malkia', heroSub: 'Nguo za kike, kiume na watoto — na viatu. Kutoka Uturuki, Dar es Salaam. Nunua mtandaoni, lipa kwa M-Pesa.', shopNow: 'Anza kununua ↓', tiktokLive: 'Tazama LIVE TikTok', searchPh: 'Tafuta gauni, nguo au viatu…', emptyTitle: 'Bado hakuna bidhaa hapa', emptySub: 'Bidhaa mpya zinakuja — rudi tena hivi karibuni.', aboutTitle: 'Kuhusu duka', aboutText: 'Angel Collection ni duka la nguo za kike, kiume na watoto, na viatu — kutoka Uturuki. Tunapatikana Mikocheni kwa Nyerere na Mwenge TRA, Dar es Salaam. Tunatuma delivery Tanzania nzima na nchi jirani.', callUs: 'Tupigie:', footerNote: 'Nunua mtandaoni • Lipa kwa M-Pesa • Delivery Tanzania nzima', shop: '🛍️ Duka', myCart: 'Kikapu changu', cartSub: 'Bidhaa zako zimehifadhiwa hapa. Oda inatumwa kwa WhatsApp, Mama anajibu na jumla (gauni + delivery), halafu unalipa kwa M-Pesa.', cartEmptyTitle: 'Kikapu chako kiko wazi', cartEmptySub: 'Chagua gauni unalopenda na uweke kikapuni.', total: 'Jumla', yourDetails: 'Taarifa zako', fName: 'Jina lako', fPhone: 'Namba ya simu (WhatsApp)', fTown: 'Mji / eneo lako', fTownPh: 'Mf. Dar es Salaam, Arusha, Mwanza…', fArea: 'Anwani kamili ya delivery', fAreaPh: 'Mf. Mikocheni, Rose Garden Road — namba ya nyumba, mlango wa…', sendWa: 'Tuma oda kwa WhatsApp', payMpesa: 'Lipa kwa M-Pesa', waitTotal: '⚠️ SUBIRI KWANZA — Mama atajibu WhatsApp na jumla ya mwisho (bei ya gauni + delivery). Delivery si bure. Lipa jumla hiyo tu, si bei ya gauni peke yake.', mpesaScan: 'Scan QR hii au andika namba — inafanya kazi kutoka mitandao yote na benki.', mpesaNote: 'Lipa kutoka mitandao yote na benki — si Vodacom tu.', iPaid: 'Nimelipa — Thibitisha WhatsApp', backShop: 'Rudi dukani', addCart: 'Weka kikapuni', ownerTitle: 'Eneo la mwenye duka', ownerSub: 'Hapa unaongeza na kubadilisha bidhaa. Mabadiliko yanatumwa kwa Collin ili ayaweke dukani.', tabProducts: 'Bidhaa', tabSettings: 'Mipangilio', addProduct: 'Ongeza bidhaa mpya', ownerNote: 'Ukimaliza kubadilisha, tuma mabadiliko kwa Collin — ataweka dukani na wateja wataona baada ya dakika chache.', sendChanges: 'Tuma mabadiliko kwa Collin', copyJson: 'Nakili orodha ya bidhaa', save: 'Hifadhi', securityTitle: 'Usalama', changePin: 'Badilisha PIN', regFinger: 'Washa alama ya kidole / uso', changeWord: 'Badilisha neno la siri', editSub: 'Jaza taarifa za bidhaa. Bei ukiiacha wazi, wateja watauliza WhatsApp.', eName: 'Jina la bidhaa', eCat: 'Kundi', ePrice: 'Bei (TZS) — acha wazi kama ni "uliza WhatsApp"', eSizes: 'Size (andika kwa koma: 44,46,48)', eStock: 'Idadi iliyopo (stock) — acha wazi kama hujui', ePhoto: 'Link ya picha (kwa bidhaa mpya)', eDesc: 'Maelezo mafupi', eNew: 'Mpya (onyesha beji "Mpya")', delete: 'Futa bidhaa hii', accountTitle: 'Akaunti yangu', accountSub: 'Weka akaunti ili kikapu chako kihifadhiwe — au endelea kama mgeni.', saveAccount: 'Hifadhi akaunti', logout: 'Toka kwenye akaunti', installTitle: 'Weka app kwenye simu yako', useFinger: 'Tumia alama ya kidole / uso',
  all: 'Vyote', women: 'Wanawake', men: 'Wanaume', children: 'Watoto', shoes: 'Viatu', allSizes: 'Size zote', askWa: 'Bei: uliza WhatsApp', askShop: 'Size: uliza dukani', sizesLabel: 'Size', added: 'Imewekwa kikapuni ✓', chooseSize: 'Chagua size kwanza', needName: 'Andika jina lako', needPhone: 'Andika namba ya simu', needTown: 'Andika mji / eneo lako', needAddress: 'Andika anwani kamili ya delivery', needSize: 'Chagua size ya bidhaa', orderSent: 'Oda imetumwa WhatsApp ✓ — sasa subiri jumla kutoka kwa Mama.', paidOk: 'Asante! Mama atathibitisha malipo yako WhatsApp.', copied: 'Imenakiliwa ✓', sentCollin: 'Mabadiliko yametumwa kwa Collin ✓', pinSet: 'PIN yako imewekwa ✓', pinWrong: 'PIN si sahihi — jaribu tena', locked: 'Imefungwa kwa dakika ', pinChanged: 'PIN imebadilishwa ✓', wordChanged: 'Neno la siri limebadilishwa ✓', fingerOk: 'Alama ya kidole imewashwa ✓', fingerFail: 'Alama ya kidole haikufanya kazi — tumia PIN', enterPin: 'Weka PIN yako ya tarakimu 6', setPin: 'Weka PIN yako mpya (tarakimu 6)', confirmPin: 'Rudia PIN yako mpya', pinMismatch: 'PIN hazilingani — anza tena', enterCurrentPin: 'Weka PIN yako ya sasa', enterOldWord: 'Andika neno la siri la zamani', enterNewWord: 'Andika neno jipya la siri', confirmNewWord: 'Rudia neno jipya la siri', wordMismatch: 'Maneno hayalingani — anza tena', noStock: 'Hakuna stock', priceNoteAsk: 'Baadhi ya bidhaa bei yake utauliza WhatsApp — Mama atajibu na jumla ya mwisho (gauni + delivery).', accountSaved: 'Akaunti imehifadhiwa ✓', loggedOut: 'Umetoka kwenye akaunti', productSaved: 'Bidhaa imehifadhiwa ✓', productDeleted: 'Bidhaa imefutwa', tiktokSaved: 'Link ya TikTok imehifadhiwa — itatumwa kwa Collin pamoja na mabadiliko mengine.', draftNote: 'Rasimu imehifadhiwa — tuma kwa Collin ili iwake dukani.', ourProducts: 'Bidhaa zetu', trust1: '✓ Malipo ya M-Pesa', trust2: '✓ Delivery Tanzania nzima', trust3: '✓ Nguo kutoka Uturuki', saleFilter: '🔖 Punguzo', eSalePrice: 'Bei ya punguzo (TZS) — acha wazi kama hakuna punguzo', eDiscountPct: 'Punguzo % (mf. 20) — acha wazi kama hakuna punguzo', discountNote: 'Weka bei ya punguzo AU asilimia — si zote mbili. Ukiacha zote wazi, hakuna punguzo.' },
en: { install: 'Get app', cart: 'Cart', heroTitle: 'Dress like a queen', heroSub: "Women's, men's and children's clothes — and shoes. From Turkey, Dar es Salaam. Shop online, pay with M-Pesa.", shopNow: 'Start shopping ↓', tiktokLive: 'Watch LIVE on TikTok', searchPh: 'Search dresses, clothes or shoes…', emptyTitle: 'Nothing here yet', emptySub: 'New items are coming — check back soon.', aboutTitle: 'About the shop', aboutText: 'Angel Collection is a shop for women\'s, men\'s and children\'s clothes, and shoes — from Turkey. Find us in Mikocheni kwa Nyerere and Mwenge TRA, Dar es Salaam. We deliver across Tanzania and neighbouring countries.', callUs: 'Call us:', footerNote: 'Shop online • Pay with M-Pesa • Delivery across Tanzania', shop: '🛍️ Shop', myCart: 'My cart', cartSub: 'Your items are saved here. The order goes to WhatsApp, Mama replies with the total (dress + delivery), then you pay with M-Pesa.', cartEmptyTitle: 'Your cart is empty', cartEmptySub: 'Choose a dress you love and add it to the cart.', total: 'Total', yourDetails: 'Your details', fName: 'Your name', fPhone: 'Phone number (WhatsApp)', fTown: 'Your town / area', fTownPh: 'E.g. Dar es Salaam, Arusha, Mwanza…', fArea: 'Full delivery address', fAreaPh: 'E.g. Mikocheni, Rose Garden Road — house number, gate…', sendWa: 'Send order on WhatsApp', payMpesa: 'Pay with M-Pesa', waitTotal: '⚠️ WAIT FIRST — Mama will reply on WhatsApp with the final total (dress price + delivery). Delivery is not free. Pay that total only, not the dress price alone.', mpesaScan: 'Scan this QR or type the number — it works from all networks and banks.', mpesaNote: 'Pay from all networks and banks — not Vodacom only.', iPaid: 'I have paid — Confirm on WhatsApp', backShop: 'Back to shop', addCart: 'Add to cart', ownerTitle: 'Owner area', ownerSub: 'Add and change products here. Changes are sent to Collin so he can put them in the shop.', tabProducts: 'Products', tabSettings: 'Settings', addProduct: 'Add a new product', ownerNote: 'When you finish changing, send the changes to Collin — he will put them in the shop and customers will see them after a few minutes.', sendChanges: 'Send changes to Collin', copyJson: 'Copy product list', save: 'Save', securityTitle: 'Security', changePin: 'Change PIN', regFinger: 'Turn on fingerprint / face', changeWord: 'Change secret word', editSub: 'Fill in the product details. Leave the price empty and customers will ask on WhatsApp.', eName: 'Product name', eCat: 'Category', ePrice: 'Price (TZS) — leave empty for "ask on WhatsApp"', eSizes: 'Sizes (write with commas: 44,46,48)', eStock: 'Stock count — leave empty if unsure', ePhoto: 'Photo link (for new products)', eDesc: 'Short description', eNew: 'New (show "New" badge)', delete: 'Delete this product', accountTitle: 'My account', accountSub: 'Make an account so your cart is saved — or keep shopping as a guest.', saveAccount: 'Save account', logout: 'Log out', installTitle: 'Put the app on your phone', useFinger: 'Use fingerprint / face',
  all: 'All', women: 'Women', men: 'Men', children: 'Children', shoes: 'Shoes', allSizes: 'All sizes', askWa: 'Price: ask on WhatsApp', askShop: 'Size: ask in the shop', sizesLabel: 'Sizes', added: 'Added to cart ✓', chooseSize: 'Choose a size first', needName: 'Write your name', needPhone: 'Write your phone number', needTown: 'Write your town / area', needAddress: 'Write the full delivery address', needSize: 'Choose the product size', orderSent: 'Order sent on WhatsApp ✓ — now wait for the total from Mama.', paidOk: 'Thank you! Mama will confirm your payment on WhatsApp.', copied: 'Copied ✓', sentCollin: 'Changes sent to Collin ✓', pinSet: 'Your PIN is set ✓', pinWrong: 'Wrong PIN — try again', locked: 'Locked for ', pinChanged: 'PIN changed ✓', wordChanged: 'Secret word changed ✓', fingerOk: 'Fingerprint turned on ✓', fingerFail: 'Fingerprint did not work — use your PIN', enterPin: 'Enter your 6-digit PIN', setPin: 'Set your new PIN (6 digits)', confirmPin: 'Repeat your new PIN', pinMismatch: 'PINs do not match — start again', enterCurrentPin: 'Enter your current PIN', enterOldWord: 'Type the old secret word', enterNewWord: 'Type the new secret word', confirmNewWord: 'Repeat the new secret word', wordMismatch: 'Words do not match — start again', noStock: 'Out of stock', priceNoteAsk: 'Some items have no price here — ask on WhatsApp. Mama will reply with the final total (dress + delivery).', accountSaved: 'Account saved ✓', loggedOut: 'Logged out', productSaved: 'Product saved ✓', productDeleted: 'Product deleted', tiktokSaved: 'TikTok link saved — it will go to Collin with the other changes.', draftNote: 'Draft saved — send it to Collin so it goes live in the shop.', ourProducts: 'Our products', trust1: '✓ M-Pesa payment', trust2: '✓ Delivery across Tanzania', trust3: '✓ Clothes from Turkey', saleFilter: '🔖 Sale', eSalePrice: 'Sale price (TZS) — leave empty for no discount', eDiscountPct: 'Discount % (e.g. 20) — leave empty for no discount', discountNote: 'Set a sale price OR a percentage — not both. Leave both empty for no discount.' }
};

let lang = localStorage.getItem(LS.lang) || 'sw';
const t = k => (STRINGS[lang] && STRINGS[lang][k]) || STRINGS.sw[k] || k;
const fmtTZS = n => 'TZS ' + Number(n).toLocaleString('en-US');
async function sha256hex(str) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}
function toast(msg) { const el = $('#toast'); el.textContent = msg; el.classList.add('show'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), 3200); }
function imgFor(p) {
  if (p.image && window.AC_IMAGES && window.AC_IMAGES[p.image]) return window.AC_IMAGES[p.image];
  if (p.photoUrl) return p.photoUrl;
  return '';
}
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

/* ---------- data ---------- */
let SETTINGS = { whatsapp: WA_SHOP, phones: ['0713 626 943', '0757 307 603'], instagram: '@angelcollection_tz', locations: ['Mikocheni kwa Nyerere', 'Mwenge TRA'], tiktokUrl: '', mpesa: { number: '50612917', name: 'ANGEL COLLECTION MIKOCHENI' } };
let PRODUCTS = [];
let DRAFT = null; // owner draft (products + settings) kept in localStorage until Collin applies it
try { const d = JSON.parse(localStorage.getItem(LS.draft) || 'null'); if (d && Array.isArray(d.products)) DRAFT = d; } catch (e) { /* ignore */ }
function effProducts() { return DRAFT ? DRAFT.products : PRODUCTS; }
function effSettings() { return DRAFT ? Object.assign({}, SETTINGS, DRAFT.settings || {}) : SETTINGS; }
function saveDraft() { if (DRAFT) localStorage.setItem(LS.draft, JSON.stringify(DRAFT)); }
function ensureDraft() { if (!DRAFT) DRAFT = { products: JSON.parse(JSON.stringify(PRODUCTS)), settings: JSON.parse(JSON.stringify(SETTINGS)) }; return DRAFT; }

async function loadProducts() {
  try {
    const res = await fetch('products.json', { cache: 'no-store' });
    const data = await res.json();
    if (data.settings) SETTINGS = Object.assign(SETTINGS, data.settings);
    if (Array.isArray(data.products)) PRODUCTS = data.products;
  } catch (e) { /* offline / file open: grid stays empty */ }
  applyTikTok();
  renderChips();
  renderProducts();
  renderOwnerList();
}
function applyTikTok() {
  const s = effSettings();
  const btn = $('#tiktokBtn');
  if (s.tiktokUrl) { btn.href = s.tiktokUrl; btn.classList.add('show'); } else { btn.classList.remove('show'); }
}

/* ---------- language ---------- */
function applyLang() {
  document.documentElement.lang = lang;
  localStorage.setItem(LS.lang, lang);
  $('#langToggle').textContent = lang === 'sw' ? 'EN' : 'SW';
  $$('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  $$('[data-i18n-ph]').forEach(el => { el.placeholder = t(el.dataset.i18nPh); });
  renderChips(); renderProducts(); renderCart();
}
$('#langToggle').addEventListener('click', () => { lang = lang === 'sw' ? 'en' : 'sw'; applyLang(); });

/* ---------- shop: filters + grid ---------- */
let catFilter = 'all', sizeFilter = 'all', searchQ = '';
const CATS = ['all', 'women', 'men', 'children', 'shoes'];
const SIZES = ['all', 44, 46, 48, 50];
function renderChips() {
  $('#catChips').innerHTML = CATS.map(c => `<button class="chip${catFilter === c ? ' on' : ''}" data-cat="${c}">${t(c)}</button>`).join('') + (hasSale(PRODUCTS) ? `<button class="chip sale${saleOnly ? ' on' : ''}" data-sale="1">${t('saleFilter')}</button>` : '');
  $('#sizeChips').innerHTML = SIZES.map(s => `<button class="chip size${sizeFilter === s ? ' on' : ''}" data-size="${s}">${s === 'all' ? t('allSizes') : 'Size ' + s}</button>`).join('');
  $$('#catChips .chip').forEach(b => b.addEventListener('click', () => { catFilter = b.dataset.cat; renderChips(); renderProducts(); }));
  const saleBtn = $('#catChips [data-sale]');
  if (saleBtn) saleBtn.addEventListener('click', () => { saleOnly = !saleOnly; renderChips(); renderProducts(); });
  $$('#sizeChips .chip').forEach(b => b.addEventListener('click', () => { sizeFilter = b.dataset.size === 'all' ? 'all' : Number(b.dataset.size); renderChips(); renderProducts(); }));
}
function sizeText(p) {
  if (p.sizes && p.sizes.length) return t('sizesLabel') + ': ' + p.sizes.join(', ');
  return p.sizeNote || t('askShop');
}
function priceText(p) { const s = saleInfo(p); if (s) return `<span class="old-price">${fmtTZS(p.price)}</span><span class="sale-price">${fmtTZS(s.sale)}</span>`; return p.price ? fmtTZS(p.price) : `<span class="ask">${t('askWa')}</span>`; }
/* discounts: a sale price wins; otherwise a % off the real price. No discounts exist until Mama sets one. */
function saleInfo(p) {
  if (!p || !p.price) return null;
  if (p.salePrice && p.salePrice < p.price) return { sale: p.salePrice, pct: Math.round((1 - p.salePrice / p.price) * 100) };
  if (p.discountPct && p.discountPct > 0 && p.discountPct < 100) { const s = Math.round(p.price * (1 - p.discountPct / 100)); if (s < p.price) return { sale: s, pct: p.discountPct }; }
  return null;
}
function effPrice(p) { const s = saleInfo(p); return s ? s.sale : (p ? p.price : null); }
function hasSale(list) { return list.some(p => saleInfo(p)); }
let saleOnly = false;
function descOf(p) { return lang === 'en' && p.descEn ? p.descEn : (p.desc || ''); }
function filteredProducts() {
  const q = searchQ.trim().toLowerCase();
  return PRODUCTS.filter(p => {
    if (catFilter !== 'all' && p.category !== catFilter) return false;
    if (saleOnly && !saleInfo(p)) return false;
    if (sizeFilter !== 'all' && !(p.sizes || []).includes(sizeFilter)) return false;
    if (q && !(p.name + ' ' + (p.desc || '') + ' ' + (p.descEn || '')).toLowerCase().includes(q)) return false;
    return true;
  });
}
function renderProducts() {
  const grid = $('#productGrid');
  const list = filteredProducts();
  $('#emptyCat').classList.toggle('hidden', !(catFilter !== 'all' && list.length === 0));
  $('#productCount').textContent = list.length + (lang === 'sw' ? ' bidhaa' : ' products');
  grid.innerHTML = list.map(p => {
    const selSize = (p._selSize != null ? p._selSize : (p.sizes && p.sizes[0]));
    const s = saleInfo(p);
    return `<article class="card" data-id="${p.id}">
    <div class="card-img"><img src="${imgFor(p)}" alt="${esc(p.name)}" loading="lazy">${p.isNew ? `<span class="badge-new">Mpya • New</span>` : ''}${s ? `<span class="badge-sale">-${s.pct}%</span>` : ''}</div>
    <div class="card-body">
      <h3>${esc(p.name)}</h3>
      <p class="card-sizes">${esc(sizeText(p))}</p>
      <p class="card-price">${priceText(p)}</p>
      ${p.sizes && p.sizes.length ? `<div class="size-pick">${p.sizes.map(s => `<button data-size="${s}" class="${selSize === s ? 'on' : ''}">${s}</button>`).join('')}</div>` : ''}
      <button class="add-btn">${t('addCart')}</button>
    </div></article>`;
  }).join('');
  $$('.card', grid).forEach(card => {
    const p = PRODUCTS.find(x => x.id === card.dataset.id);
    if (!p) return;
    card.addEventListener('click', e => {
      if (e.target.closest('.size-pick button')) {
        p._selSize = Number(e.target.closest('button').dataset.size);
        renderProducts(); return;
      }
      if (e.target.closest('.add-btn')) { addToCart(p, p._selSize != null ? p._selSize : (p.sizes && p.sizes[0])); return; }
      openProduct(p);
    });
    if (window.matchMedia('(hover:hover) and (pointer:fine)').matches) {
      card.addEventListener('pointermove', e => {
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
        card.style.transform = `perspective(900px) rotateY(${x * 8}deg) rotateX(${-y * 8}deg) translateY(-4px)`;
      });
      card.addEventListener('pointerleave', () => { card.style.transform = ''; });
    }
  });
}
$('#searchInput').addEventListener('input', e => { searchQ = e.target.value; renderProducts(); });
$('#shopNowBtn').addEventListener('click', () => { document.querySelector('.toolbar').scrollIntoView({ behavior: 'smooth' }); });
$('#navShop').addEventListener('click', () => { closeAll(); window.scrollTo({ top: 0, behavior: 'smooth' }); });

/* ---------- drawers ---------- */
let openDrawerEl = null;
function openDrawer(el) { closeAll(); el.classList.add('open'); $('#overlay').classList.add('open'); openDrawerEl = el; }
function closeAll() { $$('.drawer').forEach(d => d.classList.remove('open')); $('#overlay').classList.remove('open'); openDrawerEl = null; }
$('#overlay').addEventListener('click', closeAll);
$$('[data-close]').forEach(b => b.addEventListener('click', closeAll));
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeAll(); });

/* ---------- product modal ---------- */
let modalProduct = null, modalSize = null;
function openProduct(p) {
  modalProduct = p; modalSize = p.sizes && p.sizes[0] != null ? p.sizes[0] : null;
  $('#pmImg').src = imgFor(p); $('#pmImg').alt = p.name;
  $('#pmName').textContent = p.name;
  $('#pmSizes').textContent = sizeText(p);
  $('#pmPrice').innerHTML = priceText(p);
  $('#pmDesc').textContent = descOf(p);
  const sp = $('#pmSizePick');
  sp.innerHTML = (p.sizes && p.sizes.length) ? p.sizes.map(s => `<button data-size="${s}" class="${modalSize === s ? 'on' : ''}">${s}</button>`).join('') : '';
  $$('button', sp).forEach(b => b.addEventListener('click', () => { modalSize = Number(b.dataset.size); $$('button', sp).forEach(x => x.classList.toggle('on', x === b)); }));
  openDrawer($('#productModal'));
}
$('#pmAdd').addEventListener('click', () => { if (modalProduct) addToCart(modalProduct, modalSize); });

/* ---------- cart (per customer) ---------- */
function cartKey() {
  try { const a = JSON.parse(localStorage.getItem(LS.account) || 'null'); if (a && a.phone) return LS.cart + a.phone.replace(/\D/g, ''); } catch (e) { /* guest */ }
  return LS.cart + 'guest';
}
function getCart() { try { return JSON.parse(localStorage.getItem(cartKey()) || '[]'); } catch (e) { return []; } }
function setCart(c) { localStorage.setItem(cartKey(), JSON.stringify(c)); updateCartBadge(); }
function cartCount() { return getCart().reduce((n, i) => n + i.qty, 0); }
function updateCartBadge() { const n = cartCount(); $('#cartCount').textContent = n; $('#navCartCount').textContent = n; }
function addToCart(p, size) {
  if (p.sizes && p.sizes.length && (size == null)) { toast(t('chooseSize')); return; }
  const cart = getCart();
  const key = p.id + '|' + (size == null ? '' : size);
  const found = cart.find(i => (i.id + '|' + (i.size == null ? '' : i.size)) === key);
  if (found) found.qty++; else cart.push({ id: p.id, size: size == null ? null : size, qty: 1 });
  setCart(cart);
  toast(t('added'));
}
function renderCart() {
  const cart = getCart();
  const box = $('#cartItems');
  $('#cartEmpty').classList.toggle('hidden', cart.length > 0);
  $('#cartFooter').classList.toggle('hidden', cart.length === 0);
  $('#mpesaStep').classList.add('hidden');
  box.innerHTML = cart.map((i, idx) => {
    const p = PRODUCTS.find(x => x.id === i.id) || (DRAFT ? DRAFT.products.find(x => x.id === i.id) : null);
    if (!p) return '';
    return `<div class="cart-item">
      <img src="${imgFor(p)}" alt="">
      <div class="ci-info">
        <div class="ci-name">${esc(p.name)}</div>
        <div class="ci-size">${i.size != null ? 'Size ' + i.size : esc(sizeText(p))} • ${p.price ? fmtTZS(p.price) : t('askWa')}</div>
        <div class="qty"><button data-act="dec" data-idx="${idx}">−</button><span>${i.qty}</span><button data-act="inc" data-idx="${idx}">+</button></div>
        <button class="ci-remove" data-act="del" data-idx="${idx}">✕ Ondoa</button>
      </div></div>`;
  }).join('');
  $$('[data-act]', box).forEach(b => b.addEventListener('click', () => {
    const c = getCart(); const i = c[Number(b.dataset.idx)]; if (!i) return;
    if (b.dataset.act === 'inc') i.qty++;
    if (b.dataset.act === 'dec') { i.qty--; if (i.qty <= 0) c.splice(Number(b.dataset.idx), 1); }
    if (b.dataset.act === 'del') c.splice(Number(b.dataset.idx), 1);
    setCart(c); renderCart();
  }));
  const priced = cart.reduce((n, i) => { const p = PRODUCTS.find(x => x.id === i.id); const u = p ? effPrice(p) : null; return n + (u ? u * i.qty : 0); }, 0);
  const hasAsk = cart.some(i => { const p = PRODUCTS.find(x => x.id === i.id); return p && !p.price; });
  $('#cartTotal').textContent = priced > 0 ? fmtTZS(priced) : t('askWa');
  $('#priceNote').textContent = hasAsk ? t('priceNoteAsk') : '';
  $('#priceNote').style.display = hasAsk ? '' : 'none';
  try { const a = JSON.parse(localStorage.getItem(LS.account) || 'null'); if (a) { $('#coName').value = a.name || ''; $('#coPhone').value = a.phone || ''; } } catch (e) { /* guest */ }
}
$('#cartBtn').addEventListener('click', () => { renderCart(); openDrawer($('#cartDrawer')); });
$('#navCart').addEventListener('click', () => { renderCart(); openDrawer($('#cartDrawer')); });

/* ---------- checkout: WhatsApp order, then M-Pesa ---------- */
let lastOrder = null;
$('#waOrderBtn').addEventListener('click', () => {
  const cart = getCart();
  if (!cart.length) return;
  const name = $('#coName').value.trim(), phone = $('#coPhone').value.trim();
  const town = $('#coTown').value.trim(), addr = $('#coArea').value.trim();
  if (!name) { toast(t('needName')); $('#coName').focus(); return; }
  if (!phone) { toast(t('needPhone')); $('#coPhone').focus(); return; }
  if (!town) { toast(t('needTown')); $('#coTown').focus(); return; }
  if (!addr) { toast(t('needAddress')); $('#coArea').focus(); return; }
  const lines = cart.map((i, n) => {
    const p = PRODUCTS.find(x => x.id === i.id); if (!p) return '';
    const s = saleInfo(p);
    const priceStr = p.price ? (s ? `~${fmtTZS(p.price * i.qty)}~ ${fmtTZS(s.sale * i.qty)} (-${s.pct}%)` : fmtTZS(p.price * i.qty)) : t('askWa');
    return `${n + 1}. ${p.name} — Size ${i.size != null ? i.size : '—'} × ${i.qty} — ${priceStr}`;
  }).filter(Boolean);
  const priced = cart.reduce((s, i) => { const p = PRODUCTS.find(x => x.id === i.id); const u = p ? effPrice(p) : null; return s + (u ? u * i.qty : 0); }, 0);
  const msg = `Habari Angel Collection! 🛍️ Oda yangu:\n${lines.join('\n')}\n${priced > 0 ? 'Jumla ya bidhaa: ' + fmtTZS(priced) + '\n' : ''}Jina: ${name}\nSimu: ${phone}\nMji: ${town}\nAnwani: ${addr}\n\nTafadhali niambie jumla ya mwisho (bei ya gauni + delivery). Asante!`;
  lastOrder = { name, phone, town, addr, lines, priced };
  window.open('https://wa.me/' + WA_SHOP + '?text=' + encodeURIComponent(msg), '_blank');
  $('#mpesaStep').classList.remove('hidden');
  $('#mpesaQrImg').src = (window.AC_IMAGES && window.AC_IMAGES['mpesa-qr']) || '';
  toast(t('orderSent'));
  $('#mpesaStep').scrollIntoView({ behavior: 'smooth', block: 'center' });
});
$('#paidBtn').addEventListener('click', () => {
  if (!lastOrder) return;
  const msg = `Habari Angel Collection! Nimelipa kwa M-Pesa.\nJina: ${lastOrder.name}\nSimu: ${lastOrder.phone}\nMji: ${lastOrder.town}\nTafadhali thibitisha malipo yangu. Asante!`;
  window.open('https://wa.me/' + WA_SHOP + '?text=' + encodeURIComponent(msg), '_blank');
  setCart([]);
  renderCart();
  closeAll();
  toast(t('paidOk'));
});
$('#backShopBtn').addEventListener('click', closeAll);

/* ---------- customer account (guest by default) ---------- */
$('#cartBtn').addEventListener('dblclick', () => openDrawer($('#accountDrawer')));
async function saveAccount() {
  const name = $('#acName').value.trim(), phone = $('#acPhone').value.trim(), pin = $('#acPin').value.trim();
  if (!name || !phone || pin.length !== 4) { toast(lang === 'sw' ? 'Jaza jina, simu na PIN ya tarakimu 4' : 'Fill name, phone and a 4-digit PIN'); return; }
  localStorage.setItem(LS.account, JSON.stringify({ name, phone, pinHash: await sha256hex('ac:' + phone + ':' + pin) }));
  toast(t('accountSaved')); closeAll(); updateCartBadge();
}
$('#acSaveBtn').addEventListener('click', saveAccount);
$('#acLogoutBtn').addEventListener('click', () => { localStorage.removeItem(LS.account); toast(t('loggedOut')); closeAll(); updateCartBadge(); });

/* ---------- owner: 5-tap entry + lock screen ---------- */
let lockMode = 'verify', pinEntry = '', tempPin = '', tempWord = '', bioFails = 0;
function getLockState() { try { return JSON.parse(localStorage.getItem(LS.lock) || '{"fails":0,"until":0}'); } catch (e) { return { fails: 0, until: 0 }; } }
function setLockState(s) { localStorage.setItem(LS.lock, JSON.stringify(s)); }
function lockRemaining() { const s = getLockState(); if (s.fails >= 5 && Date.now() < s.until) return Math.ceil((s.until - Date.now()) / 60000); if (s.fails >= 5) { setLockState({ fails: 0, until: 0 }); } return 0; }
function noteFail() { const s = getLockState(); s.fails++; if (s.fails >= 5) s.until = Date.now() + 15 * 60 * 1000; setLockState(s); }
function clearFails() { setLockState({ fails: 0, until: 0 }); }
function wordHash() { try { return localStorage.getItem('ac_word_hash') || SECRET_WORD_HASH; } catch (e) { return SECRET_WORD_HASH; } }
function pinHashStored() { return localStorage.getItem(LS.pin) || ''; }
function setDots() { $$('#lockDots i').forEach((d, i) => d.classList.toggle('f', i < pinEntry.length)); }
function lockSub(text) { $('#lockSub').textContent = text; }
function buildPad() {
  const pad = $('#pinPad');
  pad.innerHTML = '';
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'].forEach(k => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = k;
    b.addEventListener('click', () => {
      if (lockRemaining() > 0) { $('#lockErr').textContent = t('locked') + lockRemaining() + ' min'; return; }
      if (k === 'C') { pinEntry = ''; }
      else if (k === '⌫') { pinEntry = pinEntry.slice(0, -1); }
      else if (pinEntry.length < 6) { pinEntry += k; }
      setDots();
      if (pinEntry.length === 6) { const v = pinEntry; pinEntry = ''; setDots(); setTimeout(() => handlePin(v), 120); }
    });
    pad.appendChild(b);
  });
}
async function handlePin(v) {
  const err = $('#lockErr'); err.textContent = '';
  if (lockMode === 'setup') { tempPin = v; lockMode = 'setupConfirm'; lockSub(t('confirmPin')); return; }
  if (lockMode === 'setupConfirm') {
    if (v === tempPin) { localStorage.setItem(LS.pin, await sha256hex('pin:' + v)); clearFails(); toast(t('pinSet')); openOwner(); }
    else { err.textContent = t('pinMismatch'); lockMode = 'setup'; lockSub(t('setPin')); }
    return;
  }
  if (lockMode === 'change') {
    if (await sha256hex('pin:' + v) === pinHashStored()) { lockMode = 'changeNew'; lockSub(t('setPin')); }
    else { noteFail(); err.textContent = t('pinWrong'); }
    return;
  }
  if (lockMode === 'changeNew') { tempPin = v; lockMode = 'changeConfirm'; lockSub(t('confirmPin')); return; }
  if (lockMode === 'changeConfirm') {
    if (v === tempPin) { localStorage.setItem(LS.pin, await sha256hex('pin:' + v)); clearFails(); toast(t('pinChanged')); closeAll(); }
    else { err.textContent = t('pinMismatch'); lockMode = 'changeNew'; lockSub(t('setPin')); }
    return;
  }
  /* verify */
  if (await sha256hex('pin:' + v) === pinHashStored()) { clearFails(); openOwner(); }
  else { noteFail(); err.textContent = t('pinWrong'); const r = lockRemaining(); if (r > 0) err.textContent = t('locked') + r + ' min'; }
}
async function handleSecretBox(val) {
  const box = $('#secretBox');
  const word = (val || '').trim().toUpperCase();
  if (!word) return;
  box.value = '';
  if (lockRemaining() > 0) { $('#lockErr').textContent = t('locked') + lockRemaining() + ' min'; return; }
  const h = await sha256hex(word);
  if (lockMode === 'wordOld') {
    if (h === wordHash()) { lockMode = 'wordNew'; lockSub(t('enterNewWord')); }
    else { noteFail(); /* silent: the box has no label on purpose */ }
    return;
  }
  if (lockMode === 'wordNew') { tempWord = word; lockMode = 'wordConfirm'; lockSub(t('confirmNewWord')); return; }
  if (lockMode === 'wordConfirm') {
    if (word === tempWord) { localStorage.setItem('ac_word_hash', await sha256hex(word)); clearFails(); toast(t('wordChanged')); closeAll(); }
    else { lockMode = 'wordNew'; lockSub(t('enterNewWord')); }
    return;
  }
  /* reset flow from the PIN screen: correct word clears the PIN */
  if (h === wordHash()) {
    localStorage.removeItem(LS.pin); clearFails();
    lockMode = 'setup'; lockSub(t('setPin')); $('#lockErr').textContent = '';
  } else { noteFail(); /* silent on purpose */ }
}
$('#secretBox').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); handleSecretBox(e.target.value); } });
function openLock(mode) {
  lockMode = mode; pinEntry = ''; bioFails = 0;
  $('#lockErr').textContent = '';
  $('#secretBox').value = '';
  setDots();
  const wordMode = mode === 'wordOld' || mode === 'wordNew' || mode === 'wordConfirm';
  $('#pinPad').style.display = wordMode ? 'none' : '';
  $('#lockDots').style.display = wordMode ? 'none' : '';
  if (mode === 'verify') { lockSub(pinHashStored() ? t('enterPin') : t('setPin')); if (!pinHashStored()) lockMode = 'setup'; }
  if (mode === 'setup') lockSub(t('setPin'));
  if (mode === 'change') lockSub(t('enterCurrentPin'));
  if (mode === 'wordOld') lockSub(t('enterOldWord'));
  const canBio = mode === 'verify' && window.PublicKeyCredential && localStorage.getItem(LS.cred) && window.isSecureContext;
  $('#bioBtn').classList.toggle('hidden', !canBio);
  openDrawer($('#lockDrawer'));
}
/* 5 taps on the shop name */
let tapTimes = [];
$('#brandName').addEventListener('click', () => {
  const now = Date.now();
  tapTimes = tapTimes.filter(x => now - x < 2500); tapTimes.push(now);
  if (tapTimes.length >= 5) { tapTimes = []; openLock(pinHashStored() ? 'verify' : 'setup'); }
});
/* WebAuthn fingerprint / face (device-local; PIN is always the fallback) */
function b64url(buf) { return btoa(String.fromCharCode.apply(null, new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function unb64url(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; const bin = atob(s); const b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return b.buffer; }
async function registerBio() {
  if (!window.PublicKeyCredential || !window.isSecureContext) { toast(t('fingerFail')); return; }
  try {
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const userId = crypto.getRandomValues(new Uint8Array(16));
    const cred = await navigator.credentials.create({ publicKey: { challenge, rp: { name: 'Angel Collection', id: location.hostname }, user: { id: userId, name: 'mama', displayName: 'Mama' }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { userVerification: 'required', authenticatorAttachment: 'platform' }, timeout: 60000 } });
    localStorage.setItem(LS.cred, b64url(cred.rawId));
    toast(t('fingerOk'));
  } catch (e) { toast(t('fingerFail')); }
}
async function tryBio() {
  const id = localStorage.getItem(LS.cred);
  if (!id || !window.PublicKeyCredential) return;
  try {
    await navigator.credentials.get({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), rpId: location.hostname, allowCredentials: [{ type: 'public-key', id: unb64url(id) }], userVerification: 'required', timeout: 60000 } });
    clearFails(); openOwner();
  } catch (e) {
    bioFails++;
    if (bioFails >= 3) $('#bioBtn').classList.add('hidden');
    toast(t('fingerFail'));
  }
}
$('#bioBtn').addEventListener('click', tryBio);
$('#regBioBtn').addEventListener('click', registerBio);

/* ---------- owner area ---------- */
function openOwner() { closeAll(); renderOwnerList(); $('#setTiktok').value = effSettings().tiktokUrl || ''; openDrawer($('#ownerDrawer')); }
$('#tabProducts').addEventListener('click', () => { $('#tabProducts').classList.add('on'); $('#tabSettings').classList.remove('on'); $('#ownerProducts').classList.remove('hidden'); $('#ownerSettings').classList.add('hidden'); });
$('#tabSettings').addEventListener('click', () => { $('#tabSettings').classList.add('on'); $('#tabProducts').classList.remove('on'); $('#ownerSettings').classList.remove('hidden'); $('#ownerProducts').classList.add('hidden'); });
function renderOwnerList() {
  const list = effProducts();
  $('#ownerList').innerHTML = list.map(p => { const s = saleInfo(p); return `<div class="own-row">
    <img src="${imgFor(p)}" alt="">
    <div class="or-info"><div class="or-name">${esc(p.name)}</div><div class="or-meta">${t(p.category)} • ${p.price ? fmtTZS(p.price) : t('askWa')}${s ? ` • Punguzo -${s.pct}% → ${fmtTZS(s.sale)}` : ''} • ${esc(sizeText(p))}${p.stock != null ? ' • stock: ' + p.stock : ''}</div></div>
    <button data-edit="${p.id}">Hariri</button></div>`; }).join('') || `<p class="empty">${t('emptyTitle')}</p>`;
  $$('#ownerList [data-edit]').forEach(b => b.addEventListener('click', () => openEdit(effProducts().find(x => x.id === b.dataset.edit))));
}
let editingId = null;
function openEdit(p) {
  editingId = p ? p.id : null;
  $('#editTitle').textContent = p ? (lang === 'sw' ? 'Hariri bidhaa' : 'Edit product') : (lang === 'sw' ? 'Bidhaa mpya' : 'New product');
  $('#eName').value = p ? p.name : '';
  $('#eCat').value = p ? p.category : 'women';
  $('#ePrice').value = p && p.price ? p.price : '';
  $('#eSalePrice').value = p && p.salePrice ? p.salePrice : '';
  $('#eDiscountPct').value = p && p.discountPct ? p.discountPct : '';
  $('#eSizes').value = p && p.sizes ? p.sizes.join(',') : '';
  $('#eStock').value = p && p.stock != null ? p.stock : '';
  $('#ePhoto').value = p && p.photoUrl ? p.photoUrl : '';
  $('#eDesc').value = p ? (p.desc || '') : '';
  $('#eNew').checked = !!(p && p.isNew);
  $('#deleteProductBtn').style.display = p ? '' : 'none';
  openDrawer($('#editDrawer'));
}
$('#addProductBtn').addEventListener('click', () => openEdit(null));
$('#saveProductBtn').addEventListener('click', () => {
  const name = $('#eName').value.trim();
  if (!name) { toast(lang === 'sw' ? 'Andika jina la bidhaa' : 'Write the product name'); return; }
  const d = ensureDraft();
  const sizes = $('#eSizes').value.split(',').map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n));
  const priceVal = $('#ePrice').value.trim();
  const saleVal = $('#eSalePrice').value.trim();
  const pctVal = $('#eDiscountPct').value.trim();
  const stockVal = $('#eStock').value.trim();
  const photoVal = $('#ePhoto').value.trim();
  const prod = {
    id: editingId || ('p' + Date.now().toString(36)),
    name, category: $('#eCat').value,
    image: photoVal ? undefined : (editingId ? (d.products.find(x => x.id === editingId) || {}).image : undefined),
    photoUrl: photoVal || undefined,
    sizes, price: priceVal === '' ? null : Number(priceVal),
    salePrice: saleVal === '' ? null : Number(saleVal),
    discountPct: (saleVal === '' && pctVal !== '') ? Number(pctVal) : null,
    stock: stockVal === '' ? null : Number(stockVal),
    isNew: $('#eNew').checked,
    desc: $('#eDesc').value.trim(), descEn: ''
  };
  if (!prod.image && !prod.photoUrl) prod.image = 'gown-brown';
  const i = d.products.findIndex(x => x.id === prod.id);
  if (i >= 0) d.products[i] = prod; else d.products.push(prod);
  saveDraft(); renderOwnerList();
  toast(t('productSaved')); openOwner();
});
$('#deleteProductBtn').addEventListener('click', () => {
  if (!editingId) return;
  if (!window.confirm(lang === 'sw' ? 'Futa bidhaa hii kweli?' : 'Really delete this product?')) return;
  const d = ensureDraft();
  d.products = d.products.filter(x => x.id !== editingId);
  saveDraft(); renderOwnerList(); toast(t('productDeleted')); openOwner();
});
$('#saveTiktokBtn').addEventListener('click', () => {
  const d = ensureDraft();
  d.settings.tiktokUrl = $('#setTiktok').value.trim();
  saveDraft(); toast(t('tiktokSaved'));
});
$('#changePinBtn').addEventListener('click', () => openLock('change'));
$('#changeWordBtn').addEventListener('click', () => openLock('wordOld'));
$('#sendChangesBtn').addEventListener('click', () => {
  if (!DRAFT) { toast(lang === 'sw' ? 'Hakuna mabadiliko mapya' : 'No new changes'); return; }
  const summary = DRAFT.products.map(p => `• ${p.name} — ${p.price ? fmtTZS(p.price) : t('askWa')} — Size: ${(p.sizes || []).join(', ') || (p.sizeNote || '-')}`).join('\n');
  const full = JSON.stringify({ settings: DRAFT.settings, products: DRAFT.products }, null, 2);
  const msg = `Habari Collin! Mama ametuma mabadiliko ya duka (Angel Collection):\n${summary}\n\nHii ndiyo orodha mpya kamili — tafadhali weka dukani:\n${full}`;
  window.open('https://wa.me/' + WA_COLLIN + '?text=' + encodeURIComponent(msg), '_blank');
  toast(t('sentCollin'));
});
$('#copyJsonBtn').addEventListener('click', async () => {
  if (!DRAFT) return;
  const full = JSON.stringify({ settings: DRAFT.settings, products: DRAFT.products }, null, 2);
  try { await navigator.clipboard.writeText(full); toast(t('copied')); }
  catch (e) { toast(full.slice(0, 60) + '…'); }
});

/* ---------- PWA install ---------- */
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; });
$('#installBtn').addEventListener('click', () => {
  if (deferredPrompt) { deferredPrompt.prompt(); deferredPrompt = null; return; }
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  $('#installSteps').innerHTML = ios
    ? (lang === 'sw' ? '<b>1.</b> Bonyeza kitufe cha <b>Share</b> (mraba wenye mshale) chini ya simu.<br><b>2.</b> Chagua <b>"Add to Home Screen"</b>.<br><b>3.</b> Bonyeza <b>Add</b>. Simu itakuuliza kwanza — ni salama.' : '<b>1.</b> Tap the <b>Share</b> button (square with an arrow) at the bottom.<br><b>2.</b> Choose <b>"Add to Home Screen"</b>.<br><b>3.</b> Tap <b>Add</b>. The phone asks first — it is safe.')
    : (lang === 'sw' ? '<b>1.</b> Bonyeza <b>⋮</b> (vitone vitatu) juu kulia ya browser.<br><b>2.</b> Chagua <b>"Install app"</b> au <b>"Add to Home Screen"</b>.<br><b>3.</b> Bonyeza <b>Install / Add</b>. Simu itakuuliza kwanza — ni salama.' : '<b>1.</b> Tap <b>⋮</b> (three dots) at the top right of the browser.<br><b>2.</b> Choose <b>"Install app"</b> or <b>"Add to Home Screen"</b>.<br><b>3.</b> Tap <b>Install / Add</b>. The phone asks first — it is safe.');
  openDrawer($('#installDrawer'));
});

/* ---------- init ---------- */
if ('serviceWorker' in navigator) { window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => { /* install still works via browser menu */ }); }); }
buildPad();
$('#bioNote').textContent = (window.PublicKeyCredential && window.isSecureContext)
  ? (lang === 'sw' ? 'Simu hii inasaidia alama ya kidole / uso.' : 'This phone supports fingerprint / face.')
  : (lang === 'sw' ? 'Simu hii haiungi alama ya kidole hapa — PIN inatosha.' : 'This phone does not support fingerprint here — the PIN is enough.');
if (window.PublicKeyCredential && window.isSecureContext) $('#regBioBtn').classList.remove('hidden');
applyLang();
loadProducts();
updateCartBadge();
