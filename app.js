/* Want List — keeps track of things you want, waits for sales and helps you save up.
   Everything is stored in this browser (localStorage). Use Stamp card → Backup to move it. */
(function () {
  'use strict';

  // ---------- Storage ----------
  const KEY = 'wantlist.v1';
  const memory = {};
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return memory[k] || null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { memory[k] = v; } }
  };

  // Typical Indian sale seasons. Dates are estimates; the user can edit them in Sale calendar.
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

  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

  function freshState() {
    return {
      items: [],
      sales: DEFAULT_SALES.map(s => ({ id: uid(), ...s })),
      settings: { coolOff: true, coolDays: 7, stampValue: 5000 }
    };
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
        settings: { ...base.settings, ...(d.settings || {}) }
      };
    } catch (e) { return freshState(); }
  }

  let S = load();
  const U = { view: 'finds', tab: 'all', q: '' };
  const save = () => store.set(KEY, JSON.stringify(S));

  // ---------- Helpers ----------
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = v => { const n = parseFloat(String(v).replace(/[^0-9.]/g, '')); return isFinite(n) ? Math.round(n) : 0; };
  const money = n => '\u20B9' + Math.round(n || 0).toLocaleString('en-IN');
  const todayStr = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const toDate = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
  const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / 86400000);
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const fmtDate = s => { const d = toDate(s); return d.getDate() + ' ' + MONTHS[d.getMonth()]; };
  const safeUrl = u => { const s = String(u || '').trim(); if (!s) return ''; const full = /^https?:\/\//i.test(s) ? s : 'https://' + s; try { const p = new URL(full); return (p.protocol === 'http:' || p.protocol === 'https:') ? p.href : ''; } catch (e) { return ''; } };

  function toast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove('show'), 2600);
  }

  // ---------- Icons ----------
  const ICON = {
    heart: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.3C.9 8.3 3.2 4.5 6.9 4.5c2.1 0 3.6 1.1 5.1 3 1.5-1.9 3-3 5.1-3 3.7 0 6 3.8 4.5 7.2C19.5 16.4 12 21 12 21Z"/></svg>',
    heartLine: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.3C.9 8.3 3.2 4.5 6.9 4.5c2.1 0 3.6 1.1 5.1 3 1.5-1.9 3-3 5.1-3 3.7 0 6 3.8 4.5 7.2C19.5 16.4 12 21 12 21Z"/></svg>',
    search: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    plus: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    x: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>',
    drop: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m22 17-8.5-8.5-5 5L2 7"/><path d="M16 17h6v-6"/></svg>',
    spark: (c, s) => '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="' + c + '" aria-hidden="true"><path d="M12 0c.8 6 5 11 12 12-7 1-11.2 6-12 12-.8-6-5-11-12-12 7-1 11.2-6 12-12Z"/></svg>'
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
  const doodle = (cat, size) => '<svg width="' + size + '" height="' + size + '" viewBox="0 0 48 48" fill="none" stroke="#2A211D" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="24" cy="26" r="15" fill="var(--blob)" stroke="none"/><path d="' + (DOODLE[cat] || DOODLE.other) + '"/></svg>';

  // ---------- Item logic ----------
  const saleById = id => S.sales.find(s => s.id === id);
  const upcomingSales = () => S.sales.filter(s => s.end >= todayStr()).sort((a, b) => a.start.localeCompare(b.start));

  function stateOf(it) {
    if (it.status === 'bought') return 'bought';
    if (it.status === 'dropped') return 'dropped';
    const ready = it.mode === 'save' ? (it.saved || 0) >= it.price : (it.target > 0 && it.price <= it.target);
    if (ready) {
      const age = daysBetween(it.addedAt, todayStr());
      if (S.settings.coolOff && age < S.settings.coolDays) return 'resting';
      return 'ready';
    }
    return it.mode === 'save' ? 'save' : 'wait';
  }
  const restDaysLeft = it => Math.max(0, S.settings.coolDays - daysBetween(it.addedAt, todayStr()));
  const tabOf = st => (st === 'resting' ? 'ready' : st);

  function chipText(it, st) {
    return { wait: 'waiting', save: 'saving', ready: 'ready!', resting: 'resting \u00B7 ' + restDaysLeft(it) + 'd', bought: 'bought', dropped: 'let go' }[st];
  }

  function progress(it, st) {
    if (st === 'bought') return { p: 100, label: 'bought for ' + money(it.paid || it.price) };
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
    if (it.mode === 'save') return money(it.saved || 0) + ' saved';
    if (it.target && it.price <= it.target && first > it.price) return 'was ' + money(first);
    return it.target ? 'want it at ' + money(it.target) : 'no target yet';
  }

  const activeItems = () => S.items.filter(i => i.status !== 'bought' && i.status !== 'dropped');

  function counts() {
    const c = { all: 0, wait: 0, save: 0, ready: 0 };
    activeItems().forEach(it => { c.all++; c[tabOf(stateOf(it))]++; });
    return c;
  }

  function jar() {
    const act = activeItems();
    const saved = act.reduce((a, i) => a + (i.saved || 0), 0);
    const goal = act.reduce((a, i) => a + (i.mode === 'save' ? i.price : 0), 0);
    const v = S.settings.stampValue || 5000;
    const stamps = Math.floor(saved / v);
    return { saved, goal, stamps, onCard: stamps % 10 === 0 && stamps > 0 ? 10 : stamps % 10, cards: Math.floor(stamps / 10), next: v - (saved % v), v };
  }

  function biggestDrop() {
    let best = null;
    activeItems().forEach(it => {
      if (!it.history || it.history.length < 2) return;
      const first = it.history[0].price;
      const diff = first - it.price;
      if (diff > 0 && (!best || diff > best.diff)) best = { it, diff };
    });
    return best;
  }

  // ---------- Rendering ----------
  const app = document.getElementById('app');

  function header() {
    const nav = [['finds', 'My finds'], ['sales', 'Sale calendar'], ['jar', 'Stamp card'], ['bought', 'Bought']];
    return '<header class="top">' +
      '<button class="logo" data-action="view" data-view="finds" aria-label="Want List home"><span>want list</span>' + ICON.spark('#B0372B', 18) + '</button>' +
      '<nav class="nav" aria-label="Main">' + nav.map(([v, l]) => '<button data-action="view" data-view="' + v + '"' + (U.view === v ? ' aria-current="page"' : '') + '>' + l + '</button>').join('') + '</nav>' +
      '<div class="top-actions"><button class="btn btn-red" data-action="add">' + ICON.plus + 'Add a find</button></div>' +
      '</header>';
  }

  function seal() {
    return '<svg class="seal" width="104" height="104" viewBox="0 0 120 120" role="img" aria-label="Want List stamp">' +
      '<defs><path id="rim" d="M60 60m-44 0a44 44 0 1 1 88 0a44 44 0 1 1-88 0"/></defs>' +
      '<circle cx="60" cy="60" r="56" fill="none" stroke="#2A211D" stroke-width="1.5"/><circle cx="60" cy="60" r="32" fill="none" stroke="#2A211D" stroke-width="1.5"/>' +
      '<text font-family="DM Mono, monospace" font-size="10.5" letter-spacing="2.4" fill="#2A211D"><textPath href="#rim">WANT LIST \u00B7 SAVE \u00B7 WAIT \u00B7 TREAT \u00B7</textPath></text>' +
      '<path d="M60 74s-12-7.4-14.6-14.3C43.6 54.8 47 50 52 50c3.3 0 5.6 1.8 8 4.6 2.4-2.8 4.7-4.6 8-4.6 5 0 8.4 4.8 6.6 9.7C72 66.6 60 74 60 74Z" fill="#B0372B"/></svg>';
  }

  function stampCard(withButton) {
    const j = jar();
    let slots = '';
    for (let i = 0; i < 10; i++) slots += '<div class="stamp' + (i < j.onCard ? ' on' : '') + '">' + (i < j.onCard ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.3C.9 8.3 3.2 4.5 6.9 4.5c2.1 0 3.6 1.1 5.1 3 1.5-1.9 3-3 5.1-3 3.7 0 6 3.8 4.5 7.2C19.5 16.4 12 21 12 21Z"/></svg>' : '') + '</div>';
    const cardsNote = j.cards > 0 && j.onCard < 10 ? ' You\u2019ve filled ' + j.cards + (j.cards === 1 ? ' card' : ' cards') + ' already.' : '';
    return '<section class="panel panel-butter" aria-label="Stamp card">' +
      '<div class="jar-head"><div>' +
      '<p class="eyebrow" style="color:#7A5A12">Your stamp card ' + ICON.spark('#B8892B', 12) + '</p>' +
      '<p class="big-money">' + money(j.saved) + (j.goal ? ' <small>saved of ' + money(j.goal) + '</small>' : ' <small>saved so far</small>') + '</p>' +
      '</div>' + (withButton ? '<button class="btn btn-line" data-action="money">+ Add money</button>' : '') + '</div>' +
      '<div class="stampbox"><div class="stamps" role="img" aria-label="' + j.onCard + ' of 10 stamps">' + slots + '</div>' +
      '<p>One stamp for every ' + money(j.v) + ' you set aside. <b>' + j.onCard + ' of 10</b> so far, and the next one is ' + money(j.next) + ' away.' + cardsNote + '</p></div>' +
      '</section>';
  }

  function card(it) {
    const st = stateOf(it);
    const pr = progress(it, st);
    return '<button class="card s-' + st + '" data-action="open" data-id="' + it.id + '">' +
      '<div class="tile">' + doodle(it.category, 96) +
      '<span class="chip">' + esc(chipText(it, st)) + '</span>' +
      '<span class="heart" title="' + (it.priority === 'must' ? 'Must have' : 'Nice to have') + '">' + (it.priority === 'must' ? ICON.heart : ICON.heartLine) + '</span></div>' +
      '<div class="card-body">' +
      '<span class="card-title"><span class="name">' + esc(it.name) + '</span><span class="price">' + money(it.price) + '</span></span>' +
      '<span class="meta">' + esc(it.store || CATEGORIES[it.category] || '') + ' \u00B7 ' + esc(metaText(it)) + '</span>' +
      '<span class="bar"><i style="width:' + pr.p + '%"></i></span>' +
      '<span class="bar-label">' + esc(pr.label) + '</span>' +
      '</div></button>';
  }

  function filteredItems() {
    const q = U.q.trim().toLowerCase();
    return activeItems()
      .filter(it => U.tab === 'all' || tabOf(stateOf(it)) === U.tab)
      .filter(it => !q || (it.name + ' ' + (it.store || '') + ' ' + (CATEGORIES[it.category] || '')).toLowerCase().includes(q))
      .sort((a, b) => {
        const order = { ready: 0, resting: 1, wait: 2, save: 3 };
        const d = order[stateOf(a)] - order[stateOf(b)];
        if (d) return d;
        if ((a.priority === 'must') !== (b.priority === 'must')) return a.priority === 'must' ? -1 : 1;
        return b.addedAt.localeCompare(a.addedAt);
      });
  }

  function gridHtml() {
    if (!S.items.length) {
      return '<div class="empty">' + ICON.spark('#B0372B', 28) +
        '<h3>Your wishlist is empty</h3><p>Add the next thing you fall for: a dress, a pair of earrings, anything. Set the price you\u2019d happily pay, and Want List keeps an eye on it with you.</p>' +
        '<div class="row"><button class="btn btn-red btn-lg" data-action="add">' + ICON.plus + 'Add your first find</button><button class="btn btn-soft btn-lg" data-action="sample">Try with sample finds</button></div></div>';
    }
    const list = filteredItems();
    if (!list.length) {
      const msg = U.q ? 'Nothing matches \u201C' + esc(U.q) + '\u201D.' : { wait: 'Nothing is waiting for a sale.', save: 'You aren\u2019t saving up for anything right now.', ready: 'Nothing has hit your price yet. Patience pays!', all: 'Everything is bought or let go. Time for a new find?' }[U.tab];
      return '<div class="empty"><h3>All quiet here</h3><p>' + msg + '</p></div>';
    }
    return '<div class="grid">' + list.map(card).join('') + '</div>';
  }

  function viewFinds() {
    const c = counts();
    const ready = c.ready;
    const readyNow = activeItems().filter(i => stateOf(i) === 'ready').length;
    const note = readyNow ? readyNow + (readyNow === 1 ? ' find hit your price!' : ' finds hit your price!') : (ready ? 'almost there, resting a few days' : 'patience pays \u2661');
    const d = new Date();
    const dateStr = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getDay()] + ' \u00B7 ' + d.getDate() + ' ' + MONTHS[d.getMonth()];
    const tabs = [['all', 'Everything'], ['wait', 'Waiting for sale'], ['save', 'Saving up'], ['ready', 'Ready to buy']];

    const drop = biggestDrop();
    const sales = upcomingSales().slice(0, 3);

    return '<div class="hero-row">' +
      '<section class="panel panel-blush hero">' + ICON.spark('#B0372B', 26).replace('<svg', '<svg class="spark"') + seal() +
      '<div><p class="eyebrow">' + esc(dateStr) + '</p><h1>Treat yourself, <i>the smart way.</i></h1></div>' +
      '<div class="hero-foot">' + (ready ? '<button class="btn btn-red btn-lg" data-action="tab" data-tab="ready">See what\u2019s ready \u2192</button>' : '<button class="btn btn-red btn-lg" data-action="add">' + ICON.plus + 'Add a find</button>') +
      '<p class="hand">' + esc(note) + '</p></div></section>' +
      stampCard(true) + '</div>' +

      '<div class="main-row"><section class="finds" aria-label="Your finds">' +
      '<div class="tabbar"><div class="tabs" role="tablist">' + tabs.map(([id, l]) => '<button class="tab" role="tab" data-action="tab" data-tab="' + id + '" aria-selected="' + (U.tab === id) + '">' + l + '<span class="n">' + c[id] + '</span></button>').join('') + '</div>' +
      '<label class="search">' + ICON.search + '<span class="sr-only">Search your finds</span><input id="q" type="search" placeholder="Search finds or stores" value="' + esc(U.q) + '"></label></div>' +
      '<div class="sheet" id="grid">' + gridHtml() + '</div></section>' +

      '<aside class="side">' +
      (drop ? '<div class="panel panel-white drop"><div class="drop-ico">' + ICON.drop + '</div><div><p class="eyebrow" style="color:#3F6B4A">Price drop</p><p><b>' + esc(drop.it.name) + '</b> fell ' + money(drop.diff) + ' since you added it. Time to treat yourself?</p></div></div>' : '') +
      '<div class="panel panel-sky stack"><div style="display:flex;justify-content:space-between;align-items:center"><h2>Sales ahead</h2>' + ICON.spark('#2A211D', 20) + '</div>' +
      (sales.length ? sales.map(ticket).join('') : '<p class="meta">No sales on the calendar. Add one in Sale calendar.</p>') +
      '<button class="btn btn-ghost" data-action="view" data-view="sales" style="align-self:flex-start;padding:0">See the full calendar \u2192</button></div>' +
      (S.settings.coolOff ? '<div class="panel panel-white"><p class="eyebrow">Sleep on it</p><p class="serif-note">New finds rest for ' + S.settings.coolDays + ' days before you can buy them.</p><p class="hand" style="font-size:22px;color:#B0372B;transform:none;margin-top:8px">still love it? go for it \u2661</p></div>' : '') +
      '</aside></div>';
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
        (items.length ? '<p class="s" style="color:#2A211D;margin-top:6px">Watching: ' + items.map(i => esc(i.name)).join(', ') + '</p>' : '') + '</div>' +
        pill + '<button class="btn btn-soft" data-action="edit-sale" data-id="' + s.id + '">Edit</button></div>';
    };
    return '<div class="page-head"><div><p class="eyebrow">Plan your buys</p><h1>Sale <i>calendar</i></h1>' +
      '<p class="sub">Link a find to a sale and it\u2019ll remind you when it\u2019s close. The dates here are estimates of the usual sale seasons, so edit them once the real dates are announced.</p></div>' +
      '<button class="btn btn-red" data-action="add-sale">' + ICON.plus + 'Add a sale</button></div>' +
      '<div class="list">' + (up.length ? up.map(row).join('') : '<div class="panel panel-white"><p class="meta">No upcoming sales. Add one!</p></div>') + '</div>' +
      (past.length ? '<h2 class="section-title" style="margin-top:12px">Already over</h2><div class="list">' + past.map(row).join('') + '</div>' : '');
  }

  function viewJar() {
    const savers = activeItems().filter(i => i.mode === 'save' || (i.saved || 0) > 0);
    const st = S.settings;
    return '<div class="page-head"><div><p class="eyebrow">Saving up</p><h1>Stamp <i>card</i></h1><p class="sub">Put money aside for the things you want. Every ' + money(st.stampValue) + ' earns a stamp.</p></div>' +
      '<button class="btn btn-red" data-action="money">+ Add money</button></div>' +
      '<div class="two-col"><div style="display:flex;flex-direction:column;gap:20px">' + stampCard(false) +
      '<section><h2 class="section-title">What you\u2019re saving for</h2><div class="list">' +
      (savers.length ? savers.map(it => {
        const p = it.price ? Math.min(100, Math.round((it.saved || 0) / it.price * 100)) : 0;
        return '<div class="row-card s-' + stateOf(it) + '"><div class="mini-tile">' + doodle(it.category, 44) + '</div><div class="grow"><p class="t">' + esc(it.name) + '</p><p class="s">' + money(it.saved || 0) + ' of ' + money(it.price) + ' \u00B7 ' + p + '%</p><div class="bar" style="margin-top:8px"><i style="width:' + p + '%"></i></div></div>' +
          '<button class="btn btn-soft" data-action="money" data-id="' + it.id + '">+ Add</button></div>';
      }).join('') : '<div class="panel panel-white"><p class="meta" style="margin:0">Nothing to save for yet. When you add a find, choose \u201CSave up for it\u201D.</p></div>') +
      '</div></section></div>' +
      '<div style="display:flex;flex-direction:column;gap:20px"><section class="panel panel-white"><h2 class="section-title">Settings</h2>' +
      '<div class="setting"><div><p><b>Sleep on it</b></p><p class="s">New finds wait before they can be ready to buy.</p></div><input type="checkbox" id="set-cool" ' + (st.coolOff ? 'checked' : '') + ' style="width:22px;height:22px;accent-color:#B0372B"></div>' +
      '<div class="setting"><div><p><b>Days to wait</b></p><p class="s">How long new finds rest.</p></div><div class="field"><input type="number" id="set-days" min="1" max="60" value="' + st.coolDays + '" aria-label="Days to wait"></div></div>' +
      '<div class="setting"><div><p><b>One stamp is worth</b></p><p class="s">In rupees.</p></div><div class="field"><input type="number" id="set-stamp" min="100" step="100" value="' + st.stampValue + '" aria-label="Rupees per stamp"></div></div>' +
      '</section><section class="panel panel-white"><h2 class="section-title">Backup</h2><p class="meta" style="margin:0 0 14px">Your list lives in this browser only. Download a backup now and then, and load it on another device to move your list.</p>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn btn-soft" data-action="export">Download backup</button><label class="btn btn-soft" style="cursor:pointer">Load a backup<input type="file" id="import" accept="application/json,.json" class="sr-only"></label>' +
      '<button class="btn btn-danger" data-action="reset">Clear everything</button></div></section></div></div>';
  }

  function viewBought() {
    const bought = S.items.filter(i => i.status === 'bought').sort((a, b) => (b.boughtAt || '').localeCompare(a.boughtAt || ''));
    const dropped = S.items.filter(i => i.status === 'dropped');
    const spent = bought.reduce((a, i) => a + (i.paid || i.price), 0);
    const saved = bought.reduce((a, i) => { const first = i.history && i.history.length ? i.history[0].price : i.price; return a + Math.max(0, first - (i.paid || i.price)); }, 0);
    const row = it => {
      const st = stateOf(it);
      const first = it.history && it.history.length ? it.history[0].price : it.price;
      const off = Math.max(0, first - (it.paid || it.price));
      return '<div class="row-card s-' + st + '"><div class="mini-tile">' + doodle(it.category, 44) + '</div><div class="grow"><p class="t">' + esc(it.name) + '</p><p class="s">' +
        (st === 'bought' ? 'Bought ' + (it.boughtAt ? fmtDate(it.boughtAt) : '') + ' for ' + money(it.paid || it.price) + (off ? ' \u00B7 ' + money(off) + ' less than when you found it' : '') : 'Let go \u00B7 ' + money(it.price)) + '</p></div>' +
        '<button class="btn btn-soft" data-action="restore" data-id="' + it.id + '">Back to list</button><button class="btn btn-danger" data-action="delete" data-id="' + it.id + '">Delete</button></div>';
    };
    return '<div class="page-head"><div><p class="eyebrow">Treated yourself</p><h1>Bought <i>&amp; loved</i></h1><p class="sub">Everything you finally got, and the things you decided you didn\u2019t need after all.</p></div></div>' +
      '<div class="stats"><div class="stat"><p>Things bought</p><b>' + bought.length + '</b></div><div class="stat"><p>Spent</p><b>' + money(spent) + '</b></div><div class="stat"><p>Saved by waiting</p><b style="color:#3F6B4A">' + money(saved) + '</b></div><div class="stat"><p>Let go</p><b>' + dropped.length + '</b></div></div>' +
      '<div class="list">' + (bought.length ? bought.map(row).join('') : '<div class="panel panel-white"><p class="meta" style="margin:0">Nothing bought yet. When a find is ready, open it and press \u201CI bought it\u201D.</p></div>') + '</div>' +
      (dropped.length ? '<h2 class="section-title" style="margin-top:12px">Let go</h2><div class="list">' + dropped.map(row).join('') + '</div>' : '');
  }

  function render() {
    const body = { finds: viewFinds, sales: viewSales, jar: viewJar, bought: viewBought }[U.view]();
    app.innerHTML = '<div class="wrap">' + header() + body + '</div>';
  }

  // ---------- Modals ----------
  const modal = document.getElementById('modal');
  function openModal(title, html) {
    modal.innerHTML = '<div class="m-head"><h2 id="modal-title">' + title + '</h2><button class="icon-btn" data-action="close" aria-label="Close">' + ICON.x + '</button></div><div class="m-body">' + html + '</div>';
    if (!modal.open) modal.showModal();
    const first = modal.querySelector('input:not([type=hidden]):not([type=radio]), select, textarea');
    if (first) first.focus();
  }
  const closeModal = () => { if (modal.open) modal.close(); };
  modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });

  function saleOptions(selected) {
    return '<option value="">No particular sale</option>' + upcomingSales().map(s => '<option value="' + s.id + '"' + (s.id === selected ? ' selected' : '') + '>' + esc(s.name) + ' (' + fmtDate(s.start) + ')</option>').join('');
  }

  function itemForm(it) {
    const e = it || { mode: 'sale', priority: 'nice', category: 'clothes' };
    openModal(it ? 'Edit find' : 'Add a find',
      '<form data-form="item" data-id="' + (it ? it.id : '') + '" style="display:flex;flex-direction:column;gap:14px">' +
      '<div class="field"><label for="f-name">What is it?</label><input id="f-name" name="name" required maxlength="80" placeholder="e.g. Emerald jhumka earrings" value="' + esc(e.name) + '"></div>' +
      '<div class="fields-2"><div class="field"><label for="f-store">Store</label><input id="f-store" name="store" maxlength="40" placeholder="Myntra, Tanishq\u2026" value="' + esc(e.store) + '"></div>' +
      '<div class="field"><label for="f-cat">Category</label><select id="f-cat" name="category">' + Object.keys(CATEGORIES).map(k => '<option value="' + k + '"' + (e.category === k ? ' selected' : '') + '>' + CATEGORIES[k] + '</option>').join('') + '</select></div></div>' +
      '<div class="field"><label for="f-url">Product link <span class="hint">(optional)</span></label><input id="f-url" name="url" inputmode="url" placeholder="Paste the link from the store" value="' + esc(e.url) + '"></div>' +
      '<div class="field"><span class="lbl">What\u2019s the plan?</span><div class="choice">' +
      '<label><input type="radio" name="mode" value="sale"' + (e.mode !== 'save' ? ' checked' : '') + '><span><b>Wait for a sale</b><span>Ready when the price drops to your price.</span></span></label>' +
      '<label><input type="radio" name="mode" value="save"' + (e.mode === 'save' ? ' checked' : '') + '><span><b>Save up for it</b><span>Ready when you\u2019ve saved enough.</span></span></label></div></div>' +
      '<div class="fields-2"><div class="field"><label for="f-price">Price now (\u20B9)</label><input id="f-price" name="price" type="number" min="1" required inputmode="numeric" value="' + (e.price || '') + '"></div>' +
      '<div class="field"><label for="f-target">Your price (\u20B9) <span class="hint">for sales</span></label><input id="f-target" name="target" type="number" min="0" inputmode="numeric" value="' + (e.target || '') + '"></div></div>' +
      '<div class="fields-2"><div class="field"><label for="f-saved">Saved so far (\u20B9)</label><input id="f-saved" name="saved" type="number" min="0" inputmode="numeric" value="' + (e.saved || '') + '"></div>' +
      '<div class="field"><label for="f-pri">How much do you want it?</label><select id="f-pri" name="priority"><option value="must"' + (e.priority === 'must' ? ' selected' : '') + '>Must have</option><option value="nice"' + (e.priority === 'nice' ? ' selected' : '') + '>Nice to have</option><option value="someday"' + (e.priority === 'someday' ? ' selected' : '') + '>Someday</option></select></div></div>' +
      '<div class="field"><label for="f-sale">Watch during a sale</label><select id="f-sale" name="saleId">' + saleOptions(e.saleId) + '</select></div>' +
      '<div class="field"><label for="f-notes">Notes <span class="hint">(size, colour, why you love it)</span></label><textarea id="f-notes" name="notes" maxlength="400">' + esc(e.notes) + '</textarea></div>' +
      '<div class="m-actions"><button type="button" class="btn btn-ghost" data-action="close">Cancel</button><button class="btn btn-red btn-lg" type="submit">' + (it ? 'Save changes' : 'Add to my list') + '</button></div></form>');
  }

  function detail(it) {
    const st = stateOf(it);
    const pr = progress(it, st);
    const url = safeUrl(it.url);
    const sale = saleById(it.saleId);
    const hist = (it.history || []).slice().reverse().slice(0, 5);
    const act = st !== 'bought' && st !== 'dropped';
    openModal(esc(it.name),
      '<div class="s-' + st + '" style="display:flex;gap:14px;align-items:center"><div class="mini-tile">' + doodle(it.category, 44) + '</div><div>' +
      '<p class="meta" style="margin:0">' + esc(it.store || '') + (it.store ? ' \u00B7 ' : '') + esc(CATEGORIES[it.category] || '') + ' \u00B7 ' + { must: 'Must have', nice: 'Nice to have', someday: 'Someday' }[it.priority || 'nice'] + '</p>' +
      '<p style="margin:2px 0 0;font-family:var(--mono);font-size:12px;color:var(--chip);text-transform:uppercase;letter-spacing:.06em">' + esc(chipText(it, st)) + '</p></div></div>' +
      '<div class="detail-stats"><div><p>Price now</p><b>' + money(it.price) + '</b></div><div><p>' + (it.mode === 'save' ? 'Goal' : 'Your price') + '</p><b>' + (it.mode === 'save' ? money(it.price) : (it.target ? money(it.target) : '\u2014')) + '</b></div><div><p>Saved</p><b>' + money(it.saved || 0) + '</b></div></div>' +
      '<div class="s-' + st + '"><div class="bar" style="margin:0"><i style="width:' + pr.p + '%"></i></div><p class="bar-label">' + esc(pr.label) + '</p></div>' +
      (st === 'resting' ? '<p class="resting-note">It\u2019s ready, but it\u2019s still resting. Give it ' + restDaysLeft(it) + ' more ' + (restDaysLeft(it) === 1 ? 'day' : 'days') + ' and see if you still love it.</p>' : '') +
      (sale ? '<p class="meta" style="margin:0">Watching during <b style="color:var(--ink)">' + esc(sale.name) + '</b> (' + fmtDate(sale.start) + ')</p>' : '') +
      (it.notes ? '<p class="notes">' + esc(it.notes) + '</p>' : '') +
      (hist.length > 1 ? '<div><p class="eyebrow" style="margin-bottom:6px">Price history</p><ul class="history">' + hist.map(h => '<li><span>' + fmtDate(h.date) + '</span><span>' + money(h.price) + '</span></li>').join('') + '</ul></div>' : '') +
      (url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer" style="font-weight:600">Open in store \u2197</a>' : '') +
      '<div class="m-actions">' +
      (act ? '<button class="btn btn-ghost left" data-action="edit" data-id="' + it.id + '">Edit</button>' +
        '<button class="btn btn-soft" data-action="price" data-id="' + it.id + '">Update price</button>' +
        '<button class="btn btn-soft" data-action="money" data-id="' + it.id + '">+ Add money</button>' +
        '<button class="btn btn-red" data-action="buy" data-id="' + it.id + '">I bought it</button>' : '<button class="btn btn-soft" data-action="restore" data-id="' + it.id + '">Back to list</button>') +
      '</div>' +
      (act ? '<div class="m-actions" style="margin-top:0"><button class="btn btn-ghost" data-action="letgo" data-id="' + it.id + '">I don\u2019t want it anymore</button><button class="btn btn-danger" data-action="delete" data-id="' + it.id + '">Delete</button></div>' : ''));
  }

  function priceForm(it) {
    openModal('Update price',
      '<form data-form="price" data-id="' + it.id + '" style="display:flex;flex-direction:column;gap:14px"><p class="meta" style="margin:0">Checked the store? Enter what <b style="color:var(--ink)">' + esc(it.name) + '</b> costs today. It was ' + money(it.price) + '.</p>' +
      '<div class="field"><label for="p-new">New price (\u20B9)</label><input id="p-new" name="price" type="number" min="1" required inputmode="numeric" value="' + it.price + '"></div>' +
      '<div class="m-actions"><button type="button" class="btn btn-ghost" data-action="close">Cancel</button><button class="btn btn-red btn-lg" type="submit">Save price</button></div></form>');
  }

  function moneyForm(it) {
    const opts = activeItems();
    if (!opts.length) { toast('Add a find first, then save up for it.'); return; }
    const sel = it ? it.id : (opts.find(i => i.mode === 'save') || opts[0]).id;
    openModal('Add money',
      '<form data-form="money" style="display:flex;flex-direction:column;gap:14px">' +
      '<div class="field"><label for="m-item">Saving for</label><select id="m-item" name="id">' + opts.map(i => '<option value="' + i.id + '"' + (i.id === sel ? ' selected' : '') + '>' + esc(i.name) + ' (' + money(i.saved || 0) + ' of ' + money(i.price) + ')</option>').join('') + '</select></div>' +
      '<div class="field"><label for="m-amt">Amount (\u20B9)</label><input id="m-amt" name="amount" type="number" min="1" required inputmode="numeric" placeholder="500"></div>' +
      '<div class="m-actions"><button type="button" class="btn btn-ghost" data-action="close">Cancel</button><button class="btn btn-red btn-lg" type="submit">Add to my savings</button></div></form>');
  }

  function buyForm(it) {
    openModal('You bought it!',
      '<form data-form="buy" data-id="' + it.id + '" style="display:flex;flex-direction:column;gap:14px"><p class="meta" style="margin:0">Enjoy your <b style="color:var(--ink)">' + esc(it.name) + '</b>. How much did you pay?</p>' +
      '<div class="field"><label for="b-paid">Price paid (\u20B9)</label><input id="b-paid" name="paid" type="number" min="0" required inputmode="numeric" value="' + it.price + '"></div>' +
      '<div class="m-actions"><button type="button" class="btn btn-ghost" data-action="close">Cancel</button><button class="btn btn-red btn-lg" type="submit">Mark as bought</button></div></form>');
  }

  function saleForm(s) {
    const e = s || { start: todayStr(), end: todayStr() };
    openModal(s ? 'Edit sale' : 'Add a sale',
      '<form data-form="sale" data-id="' + (s ? s.id : '') + '" style="display:flex;flex-direction:column;gap:14px">' +
      '<div class="field"><label for="s-name">Sale name</label><input id="s-name" name="name" required maxlength="60" placeholder="e.g. Nykaa Pink Friday" value="' + esc(e.name) + '"></div>' +
      '<div class="fields-2"><div class="field"><label for="s-start">Starts</label><input id="s-start" name="start" type="date" required value="' + esc(e.start) + '"></div>' +
      '<div class="field"><label for="s-end">Ends</label><input id="s-end" name="end" type="date" required value="' + esc(e.end) + '"></div></div>' +
      '<div class="field"><label for="s-stores">Stores <span class="hint">(optional)</span></label><input id="s-stores" name="stores" maxlength="60" value="' + esc(e.stores) + '"></div>' +
      '<div class="m-actions">' + (s ? '<button type="button" class="btn btn-danger left" data-action="delete-sale" data-id="' + s.id + '">Delete sale</button>' : '') +
      '<button type="button" class="btn btn-ghost" data-action="close">Cancel</button><button class="btn btn-red btn-lg" type="submit">' + (s ? 'Save' : 'Add sale') + '</button></div></form>');
  }

  // ---------- Sample data ----------
  function loadSample() {
    const t = todayStr();
    const ago = n => { const d = toDate(t); d.setDate(d.getDate() - n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    const up = upcomingSales();
    const s0 = up[0] ? up[0].id : '', s1 = up[1] ? up[1].id : s0;
    const mk = (o, age, hist) => ({ id: uid(), status: 'active', addedAt: ago(age), history: (hist || [o.price]).map((p, i, a) => ({ date: ago(age - Math.round(i * age / Math.max(1, a.length - 1))), price: p })), saved: 0, notes: '', url: '', ...o });
    S.items = S.items.concat([
      mk({ name: 'Emerald jhumkas', store: 'Tanishq', category: 'jewellery', price: 18500, target: 15000, mode: 'sale', priority: 'must', saved: 2000, saleId: s1, notes: 'The ones with tiny pearls at the bottom.' }, 40),
      mk({ name: 'White sneakers', store: 'Ajio', category: 'shoes', price: 3599, target: 3800, mode: 'sale', priority: 'nice' }, 21, [4499, 3599]),
      mk({ name: 'Kanjivaram saree', store: 'Nalli', category: 'ethnic', price: 12000, target: 10500, mode: 'save', priority: 'must', saved: 7200, notes: 'For Meera\u2019s wedding in March.' }, 46),
      mk({ name: 'Linen co-ord', store: 'Myntra', category: 'clothes', price: 3299, target: 2400, mode: 'sale', priority: 'nice', saleId: s0 }, 12),
      mk({ name: 'Gold-plated cuff', store: 'Amrapali', category: 'jewellery', price: 5600, target: 0, mode: 'save', priority: 'someday', saved: 1960 }, 30),
      mk({ name: 'Block-print kurta', store: 'Fabindia', category: 'ethnic', price: 1490, target: 1600, mode: 'sale', priority: 'nice' }, 3, [2190, 1490])
    ]);
    save(); render(); toast('Sample finds added. Delete them any time.');
  }

  // ---------- Events ----------
  const find = id => S.items.find(i => i.id === id);

  document.addEventListener('click', e => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const a = el.dataset.action, id = el.dataset.id;
    const it = id ? find(id) : null;
    switch (a) {
      case 'view': U.view = el.dataset.view; if (U.view === 'finds') U.tab = U.tab || 'all'; closeModal(); render(); window.scrollTo(0, 0); break;
      case 'tab': U.tab = el.dataset.tab; U.view = 'finds'; render(); break;
      case 'add': itemForm(null); break;
      case 'sample': loadSample(); break;
      case 'open': if (it) detail(it); break;
      case 'edit': if (it) itemForm(it); break;
      case 'price': if (it) priceForm(it); break;
      case 'money': moneyForm(it); break;
      case 'buy': if (it) buyForm(it); break;
      case 'letgo': if (it) { it.status = 'dropped'; save(); closeModal(); render(); toast('Let go. It\u2019s in Bought if you change your mind.'); } break;
      case 'restore': if (it) { it.status = 'active'; delete it.paid; delete it.boughtAt; save(); closeModal(); render(); toast('Back on your list.'); } break;
      case 'delete': if (it && confirm('Delete \u201C' + it.name + '\u201D for good?')) { S.items = S.items.filter(i => i.id !== id); save(); closeModal(); render(); toast('Deleted.'); } break;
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
      case 'reset': if (confirm('Clear your whole list, savings and sales? Download a backup first if you might want it.')) { S = freshState(); save(); render(); toast('Cleared. Fresh start!'); } break;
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
      if (!d.name.trim() || price <= 0) { toast('Add a name and a price.'); return; }
      const data = { name: d.name.trim(), store: d.store.trim(), category: d.category, url: d.url.trim(), mode: d.mode === 'save' ? 'save' : 'sale', price, target: num(d.target), saved: num(d.saved), priority: d.priority, saleId: d.saleId, notes: d.notes.trim() };
      if (data.mode === 'sale' && !data.target) { toast('Set the price you\u2019d happily pay.'); return; }
      if (id) {
        const it = find(id);
        if (it.price !== price) it.history = (it.history || []).concat({ date: t, price });
        Object.assign(it, data);
        toast('Saved.');
      } else {
        S.items.push({ id: uid(), status: 'active', addedAt: t, history: [{ date: t, price }], ...data });
        U.tab = 'all';
        toast(S.settings.coolOff ? 'Added! It rests for ' + S.settings.coolDays + ' days first.' : 'Added to your list!');
      }
    } else if (kind === 'price') {
      const it = find(id), price = num(d.price);
      if (price <= 0) return;
      const before = stateOf(it);
      if (price !== it.price) { it.history = (it.history || []).concat({ date: t, price }); it.price = price; }
      const after = stateOf(it);
      toast(after === 'ready' && before !== 'ready' ? 'It hit your price! Treat yourself?' : after === 'resting' && before !== 'resting' ? 'It hit your price! Resting a few more days.' : 'Price updated.');
    } else if (kind === 'money') {
      const it = find(d.id), amt = num(d.amount);
      if (!it || amt <= 0) return;
      const before = jar().stamps;
      it.saved = (it.saved || 0) + amt;
      const after = jar().stamps;
      toast(after > before ? 'You earned a stamp! \u2661' : money(amt) + ' added for ' + it.name + '.');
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
    save(); closeModal(); render();
  });

  document.addEventListener('input', e => {
    if (e.target.id === 'q') { U.q = e.target.value; const g = document.getElementById('grid'); if (g) g.innerHTML = gridHtml(); }
  });

  document.addEventListener('change', e => {
    const id = e.target.id;
    if (id === 'set-cool') { S.settings.coolOff = e.target.checked; save(); }
    if (id === 'set-days') { S.settings.coolDays = Math.min(60, Math.max(1, num(e.target.value) || 7)); save(); }
    if (id === 'set-stamp') { S.settings.stampValue = Math.max(100, num(e.target.value) || 5000); save(); render(); }
    if (id === 'import' && e.target.files[0]) {
      const r = new FileReader();
      r.onload = () => {
        try {
          const d = JSON.parse(r.result);
          if (!Array.isArray(d.items)) throw new Error('bad');
          if (!confirm('Replace your current list with this backup?')) return;
          S = { items: d.items, sales: Array.isArray(d.sales) ? d.sales : freshState().sales, settings: { ...freshState().settings, ...(d.settings || {}) } };
          save(); render(); toast('Backup loaded.');
        } catch (err) { toast('That file doesn\u2019t look like a Want List backup.'); }
      };
      r.readAsText(e.target.files[0]);
    }
  });

  render();
})();
