/* Wish List — keeps track of things you want, waits for sales and helps you decide.
   Your list is stored in this browser (localStorage). Use Settings → Backup to move it. */
(function () {
  'use strict';

  // ---------- Storage ----------
  let KEY = 'wantlist.v1';
  const memory = {};
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return memory[k] || null; } },
    set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { memory[k] = v; return false; } }
  };

  // Typical Indian sale seasons. Dates are estimates; edit them in Sale calendar.
  const DEFAULT_SALES = [
    { name: 'Myntra End of Reason Sale', start: '2026-12-26', end: '2026-12-31', stores: 'Myntra' },
    { name: 'Republic Day sales', start: '2027-01-16', end: '2027-01-22', stores: 'Amazon, Flipkart, Tanishq' },
    { name: 'Valentine\u2019s week', start: '2027-02-07', end: '2027-02-14', stores: 'Jewellery, Nykaa' },
    { name: 'Holi sales', start: '2027-03-15', end: '2027-03-21', stores: 'Ajio, Myntra' },
    { name: 'Myntra End of Reason Sale (summer)', start: '2027-06-05', end: '2027-06-10', stores: 'Myntra' },
    { name: 'Amazon Prime Day', start: '2027-07-12', end: '2027-07-13', stores: 'Amazon' },
    { name: 'Independence Day sales', start: '2027-08-08', end: '2027-08-15', stores: 'Amazon, Flipkart' },
    { name: 'Big Billion Days & Great Indian Festival', start: '2027-09-25', end: '2027-10-05', stores: 'Flipkart, Amazon' },
    { name: 'Diwali sales', start: '2027-10-18', end: '2027-10-28', stores: 'Everywhere' }
  ];

  const DEFAULT_CATS = [['clothes', 'Clothes'], ['ethnic', 'Ethnic wear'], ['jewellery', 'Jewellery'], ['shoes', 'Shoes'],
    ['bags', 'Bags'], ['beauty', 'Beauty'], ['home', 'Home'], ['gadgets', 'Gadgets'], ['other', 'Other']].map(([id, name]) => ({ id, name }));
  // Filled from your own category list (Settings \u2192 Categories).
  const CATEGORIES = {};
  function readCats(list) {
    const ok = Array.isArray(list) ? list.filter(c => c && c.id && c.name).map(c => ({ id: String(c.id), name: String(c.name).slice(0, 30) })) : DEFAULT_CATS.map(c => ({ ...c }));
    if (!ok.some(c => c.id === 'other')) ok.push({ id: 'other', name: 'Other' });
    return ok;
  }
  function syncCats() {
    Object.keys(CATEGORIES).forEach(k => delete CATEGORIES[k]);
    S.categories.forEach(c => { CATEGORIES[c.id] = c.name; });
  }
  const KNOWN_STORES = {
    'myntra.com': 'Myntra', 'ajio.com': 'Ajio', 'amazon.in': 'Amazon', 'amazon.com': 'Amazon', 'amzn.in': 'Amazon', 'amzn.to': 'Amazon',
    'flipkart.com': 'Flipkart', 'nykaa.com': 'Nykaa', 'nykaafashion.com': 'Nykaa Fashion', 'tanishq.co.in': 'Tanishq', 'meesho.com': 'Meesho',
    'fabindia.com': 'Fabindia', 'tatacliq.com': 'Tata CLiQ', 'zara.com': 'Zara', 'hm.com': 'H&M', 'uniqlo.com': 'Uniqlo',
    'caratlane.com': 'CaratLane', 'bluestone.com': 'BlueStone', 'amrapalijewels.com': 'Amrapali', 'snitch.co.in': 'Snitch', 'westside.com': 'Westside'
  };

  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

  // Settings: sleep-on-it, top bar or side bar, list or grid.
  function readSettings(s) {
    s = s || {};
    const out = { coolOff: s.coolOff !== false, coolDays: s.coolDays || 7, nav: s.nav === 'side' ? 'side' : 'top', view: s.view === 'list' ? 'list' : 'grid' };
    // Your own profile photo, if you picked one (a small square picture).
    if (s.toured) out.toured = true;
    if (typeof s.avatar === 'string' && /^data:image\//.test(s.avatar) && s.avatar.length < 300000) out.avatar = s.avatar;
    return out;
  }
  function freshState() {
    return { items: [], sales: DEFAULT_SALES.map(s => ({ id: uid(), ...s })), categories: readCats(null), settings: readSettings(null) };
  }
  function load() {
    try {
      const raw = store.get(KEY);
      if (!raw) return freshState();
      const d = JSON.parse(raw);
      const base = freshState();
      return {
        items: Array.isArray(d.items) ? d.items : [],
        sales: Array.isArray(d.sales) ? d.sales : base.sales,
        categories: readCats(d.categories),
        settings: readSettings(d.settings)
      };
    } catch (e) { return freshState(); }
  }

  let S = load();
  syncCats();
  // The heart used to mean "Must have". Finds hearted that way move into Keepsakes once.
  S.items.forEach(i => { if (i.liked === undefined) i.liked = i.priority === 'must'; });
  const U = { view: 'finds', tab: 'all', q: '', sel: null, noAuto: false, calMonth: null, photo: {}, wCat: 'all', wSort: 'new', wBought: false, setSec: null };
  let warnedFull = false;
  const save = () => {
    const ok = store.set(KEY, JSON.stringify(S));
    if (ACCOUNT && window.WantListCloud) { window.WantListCloud.save(S); return; }
    if (!ok && !warnedFull) { warnedFull = true; setTimeout(() => toast('Your browser\u2019s storage is full, so changes may not stay. Remove some uploaded photos or download a backup.'), 0); }
    if (ok) warnedFull = false;
  };

  // ---------- Helpers ----------
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = v => { const n = parseFloat(String(v == null ? '' : v).replace(/,/g, '').replace(/[^0-9.]/g, '')); return isFinite(n) ? Math.round(n) : 0; };
  const money = n => '\u20B9' + Math.round(n || 0).toLocaleString('en-IN');
  const pad = n => String(n).padStart(2, '0');
  const dateKey = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const todayStr = () => dateKey(new Date());
  const toDate = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
  const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / 86400000);
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const fmtDate = s => { const d = toDate(s); return d.getDate() + ' ' + MONTHS[d.getMonth()]; };
  const safeUrl = u => { const s = String(u || '').trim(); if (!s) return ''; const full = /^https?:\/\//i.test(s) ? s : 'https://' + s; try { const p = new URL(full); return (p.protocol === 'http:' || p.protocol === 'https:') && p.hostname.includes('.') ? p.href : ''; } catch (e) { return ''; } };
  const hostOf = u => { try { return new URL(safeUrl(u)).hostname.replace(/^(www|m|shop|in)\./, ''); } catch (e) { return ''; } };
  const storeFromUrl = u => {
    const h = hostOf(u);
    if (!h) return '';
    const known = Object.keys(KNOWN_STORES).find(k => h === k || h.endsWith('.' + k));
    if (known) return KNOWN_STORES[known];
    const parts = h.split('.');
    const core = parts.length > 2 && /^(co|com|net|org)$/.test(parts[parts.length - 2]) ? parts[parts.length - 3] : parts[parts.length - 2] || parts[0];
    return core.charAt(0).toUpperCase() + core.slice(1);
  };
  const faviconFor = u => { const h = hostOf(u); return h ? 'https://www.google.com/s2/favicons?domain=' + encodeURIComponent(h) + '&sz=64' : ''; };
  const favImg = (it, size) => { const f = faviconFor(it.url); return f ? '<img class="fav" src="' + esc(f) + '" width="' + size + '" height="' + size + '" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">' : ''; };
  const storeName = it => it.store || storeFromUrl(it.url) || '';
  const reduceMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function toast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove('show'), 2600);
  }

  // ---------- Product details from a link ----------
  async function fetchPreview(url) {
    const link = safeUrl(url);
    if (!link) return null;
    try {
      const r = await fetch('/api/preview?v=4&url=' + encodeURIComponent(link));
      if (r.ok && /json/.test(r.headers.get('content-type') || '')) return await r.json();
    } catch (e) { /* not on Vercel (e.g. opened as a file): try the other ways below */ }
    // Shopify shops share each product (all photos, exact price) as JSON the browser can read.
    const shop = await shopifyDirect(link);
    if (shop && (shop.images.length || shop.price)) return shop;
    try {
      const r = await fetch('https://api.microlink.io/?url=' + encodeURIComponent(link));
      const j = await r.json();
      const d = (j && j.data) || {};
      const img = (d.image && d.image.url) || '';
      return { title: d.title || '', image: img, images: img ? [img] : [], price: 0, siteName: d.publisher || '' };
    } catch (e) { return null; }
  }

  async function shopifyDirect(link) {
    try {
      const u = new URL(link);
      const m = /\/products\/([^/?#]+)/.exec(u.pathname);
      if (!m) return null;
      const r = await fetch(u.origin + '/products/' + m[1] + '.js', { headers: { Accept: 'application/json' } });
      if (!r.ok) return null;
      const p = await r.json();
      const vid = u.searchParams.get('variant');
      const v = (p.variants || []).find(x => String(x.id) === vid);
      const cents = v && typeof v.price === 'number' ? v.price : p.price;
      const images = (p.images || []).map(s => (String(s).startsWith('//') ? 'https:' + s : String(s))).slice(0, 15);
      return { title: p.title || '', image: images[0] || '', images, price: typeof cents === 'number' ? Math.round(cents / 100) : num(cents), siteName: '' };
    } catch (e) { return null; }
  }

  // All photos of a find (or of a lookup result), main photo first, each once.
  function photosOf(o) {
    const list = [o.image].concat(Array.isArray(o.images) ? o.images : []).filter(u => typeof u === 'string' && (/^https?:\/\//i.test(u) || /^data:image\//i.test(u)));
    return list.filter((u, i) => list.indexOf(u) === i).slice(0, 15);
  }

  // Fetch photos for older finds that have a link but no photo yet, two at a time.
  const queue = [];
  let running = 0;
  function queuePhotos() {
    S.items.forEach(it => { if (it.url && !it.image && !it.photoTried && !queue.includes(it.id)) queue.push(it.id); });
    pump();
  }
  function pump() {
    while (running < 2 && queue.length) {
      const id = queue.shift();
      const it = S.items.find(i => i.id === id);
      if (!it) continue;
      running++;
      fetchPreview(it.url).then(p => {
        it.photoTried = true;
        if (p && p.image) { it.image = p.image; it.images = photosOf(p); save(); refreshViews(); }
        else save();
      }).finally(() => { running--; pump(); });
    }
  }

  // ---------- Icons ----------
  const HEART = 'M12 21s-7.5-4.6-9.6-9.3C.9 8.3 3.2 4.5 6.9 4.5c2.1 0 3.6 1.1 5.1 3 1.5-1.9 3-3 5.1-3 3.7 0 6 3.8 4.5 7.2C19.5 16.4 12 21 12 21Z';
  const ICON = {
    heart: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="' + HEART + '"/></svg>',
    heartLine: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="' + HEART + '"/></svg>',
    search: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    plus: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    x: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>',
    drop: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m22 17-8.5-8.5-5 5L2 7"/><path d="M16 17h6v-6"/></svg>',
    gear: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/></svg>',
    grid: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>',
    sun: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    moon: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>',
    keys: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/></svg>',
    spark: (c, s) => '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" style="fill:' + c + '" aria-hidden="true"><path d="M12 0c.8 6 5 11 12 12-7 1-11.2 6-12 12-.8-6-5-11-12-12 7-1 11.2-6 12-12Z"/></svg>'
  };
  const DOODLE = {
    jewellery: 'M24 8v4M24 16a3 3 0 1 0 0-.1M15 30a9 9 0 0 1 18 0ZM15 30h18M18 34v2M24 34v3M30 34v2',
    shoes: 'M8 32h32v3a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1ZM8 32V18l7 2 4 6 11 2c5 1 10 2 10 4M17 22l2-2M20 25l2-2',
    ethnic: 'M12 16h24v6H12ZM12 22l3 14h18l3-14M18 22c0 5 2 10 6 14M28 16c1 2 4 3 8 3',
    clothes: 'M17 9h14l4 6-3 2v4H16v-4l-3-2ZM17 23h14l2 16h-7l-2-10-2 10h-7Z',
    bags: 'M12 20h24l-2 18H14ZM18 20v-4a6 6 0 0 1 12 0v4',
    beauty: 'M19 22h10v16H19ZM21 22V12l6-3v13M17 38h14',
    home: 'M16 22l4-12h8l4 12ZM24 22v14M18 38h12',
    gadgets: 'M12 30v-4a12 12 0 0 1 24 0v4M10 30h6v8h-6ZM32 30h6v8h-6Z',
    other: 'M10 20h28v6H10ZM12 26h24v12H12ZM24 20v18M24 20c-3-6-10-6-8-1 1 2 8 1 8 1Zm0 0c3-6 10-6 8-1-1 2-8 1-8 1Z'
  };
  const doodle = (cat, size) => '<svg class="doodle" width="' + size + '" height="' + size + '" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="24" cy="26" r="15" style="fill:var(--blob)" stroke="none"/><path d="' + (DOODLE[cat] || DOODLE.other) + '"/></svg>';
  // Product photo over the doodle; if the photo fails to load, the doodle shows through.
  const photo = (it, size) => doodle(it.category, size) + (it.image ? '<img class="photo" src="' + esc(it.image) + '" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">' : '');

  // ---------- Item logic ----------
  const saleById = id => S.sales.find(s => s.id === id);
  const upcomingSales = () => S.sales.filter(s => s.end >= todayStr()).sort((a, b) => a.start.localeCompare(b.start));

  function stateOf(it) {
    if (it.status === 'bought') return 'bought';
    if (it.status === 'dropped') return 'dropped';
    if (it.mode === 'undecided') return 'undecided';
    const ready = it.mode === 'save' ? (it.saved || 0) >= it.price : (it.target > 0 && it.price <= it.target);
    if (ready) {
      if (S.settings.coolOff && daysBetween(it.addedAt, todayStr()) < S.settings.coolDays) return 'resting';
      return 'ready';
    }
    return it.mode === 'save' ? 'save' : 'wait';
  }
  const restDaysLeft = it => Math.max(0, S.settings.coolDays - daysBetween(it.addedAt, todayStr()));
  const tabOf = st => (st === 'resting' ? 'ready' : st);

  function chipText(it, st) {
    return { wait: 'waiting', save: 'saving', undecided: 'deciding', ready: 'ready!', resting: 'resting \u00B7 ' + restDaysLeft(it) + 'd', bought: 'bought', dropped: 'let go' }[st];
  }

  function progress(it, st) {
    if (st === 'bought') return { p: 100, label: 'bought for ' + money(it.paid || it.price) };
    if (st === 'undecided') {
      const d = daysBetween(it.addedAt, todayStr());
      return { p: 0, label: 'still deciding \u00B7 ' + (d === 0 ? 'added today' : 'added ' + d + (d === 1 ? ' day ago' : ' days ago')) };
    }
    if (it.mode === 'save') {
      const p = it.price ? Math.min(100, Math.round((it.saved || 0) / it.price * 100)) : 0;
      if (p >= 100) return { p: 100, label: st === 'resting' ? 'fully saved \u00B7 resting' : 'fully saved' };
      return { p, label: p + '% saved \u00B7 ' + money(it.price - (it.saved || 0)) + ' to go' };
    }
    if (!it.target) return { p: 0, label: 'add the price you\u2019d pay' };
    const p = Math.min(100, Math.round(it.target / it.price * 100));
    if (it.price <= it.target) return { p: 100, label: st === 'resting' ? 'hit your price \u00B7 resting' : 'hit your price' };
    const sale = saleById(it.saleId);
    if (sale && sale.end >= todayStr()) {
      const d = daysBetween(todayStr(), sale.start);
      if (d > 0) return { p, label: 'sale in ' + d + (d === 1 ? ' day' : ' days') };
      return { p, label: 'sale is on now \u00B7 check the price' };
    }
    return { p, label: money(it.price - it.target) + ' above your price' };
  }

  function metaText(it) {
    const first = it.history && it.history.length ? it.history[0].price : it.price;
    if (it.mode === 'undecided') return first > it.price ? 'was ' + money(first) : CATEGORIES[it.category] || 'thinking about it';
    if (it.mode === 'save') return money(it.saved || 0) + ' saved';
    if (it.target && it.price <= it.target && first > it.price) return 'was ' + money(first);
    return it.target ? 'want it at ' + money(it.target) : 'no target yet';
  }

  const activeItems = () => S.items.filter(i => i.status !== 'bought' && i.status !== 'dropped');
  function counts() {
    const c = { all: 0, wait: 0, save: 0, undecided: 0, ready: 0 };
    activeItems().forEach(it => { c.all++; c[tabOf(stateOf(it))]++; });
    return c;
  }
  function biggestDrop() {
    let best = null;
    activeItems().forEach(it => {
      if (!it.history || it.history.length < 2) return;
      const diff = it.history[0].price - it.price;
      if (diff > 0 && (!best || diff > best.diff)) best = { it, diff };
    });
    return best;
  }

  // ---------- More icons and small pieces ----------
  const svg = (d, s, w) => '<svg width="' + (s || 18) + '" height="' + (s || 18) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (w || 1.8) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  Object.assign(ICON, {
    left: svg('<path d="m15 6-6 6 6 6"/>', 16, 2.2),
    right: svg('<path d="m9 6 6 6-6 6"/>', 16, 2.2),
    close: svg('<path d="M18 6 6 18M6 6l12 12"/>', 16, 2.2),
    cal: svg('<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/>', 18),
    bag: svg('<path d="M5 8h14l-1 13H6Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>', 18),
    list: svg('<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>', 16, 2),
    grid4: svg('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>', 16, 2),
    finds: svg('<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z"/><path d="M7.5 7.5h.01"/>', 18),
    gallery: svg('<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>', 18),
    chev: svg('<path d="m9 6 6 6-6 6"/>', 14, 2.4),
    hanger: svg('<path d="M12 7a2 2 0 1 1 2-2c0 1-1 1.5-2 2.3V9"/><path d="M12 9 3 15.5a1.2 1.2 0 0 0 .7 2.2h16.6a1.2 1.2 0 0 0 .7-2.2Z"/>', 18),
    keep: svg('<path d="M19.5 12.6 12 20l-7.5-7.4A5 5 0 1 1 12 6a5 5 0 1 1 7.5 6.6Z"/><path d="M12 10.5v.01"/>', 18),
    logout: svg('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>', 16, 1.9),
    plusBig: svg('<path d="M12 5v14M5 12h14"/>', 26, 2.2),
    menu: svg('<path d="M4 7h16M4 12h16M4 17h16"/>', 22, 1.9),
    camera: svg('<path d="M4 8h3l2-3h6l2 3h3v11H4Z"/><circle cx="12" cy="13" r="3.5"/>', 18, 1.8),
    upload: svg('<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>', 22, 1.8),
    expand: svg('<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>', 14, 2),
    minus: svg('<path d="M5 12h14"/>', 18, 2.2),
    plusL: svg('<path d="M12 5v14M5 12h14"/>', 18, 2.2),
    trash: svg('<path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15M10 11v6M14 11v6"/>', 22, 1.8),
    alert: svg('<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 2 18a2 2 0 0 0 1.7 3h16.6a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/>', 22, 1.8)
  });
  const kbd = k => '<kbd>' + esc(k) + '</kbd>';
  const FAVC = ['#6558C9', '#C2415B', '#2F8F6B', '#C98A1E', '#3A6FB0', '#8B5CA8', '#D2691E'];
  function storeFav(it) {
    const name = storeName(it);
    let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const f = faviconFor(it.url);
    return '<span class="fav-wrap" style="--letter:' + FAVC[h % FAVC.length] + '" aria-hidden="true">' + esc((name || '\u2022').charAt(0)) +
      (f ? '<img src="' + esc(f) + '" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">' : '') + '</span>';
  }
  const tileClass = it => it.image ? ' has-photo' : '';
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const PRIORITY = { must: 'Must have', nice: 'Nice to have', someday: 'Someday' };
  const STATUS = { wait: 'Waiting for sale', save: 'Saving up', undecided: 'Still deciding', ready: 'Ready to buy', resting: 'Sleeping on it', bought: 'Bought', dropped: 'Let go' };
  function statusLine(it, st) {
    if (st === 'bought') return 'Bought' + (it.boughtAt ? ' ' + fmtDate(it.boughtAt) : '');
    if (st === 'resting') { const d = restDaysLeft(it); return 'Resting \u00B7 ' + d + (d === 1 ? ' day' : ' days') + ' left'; }
    const pr = progress(it, st);
    const short = { wait: 'Waiting', save: 'Saving', undecided: 'Deciding', ready: 'Ready', bought: 'Bought', dropped: 'Let go' }[st];
    return short + ' \u00B7 ' + pr.label.replace('still deciding \u00B7 ', '');
  }
  const heartBtn = it => '<button class="heart-btn' + (it.liked ? ' on' : '') + '" data-action="heart" data-id="' + it.id + '" aria-pressed="' + !!it.liked + '" aria-label="' + (it.liked ? 'In Keepsakes. Click to take it out' : 'Keep in Keepsakes') + '">' + (it.liked ? ICON.heart : ICON.heartLine) + '</button>';
  const DAYNAMES = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
  const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const datePill = () => { const d = new Date(); return DAYNAMES[d.getDay()] + ' \u00B7 ' + d.getDate() + ' ' + MONTHS[d.getMonth()].toUpperCase(); };
  const isGrid = () => S.settings.view !== 'list';

  // ---------- Header and side bar ----------
  const NAV = [['finds', 'My finds', 'finds'], ['wardrobe', 'Wardrobe', 'hanger'], ['keepsakes', 'Keepsakes', 'keep'], ['sales', 'Sale calendar', 'cal'], ['gallery', 'Gallery', 'gallery'], ['bought', 'Bought', 'bag']];
  const logo = () => '<button class="logo" data-action="view" data-view="finds" aria-label="Wish list, go to my finds">wish list' + ICON.spark('currentColor', 17) + '</button>';
  const cur = v => ' aria-current="' + (U.view === v ? 'page' : 'false') + '"';
  const addBtn = () => '<button class="btn btn-accent" data-action="add">' + ICON.plus + 'Add a find</button>';

  function header() {
    return '<header class="top"><div class="brand">' + logo() + '<span class="date-pill">' + datePill() + '</span></div>' +
      '<nav class="nav" aria-label="Main">' + NAV.map(([v, l]) => '<button data-action="view" data-view="' + v + '"' + cur(v) + '>' + l + '</button>').join('') +
      '<button data-action="view" data-view="settings"' + cur('settings') + '>' + ICON.gear.replace(/width="19" height="19"/, 'width="16" height="16"') + 'Settings</button></nav>' +
      '<div class="top-actions"><button class="icon-btn" data-action="toggle-theme" aria-label="Switch theme"></button>' + addBtn() + avatarBtn() + '</div></header>';
  }
  function sidebar() {
    return '<aside class="sidebar">' + logo() + '<span class="date-pill">' + datePill() + '</span>' + addBtn() +
      '<nav class="side-nav" aria-label="Main">' + NAV.map(([v, l, ic]) => '<button data-action="view" data-view="' + v + '"' + cur(v) + '>' + ICON[ic] + l + '</button>').join('') + '</nav>' +
      '<div class="side-foot"><button class="side-link" data-action="view" data-view="settings"' + cur('settings') + '>' + ICON.gear + 'Settings</button>' +
      '<button class="side-link" data-action="toggle-theme" aria-label="Switch theme"></button>' +
      (ACCOUNT ? '<div class="side-acct">' + avatarBtn() + '<div class="grow"><p class="t">' + esc(ACCOUNT.name || 'You') + '</p><p class="s">' + esc(ACCOUNT.email) + '</p></div></div>' : '') + '</div></aside>';
  }

  // ---------- My finds ----------
  function glance() {
    const act = activeItems();
    const c = counts();
    const total = act.reduce((s, i) => s + (i.price || 0), 0);
    const saved = act.reduce((s, i) => s + (i.saved || 0), 0);
    const stat = (tab, label, color) => '<button class="glance-stat" data-action="tab" data-tab="' + tab + '"><span><i class="dot" style="background:var(--' + color + ')"></i>' + label + '</span><b>' + c[tab] + '</b></button>';
    return '<section class="glance" aria-label="Your list at a glance"><div><p class="label">Your list at a glance</p><p class="big-money">' + money(total) + ' <small>across ' + act.length + (act.length === 1 ? ' find' : ' finds') + ' \u00B7 ' + money(saved) + ' saved</small></p></div>' +
      '<div class="glance-stats">' + stat('ready', 'Ready', 'ready') + stat('wait', 'Waiting', 'wait') + stat('save', 'Saving', 'save') + stat('undecided', 'Deciding', 'und') + '</div></section>';
  }
  const TABS = [['all', 'Everything', ''], ['wait', 'Waiting', 'wait'], ['save', 'Saving', 'save'], ['undecided', 'Deciding', 'und'], ['ready', 'Ready', 'ready']];
  function filterChips(action) {
    const c = counts();
    return TABS.map(([t, l, col]) => '<button class="filter" data-action="' + action + '" data-tab="' + t + '" aria-pressed="' + (U.tab === t) + '">' + (col && U.tab !== t ? '<i class="dot" style="background:var(--' + col + ')"></i>' : '') + l + ' <span class="n">' + c[t] + '</span></button>').join('');
  }
  function toolbar() {
    return '<div class="toolbar"><div class="filters" role="group" aria-label="Show">' + filterChips('tab') + '</div>' +
      '<div class="tools"><label class="search">' + ICON.search + '<span class="sr-only">Search your finds</span><input id="q" type="search" placeholder="Search your finds" autocomplete="off" value="' + esc(U.q) + '">' + kbd('/') + '</label>' +
      '<div class="seg" role="group" aria-label="Show finds as"><button data-action="set-view" data-v="list" aria-pressed="' + !isGrid() + '">' + ICON.list + 'List</button><button data-action="set-view" data-v="grid" aria-pressed="' + isGrid() + '">' + ICON.grid4 + 'Grid</button></div></div></div>';
  }
  const ORDER = { ready: 0, resting: 1, wait: 2, save: 3, undecided: 4 };
  function filteredItems() {
    const q = U.q.trim().toLowerCase();
    return activeItems().filter(it => {
      const st = stateOf(it);
      if (U.tab !== 'all' && tabOf(st) !== U.tab) return false;
      if (!q) return true;
      return [it.name, storeName(it), it.notes, CATEGORIES[it.category]].join(' ').toLowerCase().includes(q);
    }).sort((a, b) => (ORDER[stateOf(a)] - ORDER[stateOf(b)]) || String(b.addedAt).localeCompare(String(a.addedAt)));
  }
  function card(it) {
    const st = stateOf(it);
    return '<div class="card s-' + st + '" role="button" tabindex="0" data-action="select" data-id="' + it.id + '" aria-current="' + (U.sel === it.id) + '" aria-label="' + esc(it.name) + ', ' + money(it.price) + '">' +
      '<div class="tile' + tileClass(it) + '">' + photo(it, 96) + heartBtn(it) + '</div>' +
      '<div class="card-body"><div class="card-title"><span class="name">' + esc(it.name) + '</span><span class="price">' + money(it.price) + '</span></div>' +
      '<div class="store">' + storeFav(it) + '<span>' + esc(storeName(it) || CATEGORIES[it.category]) + '</span></div>' +
      '<div class="status-line"><i class="st-dot"></i><span>' + esc(statusLine(it, st)) + '</span></div></div></div>';
  }
  function row(it) {
    const st = stateOf(it);
    return '<div class="row s-' + st + '" role="button" tabindex="0" data-action="select" data-id="' + it.id + '" aria-current="' + (U.sel === it.id) + '">' +
      '<span class="thumb' + tileClass(it) + '">' + photo(it, 40) + '</span>' +
      '<span class="grow"><span class="name">' + esc(it.name) + '</span><span class="store">' + storeFav(it) + '<span>' + esc(storeName(it) || CATEGORIES[it.category]) + '</span></span>' +
      '<span class="status-line"><i class="st-dot"></i><span>' + esc(statusLine(it, st)) + '</span></span></span>' +
      '<span class="price">' + money(it.price) + '</span></div>';
  }

  function saleCard(it) {
    const sale = saleById(it.saleId);
    const url = safeUrl(it.url);
    const shop = storeName(it) || 'store';
    const open = url ? '<a class="link" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">Open in ' + esc(shop) + ' \u2197</a>' : '';
    if (sale) {
      const t = todayStr();
      let when;
      if (sale.end < t) when = 'Ended ' + fmtDate(sale.end);
      else { const d = daysBetween(t, sale.start); when = d > 0 ? 'Starts in ' + d + (d === 1 ? ' day' : ' days') + ' \u00B7 ' + fmtDate(sale.start) : 'On now \u00B7 ends ' + fmtDate(sale.end); }
      return '<div class="sale-card"><span class="sale-ico">' + ICON.cal + '</span><div class="grow"><p class="t">' + esc(sale.name) + '</p><p class="s">' + when + '</p></div>' + open + '</div>';
    }
    if (!url) return '';
    return '<div class="sale-card"><span class="sale-ico">' + storeFav(it) + '</span><div class="grow"><p class="t">' + esc(shop) + '</p><p class="s">' + (it.mode === 'sale' ? 'Not watching a sale yet \u00B7 pick one in Edit' : 'Check the price now and then') + '</p></div>' + open + '</div>';
  }

  // The stacked detail panel. Shown beside your finds, or in a window from Bought and Gallery.
  function detailHtml(it, inModal) {
    const st = stateOf(it);
    const pr = progress(it, st);
    const act = st !== 'bought' && st !== 'dropped';
    const shop = storeName(it);
    const list = inModal ? [] : currentList();
    const idx = list.findIndex(i => i.id === it.id);
    const hist = (it.history || []).slice().reverse().slice(0, 5);
    const head = inModal
      ? '<p class="count">' + esc(STATUS[st]) + '</p><h2 id="modal-title">' + esc(it.name) + '</h2>'
      : '<p class="count">Find ' + (idx + 1) + ' of ' + list.length + '</p><h2>' + esc(it.name) + '</h2>';
    const nav = inModal
      ? '<button class="icon-btn sm" data-action="close" aria-label="Close">' + ICON.close + '</button>'
      : '<button class="icon-btn sm" data-action="prev" aria-label="Previous find (K)"' + (list.length < 2 ? ' disabled' : '') + '>' + ICON.left + '</button>' +
        '<button class="icon-btn sm" data-action="next" aria-label="Next find (J)"' + (list.length < 2 ? ' disabled' : '') + '>' + ICON.right + '</button>' +
        '<button class="icon-btn sm" data-action="deselect" aria-label="Close (Esc)">' + ICON.close + '</button>';
    const photos = photosOf(it);
    const pi = Math.min(U.photo[it.id] || 0, Math.max(0, photos.length - 1));
    const shown = photos[pi] || it.image;
    const img = shown ? '<img class="blur" src="' + esc(shown) + '" alt="" aria-hidden="true" referrerpolicy="no-referrer" onerror="this.style.visibility=\'hidden\'"><img class="main" src="' + esc(shown) + '" alt="' + esc(it.name) + '" referrerpolicy="no-referrer" onerror="this.style.visibility=\'hidden\'">' : '';
    const thumbs = photos.length > 1 ? '<div class="d-thumbs" role="group" aria-label="Photos">' + photos.map((u, i) => '<button type="button" class="d-thumb" data-action="show-photo" data-id="' + it.id + '" data-i="' + i + '" aria-pressed="' + (i === pi) + '" aria-label="Photo ' + (i + 1) + ' of ' + photos.length + '"><img src="' + esc(u) + '" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.remove()"></button>').join('') + '</div>' : '';
    let body;
    if (st === 'undecided') {
      body = '<div class="decide"><p>Do you still want it?</p><div class="decide-row">' +
        '<button class="btn btn-line" data-action="decide" data-mode="sale" data-id="' + it.id + '">Yes, wait for a sale</button>' +
        '<button class="btn btn-line" data-action="decide" data-mode="save" data-id="' + it.id + '">Yes, save up for it</button>' +
        '<button class="btn btn-ghost" data-action="letgo" data-id="' + it.id + '">No, let it go</button></div></div>';
    } else if (act) {
      body = '<div><div class="bar"><i style="width:' + pr.p + '%"></i></div><div class="bar-row"><span>' + esc(cap(pr.label)) + '</span><span>' + pr.p + '% of the way</span></div></div>';
    } else {
      body = '<p class="note">' + (st === 'bought' ? 'Bought on ' + fmtDate(it.boughtAt || todayStr()) + ' for ' + money(it.paid || it.price) + '.' : 'You let this one go.') + '</p>';
    }
    return '<article class="detail s-' + st + '">' +
      '<div class="d-head"><div>' + head + '</div><div class="d-nav">' + nav + '</div></div>' +
      '<div class="d-photo' + tileClass(it) + (it.image ? ' zoomable" role="button" tabindex="0" data-action="zoom" data-id="' + it.id + '" data-i="' + pi + '" aria-label="View the full photo of ' + esc(it.name) : '') + '">' + doodle(it.category, 120) + img + heartBtn(it) +
      (it.image ? '<span class="expand" aria-hidden="true">' + ICON.expand + (photos.length > 1 ? (pi + 1) + ' / ' + photos.length : 'Full photo') + '</span>' : '') + '</div>' + thumbs +
      '<div class="d-meta"><div class="store">' + storeFav(it) + '<span>' + esc([shop, CATEGORIES[it.category], PRIORITY[it.priority || 'nice']].filter(Boolean).join(' \u00B7 ')) + '</span></div>' +
      '<span class="pill"><i class="st-dot"></i>' + esc(STATUS[st]) + '</span></div>' +
      '<div class="d-stats"><div><p>' + (st === 'bought' ? 'Paid' : 'Price now') + '</p><b>' + money(st === 'bought' ? (it.paid || it.price) : it.price) + '</b></div>' +
      '<div><p>' + (it.mode === 'save' ? 'Goal' : 'Price I\u2019d pay') + '</p><b>' + (it.mode === 'save' ? money(it.price) : (it.target ? money(it.target) : '\u2014')) + '</b></div>' +
      '<div><p>Saved</p><b>' + money(it.saved || 0) + '</b></div></div>' +
      body +
      (st === 'resting' ? '<p class="resting">It\u2019s ready, but it\u2019s still resting. Give it ' + restDaysLeft(it) + ' more ' + (restDaysLeft(it) === 1 ? 'day' : 'days') + ' and see if you still love it.</p>' : '') +
      saleCard(it) +
      (it.notes ? '<p class="note">' + esc(it.notes) + '</p>' : '') +
      (hist.length > 1 ? '<div><p class="eyebrow" style="margin-bottom:6px">Price history</p><ul class="history">' + hist.map(h => '<li><span>' + fmtDate(h.date) + '</span><span>' + money(h.price) + '</span></li>').join('') + '</ul></div>' : '') +
      '<div class="d-actions">' +
      (act ? '<button class="btn btn-ghost" data-action="edit" data-id="' + it.id + '">Edit</button>' +
        '<span class="push"></span>' +
        (it.mode === 'save' ? '<button class="btn btn-line" data-action="money" data-id="' + it.id + '">+ Add money</button>' : '<button class="btn btn-line" data-action="price" data-id="' + it.id + '">Update price</button>') +
        '<button class="btn btn-accent" data-action="buy" data-id="' + it.id + '">I bought it</button>'
        : '<span class="push"></span><button class="btn btn-line" data-action="restore" data-id="' + it.id + '">Back to my list</button>') +
      '</div>' +
      '<div class="d-foot">' +
      (act && it.mode === 'save' ? '<button data-action="price" data-id="' + it.id + '">Update price</button>' : '') +
      (safeUrl(it.url) ? '<button data-action="refetch" data-id="' + it.id + '">Refresh photos</button>' : '') +
      (act && st !== 'undecided' ? '<button data-action="letgo" data-id="' + it.id + '">I don\u2019t want it anymore</button>' : '') +
      '<button class="del" data-action="delete" data-id="' + it.id + '">Delete</button></div></article>';
  }

  // Make sure the selection still makes sense for what's shown.
  function fixSelection(items) {
    if (U.sel && !items.some(i => i.id === U.sel)) U.sel = null;
    if (!U.sel && !isGrid() && !U.noAuto && items.length && !isPhone()) U.sel = items[0].id;
  }
  function findsArea() {
    const items = filteredItems();
    fixSelection(items);
    if (!items.length) {
      return '<div class="empty"><h3>Nothing here' + (U.q ? ' for \u201C' + esc(U.q) + '\u201D' : '') + '</h3><p>' + (U.q ? 'Try another word, or clear the search.' : 'No finds in this group right now.') + '</p>' +
        '<div class="btn-row"><button class="btn btn-line" data-action="tab" data-tab="all">Show everything</button></div></div>';
    }
    const sel = U.sel && !isPhone() ? find(U.sel) : null;
    const left = isGrid() ? '<div class="grid">' + items.map(card).join('') + '</div>' : '<div class="list-card">' + items.map(row).join('') + '</div>';
    return '<div class="finds' + (sel ? ' split' : '') + '"><div class="finds-left">' + left + '</div>' +
      (sel ? '<div class="detail-col">' + detailHtml(sel, false) + '</div>' : '') + '</div>';
  }
  function updateFinds() {
    const a = document.getElementById('finds-area');
    if (a) a.innerHTML = U.view === 'wardrobe' ? wardrobeArea() : U.view === 'keepsakes' ? keepsakesArea() : findsArea();
  }
  function viewFinds() {
    if (!activeItems().length) {
      const had = S.items.length > 0;
      return '<div class="empty" style="padding:72px 24px">' + ICON.spark('var(--logo)', 34) + '<h3>' + (had ? 'Your list is clear' : 'What are you wishing for?') + '</h3>' +
        '<p>' + (had ? 'Everything is bought or let go. Add the next thing you love.' : 'Paste a product link and I\u2019ll fill in the photo, name and price. Then wait for a sale, save up, or sleep on it.') + '</p>' +
        '<div class="btn-row">' + addBtn() + (had ? '' : '<button class="btn btn-line" data-action="sample">Try with sample finds</button>') + '</div></div>';
    }
    return glance() + toolbar() + '<div id="finds-area">' + findsArea() + '</div>';
  }

  // ---------- Wardrobe: every find, by category ----------
  const SORTS = [['new', 'Newest first'], ['low', 'Price: low to high'], ['high', 'Price: high to low'], ['close', 'Closest to the price I\u2019d pay']];
  function wardrobePool() {
    return S.items.filter(i => i.status === 'active' || (U.wBought && i.status === 'bought'));
  }
  function wardrobeItems() {
    let list = wardrobePool();
    if (U.wCat !== 'all') list = list.filter(i => (CATEGORIES[i.category] ? i.category : 'other') === U.wCat);
    const gap = i => (i.target ? Math.max(0, i.price - i.target) / i.target : Infinity);
    const by = {
      new: (a, b) => String(b.addedAt).localeCompare(String(a.addedAt)),
      low: (a, b) => (a.price || 0) - (b.price || 0),
      high: (a, b) => (b.price || 0) - (a.price || 0),
      close: (a, b) => gap(a) - gap(b) || (a.price || 0) - (b.price || 0)
    }[U.wSort] || ((a, b) => 0);
    // Finds you still want come before ones you bought.
    return list.slice().sort((a, b) => ((a.status === 'bought') - (b.status === 'bought')) || by(a, b));
  }
  function wardrobeArea() {
    const items = wardrobeItems();
    if (U.sel && !items.some(i => i.id === U.sel)) U.sel = null;
    if (!items.length) {
      return '<div class="empty"><h3>Nothing in ' + esc(U.wCat === 'all' ? 'your wardrobe' : CATEGORIES[U.wCat] || 'this category') + ' yet</h3><p>Finds you add in this category show up here.</p>' +
        (U.wCat !== 'all' ? '<div class="btn-row"><button class="btn btn-line" data-action="wcat" data-cat="all">Show all</button></div>' : '') + '</div>';
    }
    return splitArea(items, card);
  }
  function viewWardrobe() {
    const pool = wardrobePool();
    const count = id => pool.filter(i => (CATEGORIES[i.category] ? i.category : 'other') === id).length;
    const cats = S.categories.filter(c => count(c.id) > 0);
    if (U.wCat !== 'all' && !cats.some(c => c.id === U.wCat)) U.wCat = 'all';
    const tabs = '<button class="filter" data-action="wcat" data-cat="all" aria-pressed="' + (U.wCat === 'all') + '">All <span class="n">' + pool.length + '</span></button>' +
      cats.map(c => '<button class="filter" data-action="wcat" data-cat="' + esc(c.id) + '" aria-pressed="' + (U.wCat === c.id) + '">' + esc(c.name) + ' <span class="n">' + count(c.id) + '</span></button>').join('');
    return '<div class="page-head"><div><h1>Wardrobe</h1><p class="sub">Everything on your list, sorted by what it is.</p></div>' +
      '<div class="w-tools"><label class="w-toggle"><input type="checkbox" class="switch" id="w-bought"' + (U.wBought ? ' checked' : '') + '>Include bought</label>' +
      '<div class="select-sort"><select id="w-sort" aria-label="Sort">' + SORTS.map(([v, l]) => '<option value="' + v + '"' + (U.wSort === v ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></div></div></div>' +
      (pool.length ? '<div class="filters cat-tabs" role="group" aria-label="Category">' + tabs + '</div><div id="finds-area">' + wardrobeArea() + '</div>'
        : '<div class="empty"><h3>Your wardrobe is empty</h3><p>Add a find and it lands here, under its category.</p><div class="btn-row">' + addBtn() + '</div></div>');
  }

  // ---------- Keepsakes: the finds closest to your heart ----------
  const keepsakeItems = () => S.items.filter(i => i.liked && i.status === 'active').sort((a, b) => String(b.likedAt || b.addedAt).localeCompare(String(a.likedAt || a.addedAt)));
  function keepsakesArea() {
    const items = keepsakeItems();
    if (U.sel && !items.some(i => i.id === U.sel)) U.sel = null;
    if (!items.length) return '';
    return splitArea(items, card, 'keep');
  }
  function viewKeepsakes() {
    const items = keepsakeItems();
    const yours = S.items.filter(i => i.liked && i.status === 'bought');
    const left = items.reduce((s, i) => s + Math.max(0, (i.price || 0) - (i.saved || 0)), 0);
    const pics = items.filter(i => i.image).slice(0, 3);
    const hero = '<section class="keep-hero"><div class="keep-text"><p class="keep-eyebrow">' + ICON.heart + 'Closest to your heart</p><h1>Keepsakes</h1>' +
      '<p class="keep-line">' + (items.length ? items.length + (items.length === 1 ? ' find' : ' finds') + ' you treasure most \u00B7 ' + money(left) + (items.length === 1 ? ' to make it yours' : ' to make them yours') : 'The finds you love the most, all in one place.') + '</p></div>' +
      (pics.length ? '<div class="keep-stack" aria-hidden="true">' + pics.map(i => '<span style="background-image:url(\'' + esc(i.image).replace(/'/g, '%27') + '\')"></span>').join('') + '</div>' : '<div class="keep-heart" aria-hidden="true">' + ICON.heart + '</div>') + '</section>';
    const empty = '<div class="empty keep-empty"><h3>Nothing kept yet</h3><p>Tap the \u2661 on any find to keep it here, with the ones that matter most.</p><div class="btn-row"><button class="btn btn-line" data-action="view" data-view="finds">Go to my finds</button></div></div>';
    const yoursHtml = yours.length ? '<p class="section-title">Already yours</p><div class="grid keep-yours">' + yours.map(it =>
      '<div class="card s-bought" role="button" tabindex="0" data-action="open" data-id="' + it.id + '" aria-label="' + esc(it.name) + '"><div class="tile' + tileClass(it) + '">' + photo(it, 80) + '<span class="badge">\u2713 Yours</span></div>' +
      '<div class="card-body"><div class="card-title"><span class="name">' + esc(it.name) + '</span><span class="price">' + money(it.paid || it.price) + '</span></div></div></div>').join('') + '</div>' : '';
    return hero + (items.length ? '<div id="finds-area">' + keepsakesArea() + '</div>' : empty) + yoursHtml;
  }

  // The shared layout: cards on the left, the open find beside them.
  function splitArea(items, render, extra) {
    const sel = U.sel && !isPhone() ? find(U.sel) : null;
    return '<div class="finds' + (sel ? ' split' : '') + (extra ? ' ' + extra : '') + '"><div class="finds-left"><div class="grid">' + items.map(render).join('') + '</div></div>' +
      (sel ? '<div class="detail-col">' + detailHtml(sel, false) + '</div>' : '') + '</div>';
  }
  // Which list the open find belongs to, for "Find 3 of 8" and J / K.
  function currentList() {
    if (U.view === 'wardrobe') return wardrobeItems();
    if (U.view === 'keepsakes') return keepsakeItems();
    return filteredItems();
  }
  const LIST_VIEWS = ['finds', 'wardrobe', 'keepsakes'];

  // ---------- Sale calendar ----------
  function viewSales() {
    const t = todayStr();
    const all = S.sales.slice().sort((a, b) => a.start.localeCompare(b.start));
    const upcoming = all.filter(s => s.end >= t);
    const past = all.filter(s => s.end < t);
    const next = upcoming[0];
    const row = s => {
      const watched = activeItems().filter(i => i.saleId === s.id);
      const d0 = toDate(s.start);
      const live = s.start <= t && s.end >= t;
      const isPast = s.end < t;
      const d = daysBetween(t, s.start);
      const when = isPast ? 'ended' : live ? 'on now' : 'in ' + d + (d === 1 ? ' day' : ' days');
      const tag = isPast ? 'Ended' : live ? 'On now' : s === next ? 'Next up' : 'Upcoming';
      return '<div class="sale-row' + (s === next ? ' next' : '') + (isPast ? ' past' : '') + '" role="button" tabindex="0" data-action="edit-sale" data-id="' + s.id + '" aria-label="Edit ' + esc(s.name) + '">' +
        '<span class="date-block"><span>' + MONTHS[d0.getMonth()] + '</span><b>' + d0.getDate() + '</b></span>' +
        '<div class="grow"><p class="t">' + esc(s.name) + '</p><p class="s">' + esc(s.stores ? s.stores + ' \u00B7 ' : '') + fmtDate(s.start) + (s.end !== s.start ? ' \u2013 ' + fmtDate(s.end) : '') + (watched.length ? ' \u00B7 watching ' + watched.length : '') + '</p></div>' +
        (watched.length ? '<span class="thumbs">' + watched.slice(0, 4).map(i => '<span class="' + tileClass(i).trim() + '">' + photo(i, 24) + '</span>').join('') + '</span>' : '') +
        '<span class="when">' + when + '</span><span class="tag' + (live ? ' live' : '') + '">' + tag + '</span></div>';
    };
    // Month calendar
    const now = new Date();
    const ym = U.calMonth || (now.getFullYear() + '-' + pad(now.getMonth() + 1));
    const [Y, M] = ym.split('-').map(Number);
    const first = new Date(Y, M - 1, 1);
    const lead = (first.getDay() + 6) % 7;
    const daysIn = new Date(Y, M, 0).getDate();
    let cells = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(x => '<span class="dow">' + x + '</span>').join('');
    for (let i = 0; i < lead; i++) cells += '<span></span>';
    for (let day = 1; day <= daysIn; day++) {
      const k = Y + '-' + pad(M) + '-' + pad(day);
      const onSale = S.sales.filter(s => s.start <= k && s.end >= k);
      cells += onSale.length
        ? '<button type="button" class="day sale' + (k === t ? ' today' : '') + '" data-action="cal-day" data-ids="' + onSale.map(s => s.id).join(',') + '" title="' + esc(onSale.map(s => s.name).join(', ')) + '" aria-label="' + day + ' ' + MONTHS_LONG[M - 1] + ': ' + esc(onSale.map(s => s.name).join(', ')) + '">' + day + '</button>'
        : '<span class="day' + (k === t ? ' today' : '') + '">' + day + '</span>';
    }
    return '<div class="page-head"><div><h1>Sale calendar</h1><p class="sub">The big sales in India this year. Dates are estimates, so tap a sale to fix it when a store announces the real dates.</p></div>' +
      '<button class="btn btn-line" data-action="add-sale">' + ICON.plus + 'Add a sale</button></div>' +
      '<div class="sales-layout"><div class="sale-list">' + upcoming.map(row).join('') +
      (past.length ? '<p class="section-title">Already over</p>' + past.map(row).join('') : '') +
      (!all.length ? '<div class="empty"><h3>No sales yet</h3><p>Add the sales you care about.</p></div>' : '') + '</div>' +
      '<aside class="panel"><div class="cal-head"><h2>' + MONTHS_LONG[M - 1] + ' ' + Y + '</h2><div class="d-nav"><button class="icon-btn sm" data-action="cal" data-d="-1" aria-label="Previous month">' + ICON.left + '</button><button class="icon-btn sm" data-action="cal" data-d="1" aria-label="Next month">' + ICON.right + '</button></div></div>' +
      '<div class="cal">' + cells + '</div>' +
      '<div class="legend"><span><i style="background:var(--active)"></i>Today</span><span><i style="background:var(--soft);border:1px solid var(--line)"></i>Sale days</span></div>' +
      '<p class="tip">Click a sale day to jump to that sale. Pick a sale for a find in Edit and it shows up here with its photo, so you know what to check when the sale starts.</p></aside></div>';
  }

  // ---------- Bought ----------
  function viewBought() {
    const bought = S.items.filter(i => i.status === 'bought').sort((a, b) => String(b.boughtAt).localeCompare(String(a.boughtAt)));
    const gone = S.items.filter(i => i.status === 'dropped');
    const firstPrice = i => (i.history && i.history.length ? Math.max.apply(null, i.history.map(h => h.price)) : i.price);
    const savedBy = bought.reduce((s, i) => s + Math.max(0, firstPrice(i) - (i.paid || i.price)), 0);
    const spent = bought.reduce((s, i) => s + (i.paid || i.price || 0), 0);
    const head = '<div class="page-head"><div><h1>Bought</h1><p class="sub">Everything you treated yourself to, and the things you decided you didn\u2019t need.</p></div></div>';
    if (!bought.length && !gone.length) return head + '<div class="empty"><h3>Nothing bought yet</h3><p>When you buy a find, it moves here, and you\u2019ll see how much waiting saved you.</p></div>';
    const bcard = it => '<div class="card s-bought" role="button" tabindex="0" data-action="open" data-id="' + it.id + '" aria-label="' + esc(it.name) + '">' +
      '<div class="tile' + tileClass(it) + '">' + photo(it, 96) + '<span class="badge">\u2713 Bought ' + fmtDate(it.boughtAt || todayStr()) + '</span></div>' +
      '<div class="card-body"><div class="card-title"><span class="name">' + esc(it.name) + '</span><span class="price">' + money(it.paid || it.price) + '</span></div>' +
      '<div class="store">' + storeFav(it) + '<span>' + esc(storeName(it) || CATEGORIES[it.category]) + '</span></div>' +
      (firstPrice(it) > (it.paid || it.price) ? '<div class="status-line"><i class="st-dot" style="background:var(--ready)"></i><span>Saved ' + money(firstPrice(it) - (it.paid || it.price)) + ' by waiting</span></div>' : '') + '</div></div>';
    return head +
      '<section class="summary"><div><p class="label" style="font-size:13px;color:var(--muted)">Saved by waiting</p><p class="big-money">' + money(savedBy) + '</p></div>' +
      '<div class="glance-stats"><div class="stat"><p>Spent</p><b>' + money(spent) + '</b></div><div class="stat"><p>Bought</p><b>' + bought.length + '</b></div><div class="stat"><p>Let go</p><b>' + gone.length + '</b></div></div></section>' +
      (bought.length ? '<div class="grid">' + bought.map(bcard).join('') + '</div>' : '') +
      (gone.length ? '<p class="section-title">Let go</p><div class="panel" style="padding:8px 12px">' + gone.map(it =>
        '<div class="letgo-row"><span class="thumb' + tileClass(it) + '">' + photo(it, 32) + '</span><div class="grow"><p class="t">' + esc(it.name) + '</p><p class="s">' + esc(storeName(it) || CATEGORIES[it.category]) + '</p></div>' +
        '<span class="was">' + money(it.price) + '</span><button class="btn btn-line" data-action="restore" data-id="' + it.id + '">Bring back</button><button class="icon-btn sm" data-action="delete" data-id="' + it.id + '" aria-label="Delete ' + esc(it.name) + ' for good">' + ICON.close + '</button></div>').join('') + '</div>' : '');
  }

  // ---------- Settings ----------
  const SHORTCUTS = [['N', 'Add a find'], ['/', 'Search your finds'], ['J K', 'Next or previous find'], ['Esc', 'Close the find or a window'], ['+ \u2212 0', 'Zoom a full photo in, out, or back to fit'], ['V', 'List or grid'], ['1 \u2013 5', 'Everything, Waiting, Saving, Deciding, Ready'],
    ['F', 'My finds'], ['W', 'Wardrobe'], ['H', 'Keepsakes'], ['C', 'Sale calendar'], ['G', 'Gallery'], ['B', 'Bought'], ['S', 'Settings'], ['T', 'Top bar or side bar'], ['D', 'Light or dark'], ['?', 'Show these shortcuts']];
  const keysHtml = () => '<ul class="keys">' + SHORTCUTS.map(([k, l]) => '<li><span>' + l + '</span><span>' + k.split(' ').map(x => x === '\u2013' ? x : kbd(x)).join(' ') + '</span></li>').join('') + '</ul>';
  // Settings: a menu of sections on the left, the open section on the right. On a phone the menu is its own screen.
  const SI = d => '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  const SET_ICON = {
    account: SI('<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>'),
    appearance: SI('<path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.6-.9 1.2-1.8-.5-1-.1-2.2 1.1-2.2H17a4 4 0 0 0 4-4c0-5-4-10-9-10Z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/>'),
    sleep: SI('<path d="M6 3h12M6 21h12M7 3c0 5 10 5 10 9s-10 4-10 9M17 3c0 5-10 5-10 9s10 4 10 9"/>'),
    sales: SI('<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/>'),
    cats: SI('<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z"/><path d="M7.5 7.5h.01"/>'),
    backup: SI('<path d="M7 18a5 5 0 1 1 1-9.9A6 6 0 0 1 19.5 10 4 4 0 0 1 18 18Z"/><path d="M12 12v6M9.5 15.5 12 18l2.5-2.5"/>'),
    keys: SI('<rect x="2" y="6" width="20" height="13" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 15h10"/>'),
    tour: SI('<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5Z"/>'),
    light: SI('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
    dark: SI('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/>'),
    system: SI('<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>'),
    chev: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',
    back: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>',
    check: '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="currentColor"/><path d="m8 12.5 2.6 2.5L16 9.5" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    ring: '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>'
  };
  function setSections() {
    const n = S.settings.coolOff ? S.settings.coolDays : 0;
    return [
      ACCOUNT && ['account', 'Account', 'Profile photo, sign out'],
      ['appearance', 'Appearance', 'Theme, menu, how finds show'],
      ['sleep', 'Sleep on it', n ? 'New finds rest ' + n + (n === 1 ? ' day' : ' days') : 'Off \u00B7 finds can be ready right away'],
      ['sales', 'Sales to watch', S.sales.length + (S.sales.length === 1 ? ' sale' : ' sales') + ' in \u201CWatch during a sale\u201D'],
      ['cats', 'Categories', 'Add or remove categories'],
      ['backup', 'Export & backup', 'Spreadsheet, PDF or full backup'],
      !touchOnly() && ['keys', 'Keyboard shortcuts', 'Every key, in one place']
    ].filter(Boolean);
  }
  function viewSettings() {
    const secs = setSections();
    const phone = isPhone();
    if (!U.setSec || !secs.some(x => x[0] === U.setSec)) U.setSec = phone ? null : secs[0][0];
    const first = ACCOUNT && ACCOUNT.name ? esc(ACCOUNT.name.split(' ')[0]) : '';
    const head = '<div class="page-head set-head"><div><h1>Settings</h1><p class="sub">' + (first ? 'Hello, ' + first + ' \u2726' : 'Make Wish List work the way you like.') + '</p></div></div>';
    const foot = '<p class="set-foot"><span>Wish List</span><a href="privacy.html" target="_blank" rel="noopener">Privacy</a><a href="terms.html" target="_blank" rel="noopener">Terms</a></p>';
    const item = ([k, t, sub]) => '<button class="set-item" data-action="set-sec" data-sec="' + k + '" aria-current="' + (!phone && U.setSec === k) + '"><span class="set-ico">' + SET_ICON[k] + '</span><span class="grow"><b>' + t + '</b><small>' + sub + '</small></span>' + SET_ICON.chev + '</button>';
    const tourItem = '<button class="set-item" data-action="start-tour"><span class="set-ico tourico">' + SET_ICON.tour + '</span><span class="grow"><b>Take the tour</b><small>A 1-minute walk-through</small></span>' + SET_ICON.chev + '</button>';
    const me = ACCOUNT ? '<div class="set-me">' + avatarHtml(46) + '<div class="grow"><p class="t">' + esc(ACCOUNT.name || 'You') + '</p><p class="s">' + esc(ACCOUNT.email) + '</p></div></div>' : '';
    if (phone && !U.setSec) {
      const acct = ACCOUNT ? '<button class="set-me set-me-btn" data-action="set-sec" data-sec="account">' + avatarHtml(52) + '<span class="grow"><b>' + esc(ACCOUNT.name || 'You') + '</b><small>Account \u00B7 photo, sign out</small></span>' + SET_ICON.chev + '</button>' : '';
      return head + acct + '<nav class="set-list" aria-label="Settings sections">' + secs.filter(x => x[0] !== 'account').map(item).join('') + tourItem + '</nav>' + foot;
    }
    const pane = '<section class="set-pane" aria-label="' + esc(secs.find(x => x[0] === U.setSec)[1]) + '">' + (phone ? '<button class="set-back" data-action="set-sec" data-sec="">' + SET_ICON.back + 'Settings</button>' : '') + setPane(U.setSec) + '</section>';
    if (phone) return pane;
    return head + '<div class="set-card"><aside class="set-rail">' + me + '<nav class="set-nav" aria-label="Settings sections">' + secs.map(item).join('') + '<span class="set-div"></span>' + tourItem + '</nav>' + foot + '</aside>' + pane + '</div>';
  }
  const setGroup = (title, sub, body) => '<div class="set-group"><p class="t">' + title + '</p>' + (sub ? '<p class="s">' + sub + '</p>' : '') + body + '</div>';
  const setTitle = (t, sub) => '<h2 class="set-title">' + t + '</h2><p class="set-sub">' + sub + '</p>';
  function choiceCard(action, v, title, sub, on, mini) {
    return '<button class="choice" data-action="' + action + '" data-v="' + v + '" aria-pressed="' + on + '">' + (mini || '') +
      '<span class="choice-txt"><b>' + title + '</b><small>' + sub + '</small></span><span class="choice-mark">' + (on ? SET_ICON.check : SET_ICON.ring) + '</span></button>';
  }
  const MINI = {
    top: '<span class="mini mini-top"><span class="bar1"></span><span class="body1"></span></span>',
    side: '<span class="mini"><span class="side1"></span><span class="body1"></span></span>',
    grid: '<span class="mini mini-grid"><i></i><i></i><i></i><i></i></span>',
    list: '<span class="mini mini-list"><i></i><i></i><i></i></span>'
  };
  function setPane(k) {
    const st = S.settings;
    if (k === 'account') return accountPane();
    if (k === 'appearance') {
      const pref = Theme.pref();
      const seg = (v, l) => '<button data-action="theme" data-theme="' + v + '" aria-pressed="' + (pref === v) + '">' + SET_ICON[v] + l + '</button>';
      return setTitle('Appearance', 'How Wish List looks and where things sit.') +
        setGroup('Theme', 'Light, dark, or the same as your device.', '<div class="seg seg-lg" role="group" aria-label="Theme">' + seg('light', 'Light') + seg('dark', 'Dark') + seg('system', 'Auto') + '</div>') +
        (touchOnly() ? '' : setGroup('Menu', 'Where the menu sits. Press ' + kbd('T') + ' to switch any time.', '<div class="choices">' +
          choiceCard('set-nav', 'top', 'Top bar', 'Pages across the top', (st.nav || 'top') === 'top', MINI.top) + choiceCard('set-nav', 'side', 'Side bar', 'Pages down the left', st.nav === 'side', MINI.side) + '</div>')) +
        setGroup('Show finds as', isPhone() ? 'Photos or compact rows.' : 'Press ' + kbd('V') + ' to switch.', '<div class="choices">' +
          choiceCard('set-view', 'grid', 'Grid', isPhone() ? 'Photos first' : 'Photos first, open beside', isGrid(), MINI.grid) + choiceCard('set-view', 'list', 'List', isPhone() ? 'Compact rows' : 'Compact rows, open beside', !isGrid(), MINI.list) + '</div>');
    }
    if (k === 'sleep') return setTitle('Sleep on it', 'A pause before you buy, so you\u2019re sure you still want it.') +
      setGroup('Rest new finds for', 'Even when a find hits your price, it waits this long before it shows as ready. Choose Never to skip it.', '<div class="select-sm">' + sleepSelect() + '</div>');
    if (k === 'sales') return setTitle('Sales to watch', 'The choices in \u201CWatch during a sale\u201D. They show on the Sale calendar.') + salesBody();
    if (k === 'cats') return setTitle('Categories', 'The choices in \u201CCategory\u201D. They\u2019re also the tabs in Wardrobe.') + catsBody();
    if (k === 'backup') {
      const n = S.items.length;
      const row = (action, icon, title, sub, btn) => '<div class="export-row"><span class="set-ico">' + icon + '</span><div class="grow"><p class="t">' + title + '</p><p class="s">' + sub + '</p></div><button class="btn btn-line" data-action="' + action + '"' + (n ? '' : ' disabled') + '>' + btn + '</button></div>';
      return setTitle('Export your list', ACCOUNT ? 'Your list is saved to your account. Export a copy whenever you like.' : 'Your list lives in this browser only. Export a copy now and then.') +
        '<div class="set-group">' +
        row('export-csv', SI('<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 9h18M3 15h18M9 3v18"/>'), 'Spreadsheet', 'A table with one row per find. Opens in Excel, Google Sheets or Numbers.', 'Download .csv') +
        row('export-pdf', SI('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>'), 'PDF', 'A tidy page with photos, grouped by status. To print, keep or send.', 'Save as PDF') +
        (n ? '' : '<p class="s" style="margin-top:12px">Add a find first, then you can export your list.</p>') + '</div>' +
        setGroup('Full backup', 'One file with everything, including sales, categories and settings. Use it to restore your list later, here or on another device.',
          '<div class="btn-row"><button class="btn btn-line" data-action="export">Download full backup</button><label class="btn btn-ghost" style="cursor:pointer">Restore from a backup<input type="file" id="import" accept="application/json,.json" class="sr-only"></label></div>') +
        setGroup('Start over', 'Removes every find, sale and category' + (ACCOUNT ? ' from your account' : '') + '. This can\u2019t be undone.', '<div class="btn-row"><button class="btn btn-danger" data-action="reset">Clear everything</button></div>');
    }
    if (k === 'keys') return setTitle('Keyboard shortcuts', 'Press ' + kbd('?') + ' anywhere to see these.') + '<div class="set-group">' + keysHtml() + '</div>';
    return '';
  }
  function sleepSelect() {
    const st = S.settings;
    const cur = st.coolOff ? st.coolDays : 0;
    const opts = [0, 1, 3, 7, 14, 30, 60, 90];
    if (!opts.includes(cur)) opts.push(cur);
    opts.sort((a, b) => a - b);
    return '<select id="set-sleep" aria-label="Sleep on it">' + opts.map(n => '<option value="' + n + '"' + (n === cur ? ' selected' : '') + '>' + (n === 0 ? 'Never' : n + (n === 1 ? ' day' : ' days')) + '</option>').join('') + '</select>';
  }
  function salesBody() {
    const t = todayStr();
    const list = S.sales.slice().sort((a, b) => (a.end < t) - (b.end < t) || a.start.localeCompare(b.start));
    return '<div class="set-group"><div class="panel-head"><div><p class="t">Your sales</p><p class="s">Click a sale to change its dates.</p></div>' +
      '<button class="btn btn-line btn-sm" data-action="add-sale">' + ICON.plus + 'Add</button></div>' +
      (list.length ? '<ul class="opt-list">' + list.map(s => {
        const n = activeItems().filter(i => i.saleId === s.id).length;
        return '<li class="' + (s.end < t ? 'past' : '') + '"><button class="opt-main" data-action="edit-sale" data-id="' + s.id + '"><b>' + esc(s.name) + '</b><span>' + fmtDate(s.start) + (s.end !== s.start ? ' \u2013 ' + fmtDate(s.end) : '') + (s.end < t ? ' \u00B7 ended' : '') + (n ? ' \u00B7 watching ' + n : '') + '</span></button>' +
          '<button class="icon-btn sm" data-action="delete-sale" data-id="' + s.id + '" aria-label="Remove ' + esc(s.name) + '">' + ICON.close + '</button></li>';
      }).join('') + '</ul>' : '<p class="s" style="margin-top:12px">No sales yet. Add the ones you care about.</p>') + '</div>';
  }
  function catsBody() {
    const used = id => S.items.filter(i => i.category === id).length;
    return setGroup('Your categories', 'Finds in a category you remove move to Other.',
      '<div class="cat-chips">' + S.categories.map(c => '<span class="cat-chip">' + esc(c.name) + (used(c.id) ? '<i>' + used(c.id) + '</i>' : '') +
        (c.id === 'other' ? '' : '<button data-action="del-cat" data-cat="' + esc(c.id) + '" aria-label="Remove ' + esc(c.name) + '">' + ICON.close + '</button>') + '</span>').join('') + '</div>' +
      '<form class="cat-add" data-form="cat" novalidate><input type="text" name="name" maxlength="30" placeholder="New category, e.g. Sarees" aria-label="New category" autocomplete="off"><button class="btn btn-line" type="submit">' + ICON.plus + 'Add</button></form>');
  }

  // ---------- Gallery view ----------
  const galleryItems = () => activeItems().filter(it => U.tab === 'all' || tabOf(stateOf(it)) === U.tab);
  function viewGallery() {
    if (!activeItems().length) return '<div class="empty"><h3>Your gallery is empty</h3><p>Add a few finds first, then wander through them here.</p><div class="btn-row">' + addBtn() + '</div></div>';
    const n = galleryItems().length;
    return '<div class="gallery-wrap"><div class="g-stage" id="g-stage" role="region" aria-label="Gallery of your finds. Drag, scroll or use the arrow keys to move around."></div><div class="g-fade" aria-hidden="true"></div>' +
      '<div class="g-bar"><p class="t">All your finds <span>' + n + '</span></p><div class="filters" role="group" aria-label="Show">' + filterChips('gtab') + '</div></div>' +
      (n ? '' : '<div class="empty" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%)"><h3>Nothing in this group</h3><button class="btn btn-line" data-action="gtab" data-tab="all">Show everything</button></div>') +
      '<p class="g-hint">Drag, scroll or use the arrow keys \u00B7 click a find to open it \u00B7 Esc to go back</p></div>';
  }

  // ---------- Render ----------
  const VIEWS = { wardrobe: viewWardrobe, keepsakes: viewKeepsakes, finds: viewFinds, sales: viewSales, gallery: viewGallery, bought: viewBought, settings: viewSettings };
  function render() {
    Gallery.unmount();
    if (!VIEWS[U.view]) U.view = 'finds';
    const gm = U.view === 'gallery' ? ' gallery-mode' : '';
    const body = '<main class="main view-' + U.view + '" id="main">' + VIEWS[U.view]() + '</main>';
    const app = document.getElementById('app');
    app.innerHTML = isPhone()
      ? '<div class="wrap' + gm + '">' + phoneHeader() + body + '</div>' + tabbar()
      : S.settings.nav === 'side' && !touchOnly()
        ? '<div class="shell">' + sidebar() + '<div class="wrap' + gm + '">' + body + '</div></div>'
        : '<div class="wrap' + gm + '">' + header() + body + '</div>';
    Theme.apply();
    if (U.view === 'settings' || U.view === 'wardrobe') enhanceSelects(app);
    if (U.view === 'gallery') { fitGallery(); const st = document.getElementById('g-stage'); if (st && galleryItems().length) Gallery.mount(st); }
  }
  // The gallery fills the window from just under the top bar to the bottom edge.
  function fitGallery() {
    const g = document.querySelector('.gallery-wrap');
    const bar = document.querySelector('.tabbar');
    const under = bar && bar.offsetParent !== null ? bar.offsetHeight : 0;
    if (g) g.style.height = Math.max(380, window.innerHeight - g.getBoundingClientRect().top - window.scrollY - under) + 'px';
  }
  window.addEventListener('resize', () => { if (U.view === 'gallery') fitGallery(); });
  const refreshViews = () => { const y = window.scrollY; const q = document.activeElement && document.activeElement.id === 'q'; render(); window.scrollTo(0, y); if (q) { const el = document.getElementById('q'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } } };

  // ---------- Theme ----------
  const Theme = (function () {
    const KEYT = 'wantlist.theme';
    const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
    const pref = () => store.get(KEYT) || 'system';
    const resolved = () => { const p = pref(); return p === 'system' ? (mq && mq.matches ? 'dark' : 'light') : p; };
    function apply() {
      const t = resolved();
      document.documentElement.setAttribute('data-theme', t);
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', t === 'dark' ? '#15141C' : '#F7F7FA');
      document.querySelectorAll('[data-action="toggle-theme"]').forEach(b => {
        const icon = t === 'dark' ? ICON.sun : ICON.moon;
        b.innerHTML = b.classList.contains('side-link') ? icon + (t === 'dark' ? 'Light theme' : 'Dark theme') : icon;
        b.setAttribute('aria-label', t === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
      });
    }
    function set(p) { store.set(KEYT, p); apply(); }
    function toggle() { set(resolved() === 'dark' ? 'light' : 'dark'); }
    if (mq && mq.addEventListener) mq.addEventListener('change', () => { if (pref() === 'system') apply(); });
    return { pref, resolved, apply, set, toggle };
  })();

  // ---------- Themed dropdowns ----------
  // Each <select> stays in the form (so values submit normally) but is shown as a themed button and menu.
  const CHEVRON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  const CHECK = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
  let openMenu = null;
  function closeMenu(focusBtn) {
    if (!openMenu) return;
    const m = openMenu;
    openMenu = null;
    m.list.remove();
    m.wrap.classList.remove('open');
    m.btn.setAttribute('aria-expanded', 'false');
    if (focusBtn) m.btn.focus();
  }
  function enhanceSelects(root) {
    root.querySelectorAll('select:not([data-enhanced])').forEach(sel => {
      sel.dataset.enhanced = '1';
      sel.tabIndex = -1;
      sel.setAttribute('aria-hidden', 'true');
      const wrap = document.createElement('div');
      wrap.className = 'select';
      sel.parentNode.insertBefore(wrap, sel);
      wrap.appendChild(sel);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'select-btn';
      btn.setAttribute('aria-haspopup', 'listbox');
      btn.setAttribute('aria-expanded', 'false');
      const label = sel.id && root.querySelector('label[for="' + sel.id + '"]');
      if (label) { label.htmlFor = ''; label.addEventListener('click', () => btn.focus()); btn.id = sel.id + '-btn'; label.htmlFor = btn.id; }
      const sync = () => { const o = sel.options[sel.selectedIndex]; btn.innerHTML = '<span>' + esc(o ? o.textContent : '') + '</span>' + CHEVRON; };
      sync();
      wrap.appendChild(btn);
      sel.addEventListener('change', sync);

      function open() {
        closeMenu(false);
        const list = document.createElement('ul');
        list.className = 'menu';
        list.setAttribute('role', 'listbox');
        list.id = 'menu-' + (sel.id || uid());
        btn.setAttribute('aria-controls', list.id);
        let active = Math.max(0, sel.selectedIndex);
        const items = Array.from(sel.options).map((o, i) => {
          const li = document.createElement('li');
          li.setAttribute('role', 'option');
          li.id = list.id + '-' + i;
          li.setAttribute('aria-selected', String(i === sel.selectedIndex));
          li.innerHTML = '<span>' + esc(o.textContent) + '</span>' + (i === sel.selectedIndex ? CHECK : '');
          li.addEventListener('mousemove', () => setActive(i));
          li.addEventListener('mousedown', ev => ev.preventDefault());
          li.addEventListener('click', () => choose(i));
          list.appendChild(li);
          return li;
        });
        function setActive(i) {
          active = Math.max(0, Math.min(items.length - 1, i));
          items.forEach((li, k) => li.classList.toggle('active', k === active));
          btn.setAttribute('aria-activedescendant', items[active].id);
          const li = items[active];
          if (li.offsetTop < list.scrollTop) list.scrollTop = li.offsetTop - 6;
          else if (li.offsetTop + li.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = li.offsetTop + li.offsetHeight - list.clientHeight + 6;
        }
        function choose(i) {
          sel.selectedIndex = i;
          sel.dispatchEvent(new Event('change', { bubbles: true }));
          closeMenu(true);
        }
        (modal.open ? modal : document.body).appendChild(list);
        const r = btn.getBoundingClientRect();
        list.style.minWidth = r.width + 'px';
        list.style.left = Math.min(r.left, window.innerWidth - Math.max(r.width, list.offsetWidth) - 8) + 'px';
        const below = window.innerHeight - r.bottom - 12;
        if (below < Math.min(list.scrollHeight, 280) && r.top > below) { list.style.bottom = (window.innerHeight - r.top + 6) + 'px'; list.style.maxHeight = Math.min(280, r.top - 16) + 'px'; }
        else { list.style.top = (r.bottom + 6) + 'px'; list.style.maxHeight = Math.min(280, below) + 'px'; }
        wrap.classList.add('open');
        btn.setAttribute('aria-expanded', 'true');
        openMenu = { wrap, btn, list, setActive: d => setActive(active + d), choose: () => choose(active), first: () => setActive(0), last: () => setActive(items.length - 1), find: ch => { const i = items.findIndex((li, k) => k > active && li.textContent.toLowerCase().startsWith(ch)); const j = i >= 0 ? i : items.findIndex(li => li.textContent.toLowerCase().startsWith(ch)); if (j >= 0) setActive(j); } };
        setActive(active);
      }
      btn.addEventListener('click', () => { if (openMenu && openMenu.btn === btn) closeMenu(true); else open(); });
      btn.addEventListener('keydown', ev => {
        const k = ev.key;
        const isOpen = openMenu && openMenu.btn === btn;
        if (!isOpen && (k === 'ArrowDown' || k === 'ArrowUp' || k === 'Enter' || k === ' ')) { ev.preventDefault(); open(); return; }
        if (!isOpen) return;
        if (k === 'ArrowDown') { ev.preventDefault(); openMenu.setActive(1); }
        else if (k === 'ArrowUp') { ev.preventDefault(); openMenu.setActive(-1); }
        else if (k === 'Home') { ev.preventDefault(); openMenu.first(); }
        else if (k === 'End') { ev.preventDefault(); openMenu.last(); }
        else if (k === 'Enter' || k === ' ') { ev.preventDefault(); openMenu.choose(); }
        else if (k === 'Escape') { ev.preventDefault(); ev.stopPropagation(); closeMenu(true); }
        else if (k === 'Tab') closeMenu(false);
        else if (k.length === 1) openMenu.find(k.toLowerCase());
      });
    });
  }
  document.addEventListener('mousedown', e => { if (openMenu && !openMenu.wrap.contains(e.target) && !openMenu.list.contains(e.target)) closeMenu(false); });
  window.addEventListener('resize', () => closeMenu(false));
  document.addEventListener('scroll', e => { if (openMenu && !openMenu.list.contains(e.target)) closeMenu(false); }, true);

  // ---------- Modals ----------
  const modal = document.getElementById('modal');
  function openModal(title, html, wide) {
    modal.className = wide ? 'wide' : '';
    modal.innerHTML = '<div class="m-head"><h2 id="modal-title">' + title + '</h2><div class="m-head-r esc">' + kbd('Esc') + '<span>to close</span><button class="icon-btn sm" data-action="close" aria-label="Close">' + ICON.close + '</button></div></div><div class="m-body">' + html + '</div>';
    closeMenu(false);
    DatePicker.close(false);
    enhanceSelects(modal);
    DatePicker.enhance(modal);
    if (!modal.open) modal.showModal();
    const first = modal.querySelector('[autofocus], input:not([type=hidden]):not([type=radio]):not([type=checkbox]):not([type=file]), .select-btn, textarea');
    if (first) first.focus();
  }
  function openDetailModal(it) {
    modal.className = 'wide';
    modal.innerHTML = '<div class="m-body flush">' + detailHtml(it, true) + '</div>';
    closeMenu(false);
    if (!modal.open) modal.showModal();
    const b = modal.querySelector('[data-action="close"]');
    if (b) b.focus();
  }
  const closeModal = () => { closeMenu(false); if (modal.open) modal.close(); };
  modal.addEventListener('cancel', e => {
    if (openMenu) { e.preventDefault(); closeMenu(true); }
    else if (DatePicker.isOpen()) { e.preventDefault(); DatePicker.close(true); }
  });
  modal.addEventListener('close', () => DatePicker.close(false));
  modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });
  modal.addEventListener('close', () => { if (Gallery.mounted()) Gallery.refresh(); });

  // Show the latest version of a find wherever it is open.
  function showDetail(it) {
    if (modal.open && modal.querySelector('.detail')) openDetailModal(it);
    else refreshViews();
  }

  function saleOptions(selected) {
    return '<option value="">No particular sale</option>' + upcomingSales().map(s => '<option value="' + s.id + '"' + (s.id === selected ? ' selected' : '') + '>' + esc(s.name) + ' (' + fmtDate(s.start) + ')</option>').join('');
  }

  function itemForm(it) {
    const e = it || { mode: 'undecided', priority: 'nice', category: 'other' };
    const rupee = (id, name, val, extra) => '<div class="prefix"><span>\u20B9</span><input id="' + id + '" name="' + name + '" type="number" min="0" inputmode="numeric" placeholder="0" value="' + (val || '') + '"' + (extra || '') + '></div>';
    const opt = (v, l, cur) => '<option value="' + v + '"' + (cur === v ? ' selected' : '') + '>' + l + '</option>';
    const chip = (v, l, col) => '<label><input type="radio" name="mode" value="' + v + '"' + (e.mode === v ? ' checked' : '') + '><i class="dot" style="background:var(--' + col + ')"></i>' + l + '</label>';
    const hint = !it && S.settings.coolOff ? '<span class="hint-text">New finds sleep for ' + S.settings.coolDays + ' days first</span>' : '';
    openModal(it ? 'Edit find' : 'Add a find',
      '<form class="m-form" data-form="item" data-id="' + (it ? it.id : '') + '" novalidate>' +
      '<div class="field"><label for="f-url">Product link <span class="hint">(paste it and I\u2019ll fill in the rest)</span></label><div class="link-row"><input id="f-url" name="url" type="text" inputmode="url" autocomplete="off" placeholder="https://www.myntra.com/\u2026" value="' + esc(e.url) + '"' + (it ? '' : ' autofocus') + '>' +
      '<button type="button" class="btn btn-line" data-action="paste-link">Paste</button></div>' +
      '<p class="fetch-status" id="fetch-status" aria-live="polite">' + (it ? '' : 'Paste a link and I\u2019ll fill in the photos, name and price.') + '</p></div>' +
      '<div class="field"><span class="lbl">Photos <span class="hint">(from the link, or add your own)</span></span>' +
      '<div class="pz" id="photo-zone"><div class="pz-strip" id="link-preview"></div>' +
      '<label class="pz-drop" for="f-files">' + ICON.upload + '<span class="pz-t"><b>Drop photos here</b> or <u>browse</u></span><span class="pz-s">JPG, PNG or WebP \u00B7 you can also paste a photo</span>' +
      '<input id="f-files" type="file" accept="image/*" multiple class="sr-only"></label>' +
      '<div class="pz-phone"><label class="pz-btn" for="f-camera">' + ICON.camera + 'Take photo<input id="f-camera" type="file" accept="image/*" capture="environment" class="sr-only"></label>' +
      '<label class="pz-btn" for="f-files">' + ICON.gallery + 'Choose photos</label></div></div></div>' +
      '<input type="hidden" name="image" id="f-image" value="' + esc(e.image) + '">' +
      '<input type="hidden" name="images" id="f-images" value="' + esc(JSON.stringify(photosOf(e))) + '">' +
      '<div class="fields-2 fields-name"><div class="field"><label for="f-name">Name</label><input id="f-name" name="name" type="text" required maxlength="90" placeholder="Emerald jhumka earrings" value="' + esc(e.name) + '"></div>' +
      '<div class="field"><label for="f-price">Price now</label>' + rupee('f-price', 'price', e.price, ' required') + '</div></div>' +
      '<div class="fields-2"><div class="field"><label for="f-target">Price I\u2019d pay <span class="hint">(optional)</span></label>' + rupee('f-target', 'target', e.target) + '</div>' +
      '<div class="field"><label for="f-cat">Category <span class="hint">(optional)</span></label><select id="f-cat" name="category">' + Object.keys(CATEGORIES).map(k => opt(k, CATEGORIES[k], e.category)).join('') + '</select></div></div>' +
      '<div class="field"><span class="lbl">Status</span><div class="status-chips" role="radiogroup" aria-label="Status">' +
      chip('undecided', 'Still deciding', 'und') + chip('sale', 'Wait for a sale', 'wait') + chip('save', 'Save up for it', 'save') + '</div></div>' +
      '<div class="field"><label for="f-notes">Note <span class="hint">(optional)</span></label><textarea id="f-notes" name="notes" maxlength="400" placeholder="Size, colour, why you love it">' + esc(e.notes) + '</textarea></div>' +
      '<details class="more"><summary>' + ICON.chev + 'More details <span class="hint">store, savings, priority, sale, photo</span></summary><div class="more-body">' +
      '<div class="fields-2"><div class="field"><label for="f-store">Store</label><input id="f-store" name="store" type="text" maxlength="40" placeholder="From the link" value="' + esc(e.store) + '"></div>' +
      '<div class="field"><label for="f-saved">Saved so far</label>' + rupee('f-saved', 'saved', e.saved) + '</div></div>' +
      '<div class="fields-2"><div class="field"><label for="f-pri">Priority</label><select id="f-pri" name="priority">' + opt('must', 'Must have', e.priority) + opt('nice', 'Nice to have', e.priority) + opt('someday', 'Someday', e.priority) + '</select></div>' +
      '<div class="field"><label for="f-sale">Watch during a sale</label><select id="f-sale" name="saleId">' + saleOptions(e.saleId) + '</select></div></div>' +
      '<div class="field"><label for="f-img">Photo link</label><input id="f-img" type="text" inputmode="url" placeholder="Right-click the product photo \u2192 Copy image address" value="' + esc(e.image) + '"></div>' +
      '</div></details>' +
      '<div class="m-actions">' + hint + '<button type="button" class="btn btn-ghost" data-action="close">Cancel</button><button class="btn btn-accent btn-lg" type="submit">' + (it ? 'Save changes' : 'Add to my list') + '</button></div></form>', true);
    setPreviewImage(e.image || '', photosOf(e));
    wireLinkField(!it);
  }

  // ---------- Photos in the form: from the link, dropped, browsed or pasted ----------
  const isUpload = u => /^data:image\//i.test(u || '');
  function formPhotos() {
    const all = document.getElementById('f-images');
    const main = document.getElementById('f-image');
    let list = [];
    try { list = JSON.parse((all && all.value) || '[]'); } catch (e) { list = []; }
    return { main: main ? main.value : '', list: Array.isArray(list) ? list : [] };
  }
  function setPreviewImage(src, list) {
    const strip = document.getElementById('link-preview');
    const hidden = document.getElementById('f-image');
    const all = document.getElementById('f-images');
    const manual = document.getElementById('f-img');
    if (!strip || !hidden) return;
    let photos = (list || formPhotos().list).slice();
    if (src && !photos.includes(src)) photos.unshift(src);
    photos = photos.filter((u, i) => u && photos.indexOf(u) === i).slice(0, 15);
    if (!src || !photos.includes(src)) src = photos[0] || '';
    hidden.value = src;
    if (all) all.value = JSON.stringify(photos);
    if (manual && document.activeElement !== manual) manual.value = isUpload(src) ? '' : src;
    const zone = document.getElementById('photo-zone');
    if (zone) zone.classList.toggle('has', photos.length > 0);
    strip.innerHTML = photos.map((u, i) => '<div class="pz-thumb' + (u === src ? ' main' : '') + '">' +
      '<button type="button" class="pz-pick" data-action="pick-photo" data-src="' + esc(u) + '" aria-pressed="' + (u === src) + '" aria-label="' + (u === src ? 'Main photo' : 'Make photo ' + (i + 1) + ' the main photo') + '"><img src="' + esc(u) + '" alt="" referrerpolicy="no-referrer" onerror="this.closest(\'.pz-thumb\').remove()"></button>' +
      (u === src ? '<span class="pz-main">Main</span>' : '') +
      '<button type="button" class="pz-x" data-action="drop-photo" data-src="' + esc(u) + '" aria-label="Remove photo ' + (i + 1) + '">' + ICON.close + '</button></div>').join('');
  }
  function dropPhoto(src) {
    const p = formPhotos();
    const list = p.list.filter(u => u !== src);
    setPreviewImage(p.main === src ? list[0] || '' : p.main, list);
  }
  // Shrink a photo from your device so it fits in the browser's storage.
  function readPhoto(file) {
    return new Promise(resolve => {
      if (!file || !/^image\//.test(file.type)) return resolve(null);
      const url = URL.createObjectURL(file);
      const im = new Image();
      im.onload = () => {
        const k = Math.min(1, 1000 / Math.max(im.naturalWidth, im.naturalHeight));
        const w = Math.max(1, Math.round(im.naturalWidth * k)), h = Math.max(1, Math.round(im.naturalHeight * k));
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        const x = c.getContext('2d');
        x.fillStyle = '#fff'; x.fillRect(0, 0, w, h);
        x.drawImage(im, 0, 0, w, h);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', 0.82));
      };
      im.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
      im.src = url;
    });
  }
  // A square, centred crop for your profile photo.
  function readAvatar(file) {
    return new Promise(resolve => {
      if (!file || !/^image\//.test(file.type)) return resolve(null);
      const url = URL.createObjectURL(file);
      const im = new Image();
      im.onload = () => {
        const side = Math.min(im.naturalWidth, im.naturalHeight);
        const sx = (im.naturalWidth - side) / 2, sy = (im.naturalHeight - side) / 2;
        const c = document.createElement('canvas');
        c.width = c.height = 256;
        const x = c.getContext('2d');
        x.fillStyle = '#fff'; x.fillRect(0, 0, 256, 256);
        x.drawImage(im, sx, sy, side, side, 0, 0, 256, 256);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', 0.85));
      };
      im.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
      im.src = url;
    });
  }
  async function addPhotoFiles(files) {
    const list = Array.from(files || []).filter(f => /^image\//.test(f.type));
    if (!list.length) { toast('That isn\u2019t a photo. Try a JPG, PNG or WebP.'); return; }
    const p = formPhotos();
    const room = 15 - p.list.length;
    if (room <= 0) { toast('A find can have up to 15 photos.'); return; }
    const status = document.getElementById('fetch-status');
    if (status) { status.textContent = 'Adding photos\u2026'; status.className = 'fetch-status busy'; }
    const take = list.slice(0, room);
    const read = (await Promise.all(take.map(readPhoto))).filter(Boolean);
    if (!document.getElementById('f-images')) return;
    const now = formPhotos();
    setPreviewImage(now.main || read[0] || '', now.list.concat(read));
    const failed = take.length - read.length;
    if (status) {
      status.textContent = read.length
        ? 'Added ' + read.length + (read.length === 1 ? ' photo.' : ' photos.') + (failed ? ' ' + failed + ' couldn\u2019t be read.' : '') + (list.length > room ? ' A find can have up to 15 photos.' : '')
        : 'Those photos couldn\u2019t be read. Try a JPG or PNG.';
      status.className = 'fetch-status ' + (read.length ? 'ok' : 'warn');
    }
  }
  // Drag and drop anywhere on the Add a find window, and paste a copied photo.
  const zoneOf = () => (modal.open ? document.getElementById('photo-zone') : null);
  const hasFiles = e => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files');
  let dragDepth = 0;
  modal.addEventListener('dragenter', e => { const z = zoneOf(); if (!z || !hasFiles(e)) return; e.preventDefault(); dragDepth++; z.classList.add('over'); });
  modal.addEventListener('dragover', e => { if (zoneOf() && hasFiles(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
  modal.addEventListener('dragleave', () => { const z = zoneOf(); if (!z) return; dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) z.classList.remove('over'); });
  modal.addEventListener('drop', e => {
    const z = zoneOf();
    if (!z) return;
    e.preventDefault(); dragDepth = 0; z.classList.remove('over');
    if (e.dataTransfer && e.dataTransfer.files.length) addPhotoFiles(e.dataTransfer.files);
  });
  modal.addEventListener('paste', e => {
    if (!zoneOf() || !e.clipboardData) return;
    const files = Array.from(e.clipboardData.files || []).filter(f => /^image\//.test(f.type));
    if (files.length) { e.preventDefault(); addPhotoFiles(files); }
  });
  // Dropping a photo just outside the window shouldn't open it in the tab.
  window.addEventListener('dragover', e => { if (modal.open) e.preventDefault(); });
  window.addEventListener('drop', e => { if (modal.open) e.preventDefault(); });

  function wireLinkField(isNew) {
    const url = document.getElementById('f-url');
    const status = document.getElementById('fetch-status');
    const name = document.getElementById('f-name');
    const price = document.getElementById('f-price');
    const storeEl = document.getElementById('f-store');
    const manual = document.getElementById('f-img');
    let last = isNew ? '' : url.value.trim();
    let timer = null;
    let seq = 0;
    const run = () => {
      const v = url.value.trim();
      if (!safeUrl(v) || v === last) return;
      last = v;
      const mine = ++seq;
      if (storeEl && !storeEl.value) storeEl.placeholder = storeFromUrl(v) || 'Filled in from the link';
      status.textContent = 'Looking up the product\u2026';
      status.className = 'fetch-status busy';
      fetchPreview(v).then(p => {
        if (mine !== seq || !document.getElementById('f-url')) return;
        if (!p || (!p.title && !p.image && !p.price)) {
          status.textContent = 'This store didn\u2019t share its details. Type the name and price yourself.';
          status.className = 'fetch-status warn';
          return;
        }
        if (p.title && !name.value.trim()) name.value = p.title;
        if (p.price && !price.value) price.value = p.price;
        if (p.image) {
          const cur = formPhotos();
          const mine = cur.list.filter(isUpload);
          setPreviewImage(isUpload(cur.main) ? cur.main : p.image, mine.concat(photosOf(p)));
        }
        const nPhotos = photosOf(p).length;
        const got = [p.image && (nPhotos > 1 ? nPhotos + ' photos' : 'the photo'), p.title && 'the name', p.price && 'the price'].filter(Boolean);
        const joinAnd = l => l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : l[0];
        const missing = [!p.image && 'photo', !p.title && 'name', !p.price && 'price'].filter(Boolean);
        status.textContent = 'Found ' + joinAnd(got) + '.' + (missing.length ? ' Add the ' + missing.join(' and ') + ' yourself.' : ' Check they look right.');
        status.className = 'fetch-status ok';
      });
    };
    url.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 500); });
    url.addEventListener('paste', () => { clearTimeout(timer); timer = setTimeout(run, 50); });
    url.addEventListener('blur', run);
    if (manual) manual.addEventListener('input', () => { if (safeUrl(manual.value)) setPreviewImage(manual.value.trim()); });
    const files = document.getElementById('f-files');
    if (files) files.addEventListener('change', () => { addPhotoFiles(files.files); files.value = ''; });
    const cam = document.getElementById('f-camera');
    if (cam) cam.addEventListener('change', () => { addPhotoFiles(cam.files); cam.value = ''; });
  }

  function decideForm(it, mode) {
    if (mode === 'save') {
      it.mode = 'save'; save(); closeModal(); refreshViews(); toast('Saving up for it. Add money as you go.');
      return;
    }
    openModal('Wait for a sale',
      '<form data-form="decide" data-id="' + it.id + '" class="m-form"><p class="meta" style="margin:0">What would you happily pay for <b style="color:var(--ink)">' + esc(it.name) + '</b>? It\u2019s ' + money(it.price) + ' now.</p>' +
      '<div class="field"><label for="d-target">Price I\u2019d pay</label><div class="prefix"><span>\u20B9</span><input id="d-target" name="target" type="number" min="1" required inputmode="numeric" value="' + Math.round(it.price * 0.8) + '"></div></div>' +
      '<div class="field"><label for="d-sale">Watch during a sale <span class="hint">(optional)</span></label><select id="d-sale" name="saleId">' + saleOptions(it.saleId) + '</select></div>' +
      '<div class="m-actions"><button type="button" class="btn btn-ghost" data-action="close">Cancel</button><button class="btn btn-accent btn-lg" type="submit">Wait for a sale</button></div></form>');
  }

  function priceForm(it) {
    openModal('Update price',
      '<form data-form="price" data-id="' + it.id + '" class="m-form"><p class="meta" style="margin:0">Checked the store? Enter what <b style="color:var(--ink)">' + esc(it.name) + '</b> costs today. It was ' + money(it.price) + '.</p>' +
      '<div class="field"><label for="p-new">New price</label><div class="prefix"><span>\u20B9</span><input id="p-new" name="price" type="number" min="1" required inputmode="numeric" value="' + it.price + '"></div></div>' +
      '<div class="m-actions"><button type="button" class="btn btn-ghost" data-action="close">Cancel</button><button class="btn btn-accent btn-lg" type="submit">Save price</button></div></form>');
  }

  function moneyForm(it) {
    openModal('Add money',
      '<form data-form="money" data-id="' + it.id + '" class="m-form"><p class="meta" style="margin:0">Saving for <b style="color:var(--ink)">' + esc(it.name) + '</b>: ' + money(it.saved || 0) + ' of ' + money(it.price) + ' so far.</p>' +
      '<div class="field"><label for="m-amt">Amount</label><div class="prefix"><span>\u20B9</span><input id="m-amt" name="amount" type="number" min="1" required inputmode="numeric" placeholder="500"></div></div>' +
      '<div class="m-actions"><button type="button" class="btn btn-ghost" data-action="close">Cancel</button><button class="btn btn-accent btn-lg" type="submit">Add to my savings</button></div></form>');
  }

  function buyForm(it) {
    openModal('You bought it!',
      '<form data-form="buy" data-id="' + it.id + '" class="m-form"><p class="meta" style="margin:0">Enjoy your <b style="color:var(--ink)">' + esc(it.name) + '</b>. How much did you pay?</p>' +
      '<div class="field"><label for="b-paid">Price paid</label><div class="prefix"><span>\u20B9</span><input id="b-paid" name="paid" type="number" min="0" required inputmode="numeric" value="' + it.price + '"></div></div>' +
      '<div class="m-actions"><button type="button" class="btn btn-ghost" data-action="close">Cancel</button><button class="btn btn-accent btn-lg" type="submit">Mark as bought</button></div></form>');
  }

  function saleForm(s) {
    const e = s || { start: todayStr(), end: todayStr() };
    openModal(s ? 'Edit sale' : 'Add a sale',
      '<form data-form="sale" data-id="' + (s ? s.id : '') + '" class="m-form">' +
      '<div class="field"><label for="s-name">Sale name</label><input id="s-name" name="name" type="text" required maxlength="60" placeholder="e.g. Nykaa Pink Friday" value="' + esc(e.name) + '"></div>' +
      '<div class="fields-2"><div class="field"><label for="s-start">Starts</label><input id="s-start" name="start" type="date" data-range-end="s-end" required value="' + esc(e.start) + '"></div>' +
      '<div class="field"><label for="s-end">Ends</label><input id="s-end" name="end" type="date" data-range-start="s-start" required value="' + esc(e.end) + '"></div></div>' +
      '<div class="field"><label for="s-stores">Stores <span class="hint">(optional)</span></label><input id="s-stores" name="stores" type="text" maxlength="60" value="' + esc(e.stores) + '"></div>' +
      '<div class="m-actions">' + (s ? '<button type="button" class="btn btn-danger left" data-action="delete-sale" data-id="' + s.id + '">Delete sale</button>' : '') +
      '<button type="button" class="btn btn-ghost" data-action="close">Cancel</button><button class="btn btn-accent btn-lg" type="submit">' + (s ? 'Save' : 'Add sale') + '</button></div></form>');
  }


  // ---------- Date picker that matches the app ----------
  const DatePicker = (function () {
    let pop = null, btn = null, input = null, view = null;
    const DOW = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
    const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const key = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    const longDate = v => { const d = toDate(v); return WEEK[d.getDay()] + ', ' + d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear(); };
    const other = (inp, attr) => (inp && inp.dataset[attr] ? document.getElementById(inp.dataset[attr]) : null);
    function label(b, inp) { b.querySelector('span').textContent = inp.value ? longDate(inp.value) : 'Pick a date'; }
    function enhance(root) {
      root.querySelectorAll('input[type="date"]').forEach(inp => {
        inp.type = 'hidden';
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'date-btn';
        b.id = inp.id + '-btn';
        b.setAttribute('aria-haspopup', 'dialog');
        b.setAttribute('aria-expanded', 'false');
        b.innerHTML = ICON.cal + '<span></span>' + ICON.chev;
        inp.after(b);
        const lab = root.querySelector('label[for="' + inp.id + '"]');
        if (lab) lab.htmlFor = b.id;
        label(b, inp);
        b.addEventListener('click', () => (pop && btn === b ? close(true) : open(b, inp)));
      });
    }
    // The sale's start and end, so both calendars can shade the days between.
    function range() {
      const startEl = input.dataset.rangeStart ? other(input, 'rangeStart') : input;
      const endEl = input.dataset.rangeEnd ? other(input, 'rangeEnd') : input;
      const paired = !!(input.dataset.rangeStart || input.dataset.rangeEnd);
      return {
        s: paired && startEl ? startEl.value : '',
        e: paired && endEl ? endEl.value : '',
        min: input.dataset.rangeStart && startEl ? startEl.value : ''
      };
    }
    function draw(focusKey) {
      const y = view.getFullYear(), m = view.getMonth();
      const lead = (new Date(y, m, 1).getDay() + 6) % 7;
      const days = new Date(y, m + 1, 0).getDate();
      const r = range(), t = todayStr();
      let cells = DOW.map(d => '<span class="dp-dow" aria-hidden="true">' + d + '</span>').join('');
      for (let i = 0; i < lead; i++) cells += '<span></span>';
      for (let d = 1; d <= days; d++) {
        const k = y + '-' + pad(m + 1) + '-' + pad(d);
        const cls = ['dp-day'];
        if (k === t) cls.push('today');
        if (k === input.value) cls.push('sel');
        if (r.s && r.e && k > r.s && k < r.e) cls.push('in');
        if (r.s && r.e && r.s < r.e && k === r.s) cls.push('start');
        if (r.s && r.e && r.s < r.e && k === r.e) cls.push('end');
        const off = r.min && k < r.min;
        cells += '<button type="button" class="' + cls.join(' ') + '" data-day="' + k + '" tabindex="-1"' + (off ? ' disabled' : '') + ' aria-pressed="' + (k === input.value) + '" aria-label="' + longDate(k) + '">' + d + '</button>';
      }
      let note = '';
      if (r.s && r.e && r.e >= r.s) { const n = daysBetween(r.s, r.e) + 1; note = n + (n === 1 ? ' day' : ' days'); }
      pop.innerHTML = '<div class="dp-head"><button type="button" class="icon-btn sm" data-dp="prev" aria-label="Previous month">' + ICON.left + '</button><b aria-live="polite">' + MONTHS_LONG[m] + ' ' + y + '</b><button type="button" class="icon-btn sm" data-dp="next" aria-label="Next month">' + ICON.right + '</button></div>' +
        '<div class="dp-grid">' + cells + '</div>' +
        '<div class="dp-foot"><button type="button" class="dp-today" data-dp="today">Today</button><span>' + note + '</span></div>';
      const f = pop.querySelector('[data-day="' + focusKey + '"]:not(:disabled)') || pop.querySelector('.dp-day.sel:not(:disabled)') || pop.querySelector('.dp-day.today:not(:disabled)') || pop.querySelector('.dp-day:not(:disabled)');
      if (f) { f.tabIndex = 0; if (focusKey !== false) f.focus(); }
    }
    function place() {
      if (!pop || !btn) return;
      const r = btn.getBoundingClientRect();
      const h = pop.offsetHeight, w = pop.offsetWidth;
      let top = r.bottom + 6;
      if (top + h > window.innerHeight - 8 && r.top - h - 6 > 8) top = r.top - h - 6;
      const left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8));
      pop.style.top = top + 'px';
      pop.style.left = left + 'px';
    }
    function open(b, inp) {
      close(false);
      btn = b; input = inp;
      const base = toDate(inp.value || range().min || todayStr());
      view = new Date(base.getFullYear(), base.getMonth(), 1);
      pop = document.createElement('div');
      pop.className = 'dp';
      pop.setAttribute('role', 'dialog');
      pop.setAttribute('aria-label', 'Choose a date');
      (b.closest('dialog') || document.body).appendChild(pop);
      b.setAttribute('aria-expanded', 'true');
      draw(inp.value || todayStr());
      place();
      pop.addEventListener('click', onClick);
      pop.addEventListener('keydown', onKey);
    }
    function close(focusBtn) {
      if (!pop) return;
      pop.remove();
      pop = null;
      if (btn) { btn.setAttribute('aria-expanded', 'false'); if (focusBtn) btn.focus(); }
      btn = input = null;
    }
    function pick(k) {
      input.value = k;
      label(btn, input);
      // Keep the end on or after the start.
      const end = other(input, 'rangeEnd');
      if (end && end.value && end.value < k) { end.value = k; const eb = document.getElementById(end.id + '-btn'); if (eb) label(eb, end); }
      input.dispatchEvent(new Event('change', { bubbles: true }));
      close(true);
    }
    function onClick(e) {
      const d = e.target.closest('[data-day]');
      if (d && !d.disabled) { pick(d.dataset.day); return; }
      const a = e.target.closest('[data-dp]');
      if (!a) return;
      if (a.dataset.dp === 'prev') { view.setMonth(view.getMonth() - 1); draw(false); }
      else if (a.dataset.dp === 'next') { view.setMonth(view.getMonth() + 1); draw(false); }
      else if (a.dataset.dp === 'today') {
        const t = todayStr(), min = range().min;
        if (!(min && t < min)) pick(t);
        else { const md = toDate(min); view = new Date(md.getFullYear(), md.getMonth(), 1); draw(min); }
      }
    }
    function onKey(e) {
      const k = e.key;
      if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); return; }
      if (k === 'Tab') {
        const f = Array.from(pop.querySelectorAll('button:not(:disabled)')).filter(b => b.tabIndex !== -1);
        if (!f.length) return;
        const i = f.indexOf(document.activeElement);
        if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
        return;
      }
      const cur = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.day : null;
      if (!cur) return;
      const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[k];
      const d = toDate(cur);
      if (step) d.setDate(d.getDate() + step);
      else if (k === 'PageUp') d.setMonth(d.getMonth() - 1);
      else if (k === 'PageDown') d.setMonth(d.getMonth() + 1);
      else return;
      e.preventDefault();
      view = new Date(d.getFullYear(), d.getMonth(), 1);
      draw(key(d));
    }
    document.addEventListener('pointerdown', e => { if (pop && !pop.contains(e.target) && !(btn && btn.contains(e.target))) close(false); }, true);
    window.addEventListener('resize', place);
    document.addEventListener('scroll', place, true);
    return { enhance, close, isOpen: () => !!pop };
  })();

  // ---------- In-app confirm ----------
  const confirmEl = document.getElementById('confirm');
  function ask(o) {
    return new Promise(resolve => {
      const pic = o.item && o.item.image ? '<span class="c-pic"><img src="' + esc(o.item.image) + '" alt="" referrerpolicy="no-referrer" onerror="this.parentNode.remove()"></span>' : '';
      confirmEl.innerHTML = '<div class="c-body">' + (pic || '<span class="c-ico' + (o.danger ? ' danger' : '') + '">' + (o.danger ? ICON.trash : ICON.alert) + '</span>') +
        '<h2 id="confirm-title">' + esc(o.title) + '</h2><p>' + esc(o.text) + '</p></div>' +
        '<div class="c-actions"><button type="button" class="btn btn-line" data-c="no">' + esc(o.cancel || 'Cancel') + '</button>' +
        '<button type="button" class="btn ' + (o.danger ? 'btn-danger-fill' : 'btn-accent') + '" data-c="yes">' + esc(o.ok) + '</button></div>';
      let done = false;
      const finish = v => { if (done) return; done = true; confirmEl.removeEventListener('click', onClick); confirmEl.removeEventListener('close', onClose); if (confirmEl.open) confirmEl.close(); resolve(v); };
      const onClick = e => { const b = e.target.closest('[data-c]'); if (b) finish(b.dataset.c === 'yes'); else if (e.target === confirmEl) finish(false); };
      const onClose = () => finish(false);
      confirmEl.addEventListener('click', onClick);
      confirmEl.addEventListener('close', onClose);
      closeMenu(false);
      confirmEl.showModal();
      confirmEl.querySelector(o.danger ? '[data-c="no"]' : '[data-c="yes"]').focus();
    });
  }

  // ---------- Full photo viewer with zoom ----------
  const Viewer = (function () {
    const el = document.getElementById('viewer');
    let z = 1, px = 0, py = 0, img = null, stage = null, drag = null;
    const MIN = 1, MAX = 6;
    function apply(smooth) {
      if (!img) return;
      if (z <= MIN) { z = MIN; px = 0; py = 0; }
      const r = stage.getBoundingClientRect();
      const lx = Math.max(0, (img.offsetWidth * z - r.width) / 2 + 40), ly = Math.max(0, (img.offsetHeight * z - r.height) / 2 + 40);
      px = Math.max(-lx, Math.min(lx, px)); py = Math.max(-ly, Math.min(ly, py));
      img.style.transition = smooth && !reduceMotion() ? 'transform 180ms ease' : 'none';
      img.style.transform = 'translate(' + px + 'px,' + py + 'px) scale(' + z + ')';
      el.querySelector('.v-z').textContent = Math.round(z * 100) + '%';
      el.querySelector('[data-v="out"]').disabled = z <= MIN;
      el.querySelector('[data-v="in"]').disabled = z >= MAX;
      stage.classList.toggle('zoomed', z > MIN);
    }
    // Zoom so the point under (cx, cy) stays in place.
    function zoomTo(nz, cx, cy, smooth) {
      nz = Math.max(MIN, Math.min(MAX, nz));
      const r = stage.getBoundingClientRect();
      const ox = (cx == null ? r.left + r.width / 2 : cx) - (r.left + r.width / 2);
      const oy = (cy == null ? r.top + r.height / 2 : cy) - (r.top + r.height / 2);
      px = ox - (ox - px) * (nz / z); py = oy - (oy - py) * (nz / z);
      z = nz; apply(smooth);
    }
    let list = [], at = 0;
    function show(i) {
      if (!list.length) return;
      at = (i + list.length) % list.length;
      img.src = list[at];
      z = 1; px = 0; py = 0; apply(false);
      const c = el.querySelector('.v-count');
      if (c) c.textContent = (at + 1) + ' of ' + list.length;
      el.querySelectorAll('.v-thumb').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.i) === at)));
      const t = el.querySelector('.v-thumb[aria-pressed="true"]');
      if (t) t.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    function open(it, start) {
      if (!it || !it.image) return;
      list = photosOf(it);
      at = Math.min(start || 0, list.length - 1);
      const many = list.length > 1;
      const url = safeUrl(it.url);
      el.innerHTML = '<div class="v-top"><div class="v-title"><p class="v-name">' + esc(it.name) + '</p><p class="v-sub">' + esc([storeName(it), money(it.price)].filter(Boolean).join(' · ')) + '</p></div>' +
        '<div class="v-tools"><button type="button" data-v="out" aria-label="Zoom out">' + ICON.minus + '</button><span class="v-z" aria-live="polite">100%</span><button type="button" data-v="in" aria-label="Zoom in">' + ICON.plusL + '</button>' +
        '<button type="button" class="v-fit" data-v="fit">Fit</button>' + (url ? '<a class="v-fit" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">Open in ' + esc(storeName(it) || 'store') + ' ↗</a>' : '') +
        '<button type="button" data-v="close" aria-label="Close">' + ICON.close + '</button></div></div>' +
        '<div class="v-stage"><img class="v-img" src="' + esc(list[at]) + '" alt="' + esc(it.name) + '" referrerpolicy="no-referrer" draggable="false">' +
        (many ? '<button type="button" class="v-arrow prev" data-v="prev" aria-label="Previous photo">' + ICON.left + '</button><button type="button" class="v-arrow next" data-v="next" aria-label="Next photo">' + ICON.right + '</button>' : '') + '</div>' +
        (many ? '<div class="v-foot"><span class="v-count">' + (at + 1) + ' of ' + list.length + '</span><div class="v-thumbs">' + list.map((u, i) => '<button type="button" class="v-thumb" data-v="go" data-i="' + i + '" aria-pressed="' + (i === at) + '" aria-label="Photo ' + (i + 1) + '"><img src="' + esc(u) + '" alt="" referrerpolicy="no-referrer" onerror="this.parentNode.remove()"></button>').join('') + '</div></div>'
          : '<p class="v-hint">Scroll or pinch to zoom · drag to move · double-click to zoom · Esc to close</p>');
      stage = el.querySelector('.v-stage'); img = el.querySelector('.v-img');
      z = 1; px = 0; py = 0;
      el.showModal();
      apply(false);
      el.querySelector('[data-v="in"]').focus();
    }
    const pts = new Map();
    let pinch = null;
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-v]');
      if (!b) return;
      const v = b.dataset.v;
      if (v === 'close') el.close();
      else if (v === 'in') zoomTo(z * 1.5, null, null, true);
      else if (v === 'out') zoomTo(z / 1.5, null, null, true);
      else if (v === 'fit') { z = 1; apply(true); }
      else if (v === 'prev') show(at - 1);
      else if (v === 'next') show(at + 1);
      else if (v === 'go') show(Number(b.dataset.i) || 0);
    });
    el.addEventListener('wheel', e => { if (!stage || !stage.contains(e.target)) return; e.preventDefault(); zoomTo(z * Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0022)), e.clientX, e.clientY, false); }, { passive: false });
    el.addEventListener('dblclick', e => { if (!stage || !stage.contains(e.target) || e.target.closest('.v-arrow')) return; if (z > 1.01) { z = 1; apply(true); } else zoomTo(2.5, e.clientX, e.clientY, true); });
    el.addEventListener('pointerdown', e => {
      if (!stage || !stage.contains(e.target) || e.target.closest('.v-arrow')) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      stage.setPointerCapture(e.pointerId);
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z }; drag = null; }
      else { drag = { x: e.clientX, y: e.clientY, moved: 0 }; }
    });
    el.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && pts.size === 2) { const [a, b] = [...pts.values()]; zoomTo(pinch.z * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d, (a.x + b.x) / 2, (a.y + b.y) / 2, false); return; }
      if (drag && z > 1) { px += e.clientX - drag.x; py += e.clientY - drag.y; drag.moved += Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y); drag.x = e.clientX; drag.y = e.clientY; apply(false); }
    });
    const up = e => {
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
      // A click on the dark area around a photo that isn't zoomed closes the viewer.
      if (drag && drag.moved < 4 && z <= 1 && e.type === 'pointerup' && e.target === stage) el.close();
      drag = null;
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('keydown', e => {
      const k = e.key;
      if (k === '+' || k === '=') { e.preventDefault(); zoomTo(z * 1.5, null, null, true); }
      else if (k === '-' || k === '_') { e.preventDefault(); zoomTo(z / 1.5, null, null, true); }
      else if (k === '0') { e.preventDefault(); z = 1; apply(true); }
      else if (z <= 1 && list.length > 1 && (k === 'ArrowLeft' || k === 'ArrowRight')) { e.preventDefault(); show(at + (k === 'ArrowRight' ? 1 : -1)); }
      else if (z > 1 && k.startsWith('Arrow')) { e.preventDefault(); const s = 60; if (k === 'ArrowLeft') px += s; if (k === 'ArrowRight') px -= s; if (k === 'ArrowUp') py += s; if (k === 'ArrowDown') py -= s; apply(true); }
    });
    window.addEventListener('resize', () => { if (el.open) apply(false); });
    el.addEventListener('close', () => { el.innerHTML = ''; img = stage = null; const f = document.querySelector('.d-photo.zoomable'); if (f) f.focus({ preventScroll: true }); });
    return { open, isOpen: () => el.open };
  })();

  function shortcutsModal() { openModal('Keyboard shortcuts', keysHtml()); }

  // ---------- Gallery: infinite, draggable in every direction ----------
  const Gallery = (function () {
    let stage = null, raf = 0, list = [], pool = [], cols = 0, rows = 0;
    let x = 0, y = 0, tx = 0, ty = 0, TW = 250, TH = 333, CW = 0, CH = 0;
    let drag = null;
    const mod = (a, n) => ((a % n) + n) % n;

    function tileHtml(it) {
      const st = stateOf(it);
      return '<span class="g-inner s-' + st + '"><span class="g-img' + tileClass(it) + '">' + photo(it, Math.round(TW * 0.42)) + '</span>' +
        '<span class="g-cap"><span class="g-name">' + esc(it.name) + '</span><span class="g-price">' + money(it.price) + '</span></span>' +
        '<span class="g-sub"><i class="st-dot"></i>' + esc(statusLine(it, st)) + '</span></span>';
    }
    function build() {
      const small = window.innerWidth < 640;
      TW = small ? 170 : 240; TH = Math.round(TW * 1.33);
      CW = TW + (small ? 18 : 34); CH = TH + 64 + (small ? 18 : 30);
      cols = Math.ceil(stage.clientWidth / CW) + 3;
      rows = Math.ceil(stage.clientHeight / CH) + 3;
      stage.innerHTML = '';
      pool = [];
      for (let i = 0; i < cols * rows; i++) {
        const b = document.createElement('button');
        b.className = 'g-tile';
        b.style.width = TW + 'px';
        b.tabIndex = -1;
        stage.appendChild(b);
        pool.push({ el: b, key: '' });
      }
    }
    function pick(c, r) {
      const n = list.length;
      const step = n > 3 ? Math.floor(n / 2) + 1 : 1;
      return list[mod(c + r * step, n)];
    }
    function frame() {
      if (!stage) return;
      const ease = drag ? 0.35 : (reduceMotion() ? 1 : 0.085);
      x += (tx - x) * ease; y += (ty - y) * ease;
      if (Math.abs(tx - x) < 0.05) x = tx;
      if (Math.abs(ty - y) < 0.05) y = ty;
      const baseC = Math.floor(-x / CW) - 1;
      const baseR = Math.floor(-y / CH) - 1;
      for (let i = 0; i < cols; i++) {
        const c = baseC + i;
        const shift = mod(c, 2) ? CH / 2 : 0;
        for (let j = 0; j < rows; j++) {
          const r = baseR + j;
          const p = pool[j * cols + i];
          const it = pick(c, r);
          const key = c + ':' + r + ':' + it.id;
          if (p.key !== key) { p.key = key; p.el.innerHTML = tileHtml(it); p.el.dataset.id = it.id; p.el.setAttribute('aria-label', it.name + ', ' + money(it.price)); }
          p.el.style.transform = 'translate3d(' + (c * CW + x).toFixed(1) + 'px,' + (r * CH + y + shift - CH / 2).toFixed(1) + 'px,0)';
        }
      }
      raf = requestAnimationFrame(frame);
    }
    function onDown(e) {
      if (e.button !== undefined && e.button !== 0) return;
      drag = { lx: e.clientX, ly: e.clientY, lt: performance.now(), vx: 0, vy: 0, moved: 0, tile: e.target.closest('.g-tile') };
      stage.setPointerCapture(e.pointerId);
      stage.classList.add('dragging');
    }
    function onMove(e) {
      if (!drag) return;
      const now = performance.now();
      const dx = e.clientX - drag.lx, dy = e.clientY - drag.ly;
      const dt = Math.max(1, now - drag.lt);
      tx += dx; ty += dy;
      drag.vx = drag.vx * 0.6 + (dx / dt) * 0.4;
      drag.vy = drag.vy * 0.6 + (dy / dt) * 0.4;
      drag.moved += Math.abs(dx) + Math.abs(dy);
      drag.lx = e.clientX; drag.ly = e.clientY; drag.lt = now;
    }
    function onUp() {
      if (!drag) return;
      const d = drag;
      drag = null;
      stage.classList.remove('dragging');
      if (d.moved < 6) {
        if (d.tile && d.tile.dataset.id) { const it = S.items.find(i => i.id === d.tile.dataset.id); if (it) openDetailModal(it); }
        return;
      }
      if (!reduceMotion()) { tx += d.vx * 260; ty += d.vy * 260; }
    }
    function onWheel(e) {
      e.preventDefault();
      const f = e.deltaMode === 1 ? 32 : 1;
      if (e.shiftKey && !e.deltaX) tx -= e.deltaY * f; else { tx -= e.deltaX * f; ty -= e.deltaY * f; }
    }
    function onKey(e) {
      if (!stage || modal.open || document.getElementById('confirm').open || document.getElementById('viewer').open || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;
      const k = e.key;
      if (k === 'Escape') { e.preventDefault(); go('finds'); }
      else if (k === 'ArrowLeft') { tx += CW; e.preventDefault(); }
      else if (k === 'ArrowRight') { tx -= CW; e.preventDefault(); }
      else if (k === 'ArrowUp') { ty += CH; e.preventDefault(); }
      else if (k === 'ArrowDown') { ty -= CH; e.preventDefault(); }
    }
    let resizeT = 0;
    function onResize() { clearTimeout(resizeT); resizeT = setTimeout(() => { if (stage) build(); }, 120); }

    function mounted() { return !!stage; }
    function mount(el) {
      list = galleryItems();
      if (!list.length) return;
      stage = el;
      document.body.classList.add('no-scroll');
      x = y = tx = ty = 0;
      build();
      stage.addEventListener('pointerdown', onDown);
      stage.addEventListener('pointermove', onMove);
      stage.addEventListener('pointerup', onUp);
      stage.addEventListener('pointercancel', onUp);
      stage.addEventListener('wheel', onWheel, { passive: false });
      window.addEventListener('resize', onResize);
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(frame);
    }
    function unmount() {
      cancelAnimationFrame(raf);
      document.body.classList.remove('no-scroll');
      if (!stage) return;
      window.removeEventListener('resize', onResize);
      stage = null;
      drag = null;
    }
    function refresh() {
      if (!stage) return;
      list = galleryItems();
      if (!list.length) { render(); return; }
      pool.forEach(p => { p.key = ''; });
    }
    document.addEventListener('keydown', onKey);
    return { mount, unmount, mounted, refresh };
  })();

  // ---------- Sample data ----------
  function loadSample() {
    const t = todayStr();
    const ago = n => { const d = toDate(t); d.setDate(d.getDate() - n); return dateKey(d); };
    const up = upcomingSales();
    const s0 = up[0] ? up[0].id : '', s1 = up[1] ? up[1].id : s0;
    const mk = (o, age, hist) => ({ id: uid(), status: 'active', addedAt: ago(age), history: (hist || [o.price]).map((p, i, a) => ({ date: ago(age - Math.round(i * age / Math.max(1, a.length - 1))), price: p })), saved: 0, notes: '', url: '', image: '', photoTried: true, ...o });
    S.items = S.items.concat([
      mk({ name: 'Emerald jhumkas', url: 'https://www.tanishq.co.in/', category: 'jewellery', price: 18500, target: 15000, mode: 'sale', priority: 'must', saved: 2000, saleId: s1, notes: 'The ones with tiny pearls at the bottom.' }, 40),
      mk({ name: 'White sneakers', url: 'https://www.ajio.com/', category: 'shoes', price: 3599, target: 3800, mode: 'sale', priority: 'nice' }, 21, [4499, 3599]),
      mk({ name: 'Kanjivaram saree', url: 'https://www.nallisilks.com/', store: 'Nalli', category: 'ethnic', price: 12000, target: 10500, mode: 'save', priority: 'must', saved: 7200, notes: 'For Meera\u2019s wedding in March.' }, 46),
      mk({ name: 'Linen co-ord', url: 'https://www.myntra.com/', category: 'clothes', price: 3299, target: 2400, mode: 'sale', priority: 'nice', saleId: s0 }, 12),
      mk({ name: 'Tan leather tote', url: 'https://www.nykaafashion.com/', category: 'bags', price: 4250, mode: 'undecided', priority: 'nice' }, 5),
      mk({ name: 'Block-print kurta', url: 'https://www.fabindia.com/', category: 'ethnic', price: 1490, target: 1600, mode: 'sale', priority: 'nice' }, 3, [2190, 1490]),
      mk({ name: 'Rose gold watch', url: 'https://www.amazon.in/', category: 'other', price: 8999, mode: 'undecided', priority: 'someday' }, 9)
    ]);
    save(); render(); toast('Sample finds added. Delete them any time.');
  }


  // ---------- Events ----------
  const find = id => S.items.find(i => i.id === id);
  function go(view) { if (view === 'settings' && U.view !== 'settings' && isPhone()) U.setSec = null; U.view = view; closeModal(); render(); window.scrollTo(0, 0); }

  // Switch the big photo in a find without redrawing the page.
  function showPhoto(btn, it, i) {
    const photos = photosOf(it);
    if (!photos[i]) return;
    U.photo[it.id] = i;
    const d = btn.closest('.detail');
    if (!d) return;
    const box = d.querySelector('.d-photo');
    box.dataset.i = i;
    box.querySelectorAll('img.blur, img.main').forEach(im => { im.src = photos[i]; });
    const ex = box.querySelector('.expand');
    if (ex) ex.innerHTML = ICON.expand + (i + 1) + ' / ' + photos.length;
    d.querySelectorAll('.d-thumb').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.i) === i)));
  }

  function select(id, focusDetail) {
    if (isPhone()) { const it = find(id); if (it) openDetailModal(it); return; }
    U.sel = id; U.noAuto = false;
    updateFinds();
    const el = document.querySelector('[data-action="select"][data-id="' + id + '"]');
    if (el) { el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'nearest', behavior: reduceMotion() ? 'auto' : 'smooth' }); }
    if (focusDetail || window.innerWidth <= 1020) { const d = document.querySelector('.detail-col'); if (d && window.innerWidth <= 1020) d.scrollIntoView({ block: 'start', behavior: reduceMotion() ? 'auto' : 'smooth' }); }
  }
  function moveSel(step) {
    if (!LIST_VIEWS.includes(U.view)) return;
    const items = currentList();
    if (!items.length) return;
    const i = items.findIndex(x => x.id === U.sel);
    const next = i < 0 ? (step > 0 ? 0 : items.length - 1) : (i + step + items.length) % items.length;
    select(items[next].id);
  }
  function deselect() {
    const id = U.sel;
    U.sel = null;
    if (U.view === 'finds' && !isGrid()) U.noAuto = true;
    updateFinds();
    const el = id && document.querySelector('[data-action="select"][data-id="' + id + '"]');
    if (el) el.focus({ preventScroll: true });
  }

  document.addEventListener('click', e => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const a = el.dataset.action, id = el.dataset.id;
    const it = id ? find(id) : null;
    switch (a) {
      case 'view': toggleAccountMenu(false); go(el.dataset.view); break;
      case 'tab': U.tab = el.dataset.tab; if (U.view !== 'finds') { U.view = 'finds'; window.scrollTo(0, 0); } refreshViews(); break;
      case 'gtab': U.tab = el.dataset.tab; render(); break;
      case 'select': if (it) select(id); break;
      case 'deselect': deselect(); break;
      case 'prev': moveSel(-1); break;
      case 'next': moveSel(1); break;
      case 'heart': if (it) {
        it.liked = !it.liked;
        if (it.liked) it.likedAt = new Date().toISOString(); else delete it.likedAt;
        save(); showDetail(it);
        toast(it.liked ? 'Kept in Keepsakes \u2661' : 'Taken out of Keepsakes.');
      } break;
      case 'wcat': U.wCat = el.dataset.cat || 'all'; U.sel = null; refreshViews(); break;
      case 'set-view': S.settings.view = el.dataset.v === 'list' ? 'list' : 'grid'; U.noAuto = false; save(); refreshViews(); break;
      case 'set-sec': U.setSec = el.dataset.sec || null; refreshViews(); if (isPhone()) window.scrollTo(0, 0); else { const f = document.querySelector('.set-pane'); if (f && f.getBoundingClientRect().top < 0) f.scrollIntoView({ block: 'start' }); } break;
      case 'start-tour': Tour.start(false); break;
      case 'set-nav': S.settings.nav = el.dataset.v === 'side' ? 'side' : 'top'; save(); refreshViews(); break;
      case 'cal': {
        const now = new Date();
        const [Y, M] = (U.calMonth || (now.getFullYear() + '-' + pad(now.getMonth() + 1))).split('-').map(Number);
        const d = new Date(Y, M - 1 + Number(el.dataset.d), 1);
        U.calMonth = d.getFullYear() + '-' + pad(d.getMonth() + 1);
        refreshViews();
        break;
      }
      case 'add': itemForm(null); break;
      case 'paste-link': {
        const input = document.getElementById('f-url');
        if (navigator.clipboard && navigator.clipboard.readText) {
          navigator.clipboard.readText().then(t => { if (t && input) { input.value = t.trim(); input.dispatchEvent(new Event('paste')); input.dispatchEvent(new Event('input')); } })
            .catch(() => { toast('Press Ctrl+V (or \u2318V) in the link box to paste.'); if (input) input.focus(); });
        } else if (input) input.focus();
        break;
      }
      case 'sample': loadSample(); break;
      case 'toggle-theme': Theme.toggle(); break;
      case 'theme': Theme.set(el.dataset.theme); document.querySelectorAll('[data-action="theme"]').forEach(b => b.setAttribute('aria-pressed', String(b === el))); break;
      case 'shortcuts': shortcutsModal(); break;
      case 'open': if (it) { if (LIST_VIEWS.includes(U.view) && currentList().includes(it)) select(id); else openDetailModal(it); } break;
      case 'edit': if (it) itemForm(it); break;
      case 'price': if (it) priceForm(it); break;
      case 'money': if (it) moneyForm(it); break;
      case 'buy': if (it) buyForm(it); break;
      case 'decide': if (it) decideForm(it, el.dataset.mode); break;
      case 'refetch': if (it) { el.textContent = 'Looking\u2026'; fetchPreview(it.url).then(p => { if (p && p.image) { const mine = photosOf(it).filter(u => /^data:image\//i.test(u)); it.image = /^data:image\//i.test(it.image || '') ? it.image : p.image; it.images = photosOf({ image: it.image, images: mine.concat(photosOf(p)) }); if (U.photo) delete U.photo[it.id]; save(); showDetail(it); toast(it.images.length > 1 ? it.images.length + ' photos found.' : 'Photo updated.'); } else { el.textContent = 'Refresh photos'; toast('The store didn\u2019t share any photos. Add your own in Edit.'); } }); } break;
      case 'letgo': if (it) { it.status = 'dropped'; save(); closeModal(); refreshViews(); toast('Let go. It\u2019s in Bought if you change your mind.'); } break;
      case 'restore': if (it) { it.status = 'active'; delete it.paid; delete it.boughtAt; save(); closeModal(); refreshViews(); toast('Back on your list.'); } break;
      case 'zoom': if (it) Viewer.open(it, Number(el.dataset.i) || 0); break;
      case 'show-photo': if (it) showPhoto(el, it, Number(el.dataset.i) || 0); break;
      case 'pick-photo': setPreviewImage(el.dataset.src); break;
      case 'drop-photo': dropPhoto(el.dataset.src); break;
      case 'delete': if (it) ask({ item: it, danger: true, title: 'Delete \u201C' + it.name + '\u201D?', text: it.status === 'active' ? 'It\u2019s gone for good, with its price history. If you just don\u2019t want it anymore, choose \u201CI don\u2019t want it anymore\u201D instead, so you can bring it back later.' : 'It\u2019s gone for good, with its price history.', cancel: 'Keep it', ok: 'Delete' })
        .then(yes => { if (!yes || !find(id)) return; S.items = S.items.filter(i => i.id !== id); save(); closeModal(); refreshViews(); toast('Deleted.'); }); break;
      case 'add-sale': saleForm(null); break;
      case 'del-cat': {
        const cid = el.dataset.cat;
        const cat = S.categories.find(c => c.id === cid);
        if (!cat || cid === 'other') break;
        const n = S.items.filter(i => i.category === cid).length;
        const doIt = () => { S.categories = S.categories.filter(c => c.id !== cid); S.items.forEach(i => { if (i.category === cid) i.category = 'other'; }); syncCats(); save(); refreshViews(); toast('Removed ' + cat.name + '.'); };
        if (!n) doIt();
        else ask({ danger: true, title: 'Remove \u201C' + cat.name + '\u201D?', text: n + (n === 1 ? ' find uses' : ' finds use') + ' this category. ' + (n === 1 ? 'It moves' : 'They move') + ' to Other.', ok: 'Remove' }).then(yes => { if (yes) doIt(); });
        break;
      }
      case 'cal-day': {
        const ids = (el.dataset.ids || '').split(',');
        document.querySelectorAll('.day.picked').forEach(d => d.classList.remove('picked'));
        el.classList.add('picked');
        const rows = ids.map(sid => document.querySelector('.sale-row[data-id="' + sid + '"]')).filter(Boolean);
        if (!rows.length) break;
        rows[0].scrollIntoView({ block: 'center', behavior: reduceMotion() ? 'auto' : 'smooth' });
        document.querySelectorAll('.sale-row.flash').forEach(r => r.classList.remove('flash'));
        rows.forEach(r => { void r.offsetWidth; r.classList.add('flash'); });
        clearTimeout(U.flashT);
        U.flashT = setTimeout(() => rows.forEach(r => r.classList.remove('flash')), 2600);
        break;
      }
      case 'edit-sale': { const s = S.sales.find(x => x.id === id); if (s) saleForm(s); break; }
      case 'delete-sale': ask({ danger: true, title: 'Delete this sale?', text: 'It comes off your calendar, and any finds watching it stop watching it.', ok: 'Delete sale' }).then(yes => { if (yes) { S.sales = S.sales.filter(s => s.id !== id); S.items.forEach(i => { if (i.saleId === id) i.saleId = ''; }); save(); closeModal(); refreshViews(); } }); break;
      case 'export-csv': Export.csv(); break;
      case 'export-pdf': Export.pdf(); break;
      case 'export': {
        const blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = 'wish-list-backup-' + todayStr() + '.json';
        document.body.appendChild(link); link.click(); link.remove();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
        toast('Full backup downloaded.');
        break;
      }
      case 'reset': ask({ danger: true, title: 'Clear everything?', text: 'This removes all your finds, bought things and sales' + (ACCOUNT ? ' from your account, on every device' : ' from this browser') + '. Export a copy first if you might want them.', ok: 'Clear everything' }).then(yes => { if (!yes) return; const keep = S.settings; S = freshState(); syncCats(); S.settings.nav = keep.nav; S.settings.view = keep.view; U.sel = null; save(); closeModal(); render(); toast('Cleared. Fresh start!'); }); break;
      case 'close': closeModal(); break;
      case 'account-menu': toggleAccountMenu(); break;
      case 'more': moreSheet(); break;
      case 'avatar-reset': delete S.settings.avatar; save(); refreshViews(); toast('Using your Google photo.'); break;
      case 'toggle-theme-row': Theme.toggle(); moreSheet(); break;
      case 'sign-out': {
        toggleAccountMenu(false);
        const go = () => window.WantListCloud && window.WantListCloud.signOut().then(() => toast('Signed out. See you soon.'));
        if (window.WantListCloud) window.WantListCloud.flush().then(go, go);
        break;
      }
      case 'delete-account':
        ask({ danger: true, title: 'Delete your account?', text: 'This deletes your account and everything in it: every find, photo, sale and setting, on all your devices. It can\u2019t be undone. Download a backup first if you might want your list.', ok: 'Delete everything', cancel: 'Keep my account' })
          .then(yes => { if (!yes || !window.WantListCloud) return; toast('Deleting\u2026'); window.WantListCloud.deleteAccount().then(() => toast('Your account and list are deleted.')).catch(err => { console.warn(err); toast('Couldn\u2019t delete just now. Try again.'); }); });
        break;
    }
  });

  document.addEventListener('submit', e => {
    const f = e.target.closest('form[data-form]');
    if (!f) return;
    e.preventDefault();
    const d = Object.fromEntries(new FormData(f).entries());
    const kind = f.dataset.form, id = f.dataset.id;
    const t = todayStr();

    if (kind === 'item') {
      const price = num(d.price);
      const link = safeUrl(d.url);
      if (String(d.url || '').trim() && !link) { toast('That link doesn\u2019t look right. Check it, or leave it empty.'); const el = document.getElementById('f-url'); if (el) el.focus(); return; }
      const missing = [!String(d.name || '').trim() && 'a name', price <= 0 && 'the price'].filter(Boolean);
      if (missing.length) {
        toast('Please add ' + (missing.length > 1 ? missing.slice(0, -1).join(', ') + ' and ' + missing[missing.length - 1] : missing[0]) + '.');
        const first = !String(d.name || '').trim() ? 'f-name' : 'f-price';
        const el = document.getElementById(first); if (el) el.focus();
        return;
      }
      const manualImg = document.getElementById('f-img');
      const image = (manualImg && safeUrl(manualImg.value)) ? manualImg.value.trim() : (d.image || '');
      let images = [];
      try { images = JSON.parse(d.images || '[]'); } catch (err) { images = []; }
      images = image ? photosOf({ image, images }) : [];
      const data = {
        name: d.name.trim(), url: link, image, images, store: (d.store || '').trim(), category: d.category || 'other',
        mode: ['sale', 'save', 'undecided'].includes(d.mode) ? d.mode : 'undecided',
        price, target: num(d.target), saved: num(d.saved), priority: d.priority || 'nice', saleId: d.saleId || '', notes: (d.notes || '').trim()
      };
      if (id) {
        const it = find(id);
        if (it.price !== price) it.history = (it.history || []).concat({ date: t, price });
        if (it.url !== link) { it.photoTried = false; if (!image) { data.image = ''; data.images = []; } }
        if (U.photo) delete U.photo[it.id];
        Object.assign(it, data);
        toast('Saved.');
      } else {
        const nid = uid();
        S.items.push({ id: nid, status: 'active', addedAt: t, history: [{ date: t, price }], photoTried: !!image, ...data });
        U.tab = 'all'; U.q = ''; U.view = 'finds'; U.sel = nid;
        toast(data.mode === 'undecided' ? 'Added to Still deciding.' : S.settings.coolOff ? 'Added! It rests for ' + S.settings.coolDays + ' days first.' : 'Added to your list!');
      }
      queuePhotos();
    } else if (kind === 'price') {
      const it = find(id), price = num(d.price);
      if (price <= 0) return;
      const before = stateOf(it);
      if (price !== it.price) { it.history = (it.history || []).concat({ date: t, price }); it.price = price; }
      const after = stateOf(it);
      toast(after === 'ready' && before !== 'ready' ? 'It hit your price! Treat yourself?' : after === 'resting' && before !== 'resting' ? 'It hit your price! Resting a few more days.' : 'Price updated.');
    } else if (kind === 'money') {
      const it = find(id), amt = num(d.amount);
      if (!it || amt <= 0) return;
      it.saved = (it.saved || 0) + amt;
      toast(it.saved >= it.price ? 'Fully saved! \u2661' : money(amt) + ' added for ' + it.name + '.');
    } else if (kind === 'decide') {
      const it = find(id), target = num(d.target);
      if (!it || target <= 0) return;
      it.mode = 'sale'; it.target = target; it.saleId = d.saleId || '';
      toast('Waiting for a sale at ' + money(target) + '.');
    } else if (kind === 'buy') {
      const it = find(id);
      it.status = 'bought'; it.paid = num(d.paid); it.boughtAt = t;
      toast('Enjoy it! \u2661');
    } else if (kind === 'cat') {
      const name = String(d.name || '').trim().slice(0, 30);
      if (!name) { const inp = f.querySelector('input'); if (inp) inp.focus(); return; }
      if (S.categories.some(c => c.name.toLowerCase() === name.toLowerCase())) { toast(name + ' is already there.'); return; }
      let cid = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'cat';
      while (S.categories.some(c => c.id === cid) || DOODLE[cid] && !DEFAULT_CATS.some(c => c.id === cid)) cid += '-' + uid().slice(0, 3);
      S.categories.splice(Math.max(0, S.categories.findIndex(c => c.id === 'other')), 0, { id: cid, name });
      syncCats(); save(); refreshViews();
      const inp = document.querySelector('.cat-add input'); if (inp) inp.focus();
      toast('Added ' + name + '.');
      return;
    } else if (kind === 'sale') {
      if (!d.name.trim() || !d.start) return;
      const end = d.end && d.end >= d.start ? d.end : d.start;
      if (id) Object.assign(S.sales.find(s => s.id === id), { name: d.name.trim(), start: d.start, end, stores: d.stores.trim() });
      else S.sales.push({ id: uid(), name: d.name.trim(), start: d.start, end, stores: d.stores.trim() });
      toast('Sale saved.');
    }
    save(); closeModal(); refreshViews();
  });

  document.addEventListener('input', e => {
    if (e.target.id === 'q') { U.q = e.target.value; updateFinds(); }
  });

  document.addEventListener('change', e => {
    const id = e.target.id;
    if (id === 'avatar-file' && e.target.files[0]) {
      readAvatar(e.target.files[0]).then(url => {
        if (!url) { toast('That photo couldn\u2019t be read. Try a JPG or PNG.'); return; }
        S.settings.avatar = url; save(); refreshViews(); toast('Profile photo updated.');
      });
      e.target.value = '';
    }
    if (id === 'w-sort') { U.wSort = e.target.value; refreshViews(); }
    if (id === 'w-bought') { U.wBought = e.target.checked; refreshViews(); }
    if (id === 'set-sleep') { const n = num(e.target.value); S.settings.coolOff = n > 0; if (n > 0) S.settings.coolDays = n; save(); refreshViews(); toast(n > 0 ? 'New finds rest for ' + n + (n === 1 ? ' day.' : ' days.') : 'Sleep on it is off.'); }
    if (id === 'set-cool') { S.settings.coolOff = e.target.checked; save(); refreshViews(); }
    if (id === 'set-days') { S.settings.coolDays = Math.min(60, Math.max(1, num(e.target.value) || 7)); save(); refreshViews(); }
    if (id === 'import' && e.target.files[0]) {
      const r = new FileReader();
      r.onload = () => {
        try {
          const d = JSON.parse(r.result);
          if (!Array.isArray(d.items)) throw new Error('bad');
          ask({ title: 'Replace your list with this backup?', text: 'Your current finds and sales are swapped for the ' + d.items.length + ' finds in the backup.', ok: 'Replace my list' }).then(yes => {
            if (!yes) return;
            S = { items: d.items, sales: Array.isArray(d.sales) ? d.sales : freshState().sales, categories: readCats(d.categories), settings: readSettings(d.settings) };
            syncCats();
            U.sel = null;
            save(); closeModal(); render(); queuePhotos(); toast('Backup loaded.');
          });
        } catch (err) { toast('That file doesn\u2019t look like a Wish List backup.'); }
      };
      r.readAsText(e.target.files[0]);
    }
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
    if (modal.open || confirmEl.open || Viewer.isOpen()) return;
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable) {
      if (e.key === 'Escape' && e.target.id === 'q') { e.target.blur(); }
      return;
    }
    const k = e.key;
    // Cards, rows and sale rows act like buttons.
    if ((k === 'Enter' || k === ' ') && e.target.matches && e.target.matches('[role="button"][data-action]')) { e.preventDefault(); e.target.click(); return; }
    if (tag === 'button' && (k === 'Enter' || k === ' ')) return;
    const tabs = { '1': 'all', '2': 'wait', '3': 'save', '4': 'undecided', '5': 'ready' };
    const low = k.length === 1 ? k.toLowerCase() : k;
    if (low === 'n') { e.preventDefault(); itemForm(null); }
    else if (k === '/') { e.preventDefault(); if (U.view !== 'finds') { U.view = 'finds'; render(); } const q = document.getElementById('q'); if (q) { q.focus(); q.select(); } }
    else if (low === 'g') go('gallery');
    else if (low === 'w') go('wardrobe');
    else if (low === 'h') go('keepsakes');
    else if (low === 'f') go('finds');
    else if (low === 'c') go('sales');
    else if (low === 'b') go('bought');
    else if (low === 's') go('settings');
    else if (low === 'd') Theme.toggle();
    else if (low === 't' && !touchOnly()) { S.settings.nav = S.settings.nav === 'side' ? 'top' : 'side'; save(); refreshViews(); toast(S.settings.nav === 'side' ? 'Side bar' : 'Top bar'); }
    else if (low === 'v') { if (U.view !== 'finds') { U.view = 'finds'; } S.settings.view = isGrid() ? 'list' : 'grid'; U.noAuto = false; save(); refreshViews(); }
    else if (low === 'j') { e.preventDefault(); moveSel(1); }
    else if (low === 'k') { e.preventDefault(); moveSel(-1); }
    else if (k === 'Escape') { if (LIST_VIEWS.includes(U.view) && U.sel) deselect(); }
    else if (k === '?') { e.preventDefault(); shortcutsModal(); }
    else if (tabs[k]) { U.tab = tabs[k]; if (U.view !== 'finds') U.view = 'finds'; refreshViews(); }
  });




  // ---------- Export: spreadsheet (CSV) and PDF ----------
  const Export = (function () {
    const catName = id => { const c = S.categories.find(x => x.id === id); return c ? c.name : (CATEGORIES[id] || 'Other'); };
    const saleName = id => { const x = saleById(id); return x ? x.name : ''; };
    const longDate = str => { if (!str) return ''; const d = toDate(String(str).slice(0, 10)); return isNaN(d) ? '' : d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear(); };
    const day = str => str ? String(str).slice(0, 10) : '';
    const web = u => /^https?:\/\//i.test(u || '') ? u : '';
    const GROUPS = [['ready', 'Ready to buy'], ['wait', 'Waiting for a sale or price'], ['save', 'Saving up'], ['undecided', 'Still deciding'], ['bought', 'Bought'], ['dropped', 'Let go']];
    const groupOf = it => { const st = stateOf(it); return st === 'resting' ? 'ready' : st; };
    const sorted = () => S.items.slice().sort((a, b) => GROUPS.findIndex(g => g[0] === groupOf(a)) - GROUPS.findIndex(g => g[0] === groupOf(b)) || String(b.addedAt).localeCompare(String(a.addedAt)));
    const fileBase = () => 'Wish List ' + todayStr();
    function download(name, blob) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }
    // A spreadsheet cell: quoted, and never read as a formula.
    const cell = v => { let t = v === undefined || v === null ? '' : String(v); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
    function csv() {
      if (!S.items.length) { toast('Add a find first.'); return; }
      const head = ['Name', 'Category', 'Store', 'Status', 'Price now (\u20B9)', 'Price I\u2019d pay (\u20B9)', 'Saved so far (\u20B9)', 'Paid (\u20B9)', 'Sale I\u2019m watching', 'Priority', 'In Keepsakes', 'Added on', 'Bought on', 'Notes', 'Link', 'Photo link'];
      const rows = sorted().map(it => {
        const st = stateOf(it);
        return [it.name, catName(it.category), it.store || '', STATUS[st], it.price || 0, it.mode === 'sale' && it.target ? it.target : '', it.mode === 'save' ? (it.saved || 0) : '',
          st === 'bought' ? (it.paid || it.price || 0) : '', saleName(it.saleId), PRIORITY[it.priority || 'nice'] || '', it.liked ? 'Yes' : 'No',
          day(it.addedAt), st === 'bought' ? day(it.boughtAt) : '', it.notes || '', web(it.url), web(it.image)];
      });
      const text = '\uFEFF' + [head].concat(rows).map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
      download(fileBase() + '.csv', new Blob([text], { type: 'text/csv;charset=utf-8' }));
      toast('Spreadsheet downloaded.');
    }
    function pdf() {
      if (!S.items.length) { toast('Add a find first.'); return; }
      const w = window.open('', '_blank');
      if (!w) { toast('Allow pop-ups for this site, then try again.'); return; }
      const act = activeItems();
      const total = act.reduce((t, i) => t + (i.price || 0), 0);
      const saved = act.reduce((t, i) => t + (i.saved || 0), 0);
      const bought = S.items.filter(i => i.status === 'bought');
      const spent = bought.reduce((t, i) => t + (i.paid || i.price || 0), 0);
      const ready = act.filter(i => groupOf(i) === 'ready').length;
      const who = ACCOUNT ? esc(ACCOUNT.name || ACCOUNT.email) : '';
      const pic = it => it.image ? '<img src="' + esc(it.image) + '" alt="" referrerpolicy="no-referrer" onerror="this.replaceWith(Object.assign(document.createElement(\'span\'),{className:\'nopic\'}))">' : '<span class="nopic"></span>';
      const rowHtml = it => {
        const st = stateOf(it), pr = progress(it, st);
        const target = st === 'bought' ? 'Paid ' + money(it.paid || it.price) : it.mode === 'save' ? 'Saved ' + money(it.saved || 0) : it.target ? money(it.target) : '\u2013';
        const meta = [it.store, catName(it.category), saleName(it.saleId) ? 'Watching ' + saleName(it.saleId) : ''].filter(Boolean).map(esc).join(' \u00B7 ');
        return '<tr><td class="ph">' + pic(it) + '</td><td><b>' + esc(it.name) + (it.liked ? ' <span class="heart">\u2665</span>' : '') + '</b><small>' + meta + '</small>' + (it.notes ? '<i>' + esc(it.notes) + '</i>' : '') + '</td>' +
          '<td class="num">' + money(it.price) + '</td><td class="num">' + target + '</td><td>' + esc(pr.label) + '</td><td class="dt">' + longDate(st === 'bought' ? it.boughtAt : it.addedAt) + '</td></tr>';
      };
      const groups = GROUPS.map(([g, label]) => {
        const list = sorted().filter(i => groupOf(i) === g);
        if (!list.length) return '';
        return '<section><h2>' + label + ' <span>' + list.length + '</span></h2><table><colgroup><col style="width:52px"><col><col style="width:76px"><col style="width:92px"><col class="c5" style="width:136px"><col style="width:84px"></colgroup><thead><tr><th></th><th>Find</th><th class="num">Price now</th><th class="num">' + (g === 'bought' ? 'Paid' : g === 'save' ? 'Saved' : 'Your price') + '</th><th>Where it\u2019s at</th><th class="dt">' + (g === 'bought' ? 'Bought' : 'Added') + '</th></tr></thead><tbody>' + list.map(rowHtml).join('') + '</tbody></table></section>';
      }).join('');
      const doc = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' + fileBase() + '</title>' +
        '<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Inter+Tight:ital,wght@0,600;1,500&display=swap" rel="stylesheet"><style>' +
        '*{box-sizing:border-box}body{margin:0;font-family:Inter,system-ui,-apple-system,"Segoe UI",sans-serif;color:#2A2A33;background:#F7F7FA;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
        '.bar{position:sticky;top:0;display:flex;align-items:center;gap:14px;padding:12px 20px;background:#fff;border-bottom:1px solid #E7E7EE;font-size:14px;color:#6A6A78;z-index:2}.bar .g{flex:1}' +
        '.bar button{height:40px;padding:0 20px;border:0;border-radius:99px;background:#6558C9;color:#fff;font:600 14px Inter,system-ui,sans-serif;cursor:pointer}' +
        '.page{max-width:900px;margin:24px auto;padding:40px 44px;background:#fff;border-radius:20px;border:1px solid #E7E7EE}' +
        '.logo{font-family:"Inter Tight",Inter,sans-serif;font-style:italic;font-weight:500;font-size:24px;letter-spacing:-.02em;color:#6558C9}' +
        'header{display:flex;justify-content:space-between;align-items:flex-end;gap:20px;padding-bottom:20px;border-bottom:1px solid #E7E7EE}header p{margin:6px 0 0;font-size:13px;color:#6A6A78}' +
        '.sum{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:22px 0 8px}.sum div{padding:14px 16px;border-radius:14px;background:#F2F2F7}.sum span{display:block;font-size:12px;color:#6A6A78}.sum b{display:block;margin-top:4px;font-family:"Inter Tight",Inter,sans-serif;font-size:20px}' +
        'section{margin-top:26px;break-inside:auto}h2{margin:0 0 10px;font-family:"Inter Tight",Inter,sans-serif;font-weight:600;font-size:17px}h2 span{display:inline-block;margin-left:6px;padding:1px 9px;border-radius:99px;background:#EEECFB;color:#4D41A8;font-size:12px;vertical-align:2px}' +
        'table{width:100%;table-layout:fixed;border-collapse:collapse;font-size:12.5px}th{text-align:left;font-weight:600;font-size:11px;letter-spacing:.04em;text-transform:uppercase;color:#6A6A78;padding:6px 8px;border-bottom:1px solid #E7E7EE}' +
        'td{padding:9px 8px;border-bottom:1px solid #EFEFF4;vertical-align:middle}tr{break-inside:avoid}td b{display:block;font-weight:600;font-size:13px}td small{display:block;margin-top:2px;color:#6A6A78}td i{display:block;margin-top:3px;color:#6A6A78;font-size:12px}' +
        '.num{text-align:right;white-space:nowrap}.dt{white-space:nowrap;color:#6A6A78}.ph{padding-left:0}.ph img,.nopic{display:block;width:44px;height:54px;border-radius:8px;object-fit:cover;background:#ECE9E5}.heart{color:#D9475E}' +
        'footer{margin-top:30px;padding-top:14px;border-top:1px solid #E7E7EE;font-size:11px;color:#6A6A78;display:flex;justify-content:space-between}' +
        '@media (max-width:640px){.page{margin:0;border-radius:0;border:0;padding:24px 16px}.sum{grid-template-columns:repeat(2,1fr)}th:nth-child(5),td:nth-child(5),col.c5{display:none}}' +
        '@media print{body{background:#fff}.bar{display:none}.page{margin:0;max-width:none;border:0;border-radius:0;padding:0}@page{margin:14mm}}' +
        '</style></head><body><div class="bar"><span class="g">In the print window, choose <b>Save as PDF</b>.</span><button onclick="window.print()">Save as PDF</button></div>' +
        '<div class="page"><header><div><div class="logo">wish list \u2726</div><p>' + (who ? who + ' \u00B7 ' : '') + longDate(todayStr()) + '</p></div><p>' + S.items.length + (S.items.length === 1 ? ' find' : ' finds') + '</p></header>' +
        '<div class="sum"><div><span>On your list</span><b>' + money(total) + '</b></div><div><span>Saved so far</span><b>' + money(saved) + '</b></div><div><span>Ready to buy</span><b>' + ready + '</b></div><div><span>Spent on ' + bought.length + ' bought</span><b>' + money(spent) + '</b></div></div>' +
        groups + '<footer><span>Made with Wish List \u00B7 ' + esc(location.host) + '</span><span>' + longDate(todayStr()) + '</span></footer></div>' +
        '<script>(function(){var imgs=[].slice.call(document.images),left=imgs.length,go=function(){if(!matchMedia("(pointer:coarse)").matches)setTimeout(function(){window.print()},300)};if(!left)return go();var t=setTimeout(go,4000);imgs.forEach(function(i){if(i.complete){if(!--left){clearTimeout(t);go()}}else i.addEventListener("load",d),i.addEventListener("error",d)});function d(){if(!--left){clearTimeout(t);go()}}})();<\/script></body></html>';
      w.document.open(); w.document.write(doc); w.document.close();
    }
    return { csv, pdf };
  })();

  // ---------- App tour ----------
  // A welcome card the first time someone signs in, then six short steps that each point at a part of the app.
  const Tour = (function () {
    const vis = sel => Array.from(document.querySelectorAll(sel)).find(el => { const r = el.getBoundingClientRect(); return el.offsetParent !== null && r.width > 0 && r.height > 0; });
    const STEPS = [
      { t: 'Add your first find', d: 'Paste a product link and the photo, name and price fill in. Or drop in your own photos.', at: () => vis('.tab-add [data-action="add"]') || vis('.top-actions [data-action="add"]') || vis('.sidebar [data-action="add"]') || vis('[data-action="add"]') },
      { t: 'Everything, at a glance', d: 'Your total and how many finds are waiting, saving, deciding or ready. Tap a group to see just those.', at: () => vis('.glance') },
      { t: 'Open a find', d: 'Tap a find to set the price you\u2019d pay, update the price when it changes, and mark it bought when it\u2019s yours.', at: () => vis('.main [data-action="select"]') },
      { t: 'Keep the special ones', d: 'Tap the \u2661 on any find to keep it in Keepsakes, with the ones closest to your heart.', at: () => vis('.main .heart-btn') },
      { t: 'Never miss a sale', d: 'Pick a sale for a find, and the Sale calendar shows when it starts.', at: () => isPhone() ? vis('.tabbar [data-action="more"]') : vis('[data-action="view"][data-view="sales"]') },
      { t: 'That\u2019s it', d: 'Take this tour again any time from Settings \u2192 Take the tour.', at: () => isPhone() ? vis('.tabbar [data-action="more"]') : vis('[data-action="view"][data-view="settings"]') }
    ];
    let root = null, step = -1, target = null, lastFocus = null;
    function markSeen() { if (!S.settings.toured) { S.settings.toured = true; save(); } }
    function close(quiet) {
      if (!root) return;
      root.remove(); root = null; step = -1; target = null;
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true);
      if (!quiet) markSeen();
      if (lastFocus && lastFocus.isConnected) lastFocus.focus({ preventScroll: true });
    }
    function onKey(e) {
      if (!root) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
      if (step < 0) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); next(1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); next(-1); }
      else if (e.key === 'Tab') {
        const f = Array.from(root.querySelectorAll('button'));
        const i = f.indexOf(document.activeElement);
        e.preventDefault(); e.stopPropagation();
        f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
      } else e.stopPropagation();
    }
    function welcome() {
      const name = ACCOUNT && ACCOUNT.name ? ', ' + esc(ACCOUNT.name.split(' ')[0]) : '';
      root.className = 'tour tour-welcome';
      root.innerHTML = '<div class="tour-dim blur"></div><div class="tour-hello" role="dialog" aria-modal="true" aria-labelledby="tour-h">' +
        '<div class="tour-art" aria-hidden="true"><i class="s1">' + ICON.spark('currentColor', 22) + '</i><i class="s2">' + ICON.spark('currentColor', 14) + '</i><i class="s3">' + ICON.spark('currentColor', 18) + '</i><i class="s4">' + ICON.spark('currentColor', 11) + '</i><span>wish list' + ICON.spark('currentColor', 26) + '</span></div>' +
        '<div class="tour-hello-body"><h2 id="tour-h">Welcome' + name + '</h2><p>Here\u2019s a quick look around, so you can save what you love and buy it at the right moment.</p>' +
        '<button class="btn btn-accent tour-go" data-tour="go">Show me around \u00B7 1 min</button><button class="tour-skip" data-tour="skip">Skip, I\u2019ll explore</button></div></div>';
      root.querySelector('[data-tour="go"]').focus();
    }
    function show(i) {
      step = i;
      const s = STEPS[i];
      target = s.at() || null;
      root.className = 'tour';
      const dots = STEPS.map((_, j) => '<i' + (j === i ? ' class="on"' : '') + '></i>').join('');
      root.innerHTML = '<div class="tour-dim' + (target ? ' clear' : '') + '"></div>' + (target ? '<div class="tour-ring" aria-hidden="true"></div>' : '') +
        '<div class="tour-card" role="dialog" aria-modal="true" aria-labelledby="tour-t" aria-describedby="tour-d"><span class="tour-arrow" aria-hidden="true"></span>' +
        '<p class="tour-n">STEP ' + (i + 1) + ' OF ' + STEPS.length + '</p><h3 id="tour-t">' + s.t + '</h3><p id="tour-d">' + s.d + '</p>' +
        '<div class="tour-foot"><span class="tour-dots" aria-hidden="true">' + dots + '</span><span class="grow"></span>' +
        (i > 0 ? '<button class="tour-skip" data-tour="back">Back</button>' : '<button class="tour-skip" data-tour="skip">Skip</button>') +
        '<button class="btn btn-accent btn-sm" data-tour="next">' + (i === STEPS.length - 1 ? 'Done' : 'Next') + '</button></div></div>';
      if (target) {
        const r = target.getBoundingClientRect();
        if (r.top < 70 || r.bottom > window.innerHeight - 90) target.scrollIntoView({ block: 'center' });
      }
      place();
      root.querySelector('[data-tour="next"]').focus({ preventScroll: true });
    }
    function place() {
      if (!root || step < 0) return;
      const card = root.querySelector('.tour-card');
      const arrow = root.querySelector('.tour-arrow');
      const vw = window.innerWidth, vh = window.innerHeight, cw = card.offsetWidth, ch = card.offsetHeight, gap = 16;
      if (!target || !target.isConnected) {
        card.style.left = Math.round((vw - cw) / 2) + 'px'; card.style.top = Math.round((vh - ch) / 2) + 'px'; arrow.hidden = true; return;
      }
      const r = target.getBoundingClientRect();
      const pad = 6, ring = root.querySelector('.tour-ring');
      const rad = Math.min(r.height / 2 + pad, parseFloat(getComputedStyle(target).borderTopLeftRadius) + pad || 14);
      Object.assign(ring.style, { left: (r.left - pad) + 'px', top: (r.top - pad) + 'px', width: (r.width + pad * 2) + 'px', height: (r.height + pad * 2) + 'px', borderRadius: rad + 'px' });
      const below = vh - r.bottom, above = r.top;
      let top, up;
      if (below >= ch + gap + 12 || below >= above) { top = r.bottom + pad + gap; up = true; } else { top = r.top - pad - gap - ch; up = false; }
      top = Math.max(10, Math.min(vh - ch - 10, top));
      const cx = r.left + r.width / 2;
      const left = Math.max(12, Math.min(vw - cw - 12, cx - cw / 2));
      card.style.left = Math.round(left) + 'px'; card.style.top = Math.round(top) + 'px';
      arrow.hidden = false;
      arrow.className = 'tour-arrow ' + (up ? 'up' : 'down');
      arrow.style.left = Math.round(Math.max(18, Math.min(cw - 32, cx - left - 7))) + 'px';
    }
    function next(d) {
      const n = step + d;
      if (n < 0) return;
      if (n >= STEPS.length) { close(); toast('You\u2019re all set \u2726'); return; }
      show(n);
    }
    function start(withWelcome) {
      if (root) return;
      lastFocus = document.activeElement;
      closeModal();
      if (U.view !== 'finds') { U.view = 'finds'; U.sel = null; render(); }
      window.scrollTo(0, 0);
      root = document.createElement('div');
      document.body.appendChild(root);
      root.addEventListener('click', e => {
        const b = e.target.closest('[data-tour]');
        if (!b) return;
        const a = b.dataset.tour;
        if (a === 'skip') close(false); else if (a === 'go') show(0); else if (a === 'next') next(1); else if (a === 'back') next(-1);
      });
      document.addEventListener('keydown', onKey, true);
      window.addEventListener('resize', place); window.addEventListener('scroll', place, true);
      if (withWelcome) welcome(); else show(0);
    }
    return { start, close, isOpen: () => !!root, maybeWelcome: () => { if (!S.settings.toured && !root) setTimeout(() => { if (!S.settings.toured && document.body.classList.contains('wl-in')) start(true); }, 450); } };
  })();

  // ---------- Your account (Google sign-in) ----------
  let ACCOUNT = null;
  let syncState = 'saved';
  let lastSaveError = 0;
  const initial = n => esc(((n || '?').trim().charAt(0) || '?').toUpperCase());
  function avatarHtml(size) {
    const a = ACCOUNT || {};
    const pic = (S.settings && S.settings.avatar) || a.photo;
    const img = pic ? '<img src="' + esc(pic) + '" alt="" referrerpolicy="no-referrer" onerror="this.remove()">' : '';
    return '<span class="avatar" style="width:' + size + 'px;height:' + size + 'px;font-size:' + Math.round(size / 2.3) + 'px">' + initial(a.name || a.email) + img + '</span>';
  }
  const SYNC_TEXT = { saved: 'Saved to your account', saving: 'Saving\u2026', offline: 'Offline \u00B7 saves when you\u2019re back online', error: 'Couldn\u2019t save. Check your connection.' };
  function accountMenu() {
    if (!ACCOUNT) return '';
    return '<div class="acct-menu" id="acct-menu" role="menu" hidden>' +
      '<div class="acct-head">' + avatarHtml(44) + '<div class="grow"><p class="t">' + esc(ACCOUNT.name || 'You') + '</p><p class="s">' + esc(ACCOUNT.email) + '</p></div></div>' +
      '<p class="acct-sync" data-sync>' + SYNC_TEXT[syncState] + '</p>' +
      '<button role="menuitem" data-action="view" data-view="settings">' + ICON.gear + 'Settings</button>' +
      '<button role="menuitem" data-action="sign-out">' + ICON.logout + 'Sign out</button></div>';
  }
  function avatarBtn() {
    if (!ACCOUNT) return '';
    return '<div class="acct"><button class="avatar-btn" data-action="account-menu" aria-haspopup="menu" aria-expanded="false" aria-label="Your account: ' + esc(ACCOUNT.name || ACCOUNT.email) + '">' + avatarHtml(40) + '</button>' + accountMenu() + '</div>';
  }
  function toggleAccountMenu(force) {
    const m = document.getElementById('acct-menu');
    const b = document.querySelector('[data-action="account-menu"]');
    if (!m || !b) return;
    const open = force === undefined ? m.hidden : force;
    m.hidden = !open;
    b.setAttribute('aria-expanded', String(open));
    if (open) { const f = m.querySelector('button'); if (f) f.focus(); }
  }
  document.addEventListener('pointerdown', e => { const m = document.getElementById('acct-menu'); if (m && !m.hidden && !e.target.closest('.acct')) toggleAccountMenu(false); });
  document.addEventListener('keydown', e => { const m = document.getElementById('acct-menu'); if (e.key === 'Escape' && m && !m.hidden) { toggleAccountMenu(false); const b = document.querySelector('[data-action="account-menu"]'); if (b) b.focus(); } });

  function accountPane() {
    if (!ACCOUNT) return '';
    return setTitle('Account', 'You\u2019re signed in with Google. Only you can see your list.') +
      '<div class="set-group acct-big"><label class="avatar-edit" for="avatar-file" title="Change photo">' + avatarHtml(88) + '<span class="avatar-cam" aria-hidden="true">' + ICON.camera + '</span>' +
      '<input id="avatar-file" type="file" accept="image/*" class="sr-only" aria-label="Choose a profile photo"></label><div class="grow"><p class="acct-name">' + esc(ACCOUNT.name || 'You') + '</p><p class="s">' + esc(ACCOUNT.email) + '</p>' +
      '<p class="sync-pill" data-sync>' + SYNC_TEXT[syncState] + '</p></div></div>' +
      setGroup('Profile photo', 'Shown in the top bar and on your phone.', '<div class="btn-row"><label class="btn btn-line" for="avatar-file" style="cursor:pointer">' + ICON.camera + 'Change photo</label>' +
        (S.settings.avatar ? '<button class="btn btn-ghost" data-action="avatar-reset">Use my Google photo</button>' : '') + '</div>') +
      setGroup('Signing out', 'Your list stays safe in your account, the same on your phone and laptop.', '<div class="btn-row spread"><button class="btn btn-line" data-action="sign-out">Sign out</button><button class="btn btn-danger" data-action="delete-account">Delete my account</button></div>');
  }

  // ---------- Phone: bottom tab bar and the More sheet ----------
  const isPhone = () => window.matchMedia('(max-width: 720px)').matches;
  // Phones and tablets (touch, no mouse) don't get the top bar / side bar choice.
  const touchOnly = () => isPhone() || window.matchMedia('(hover: none) and (pointer: coarse)').matches;
  function tabbar() {
    const more = ['sales', 'gallery', 'bought', 'settings'].includes(U.view);
    const tab = (v, label, icon) => '<button data-action="view" data-view="' + v + '" aria-current="' + (U.view === v ? 'page' : 'false') + '">' + icon + '<span>' + label + '</span></button>';
    return '<nav class="tabbar" aria-label="Main">' + tab('finds', 'My finds', ICON.finds) + tab('wardrobe', 'Wardrobe', ICON.hanger) +
      '<span class="tab-add"><button data-action="add" aria-label="Add a find">' + ICON.plusBig + '</button></span>' +
      tab('keepsakes', 'Keepsakes', ICON.keep) +
      '<button data-action="more" aria-current="' + (more ? 'page' : 'false') + '">' + ICON.menu + '<span>More</span></button></nav>';
  }
  function phoneHeader() {
    return '<header class="top phone-top"><div class="brand">' + logo() + '</div><div class="top-actions">' + avatarBtn() + '</div></header>';
  }
  function moreSheet() {
    const next = upcomingSales()[0];
    const row = (v, icon, label, sub) => '<button class="more-row" data-action="view" data-view="' + v + '"><span class="more-ico">' + icon + '</span><span class="grow">' + label + '</span><span class="more-sub">' + (sub || '') + '</span>' + ICON.right + '</button>';
    const bought = S.items.filter(i => i.status === 'bought').length;
    modal.className = 'sheet';
    modal.innerHTML = '<div class="m-body more-sheet">' +
      (ACCOUNT ? '<div class="acct-head">' + avatarHtml(48) + '<div class="grow"><p class="t">' + esc(ACCOUNT.name || 'You') + '</p><p class="s">' + esc(ACCOUNT.email) + '</p></div><button class="btn btn-line btn-sm" data-action="sign-out">Sign out</button></div>' : '') +
      row('sales', ICON.cal, 'Sale calendar', next ? (daysBetween(todayStr(), next.start) > 0 ? 'Next in ' + daysBetween(todayStr(), next.start) + ' days' : 'On now') : '') +
      row('gallery', ICON.gallery, 'Gallery') + row('bought', ICON.bag, 'Bought', bought ? String(bought) : '') + row('settings', ICON.gear, 'Settings') +
      '<button class="more-row" data-action="toggle-theme-row"><span class="more-ico">' + (Theme.resolved() === 'dark' ? ICON.sun : ICON.moon) + '</span><span class="grow">' + (Theme.resolved() === 'dark' ? 'Light theme' : 'Dark theme') + '</span></button>' +
      '<p class="more-tip">Tip: in your browser menu, tap <b>Add to Home Screen</b> to get the app icon.</p>' +
      '<p class="more-links"><a href="privacy.html" target="_blank" rel="noopener">Privacy</a> \u00B7 <a href="terms.html" target="_blank" rel="noopener">Terms</a></p></div>';
    closeMenu(false);
    if (!modal.open) modal.showModal();
  }

  // Swipe a sheet down to close it.
  (function () {
    let y0 = null, dy = 0;
    modal.addEventListener('touchstart', e => {
      if (!isPhone() || !modal.open) return;
      const r = modal.getBoundingClientRect();
      const t = e.touches[0];
      if (t.clientY - r.top > 70 || modal.scrollTop > 0) { y0 = null; return; }
      y0 = t.clientY; dy = 0;
    }, { passive: true });
    modal.addEventListener('touchmove', e => {
      if (y0 === null) return;
      dy = Math.max(0, e.touches[0].clientY - y0);
      modal.style.transform = 'translateY(' + dy + 'px)';
    }, { passive: true });
    modal.addEventListener('touchend', () => {
      if (y0 === null) return;
      modal.style.transform = '';
      if (dy > 90) closeModal();
      y0 = null;
    });
  })();
  window.matchMedia('(max-width: 720px)').addEventListener('change', () => { if (document.body.classList.contains('wl-in')) render(); });

  // ---------- Sign in / out ----------
  const CLOUD = !/[?&]local=1\b/.test(location.search) && location.protocol !== 'file:';
  function show(state) {
    document.body.classList.remove('wl-boot', 'wl-out', 'wl-in');
    document.body.classList.add('wl-' + state);
  }
  function loginMessage(text) {
    const el = document.getElementById('login-msg');
    if (el) { el.textContent = text || ''; el.hidden = !text; }
  }
  function setSignInBusy(busy) {
    const b = document.getElementById('login-btn');
    if (b) { b.disabled = busy; b.querySelector('.lbl').textContent = busy ? 'Opening Google\u2026' : 'Continue with Google'; }
  }
  document.addEventListener('click', e => {
    if (!e.target.closest('#login-btn')) return;
    if (!window.WantListCloud) { loginMessage('Still connecting to Google. Try again in a moment.'); return; }
    if (inAppBrowser()) { loginMessage(inAppText); return; }
    loginMessage('');
    setSignInBusy(true);
    window.WantListCloud.signIn().catch(err => { console.warn(err); loginMessage(signInText(err)); }).finally(() => setSignInBusy(false));
  });
  // Google doesn't allow sign-in inside apps like Instagram or Facebook, so point people to their real browser.
  const inAppBrowser = () => /Instagram|FBAN|FBAV|FB_IAB|Line\/|Snapchat|LinkedInApp|MicroMessenger|; wv\)/i.test(navigator.userAgent);
  const inAppText = 'Google sign-in doesn\u2019t work inside this app. Tap \u2022\u2022\u2022 and choose \u201COpen in browser\u201D (Chrome or Safari), then sign in there.';
  function signInText(err) {
    const code = err && err.code || '';
    if (code === 'auth/unauthorized-domain') return 'This web address isn\u2019t allowed to use Google sign-in yet. Add it in Firebase \u2192 Authentication \u2192 Settings \u2192 Authorized domains.';
    if (code === 'auth/network-request-failed') return 'Couldn\u2019t reach Google. Check your internet and try again.';
    if (code === 'auth/web-storage-unsupported') return 'This browser is blocking what sign-in needs. Turn off private browsing or allow cookies for this site, then try again.';
    if (code === 'auth/internal-error' && inAppBrowser()) return inAppText;
    return 'Sign-in didn\u2019t finish. Please try again.' + (code ? ' (' + code.replace('auth/', '') + ')' : '');
  }

  function legacyLocal() {
    try { const d = JSON.parse(store.get('wantlist.v1') || 'null'); return d && Array.isArray(d.items) && d.items.length ? d : null; } catch (e) { return null; }
  }
  function useState(next) {
    S = next;
    syncCats();
    S.items.forEach(i => { if (i.liked === undefined) i.liked = i.priority === 'must'; });
    U.sel = null; U.view = U.view || 'finds';
  }
  window.WantListApp = {
    loading() {
      if (!CLOUD) return; show('boot'); },
    async signedIn(user, data) {
      if (!CLOUD) return;
      ACCOUNT = user;
      KEY = 'wantlist.u.' + user.uid;
      if (!data.exists) {
        const old = legacyLocal();
        let state = freshState();
        if (old && store.get('wantlist.moved.' + user.uid) !== 'yes') {
          show('in');
          document.getElementById('app').innerHTML = '';
          const yes = await ask({ title: 'Bring your list along?', text: 'This device has ' + old.items.length + (old.items.length === 1 ? ' find' : ' finds') + ' saved from before you signed in. Move ' + (old.items.length === 1 ? 'it' : 'them') + ' into your account so ' + (old.items.length === 1 ? 'it shows' : 'they show') + ' on all your devices?', ok: 'Move my finds', cancel: 'Start fresh' });
          if (yes) state = { items: old.items, sales: Array.isArray(old.sales) ? old.sales : state.sales, categories: readCats(old.categories), settings: readSettings(old.settings) };
          store.set('wantlist.moved.' + user.uid, 'yes');
        }
        useState(state);
        save();
      } else {
        const m = data.meta || {};
        useState({ items: data.items, sales: Array.isArray(m.sales) ? m.sales : freshState().sales, categories: readCats(m.categories), settings: readSettings(m.settings) });
        store.set(KEY, JSON.stringify(S));
      }
      show('in');
      render();
      queuePhotos();
      Tour.maybeWelcome();
    },
    signedOut() {
      if (!CLOUD) return;
      Tour.close(true);
      ACCOUNT = null;
      KEY = 'wantlist.v1';
      closeModal();
      useState(freshState());
      U.view = 'finds'; U.tab = 'all'; U.q = '';
      document.getElementById('app').innerHTML = '';
      show('out');
    },
    applyRemote(change) {
      if (!CLOUD) return;
      if (change.items) {
        S.items = change.items;
        S.items.forEach(i => { if (i.liked === undefined) i.liked = i.priority === 'must'; });
      }
      if (change.meta) {
        if (Array.isArray(change.meta.sales)) S.sales = change.meta.sales;
        S.categories = readCats(change.meta.categories);
        S.settings = readSettings(change.meta.settings);
        syncCats();
      }
      store.set(KEY, JSON.stringify(S));
      const formOpen = modal.open && modal.querySelector('form');
      if (!formOpen) { if (modal.open && modal.querySelector('.detail')) { const id = modal.querySelector('[data-action="heart"]'); const it = id && find(id.dataset.id); if (it) openDetailModal(it); else closeModal(); } refreshViews(); }
    },
    setSyncState(s) {
      syncState = s;
      document.querySelectorAll('[data-sync]').forEach(el => { el.textContent = SYNC_TEXT[s]; el.classList.toggle('warn', s === 'error'); });
      if (s === 'error' && Date.now() - lastSaveError > 60000) { lastSaveError = Date.now(); toast(SYNC_TEXT.error); }
    },
    signInError(e) { if (e) loginMessage(signInText(e)); },
    loadError(e) {
      if (!CLOUD) return;
      show('out');
      const code = e && e.code || '';
      loginMessage(code === 'permission-denied'
        ? 'Signed in, but your list couldn\u2019t be opened: the database rules don\u2019t allow it yet. In Firebase \u2192 Firestore \u2192 Rules, publish the Wish List rules.'
        : 'Couldn\u2019t open your list. Check your internet and refresh the page.' + (code ? ' (' + code + ')' : ''));
    }
  };

  // ---------- Start ----------
  if (S.settings.stampValue) { delete S.settings.stampValue; store.set(KEY, JSON.stringify(S)); }
  Theme.apply();
  if (!CLOUD) {
    // Opened as a file or with ?local=1: works on this device only, no account.
    show('in');
    render();
    queuePhotos();
    Tour.maybeWelcome();
  } else {
    show('boot');
    // If Google sign-in can't load (no internet, blocked), say so instead of waiting forever.
    setTimeout(() => {
      if (!window.WantListCloud && !document.body.classList.contains('wl-in')) {
        show('out');
        loginMessage('Couldn\u2019t reach Google sign-in. Check your internet and refresh the page.');
      }
    }, 9000);
  }
})();
