/* Wish List — Google sign-in and saving your list to your account (Firebase).
   Each person's list lives under users/{their id} and only they can read it
   (see the Firestore rules). The app itself is in app.js; this file only
   signs people in and keeps their list in sync between devices. */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.12.0/firebase-app.js';
import {
  getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signInWithRedirect,
  getRedirectResult, signOut, deleteUser, reauthenticateWithPopup
} from 'https://www.gstatic.com/firebasejs/12.12.0/firebase-auth.js';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, doc, collection,
  getDoc, getDocs, writeBatch, onSnapshot
} from 'https://www.gstatic.com/firebasejs/12.12.0/firebase-firestore.js';

// Wish List's own web addresses. Sign-in runs through these directly; add a new one here if the address changes.
const OWN_SITES = ['thewishlistapp.vercel.app', 'mywantlist.vercel.app'];

const firebaseConfig = {
  apiKey: 'AIzaSyAQKfKlZRyA4Rn0aQV4HBQW5jEw9gP-Qjk',
  // Sign-in runs through this site's own address (see the /__/auth rewrite in vercel.json).
  // Phones block the sign-in result when it comes back from a different address, which sent people back to the sign-in page.
  authDomain: OWN_SITES.includes(location.hostname) ? location.host : 'want-list-8758f.firebaseapp.com',
  projectId: 'want-list-8758f',
  storageBucket: 'want-list-8758f.firebasestorage.app',
  messagingSenderId: '97330192552',
  appId: '1:97330192552:web:06a13d9f964d954684a29d'
};

const App = window.WantListApp;
const fbApp = initializeApp(firebaseConfig);
const auth = getAuth(fbApp);
let db;
try {
  // Keeps a copy on the device, so the list opens instantly and works offline.
  db = initializeFirestore(fbApp, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
} catch (e) {
  db = initializeFirestore(fbApp, {});
}
const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: 'select_account' });

// ---------- Photos you upload are kept as their own small documents ----------
const PHOTO_REF = 'wlphoto:';
const photoCache = new Map(); // id -> data URL
function hashStr(s) {
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619);
    h2 = Math.imul(h2 + c, 2246822519);
  }
  return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36) + s.length.toString(36);
}
// Same text for the same data, whatever order its fields come back in.
function stable(v) {
  if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}';
  return JSON.stringify(v === undefined ? null : v);
}
const isData = u => typeof u === 'string' && u.startsWith('data:image/');
const isRef = u => typeof u === 'string' && u.startsWith(PHOTO_REF);

// Item as stored in the cloud: uploaded photos swapped for short references.
function toCloud(item, photosOut) {
  const it = JSON.parse(JSON.stringify(item));
  const swap = u => {
    if (!isData(u)) return u;
    const id = 'p' + hashStr(u);
    photoCache.set(id, u);
    photosOut.set(id, u);
    return PHOTO_REF + id;
  };
  if (it.image) it.image = swap(it.image);
  if (Array.isArray(it.images)) it.images = it.images.map(swap);
  return it;
}
function fromCloud(item) {
  const back = u => (isRef(u) ? photoCache.get(u.slice(PHOTO_REF.length)) || '' : u);
  if (item.image) item.image = back(item.image);
  if (Array.isArray(item.images)) item.images = item.images.map(back).filter(Boolean);
  return item;
}
async function loadPhotos(uid, items) {
  const need = new Set();
  items.forEach(it => [it.image].concat(it.images || []).forEach(u => { if (isRef(u) && !photoCache.has(u.slice(PHOTO_REF.length))) need.add(u.slice(PHOTO_REF.length)); }));
  await Promise.all([...need].map(async id => {
    try {
      const s = await getDoc(doc(db, 'users', uid, 'photos', id));
      if (s.exists()) photoCache.set(id, s.data().d);
    } catch (e) { /* offline: shows the doodle until it loads */ }
  }));
}

// ---------- Sync engine ----------
let user = null;
let synced = new Map(); // item id -> JSON as last saved
let syncedMeta = '';
let knownPhotos = new Set();
let pending = null, timer = 0, writing = Promise.resolve();
let unsub = [];
let lastLocalWrite = 0;

function metaOf(S) {
  return { sales: S.sales || [], categories: S.categories || [], settings: S.settings || {}, v: 2 };
}

async function pushNow(S) {
  if (!user) return;
  const uid = user.uid;
  const photos = new Map();
  const cloudItems = S.items.map(it => toCloud(it, photos));
  const ops = [];
  const seen = new Set();
  cloudItems.forEach(it => {
    seen.add(it.id);
    const j = stable(it);
    if (synced.get(it.id) !== j) ops.push(['set', doc(db, 'users', uid, 'items', it.id), it, j, it.id]);
  });
  synced.forEach((_, id) => { if (!seen.has(id)) ops.push(['del', doc(db, 'users', uid, 'items', id), null, null, id]); });
  photos.forEach((d, id) => { if (!knownPhotos.has(id)) ops.push(['photo', doc(db, 'users', uid, 'photos', id), { d }, null, id]); });
  const meta = metaOf(S);
  const mj = stable(meta);
  if (mj !== syncedMeta) ops.push(['meta', doc(db, 'users', uid), { ...meta, updatedAt: Date.now(), email: user.email || '' }, mj]);
  if (!ops.length) return;
  lastLocalWrite = Date.now();
  // Note what we're saving first, so our own change echoing back isn't treated as news.
  const before = { synced: new Map(synced), meta: syncedMeta, photos: new Set(knownPhotos) };
  ops.forEach(([kind, , , j, id]) => {
    if (kind === 'set') synced.set(id, j);
    else if (kind === 'del') synced.delete(id);
    else if (kind === 'photo') knownPhotos.add(id);
    else if (kind === 'meta') syncedMeta = j;
  });
  try {
    // Firestore takes up to 500 changes at a time.
    for (let i = 0; i < ops.length; i += 400) {
      const batch = writeBatch(db);
      ops.slice(i, i + 400).forEach(([kind, ref, data]) => (kind === 'del' ? batch.delete(ref) : batch.set(ref, data)));
      await batch.commit();
    }
  } catch (e) {
    synced = before.synced; syncedMeta = before.meta; knownPhotos = before.photos;
    throw e;
  }
}

function schedulePush(S) {
  pending = S;
  App.setSyncState('saving');
  clearTimeout(timer);
  timer = setTimeout(() => {
    const s = pending;
    pending = null;
    writing = writing.then(() => pushNow(s)).then(() => App.setSyncState(navigator.onLine === false ? 'offline' : 'saved'))
      .catch(err => { console.warn('Wish List: could not save', err); App.setSyncState('error'); });
  }, 500);
}

async function loadAll(uid) {
  const [metaSnap, itemsSnap, photosSnap] = await Promise.all([
    getDoc(doc(db, 'users', uid)),
    getDocs(collection(db, 'users', uid, 'items')),
    getDocs(collection(db, 'users', uid, 'photos'))
  ]);
  photosSnap.forEach(p => { photoCache.set(p.id, p.data().d); knownPhotos.add(p.id); });
  const items = [];
  itemsSnap.forEach(d => { const it = d.data(); if (!it.id) it.id = d.id; synced.set(it.id, stable(it)); items.push(it); });
  await loadPhotos(uid, items);
  const meta = metaSnap.exists() ? metaSnap.data() : null;
  if (meta) syncedMeta = stable(metaOf(meta));
  return { exists: !!meta || items.length > 0, meta, items: items.map(fromCloud) };
}

// Changes made on your other devices arrive here.
function listen(uid) {
  unsub.forEach(f => f());
  unsub = [];
  let first = true;
  unsub.push(onSnapshot(collection(db, 'users', uid, 'items'), async snap => {
    if (first) { first = false; return; }
    if (snap.metadata.hasPendingWrites || pending) return;
    let changed = false;
    const items = [];
    snap.forEach(d => items.push(d.data()));
    const next = new Map(items.map(it => [it.id, stable(it)]));
    if (next.size !== synced.size) changed = true;
    else next.forEach((j, id) => { if (synced.get(id) !== j) changed = true; });
    if (!changed) return;
    synced = next;
    await loadPhotos(uid, items);
    App.applyRemote({ items: items.map(it => fromCloud(JSON.parse(JSON.stringify(it)))) });
  }, err => console.warn('Wish List: live updates paused', err)));
  let firstMeta = true;
  unsub.push(onSnapshot(doc(db, 'users', uid), snap => {
    if (firstMeta) { firstMeta = false; return; }
    if (snap.metadata.hasPendingWrites || pending || !snap.exists()) return;
    const m = metaOf(snap.data());
    const j = stable(m);
    if (j === syncedMeta) return;
    syncedMeta = j;
    App.applyRemote({ meta: m });
  }, () => {}));
}

async function deleteEverything() {
  if (!user) return;
  const uid = user.uid;
  const [items, photos] = await Promise.all([getDocs(collection(db, 'users', uid, 'items')), getDocs(collection(db, 'users', uid, 'photos'))]);
  const refs = [];
  items.forEach(d => refs.push(d.ref));
  photos.forEach(d => refs.push(d.ref));
  refs.push(doc(db, 'users', uid));
  for (let i = 0; i < refs.length; i += 400) {
    const b = writeBatch(db);
    refs.slice(i, i + 400).forEach(r => b.delete(r));
    await b.commit();
  }
  try { await deleteUser(user); }
  catch (e) {
    if (e && e.code === 'auth/requires-recent-login') { await reauthenticateWithPopup(user, provider); await deleteUser(auth.currentUser); }
    else throw e;
  }
}

// ---------- What the app can ask of this file ----------
window.WantListCloud = {
  ready: true,
  async signIn() {
    // Added to the home screen: a pop-up can't hand the result back, so go to Google and come back instead.
    const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    if (standalone) return signInWithRedirect(auth, provider);
    try { await signInWithPopup(auth, provider); }
    catch (e) {
      const code = e && e.code;
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') return signInWithRedirect(auth, provider);
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return;
      throw e;
    }
  },
  signOut() { return signOut(auth); },
  save(S) { if (user) schedulePush(S); },
  flush() { if (pending) { clearTimeout(timer); const s = pending; pending = null; return writing.then(() => pushNow(s)); } return writing; },
  deleteAccount: deleteEverything,
  user: () => user
};

getRedirectResult(auth).catch(e => App.signInError(e));

onAuthStateChanged(auth, async u => {
  unsub.forEach(f => f());
  unsub = [];
  synced = new Map(); syncedMeta = ''; knownPhotos = new Set(); pending = null;
  user = u;
  if (!u) { App.signedOut(); return; }
  App.loading(u);
  try {
    const data = await loadAll(u.uid);
    await App.signedIn({ uid: u.uid, name: u.displayName || '', email: u.email || '', photo: u.photoURL || '' }, data);
    listen(u.uid);
  } catch (e) {
    console.warn('Wish List: could not load your list', e);
    App.loadError(e);
  }
});

window.addEventListener('pagehide', () => { if (pending) window.WantListCloud.flush(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && pending) window.WantListCloud.flush(); });
