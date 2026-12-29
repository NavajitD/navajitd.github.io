// Shared by MyExpenses and HealThee: everything both apps need and neither
// should own a private copy of. A plain script, loaded before the app's own,
// so each function below is a global, callable from inline handlers too.
//
// Both pages use these ids: authLoading, loginScreen, toast, deleteModal,
// deleteConfirmInput, deleteConfirmBtn.

/* ── Text, dates, storage ─────────────────────────────────────────────── */

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

// Safe in HTML text and inside quoted attributes.
function esc(value) {
  return value == null ? '' : String(value).replace(/[&<>"']/g, c => HTML_ESCAPES[c]);
}

// Local calendar day as YYYY-MM-DD. Never use toISOString() for this: it is
// UTC, so midnight in India becomes the day before.
function localYmd(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function readStored(key, fallback = null) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}

function writeStored(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full or blocked */ }
}

/* ── Toast, theme ─────────────────────────────────────────────────────── */

let toastTimer = null;
function toast(message, type = '') {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.className = 'toast' + (type ? ' ' + type : '');
  requestAnimationFrame(() => el.classList.add('show'));
  clearTimeout(toastTimer); // or the previous toast's timer hides this one early
  toastTimer = setTimeout(() => el.classList.remove('show'), 2500);
}

// Each theme is stored under `key` as `dark` or `light`; only `dark` is set as
// an attribute. With nothing stored, the system setting decides.
let themeOptions = null;
function useTheme(options) {
  themeOptions = options;
  const saved = localStorage.getItem(options.key);
  const dark = saved ? saved === options.dark : window.matchMedia('(prefers-color-scheme: dark)').matches;
  if (dark) document.body.setAttribute('data-theme', options.dark);
}

function toggleTheme() {
  const { key, dark, light, onChange } = themeOptions;
  const wasDark = document.body.getAttribute('data-theme') === dark;
  if (wasDark) document.body.removeAttribute('data-theme');
  else document.body.setAttribute('data-theme', dark);
  localStorage.setItem(key, wasDark ? light : dark);
  if (onChange) onChange();
}

/* ── Photos ───────────────────────────────────────────────────────────── */

// A photo as a JPEG data URL no larger than maxSide, ready for the AI calls.
function shrinkPhoto(file, maxSide = 1024, quality = 0.8) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('This photo could not be read'));
    };
    img.src = url;
  });
}

/* ── AI calls ─────────────────────────────────────────────────────────── */

const LLM_URL = 'https://us-central1-numo-3984a.cloudfunctions.net/healtheeLLM';
const VISION_MODEL = 'meta-llama/llama-4-scout-17b-16e-instruct';

// One request to the LLM proxy (server/llm), which answers signed-in users only.
// Which model to use and when to try another is each app's own decision: a
// failed call throws an Error with `status` when the proxy answered, and
// `badJson` when the model's reply wasn't JSON.
async function requestLLM({ prompt, system, model, provider = 'groq', isJson = true, image, maxTokens }) {
  const token = await firebase.auth().currentUser?.getIdToken();
  const res = await fetch(LLM_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify({
      prompt, system, provider, model, isJson,
      ...(image && { base64Image: image }),
      ...(maxTokens && { max_tokens: maxTokens }),
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    const message = tryParseJson(text)?.error || text || `HTTP ${res.status}`;
    throw Object.assign(new Error(typeof message === 'string' ? message : JSON.stringify(message)), { status: res.status });
  }
  const { content } = await res.json();
  if (!isJson) return content;
  const parsed = tryParseJson(content);
  if (parsed === undefined) {
    throw Object.assign(new Error('Model did not return valid JSON: ' + String(content).slice(0, 120)), { badJson: true });
  }
  return parsed;
}

// JSON out of a model reply, which may be fenced or have text around it.
function tryParseJson(content) {
  if (content == null) return undefined;
  if (typeof content === 'object') return content;
  try { return JSON.parse(content); } catch { /* look for it inside the text */ }
  const match = content.replace(/```(?:json)?/gi, '').match(/\[[\s\S]*\]|\{[\s\S]*\}/);
  if (!match) return undefined;
  try { return JSON.parse(match[0]); } catch { return undefined; }
}

/* ── Dictation ────────────────────────────────────────────────────────── */

const canDictate = () => !!(window.SpeechRecognition || window.webkitSpeechRecognition);

// Listens until stop(). Browsers, phones above all, end a session on their own
// even with continuous = true, so it starts another and carries the words over.
//   once                 end at the first pause instead
//   onStart()            listening
//   onText(text)         everything heard so far
//   onEnd(text, error)   once, at the end; error is the browser's code, if any
// Returns { stop }, or null if it could not even start.
function startDictation({ lang, once = false, onStart, onText, onEnd }) {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  let session = null, heard = '', earlier = '', stopped = false, ended = false, error = null, giveUpTimer = null;

  function end() {
    if (ended) return;
    ended = true;
    clearTimeout(giveUpTimer);
    onEnd(heard.trim(), error);
  }

  function listen() {
    session = new Recognition();
    session.lang = lang;
    session.interimResults = true;
    session.maxAlternatives = 1;
    session.continuous = !once;
    session.onstart = () => onStart();
    session.onresult = e => {
      const results = Array.from(e.results);
      const words = [...results.filter(r => r.isFinal), ...results.filter(r => !r.isFinal)].map(r => r[0].transcript);
      const all = [earlier, ...words].join(' ').trim();
      if (!all) return;
      heard = all;
      onText(heard);
    };
    session.onerror = e => {
      // These end the session but not the dictation; onend carries on.
      if (['no-speech', 'audio-capture', 'aborted'].includes(e.error)) return;
      stopped = true;
      error = e.error;
    };
    session.onend = () => {
      if (stopped || once) { end(); return; }
      earlier = heard;
      try { listen(); } catch { end(); }
    };
    session.start();
  }

  try { listen(); } catch (err) { error = err.message || String(err); end(); }
  if (ended) return null;

  return {
    // The words can still arrive after stop() (Hindi and Bengali only send them
    // then), so onend finishes. Some iOS versions never fire it: give up at 2.5 s.
    stop() {
      if (stopped) return;
      stopped = true;
      try { session.stop(); } catch { end(); return; }
      giveUpTimer = setTimeout(end, 2500);
    },
  };
}

/* ── Firebase: start, sign-in, accounts ───────────────────────────────── */

function startFirebase(config) {
  firebase.initializeApp(config);
  const db = firebase.firestore();
  // Cached reads, and writes that wait for the network. Must come before any
  // other Firestore call. Fails in a private window or an old browser.
  db.enablePersistence({ synchronizeTabs: true }).catch(err => console.warn('[Offline] No Firestore cache:', err && err.code));
  return { auth: firebase.auth(), db };
}

// Which of the two pre-app screens shows: 'loading', 'login' or neither.
function showGate(which) {
  document.getElementById('authLoading').style.display = which === 'loading' ? 'flex' : 'none';
  document.getElementById('loginScreen').style.display = which === 'login' ? 'flex' : 'none';
}

// Runs `handler(user or null)` on every sign-in and sign-out, with the gate
// already set. getRedirectResult() is deliberately not used: it can block
// onAuthStateChanged for good where cookies are restricted.
function onSignInChange(handler) {
  const fallback = setTimeout(() => {
    console.warn('[Auth] No answer in 5 s, showing the login screen');
    showGate('login');
  }, 5000);
  firebase.auth().onAuthStateChanged(user => {
    clearTimeout(fallback);
    showGate(user ? null : 'login');
    return handler(user);
  });
}

// Popup everywhere a popup can open: browser tabs AND home-screen apps (iOS
// opens it in an in-app browser, Android in a Custom Tab). Redirect only where
// it can't. signInWithRedirect needs storage in a third-party iframe on
// authDomain (firebaseapp.com, not navajitd.github.io), which Safari 16.1+,
// Firefox 109+ and Chrome 115+ block: the user comes back from Google to the
// login screen. Firebase docs: /docs/auth/web/redirect-best-practices
function shouldUseRedirect() {
  return /FBAN|FBAV|Instagram|Line\/|Twitter|MicroMessenger/i.test(navigator.userAgent || '');
}

function signInWithGoogle() {
  const auth = firebase.auth();
  const provider = new firebase.auth.GoogleAuthProvider();
  const button = document.querySelector('.login-btn');
  const setBusy = busy => {
    if (!button) return;
    button.disabled = busy;
    button.style.opacity = busy ? '0.6' : '1';
  };
  const redirect = () => { showGate('loading'); auth.signInWithRedirect(provider); };

  setBusy(true);
  if (shouldUseRedirect()) { redirect(); return; }

  // Opened straight from the tap, or the browser blocks it.
  auth.signInWithPopup(provider).catch(err => {
    const code = err.code || '';
    if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/internal-error'].includes(code)) {
      redirect();
      return;
    }
    setBusy(false);
    if (['auth/popup-closed-by-user', 'auth/popup-closed-by-browser', 'auth/cancelled-popup-request'].includes(code)) return;
    toast(code === 'auth/network-request-failed' ? 'Network error — check your connection' : 'Sign-in failed: ' + err.message, 'error');
  });
}

const userDoc = uid => firebase.firestore().collection('users').doc(uid);
const statsDoc = () => firebase.firestore().collection('metadata').doc('stats');
const countIn = doc => (doc.exists && doc.data().userCount) || 0;

// Is there room for one more account?
async function hasUserSlot(maxUsers) {
  return countIn(await statsDoc().get()) < maxUsers;
}

// Creates users/{uid} and counts it. False when the app is full.
function createUserDoc(uid, data, maxUsers) {
  return firebase.firestore().runTransaction(async tx => {
    const count = countIn(await tx.get(statsDoc()));
    if (count >= maxUsers) return false;
    tx.set(userDoc(uid), data);
    tx.set(statsDoc(), { userCount: count + 1 }, { merge: true });
    return true;
  });
}

// Deletes the user's document and the named sub-collections, and frees the slot.
async function deleteUserData(uid, collections) {
  const db = firebase.firestore();
  const snaps = await Promise.all(collections.map(name => userDoc(uid).collection(name).get()));
  const refs = snaps.flatMap(snap => snap.docs.map(doc => doc.ref));
  for (let i = 0; i < refs.length; i += 500) { // Firestore's limit per batch
    const batch = db.batch();
    refs.slice(i, i + 500).forEach(ref => batch.delete(ref));
    await batch.commit();
  }
  // The user's document goes last: while it exists, a failed attempt can be repeated.
  await db.runTransaction(async tx => {
    const count = countIn(await tx.get(statsDoc()));
    tx.delete(userDoc(uid));
    tx.set(statsDoc(), { userCount: Math.max(0, count - 1) }, { merge: true });
  });
}

/* ── "Type DELETE" dialog ─────────────────────────────────────────────── */

function openDeleteModal() {
  const input = document.getElementById('deleteConfirmInput');
  const button = document.getElementById('deleteConfirmBtn');
  input.value = '';
  button.disabled = true;
  input.oninput = () => { button.disabled = input.value.trim() !== 'DELETE'; };
  document.getElementById('deleteModal').classList.add('show');
}

function closeDeleteModal() {
  document.getElementById('deleteModal').classList.remove('show');
}

// Runs `erase` once DELETE is typed, then signs out.
async function confirmDeletion(erase) {
  const button = document.getElementById('deleteConfirmBtn');
  if (document.getElementById('deleteConfirmInput').value.trim() !== 'DELETE') return;
  const label = button.textContent;
  button.disabled = true;
  button.textContent = 'Deleting…';
  try {
    await erase();
    closeDeleteModal();
    toast('Account deleted', 'success');
    await firebase.auth().signOut();
  } catch (err) {
    toast('Delete failed: ' + err.message, 'error');
    button.disabled = false;
  }
  button.textContent = label;
}

// Closes a dialog on a click beside it, on its dimmed backdrop.
function closeOnBackdrop(id, close) {
  const backdrop = document.getElementById(id);
  backdrop.addEventListener('click', e => { if (e.target === backdrop) close(); });
}
