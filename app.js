/* Want List — keeps track of things you want, waits for sales and helps you decide.
   Your list is stored in this browser (localStorage). Use Settings → Backup to move it. */
(function () {
  'use strict';

  // ---------- Storage ----------
  const KEY = 'wantlist.v1';
  const memory = {};
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return memory[k] || null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { memory[k] = v; } }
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

  const CATEGORIES = {
    clothes: 'Clothes', ethnic: 'Ethnic wear', jewellery: 'Jewellery', shoes: 'Shoes',
    bags: 'Bags', beauty: 'Beauty', home: 'Home', gadgets: 'Gadgets', other: 'Other'
  };
  const KNOWN_STORES = {
    'myntra.com': 'Myntra', 'ajio.com': 'Ajio', 'amazon.in': 'Amazon', 'amazon.com': 'Amazon', 'amzn.in': 'Amazon', 'amzn.to': 'Amazon',
    'flipkart.com': 'Flipkart', 'nykaa.com': 'Nykaa', 'nykaafashion.com': 'Nykaa Fashion', 'tanishq.co.in': 'Tanishq', 'meesho.com': 'Meesho',
    'fabindia.com': 'Fabindia', 'tatacliq.com': 'Tata CLiQ', 'zara.com': 'Zara', 'hm.com': 'H&M', 'uniqlo.com': 'Uniqlo',
    'caratlane.com': 'CaratLane', 'bluestone.com': 'BlueStone', 'amrapalijewels.com': 'Amrapali', 'snitch.co.in': 'Snitch', 'westside.com': 'Westside'
  };

  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

  function freshState() {
    return { items: [], sales: DEFAULT_SALES.map(s => ({ id: uid(), ...s })), settings: { coolOff: true, coolDays: 7 } };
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
        settings: { coolOff: d.settings ? d.settings.coolOff !== false : true, coolDays: (d.settings && d.settings.coolDays) || 7 }
      };
    } catch (e) { return freshState(); }
  }

  let S = load();
  const U = { view: 'finds', tab: 'all', q: '' };
  const save = () => store.set(KEY, JSON.stringify(S));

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
      const r = await fetch('/api/preview?url=' + encodeURIComponent(link));
      if (r.ok && /json/.test(r.headers.get('content-type') || '')) return await r.json();
    } catch (e) { /* not on Vercel (e.g. opened as a file): use Microlink directly */ }
    try {
      const r = await fetch('https://api.microlink.io/?url=' + encodeURIComponent(link));
      const j = await r.json();
      const d = (j && j.data) || {};
      return { title: d.title || '', image: (d.image && d.image.url) || '', price: 0, siteName: d.publisher || '' };
    } catch (e) { return null; }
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
        if (p && p.image) { it.image = p.image; save(); refreshViews(); }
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
    if (!it.target) return { p: 0, label: 'set your price' };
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

  // ---------- Rendering ----------
  const app = document.getElementById('app');
  const kbd = k => '<kbd>' + k + '</kbd>';

  function header() {
    const nav = [['finds', 'My finds'], ['sales', 'Sale calendar'], ['bought', 'Bought']];
    return '<header class="top">' +
      '<button class="logo" data-action="view" data-view="finds" aria-label="Want List home"><span>want list</span>' + ICON.spark('var(--red)', 18) + '</button>' +
      '<nav class="nav" aria-label="Main">' + nav.map(([v, l]) => '<button data-action="view" data-view="' + v + '"' + (U.view === v ? ' aria-current="page"' : '') + '>' + l + '</button>').join('') +
      '<button data-action="gallery">' + ICON.grid + 'Gallery</button></nav>' +
      '<div class="top-actions">' +
      '<button class="icon-btn" data-action="shortcuts" aria-label="Keyboard shortcuts" title="Keyboard shortcuts (?)">' + ICON.keys + '</button>' +
      '<button class="icon-btn" data-action="toggle-theme" title="Light or dark (D)" aria-label="' + (Theme.resolved() === 'dark' ? 'Switch to light theme' : 'Switch to dark theme') + '">' + (Theme.resolved() === 'dark' ? ICON.sun : ICON.moon) + '</button>' +
      '<button class="icon-btn" data-action="settings" aria-label="Settings" title="Settings (S)">' + ICON.gear + '</button>' +
      '<button class="btn btn-red" data-action="add" title="Add a find (N)">' + ICON.plus + 'Add a find' + kbd('N') + '</button></div>' +
      '</header>';
  }

  function seal() {
    return '<svg class="seal" width="104" height="104" viewBox="0 0 120 120" role="img" aria-label="Want List stamp">' +
      '<defs><path id="rim" d="M60 60m-44 0a44 44 0 1 1 88 0a44 44 0 1 1-88 0"/></defs>' +
      '<circle cx="60" cy="60" r="56" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="60" cy="60" r="32" fill="none" stroke="currentColor" stroke-width="1.5"/>' +
      '<text font-family="DM Mono, monospace" font-size="10.5" letter-spacing="2.4" fill="currentColor"><textPath href="#rim">WANT LIST \u00B7 SAVE \u00B7 WAIT \u00B7 TREAT \u00B7</textPath></text>' +
      '<path d="M60 74s-12-7.4-14.6-14.3C43.6 54.8 47 50 52 50c3.3 0 5.6 1.8 8 4.6 2.4-2.8 4.7-4.6 8-4.6 5 0 8.4 4.8 6.6 9.7C72 66.6 60 74 60 74Z" style="fill:var(--red)"/></svg>';
  }

  function glance() {
    const act = activeItems();
    const c = counts();
    const worth = act.reduce((a, i) => a + i.price, 0);
    const saved = act.reduce((a, i) => a + (i.saved || 0), 0);
    const row = (tab, label, n, color) => '<button class="glance-row" data-action="tab" data-tab="' + tab + '"><span class="dot" style="background:' + color + '"></span><span>' + label + '</span><b>' + n + '</b></button>';
    return '<section class="panel panel-butter" aria-label="Your list at a glance">' +
      '<p class="eyebrow" style="color:var(--butter-ink)">Your list at a glance ' + ICON.spark('var(--gold)', 12) + '</p>' +
      '<p class="big-money">' + money(worth) + ' <small>across ' + act.length + (act.length === 1 ? ' find' : ' finds') + (saved ? ' \u00B7 ' + money(saved) + ' saved' : '') + '</small></p>' +
      '<div class="glance">' +
      row('ready', 'Ready to buy', c.ready, 'var(--bar-ready)') +
      row('wait', 'Waiting for a sale', c.wait, 'var(--bar-wait)') +
      row('save', 'Saving up', c.save, 'var(--bar-save)') +
      row('undecided', 'Still deciding', c.undecided, 'var(--bar-und)') +
      '</div></section>';
  }

  function card(it) {
    const st = stateOf(it);
    const pr = progress(it, st);
    return '<button class="card s-' + st + '" data-action="open" data-id="' + it.id + '">' +
      '<div class="tile' + (it.image ? ' has-photo' : '') + '">' + photo(it, 96) +
      '<span class="chip">' + esc(chipText(it, st)) + '</span>' +
      '<span class="heart" title="' + (it.priority === 'must' ? 'Must have' : 'Nice to have') + '">' + (it.priority === 'must' ? ICON.heart : ICON.heartLine) + '</span></div>' +
      '<div class="card-body">' +
      '<span class="card-title"><span class="name">' + esc(it.name) + '</span><span class="price">' + money(it.price) + '</span></span>' +
      '<span class="meta">' + favImg(it, 14) + '<span>' + esc(storeName(it) || CATEGORIES[it.category] || '') + ' \u00B7 ' + esc(metaText(it)) + '</span></span>' +
      (st === 'undecided' ? '' : '<span class="bar"><i style="width:' + pr.p + '%"></i></span>') +
      '<span class="bar-label">' + esc(pr.label) + '</span>' +
      '</div></button>';
  }

  function filteredItems() {
    const q = U.q.trim().toLowerCase();
    const order = { ready: 0, resting: 1, wait: 2, save: 3, undecided: 4 };
    return activeItems()
      .filter(it => U.tab === 'all' || tabOf(stateOf(it)) === U.tab)
      .filter(it => !q || (it.name + ' ' + storeName(it) + ' ' + (CATEGORIES[it.category] || '')).toLowerCase().includes(q))
      .sort((a, b) => {
        const d = order[stateOf(a)] - order[stateOf(b)];
        if (d) return d;
        if ((a.priority === 'must') !== (b.priority === 'must')) return a.priority === 'must' ? -1 : 1;
        return String(b.addedAt).localeCompare(String(a.addedAt));
      });
  }

  function updateCount() {
    const el = document.getElementById('count');
    if (!el) return;
    const n = filteredItems().length;
    el.textContent = n + (n === 1 ? ' find' : ' finds') + (U.q ? ' found' : '');
  }
  function gridHtml() {
    if (!S.items.length) {
      return '<div class="empty">' + ICON.spark('var(--red)', 28) +
        '<h3>Your wishlist is empty</h3><p>Paste the link of the next thing you fall for. Want List fills in the photo, name and price, and keeps an eye on it with you.</p>' +
        '<div class="row"><button class="btn btn-red btn-lg" data-action="add">' + ICON.plus + 'Add your first find' + kbd('N') + '</button><button class="btn btn-soft btn-lg" data-action="sample">Try with sample finds</button></div></div>';
    }
    const list = filteredItems();
    if (!list.length) {
      const msg = U.q ? 'Nothing matches \u201C' + esc(U.q) + '\u201D.' : { wait: 'Nothing is waiting for a sale.', save: 'You aren\u2019t saving up for anything right now.', undecided: 'No maybes right now. You know what you want!', ready: 'Nothing has hit your price yet. Patience pays!', all: 'Everything is bought or let go. Time for a new find?' }[U.tab];
      return '<div class="empty"><h3>All quiet here</h3><p>' + msg + '</p></div>';
    }
    return '<div class="grid">' + list.map(card).join('') + '</div>';
  }

  function itemsForSale(s) { return activeItems().filter(i => i.saleId === s.id); }
  function ticket(s) {
    const n = itemsForSale(s).length;
    const t = todayStr();
    const when = s.start <= t ? 'on now' : 'in ' + daysBetween(t, s.start) + ' days';
    const d = toDate(s.start);
    return '<button class="ticket" data-action="edit-sale" data-id="' + s.id + '"><div class="ticket-date"><span>' + MONTHS[d.getMonth()] + '</span><b>' + d.getDate() + '</b></div>' +
      '<div class="ticket-info"><p class="t">' + esc(s.name) + '</p><p class="s">' + (n ? n + (n === 1 ? ' find' : ' finds') + ' on your list \u00B7 ' : '') + when + '</p></div></button>';
  }

  function viewFinds() {
    const c = counts();
    const readyNow = activeItems().filter(i => stateOf(i) === 'ready').length;
    const note = readyNow ? readyNow + (readyNow === 1 ? ' find hit your price!' : ' finds hit your price!') : (c.ready ? 'almost there, resting a few days' : c.undecided ? c.undecided + ' maybe' + (c.undecided === 1 ? '' : 's') + ' to make up your mind on' : 'patience pays \u2661');
    const d = new Date();
    const dateStr = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getDay()] + ' \u00B7 ' + d.getDate() + ' ' + MONTHS[d.getMonth()];
    const tabs = [['all', 'Everything'], ['wait', 'Waiting for sale'], ['save', 'Saving up'], ['undecided', 'Still deciding'], ['ready', 'Ready to buy']];
    const drop = biggestDrop();
    const sales = upcomingSales().slice(0, 3);

    return '<div class="hero-row">' +
      '<section class="panel panel-blush hero">' + ICON.spark('var(--red)', 26).replace('<svg', '<svg class="spark"') + seal() +
      '<div><p class="eyebrow">' + esc(dateStr) + '</p><h1>Treat yourself, <i>the smart way.</i></h1></div>' +
      '<div class="hero-foot">' + (c.ready ? '<button class="btn btn-red btn-lg" data-action="tab" data-tab="ready">See what\u2019s ready \u2192</button>' : '<button class="btn btn-red btn-lg" data-action="add">' + ICON.plus + 'Add a find</button>') +
      (activeItems().length ? '<button class="btn btn-line btn-lg" data-action="gallery">' + ICON.grid + 'Open gallery</button>' : '') +
      '<p class="hand">' + esc(note) + '</p></div></section>' +
      glance() + '</div>' +

      '<div class="main-row"><section class="finds" aria-label="Your finds">' +
      '<div class="tabs" role="tablist">' + tabs.map(([id, l]) => '<button class="tab" role="tab" data-action="tab" data-tab="' + id + '" aria-selected="' + (U.tab === id) + '">' + l + '<span class="n">' + c[id] + '</span></button>').join('') + '</div>' +
      '<div class="sheet">' + (S.items.length ? '<div class="sheet-tools"><label class="search">' + ICON.search + '<span class="sr-only">Search your finds</span><input id="q" type="search" placeholder="Search finds or stores" autocomplete="off" value="' + esc(U.q) + '">' + kbd('/') + '</label><p class="result-count" id="count"></p></div>' : '') +
      '<div id="grid">' + gridHtml() + '</div></div></section>' +

      '<aside class="side">' +
      (drop ? '<div class="panel panel-white drop"><div class="drop-ico">' + ICON.drop + '</div><div><p class="eyebrow" style="color:var(--green)">Price drop</p><p><b>' + esc(drop.it.name) + '</b> fell ' + money(drop.diff) + ' since you added it. Time to treat yourself?</p></div></div>' : '') +
      '<div class="panel panel-sky stack"><div style="display:flex;justify-content:space-between;align-items:center"><h2>Sales ahead</h2>' + ICON.spark('var(--ink)', 20) + '</div>' +
      (sales.length ? sales.map(ticket).join('') : '<p class="meta">No sales on the calendar. Add one in Sale calendar.</p>') +
      '<button class="btn btn-ghost" data-action="view" data-view="sales" style="align-self:flex-start;padding:0">See the full calendar \u2192</button></div>' +
      (S.settings.coolOff ? '<div class="panel panel-white"><p class="eyebrow">Sleep on it</p><p class="serif-note">New finds rest for ' + S.settings.coolDays + ' days before you can buy them.</p><p class="hand" style="font-size:22px;color:var(--red);transform:none;margin-top:8px">still love it? go for it \u2661</p></div>' : '') +
      '</aside></div>';
  }

  function viewSales() {
    const t = todayStr();
    const sorted = S.sales.slice().sort((a, b) => a.start.localeCompare(b.start));
    const up = sorted.filter(s => s.end >= t);
    const past = sorted.filter(s => s.end < t);
    const row = s => {
      const d = toDate(s.start);
      const live = s.start <= t && s.end >= t;
      const days = daysBetween(t, s.start);
      const items = itemsForSale(s);
      const pill = live ? '<span class="pill pill-live">On now</span>' : (s.end < t ? '<span class="pill">Over</span>' : '<span class="pill' + (days <= 14 ? ' pill-soon' : '') + '">In ' + days + (days === 1 ? ' day' : ' days') + '</span>');
      return '<div class="row-card"><div class="date-block"><span>' + MONTHS[d.getMonth()] + '</span><b>' + d.getDate() + '</b></div>' +
        '<div class="grow"><p class="t">' + esc(s.name) + '</p><p class="s">' + fmtDate(s.start) + (s.end !== s.start ? ' \u2013 ' + fmtDate(s.end) : '') + (s.stores ? ' \u00B7 ' + esc(s.stores) : '') + '</p>' +
        (items.length ? '<p class="s" style="color:var(--ink);margin-top:6px">Watching: ' + items.map(i => esc(i.name)).join(', ') + '</p>' : '') + '</div>' +
        pill + '<button class="btn btn-soft" data-action="edit-sale" data-id="' + s.id + '">Edit</button></div>';
    };
    return '<div class="page-head"><div><p class="eyebrow">Plan your buys</p><h1>Sale <i>calendar</i></h1>' +
      '<p class="sub">Link a find to a sale and it\u2019ll remind you when it\u2019s close. The dates here are estimates of the usual sale seasons, so edit them once the real dates are announced.</p></div>' +
      '<button class="btn btn-red" data-action="add-sale">' + ICON.plus + 'Add a sale</button></div>' +
      '<div class="list">' + (up.length ? up.map(row).join('') : '<div class="panel panel-white"><p class="meta">No upcoming sales. Add one!</p></div>') + '</div>' +
      (past.length ? '<h2 class="section-title" style="margin-top:12px">Already over</h2><div class="list">' + past.map(row).join('') + '</div>' : '');
  }

  function viewBought() {
    const bought = S.items.filter(i => i.status === 'bought').sort((a, b) => (b.boughtAt || '').localeCompare(a.boughtAt || ''));
    const dropped = S.items.filter(i => i.status === 'dropped');
    const spent = bought.reduce((a, i) => a + (i.paid || i.price), 0);
    const savedBy = bought.reduce((a, i) => { const first = i.history && i.history.length ? i.history[0].price : i.price; return a + Math.max(0, first - (i.paid || i.price)); }, 0);
    const row = it => {
      const st = stateOf(it);
      const first = it.history && it.history.length ? it.history[0].price : it.price;
      const off = Math.max(0, first - (it.paid || it.price));
      return '<div class="row-card s-' + st + '"><div class="mini-tile">' + photo(it, 44) + '</div><div class="grow"><p class="t">' + esc(it.name) + '</p><p class="s">' +
        (st === 'bought' ? 'Bought ' + (it.boughtAt ? fmtDate(it.boughtAt) : '') + ' for ' + money(it.paid || it.price) + (off ? ' \u00B7 ' + money(off) + ' less than when you found it' : '') : 'Let go \u00B7 ' + money(it.price)) + '</p></div>' +
        '<button class="btn btn-soft" data-action="restore" data-id="' + it.id + '">Back to list</button><button class="btn btn-danger" data-action="delete" data-id="' + it.id + '">Delete</button></div>';
    };
    return '<div class="page-head"><div><p class="eyebrow">Treated yourself</p><h1>Bought <i>&amp; loved</i></h1><p class="sub">Everything you finally got, and the things you decided you didn\u2019t need after all.</p></div></div>' +
      '<div class="stats"><div class="stat"><p>Things bought</p><b>' + bought.length + '</b></div><div class="stat"><p>Spent</p><b>' + money(spent) + '</b></div><div class="stat"><p>Saved by waiting</p><b style="color:var(--green)">' + money(savedBy) + '</b></div><div class="stat"><p>Let go</p><b>' + dropped.length + '</b></div></div>' +
      '<div class="list">' + (bought.length ? bought.map(row).join('') : '<div class="panel panel-white"><p class="meta" style="margin:0">Nothing bought yet. When a find is ready, open it and press \u201CI bought it\u201D.</p></div>') + '</div>' +
      (dropped.length ? '<h2 class="section-title" style="margin-top:12px">Let go</h2><div class="list">' + dropped.map(row).join('') + '</div>' : '');
  }

  function render() {
    const body = { finds: viewFinds, sales: viewSales, bought: viewBought }[U.view]();
    app.innerHTML = '<div class="wrap">' + header() + body + '</div>';
    updateCount();
  }
  function refreshViews() {
    const q = document.getElementById('q');
    const typing = q && document.activeElement === q;
    if (typing) { const g = document.getElementById('grid'); if (g) g.innerHTML = gridHtml(); updateCount(); }
    else render();
    if (Gallery.isOpen()) Gallery.refresh();
  }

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
      if (meta) meta.setAttribute('content', t === 'dark' ? '#15110E' : '#F7F2EB');
      document.querySelectorAll('[data-action="toggle-theme"]').forEach(b => { b.innerHTML = t === 'dark' ? ICON.sun : ICON.moon; b.setAttribute('aria-label', t === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'); });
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
  function openModal(title, html) {
    modal.innerHTML = '<div class="m-head"><h2 id="modal-title">' + title + '</h2><button class="icon-btn" data-action="close" aria-label="Close">' + ICON.x + '</button></div><div class="m-body">' + html + '</div>';
    closeMenu(false);
    enhanceSelects(modal);
    if (!modal.open) modal.showModal();
    const first = modal.querySelector('[autofocus], input:not([type=hidden]):not([type=radio]):not([type=checkbox]):not([type=file]), .select-btn, textarea');
    if (first) first.focus();
  }
  const closeModal = () => { closeMenu(false); if (modal.open) modal.close(); };
  modal.addEventListener('cancel', e => { if (openMenu) { e.preventDefault(); closeMenu(true); } });
  modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });
  modal.addEventListener('close', () => { if (Gallery.isOpen()) Gallery.refresh(); });

  function saleOptions(selected) {
    return '<option value="">No particular sale</option>' + upcomingSales().map(s => '<option value="' + s.id + '"' + (s.id === selected ? ' selected' : '') + '>' + esc(s.name) + ' (' + fmtDate(s.start) + ')</option>').join('');
  }

  function itemForm(it) {
    const e = it || { mode: 'undecided', priority: 'nice', category: 'other' };
    const rupee = (id, name, val, extra) => '<div class="prefix"><span>\u20B9</span><input id="' + id + '" name="' + name + '" type="number" min="0" inputmode="numeric" placeholder="0" value="' + (val || '') + '"' + (extra || '') + '></div>';
    const opt = (v, l, cur) => '<option value="' + v + '"' + (cur === v ? ' selected' : '') + '>' + l + '</option>';
    const plan = (v, t, d) => '<label><input type="radio" name="mode" value="' + v + '"' + (e.mode === v ? ' checked' : '') + '><b>' + t + '</b><small>' + d + '</small></label>';
    openModal(it ? 'Edit find' : 'Add a find',
      '<form class="m-form" data-form="item" data-id="' + (it ? it.id : '') + '" novalidate>' +
      '<div class="field"><label for="f-url">Product link</label><input id="f-url" name="url" type="text" required inputmode="url" autocomplete="off" placeholder="https://www.myntra.com/\u2026" value="' + esc(e.url) + '"' + (it ? '' : ' autofocus') + '>' +
      '<p class="fetch-status" id="fetch-status" aria-live="polite">' + (it ? '' : 'Paste a link and I\u2019ll fill in the photo, name and price.') + '</p></div>' +
      '<div class="link-preview" id="link-preview"' + (e.image ? '' : ' hidden') + '>' + (e.image ? '<img src="' + esc(e.image) + '" alt="" referrerpolicy="no-referrer" onerror="this.parentNode.hidden=true">' : '') + '</div>' +
      '<input type="hidden" name="image" id="f-image" value="' + esc(e.image) + '">' +
      '<div class="fields-2"><div class="field"><label for="f-name">Name</label><input id="f-name" name="name" type="text" required maxlength="90" placeholder="Emerald jhumka earrings" value="' + esc(e.name) + '"></div>' +
      '<div class="field"><label for="f-price">Price now</label>' + rupee('f-price', 'price', e.price, ' required') + '</div></div>' +
      '<div class="field"><span class="lbl">What\u2019s the plan?</span><div class="choice" role="radiogroup">' +
      plan('undecided', 'Not sure yet', 'Keep it while you decide.') +
      plan('sale', 'Wait for a sale', 'Ready when it drops to your price.') +
      plan('save', 'Save up for it', 'Ready when you\u2019ve saved enough.') + '</div></div>' +
      '<details class="more"' + (it ? ' open' : '') + '><summary><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>More details <span class="hint">optional</span></summary><div class="more-body">' +
      '<div class="fields-2"><div class="field"><label for="f-target">Your price</label>' + rupee('f-target', 'target', e.target) + '</div>' +
      '<div class="field"><label for="f-saved">Saved so far</label>' + rupee('f-saved', 'saved', e.saved) + '</div></div>' +
      '<div class="fields-2"><div class="field"><label for="f-store">Store</label><input id="f-store" name="store" type="text" maxlength="40" placeholder="From the link" value="' + esc(e.store) + '"></div>' +
      '<div class="field"><label for="f-cat">Category</label><select id="f-cat" name="category">' + Object.keys(CATEGORIES).map(k => opt(k, CATEGORIES[k], e.category)).join('') + '</select></div></div>' +
      '<div class="fields-2"><div class="field"><label for="f-pri">Priority</label><select id="f-pri" name="priority">' + opt('must', 'Must have', e.priority) + opt('nice', 'Nice to have', e.priority) + opt('someday', 'Someday', e.priority) + '</select></div>' +
      '<div class="field"><label for="f-sale">Watch during a sale</label><select id="f-sale" name="saleId">' + saleOptions(e.saleId) + '</select></div></div>' +
      '<div class="field"><label for="f-img">Photo link</label><input id="f-img" type="text" inputmode="url" placeholder="Right-click the product photo \u2192 Copy image address" value="' + esc(e.image) + '"></div>' +
      '<div class="field"><label for="f-notes">Notes</label><textarea id="f-notes" name="notes" maxlength="400" placeholder="Size, colour, why you love it">' + esc(e.notes) + '</textarea></div>' +
      '</div></details>' +
      '<div class="m-actions"><button type="button" class="btn btn-ghost" data-action="close">Cancel</button><button class="btn btn-red btn-lg" type="submit">' + (it ? 'Save changes' : 'Add to my list') + '</button></div></form>');
    wireLinkField(!it);
  }

  function setPreviewImage(src) {
    const box = document.getElementById('link-preview');
    const hidden = document.getElementById('f-image');
    const manual = document.getElementById('f-img');
    if (!box || !hidden) return;
    hidden.value = src || '';
    if (manual && document.activeElement !== manual) manual.value = src || '';
    if (src) { box.hidden = false; box.innerHTML = '<img src="' + esc(src) + '" alt="" referrerpolicy="no-referrer" onerror="this.parentNode.hidden=true">'; }
    else { box.hidden = true; box.innerHTML = ''; }
  }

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
        if (p.image) setPreviewImage(p.image);
        const got = [p.image && 'photo', p.title && 'name', p.price && 'price'].filter(Boolean);
        const missing = ['photo', 'name', 'price'].filter(x => !got.includes(x));
        status.textContent = 'Found the ' + got.join(', ') + '.' + (missing.length ? ' Add the ' + missing.join(' and ') + ' yourself.' : ' Check it looks right.');
        status.className = 'fetch-status ok';
      });
    };
    url.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 500); });
    url.addEventListener('paste', () => { clearTimeout(timer); timer = setTimeout(run, 50); });
    url.addEventListener('blur', run);
    if (manual) manual.addEventListener('input', () => setPreviewImage(safeUrl(manual.value) ? manual.value.trim() : ''));
  }

  function detail(it) {
    const st = stateOf(it);
    const pr = progress(it, st);
    const url = safeUrl(it.url);
    const sale = saleById(it.saleId);
    const hist = (it.history || []).slice().reverse().slice(0, 5);
    const act = st !== 'bought' && st !== 'dropped';
    const shop = storeName(it);
    openModal(esc(it.name),
      (it.image ? '<div class="detail-photo s-' + st + '">' + photo(it, 80) + '</div>' : '') +
      '<div class="s-' + st + '" style="display:flex;gap:12px;align-items:center">' + (it.image ? '' : '<div class="mini-tile">' + doodle(it.category, 44) + '</div>') + '<div>' +
      '<p class="meta" style="margin:0">' + favImg(it, 16) + '<span>' + esc(shop) + (shop ? ' \u00B7 ' : '') + esc(CATEGORIES[it.category] || '') + ' \u00B7 ' + { must: 'Must have', nice: 'Nice to have', someday: 'Someday' }[it.priority || 'nice'] + '</span></p>' +
      '<p style="margin:2px 0 0;font-family:var(--mono);font-size:12px;color:var(--chip);text-transform:uppercase;letter-spacing:.06em">' + esc(chipText(it, st)) + '</p></div></div>' +
      '<div class="detail-stats"><div><p>Price now</p><b>' + money(it.price) + '</b></div><div><p>' + (it.mode === 'save' ? 'Goal' : 'Your price') + '</p><b>' + (it.mode === 'save' ? money(it.price) : (it.target ? money(it.target) : '\u2014')) + '</b></div><div><p>Saved</p><b>' + money(it.saved || 0) + '</b></div></div>' +
      (st === 'undecided' ? '<div class="decide"><p class="serif-note" style="margin:0">Do you still want it?</p><div class="decide-row">' +
        '<button class="btn btn-soft" data-action="decide" data-mode="sale" data-id="' + it.id + '">Yes, wait for a sale</button>' +
        '<button class="btn btn-soft" data-action="decide" data-mode="save" data-id="' + it.id + '">Yes, save up for it</button>' +
        '<button class="btn btn-ghost" data-action="letgo" data-id="' + it.id + '">No, let it go</button></div></div>'
        : '<div class="s-' + st + '"><div class="bar" style="margin:0"><i style="width:' + pr.p + '%"></i></div><p class="bar-label">' + esc(pr.label) + '</p></div>') +
      (st === 'resting' ? '<p class="resting-note">It\u2019s ready, but it\u2019s still resting. Give it ' + restDaysLeft(it) + ' more ' + (restDaysLeft(it) === 1 ? 'day' : 'days') + ' and see if you still love it.</p>' : '') +
      (sale ? '<p class="meta" style="margin:0">Watching during <b style="color:var(--ink)">' + esc(sale.name) + '</b> (' + fmtDate(sale.start) + ')</p>' : '') +
      (it.notes ? '<p class="notes">' + esc(it.notes) + '</p>' : '') +
      (hist.length > 1 ? '<div><p class="eyebrow" style="margin-bottom:6px">Price history</p><ul class="history">' + hist.map(h => '<li><span>' + fmtDate(h.date) + '</span><span>' + money(h.price) + '</span></li>').join('') + '</ul></div>' : '') +
      (url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer" style="font-weight:600;display:inline-flex;align-items:center;gap:8px">' + favImg(it, 16) + 'Open in ' + esc(shop || 'store') + ' \u2197</a>' : '') +
      '<div class="m-actions">' +
      (act ? '<button class="btn btn-ghost left" data-action="edit" data-id="' + it.id + '">Edit</button>' +
        '<button class="btn btn-soft" data-action="price" data-id="' + it.id + '">Update price</button>' +
        (it.mode === 'save' ? '<button class="btn btn-soft" data-action="money" data-id="' + it.id + '">+ Add money</button>' : '') +
        '<button class="btn btn-red" data-action="buy" data-id="' + it.id + '">I bought it</button>' : '<button class="btn btn-soft" data-action="restore" data-id="' + it.id + '">Back to list</button>') +
      '</div>' +
      (act ? '<div class="m-actions" style="margin-top:0">' + (url ? '<button class="btn btn-ghost" data-action="refetch" data-id="' + it.id + '">Refresh photo</button>' : '') + (st === 'undecided' ? '' : '<button class="btn btn-ghost" data-action="letgo" data-id="' + it.id + '">I don\u2019t want it anymore</button>') + '<button class="btn btn-danger" data-action="delete" data-id="' + it.id + '">Delete</button></div>' : ''));
  }

  function decideForm(it, mode) {
    if (mode === 'save') {
      it.mode = 'save'; save(); closeModal(); refreshViews(); toast('Saving up for it. Add money as you go.');
      return;
    }
    openModal('Wait for a sale',
      '<form data-form="decide" data-id="' + it.id + '" class="m-form"><p class="meta" style="margin:0">What would you happily pay for <b style="color:var(--ink)">' + esc(it.name) + '</b>? It\u2019s ' + money(it.price) + ' now.</p>' +
      '<div class="field"><label for="d-target">Your price</label><div class="prefix"><span>\u20B9</span><input id="d-target" name="target" type="number" min="1" required inputmode="numeric" value="' + Math.round(it.price * 0.8) + '"></div></div>' +
      '<div class="field"><label for="d-sale">Watch during a sale <span class="hint">(optional)</span></label><select id="d-sale" name="saleId">' + saleOptions(it.saleId) + '</select></div>' +
      '<div class="m-actions"><button type="button" class="btn btn-ghost" data-action="close">Cancel</button><button class="btn btn-red btn-lg" type="submit">Wait for a sale</button></div></form>');
  }

  function priceForm(it) {
    openModal('Update price',
      '<form data-form="price" data-id="' + it.id + '" class="m-form"><p class="meta" style="margin:0">Checked the store? Enter what <b style="color:var(--ink)">' + esc(it.name) + '</b> costs today. It was ' + money(it.price) + '.</p>' +
      '<div class="field"><label for="p-new">New price</label><div class="prefix"><span>\u20B9</span><input id="p-new" name="price" type="number" min="1" required inputmode="numeric" value="' + it.price + '"></div></div>' +
      '<div class="m-actions"><button type="button" class="btn btn-ghost" data-action="close">Cancel</button><button class="btn btn-red btn-lg" type="submit">Save price</button></div></form>');
  }

  function moneyForm(it) {
    openModal('Add money',
      '<form data-form="money" data-id="' + it.id + '" class="m-form"><p class="meta" style="margin:0">Saving for <b style="color:var(--ink)">' + esc(it.name) + '</b>: ' + money(it.saved || 0) + ' of ' + money(it.price) + ' so far.</p>' +
      '<div class="field"><label for="m-amt">Amount</label><div class="prefix"><span>\u20B9</span><input id="m-amt" name="amount" type="number" min="1" required inputmode="numeric" placeholder="500"></div></div>' +
      '<div class="m-actions"><button type="button" class="btn btn-ghost" data-action="close">Cancel</button><button class="btn btn-red btn-lg" type="submit">Add to my savings</button></div></form>');
  }

  function buyForm(it) {
    openModal('You bought it!',
      '<form data-form="buy" data-id="' + it.id + '" class="m-form"><p class="meta" style="margin:0">Enjoy your <b style="color:var(--ink)">' + esc(it.name) + '</b>. How much did you pay?</p>' +
      '<div class="field"><label for="b-paid">Price paid</label><div class="prefix"><span>\u20B9</span><input id="b-paid" name="paid" type="number" min="0" required inputmode="numeric" value="' + it.price + '"></div></div>' +
      '<div class="m-actions"><button type="button" class="btn btn-ghost" data-action="close">Cancel</button><button class="btn btn-red btn-lg" type="submit">Mark as bought</button></div></form>');
  }

  function saleForm(s) {
    const e = s || { start: todayStr(), end: todayStr() };
    openModal(s ? 'Edit sale' : 'Add a sale',
      '<form data-form="sale" data-id="' + (s ? s.id : '') + '" class="m-form">' +
      '<div class="field"><label for="s-name">Sale name</label><input id="s-name" name="name" type="text" required maxlength="60" placeholder="e.g. Nykaa Pink Friday" value="' + esc(e.name) + '"></div>' +
      '<div class="fields-2"><div class="field"><label for="s-start">Starts</label><input id="s-start" name="start" type="date" required value="' + esc(e.start) + '"></div>' +
      '<div class="field"><label for="s-end">Ends</label><input id="s-end" name="end" type="date" required value="' + esc(e.end) + '"></div></div>' +
      '<div class="field"><label for="s-stores">Stores <span class="hint">(optional)</span></label><input id="s-stores" name="stores" type="text" maxlength="60" value="' + esc(e.stores) + '"></div>' +
      '<div class="m-actions">' + (s ? '<button type="button" class="btn btn-danger left" data-action="delete-sale" data-id="' + s.id + '">Delete sale</button>' : '') +
      '<button type="button" class="btn btn-ghost" data-action="close">Cancel</button><button class="btn btn-red btn-lg" type="submit">' + (s ? 'Save' : 'Add sale') + '</button></div></form>');
  }

  function settingsModal() {
    const st = S.settings;
    const pref = Theme.pref();
    const seg = (v, l) => '<button type="button" data-action="theme" data-theme="' + v + '" aria-pressed="' + (pref === v) + '">' + l + '</button>';
    openModal('Settings',
      '<div>' +
      '<div class="setting"><div><p><b>Look</b></p><p class="s">Light, dark, or the same as your device.</p></div><div class="seg" role="group" aria-label="Theme">' + seg('light', 'Light') + seg('dark', 'Dark') + seg('system', 'Auto') + '</div></div>' +
      '<div class="setting"><div><p><b>Sleep on it</b></p><p class="s">New finds wait before they can be ready to buy.</p></div><input type="checkbox" class="switch" id="set-cool" ' + (st.coolOff ? 'checked' : '') + ' aria-label="Sleep on it"></div>' +
      '<div class="setting"><div><p><b>Days to wait</b></p><p class="s">How long new finds rest.</p></div><div class="field"><input type="number" id="set-days" min="1" max="60" value="' + st.coolDays + '" aria-label="Days to wait"></div></div>' +
      '<div class="setting" style="display:block"><p><b>Backup</b></p><p class="s" style="margin:2px 0 14px">Your list lives in this browser only. Download a backup now and then, and load it on another device to move your list.</p>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn btn-soft" data-action="export">Download backup</button><label class="btn btn-soft" style="cursor:pointer">Load a backup<input type="file" id="import" accept="application/json,.json" class="sr-only"></label>' +
      '<button class="btn btn-danger" data-action="reset">Clear everything</button></div></div></div>');
  }

  function shortcutsModal() {
    const rows = [['N', 'Add a find'], ['/', 'Search your finds'], ['G', 'Open the gallery'], ['F', 'My finds'], ['C', 'Sale calendar'], ['B', 'Bought'], ['1 \u2013 5', 'Switch tabs: Everything, Waiting, Saving, Deciding, Ready'], ['D', 'Light or dark theme'], ['S', 'Settings'], ['?', 'Show these shortcuts'], ['Esc', 'Close a window or the gallery'], ['\u2190 \u2191 \u2192 \u2193', 'Move around in the gallery']];
    openModal('Keyboard shortcuts', '<ul class="keys">' + rows.map(([k, l]) => '<li><span>' + l + '</span><span>' + k.split(' ').map(x => x === '\u2013' ? x : kbd(x)).join(' ') + '</span></li>').join('') + '</ul>');
  }

  // ---------- Gallery: infinite, draggable in every direction ----------
  const Gallery = (function () {
    let el = null, stage = null, raf = 0, list = [], pool = [], cols = 0, rows = 0;
    let x = 0, y = 0, tx = 0, ty = 0, TW = 250, TH = 333, CW = 0, CH = 0;
    let drag = null;
    const mod = (a, n) => ((a % n) + n) % n;

    function tileHtml(it) {
      const st = stateOf(it);
      return '<span class="g-inner"><span class="g-img s-' + st + (it.image ? ' has-photo' : '') + '">' + photo(it, Math.round(TW * 0.42)) + '<span class="chip">' + esc(chipText(it, st)) + '</span></span>' +
        '<span class="g-cap">' + favImg(it, 14) + '<span class="g-name">' + esc(it.name) + '</span><span class="g-price">' + money(it.price) + '</span></span></span>';
    }
    function build() {
      const small = window.innerWidth < 640;
      TW = small ? 170 : 250; TH = Math.round(TW * 1.33);
      CW = TW + (small ? 18 : 34); CH = TH + 52 + (small ? 18 : 34);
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
      drag = { sx: e.clientX, sy: e.clientY, lx: e.clientX, ly: e.clientY, lt: performance.now(), vx: 0, vy: 0, moved: 0, tile: e.target.closest('.g-tile') };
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
        if (d.tile && d.tile.dataset.id) { const it = S.items.find(i => i.id === d.tile.dataset.id); if (it) detail(it); }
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
      if (!isOpen() || modal.open) return;
      const k = e.key;
      if (k === 'Escape') { e.preventDefault(); close(); }
      else if (k === 'ArrowLeft') { tx += CW; e.preventDefault(); }
      else if (k === 'ArrowRight') { tx -= CW; e.preventDefault(); }
      else if (k === 'ArrowUp') { ty += CH; e.preventDefault(); }
      else if (k === 'ArrowDown') { ty -= CH; e.preventDefault(); }
      else if (k === 'n' || k === 'N') { e.preventDefault(); itemForm(null); }
      else if (k === 'd' || k === 'D') { e.preventDefault(); Theme.toggle(); }
    }
    let resizeT = 0;
    function onResize() { clearTimeout(resizeT); resizeT = setTimeout(() => { if (isOpen()) build(); }, 120); }

    function isOpen() { return !!el && !el.hidden; }
    function open() {
      list = activeItems();
      if (!list.length) { toast('Add a few finds first, then open the gallery.'); return; }
      el = document.getElementById('gallery');
      el.hidden = false;
      document.body.classList.add('no-scroll');
      el.innerHTML = '<div class="g-stage" id="g-stage" role="region" aria-label="Gallery of your finds. Drag, scroll or use the arrow keys to move around."></div>' +
        '<div class="g-top"><p class="g-title">All your finds <span>' + list.length + '</span></p><button class="g-close" data-action="close-gallery" aria-label="Close gallery">' + ICON.x + '<span>Close</span>' + kbd('Esc') + '</button></div>' +
        '<p class="g-hint">Drag, scroll or use the arrow keys \u00B7 click a find to open it</p>';
      stage = el.querySelector('#g-stage');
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
      el.querySelector('.g-close').focus();
    }
    function close() {
      if (!el) return;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      el.hidden = true;
      el.innerHTML = '';
      document.body.classList.remove('no-scroll');
      stage = null;
    }
    function refresh() {
      list = activeItems();
      if (!list.length) { close(); return; }
      const t = el.querySelector('.g-title span');
      if (t) t.textContent = list.length;
      pool.forEach(p => { p.key = ''; });
    }
    document.addEventListener('keydown', onKey);
    return { open, close, isOpen, refresh };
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
  function go(view) { U.view = view; closeModal(); render(); window.scrollTo(0, 0); }

  document.addEventListener('click', e => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const a = el.dataset.action, id = el.dataset.id;
    const it = id ? find(id) : null;
    switch (a) {
      case 'view': go(el.dataset.view); break;
      case 'tab': U.tab = el.dataset.tab; U.view = 'finds'; render(); { const s = document.querySelector('.finds'); if (s && window.scrollY < s.offsetTop - 200) s.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' }); } break;
      case 'add': itemForm(null); break;
      case 'sample': loadSample(); break;
      case 'gallery': Gallery.open(); break;
      case 'close-gallery': Gallery.close(); break;
      case 'settings': settingsModal(); break;
      case 'toggle-theme': Theme.toggle(); break;
      case 'theme': Theme.set(el.dataset.theme); modal.querySelectorAll('[data-action="theme"]').forEach(b => b.setAttribute('aria-pressed', String(b === el))); break;
      case 'shortcuts': shortcutsModal(); break;
      case 'open': if (it) detail(it); break;
      case 'edit': if (it) itemForm(it); break;
      case 'price': if (it) priceForm(it); break;
      case 'money': if (it) moneyForm(it); break;
      case 'buy': if (it) buyForm(it); break;
      case 'decide': if (it) decideForm(it, el.dataset.mode); break;
      case 'refetch': if (it) { el.textContent = 'Looking\u2026'; fetchPreview(it.url).then(p => { if (p && p.image) { it.image = p.image; save(); detail(it); refreshViews(); toast('Photo updated.'); } else { el.textContent = 'Refresh photo'; toast('The store didn\u2019t share a photo. Add a photo link in Edit.'); } }); } break;
      case 'letgo': if (it) { it.status = 'dropped'; save(); closeModal(); refreshViews(); toast('Let go. It\u2019s in Bought if you change your mind.'); } break;
      case 'restore': if (it) { it.status = 'active'; delete it.paid; delete it.boughtAt; save(); closeModal(); render(); toast('Back on your list.'); } break;
      case 'delete': if (it && confirm('Delete \u201C' + it.name + '\u201D for good?')) { S.items = S.items.filter(i => i.id !== id); save(); closeModal(); refreshViews(); toast('Deleted.'); } break;
      case 'add-sale': saleForm(null); break;
      case 'edit-sale': { const s = S.sales.find(x => x.id === id); if (s) saleForm(s); break; }
      case 'delete-sale': if (confirm('Delete this sale?')) { S.sales = S.sales.filter(s => s.id !== id); S.items.forEach(i => { if (i.saleId === id) i.saleId = ''; }); save(); closeModal(); render(); } break;
      case 'export': {
        const blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = 'want-list-backup-' + todayStr() + '.json';
        document.body.appendChild(link); link.click(); link.remove();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
        toast('Backup downloaded.');
        break;
      }
      case 'reset': if (confirm('Clear your whole list and sales? Download a backup first if you might want it.')) { S = freshState(); save(); closeModal(); render(); toast('Cleared. Fresh start!'); } break;
      case 'close': closeModal(); break;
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
      const missing = [!link && 'the product link', !String(d.name || '').trim() && 'a name', price <= 0 && 'the price'].filter(Boolean);
      if (missing.length) {
        toast('Please add ' + (missing.length > 1 ? missing.slice(0, -1).join(', ') + ' and ' + missing[missing.length - 1] : missing[0]) + '.');
        const first = !link ? 'f-url' : !String(d.name || '').trim() ? 'f-name' : 'f-price';
        const el = document.getElementById(first); if (el) el.focus();
        return;
      }
      const manualImg = document.getElementById('f-img');
      const image = (manualImg && safeUrl(manualImg.value)) ? manualImg.value.trim() : (d.image || '');
      const data = {
        name: d.name.trim(), url: link, image, store: (d.store || '').trim(), category: d.category || 'other',
        mode: ['sale', 'save', 'undecided'].includes(d.mode) ? d.mode : 'undecided',
        price, target: num(d.target), saved: num(d.saved), priority: d.priority || 'nice', saleId: d.saleId || '', notes: (d.notes || '').trim()
      };
      if (id) {
        const it = find(id);
        if (it.price !== price) it.history = (it.history || []).concat({ date: t, price });
        if (it.url !== link) { it.photoTried = false; if (!image) data.image = ''; }
        Object.assign(it, data);
        toast('Saved.');
      } else {
        S.items.push({ id: uid(), status: 'active', addedAt: t, history: [{ date: t, price }], photoTried: !!image, ...data });
        U.tab = 'all';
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
    if (e.target.id === 'q') { U.q = e.target.value; const g = document.getElementById('grid'); if (g) g.innerHTML = gridHtml(); updateCount(); }
  });

  document.addEventListener('change', e => {
    const id = e.target.id;
    if (id === 'set-cool') { S.settings.coolOff = e.target.checked; save(); render(); }
    if (id === 'set-days') { S.settings.coolDays = Math.min(60, Math.max(1, num(e.target.value) || 7)); save(); render(); }
    if (id === 'import' && e.target.files[0]) {
      const r = new FileReader();
      r.onload = () => {
        try {
          const d = JSON.parse(r.result);
          if (!Array.isArray(d.items)) throw new Error('bad');
          if (!confirm('Replace your current list with this backup?')) return;
          S = { items: d.items, sales: Array.isArray(d.sales) ? d.sales : freshState().sales, settings: { coolOff: !d.settings || d.settings.coolOff !== false, coolDays: (d.settings && d.settings.coolDays) || 7 } };
          save(); closeModal(); render(); queuePhotos(); toast('Backup loaded.');
        } catch (err) { toast('That file doesn\u2019t look like a Want List backup.'); }
      };
      r.readAsText(e.target.files[0]);
    }
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
    if (modal.open || Gallery.isOpen()) return;
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable) {
      if (e.key === 'Escape' && e.target.id === 'q') { e.target.blur(); }
      return;
    }
    const k = e.key;
    const tabs = { '1': 'all', '2': 'wait', '3': 'save', '4': 'undecided', '5': 'ready' };
    if (k === 'n' || k === 'N') { e.preventDefault(); itemForm(null); }
    else if (k === '/') { e.preventDefault(); if (U.view !== 'finds') { U.view = 'finds'; render(); } const q = document.getElementById('q'); if (q) { q.focus(); q.select(); } }
    else if (k === 'g' || k === 'G') { e.preventDefault(); Gallery.open(); }
    else if (k === 'f' || k === 'F') go('finds');
    else if (k === 'c' || k === 'C') go('sales');
    else if (k === 'b' || k === 'B') go('bought');
    else if (k === 's' || k === 'S') { e.preventDefault(); settingsModal(); }
    else if (k === 'd' || k === 'D') { e.preventDefault(); Theme.toggle(); }
    else if (k === '?') { e.preventDefault(); shortcutsModal(); }
    else if (tabs[k]) { U.tab = tabs[k]; U.view = 'finds'; render(); }
  });

  // Older saved data used a stamp-card setting; drop it quietly.
  if (S.settings.stampValue) { delete S.settings.stampValue; save(); }
  Theme.apply();
  render();
  queuePhotos();
})();
