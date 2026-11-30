// Shortcut: $('go') means document.getElementById('go')
const $ = id => document.getElementById(id);

const PW_KEY = 'diary_password_hash';  // name under which the password hash is stored in the browser
const DATA_KEY = 'diary_entries';      // name under which all entries are stored
let entries = [];   // list of all diary entries
let current = null; // the entry being edited (null = today's entry not created yet)
let timer = null;   // used to wait a moment after typing before saving

// ---------- Storage ----------
// Read entries from the browser. try/catch stops a crash if storage is blocked.
function load() { try { entries = JSON.parse(localStorage.getItem(DATA_KEY) || '[]'); } catch (e) { entries = []; } }
// Write entries back to the browser
function save() { try { localStorage.setItem(DATA_KEY, JSON.stringify(entries)); } catch (e) {} }

// ---------- Password ----------
// Turns the password into a scrambled string, so the real password is never stored
async function hash(s) {
  s = 'diary::' + s;
  if (window.crypto && crypto.subtle) { // proper SHA-256 when the browser supports it (https does)
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
    return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  }
  let h = 5381; for (const c of s) h = ((h << 5) + h + c.charCodeAt(0)) | 0; return String(h); // simple backup method
}

// Shows one screen and hides the others
function show(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('on', s.id === id));
  window.scrollTo(0, 0);
}

// ---------- Dates ----------
const dayKey = d => new Date(d).toLocaleDateString('en-CA'); // "2026-11-30": used to tell which day an entry belongs to
const fmtDate = d => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const fmtTime = d => new Date(d).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

// ---------- Lock screen ----------
// If a saved password hash exists, the user has set a password before
const saved = (() => { try { return localStorage.getItem(PW_KEY); } catch (e) { return null; } })();

if (!saved) { // first time: ask the user to create a password
  $('lockTitle').textContent = 'Create your password';
  $('lockNote').textContent = 'This password cannot be reset or recovered. If you forget it, you cannot open your diary. Choose one you will remember.';
  $('pw2').style.display = 'block'; // show the "type it again" box
  $('go').textContent = 'Set password';
} else {
  $('lockNote').textContent = 'Enter your password to open your diary.';
}

$('go').onclick = async () => {
  const p = $('pw').value;
  if (!saved) {
    if (p.length < 4) return $('err').textContent = 'Use at least 4 characters.';
    if (p !== $('pw2').value) return $('err').textContent = 'The two passwords do not match.';
    try { localStorage.setItem(PW_KEY, await hash(p)); }
    catch (e) { return $('err').textContent = 'Could not save the password in this browser.'; }
    openHome();
  } else if (await hash(p) === saved) { // compare scrambled versions
    openHome();
  } else {
    $('err').textContent = 'Wrong password. Try again.';
  }
};
// Pressing Enter works like tapping the button
$('pw').onkeydown = $('pw2').onkeydown = e => { if (e.key === 'Enter') $('go').click(); };

// ---------- Home screen ----------
function openHome() {
  load();
  const grid = $('grid'); grid.innerHTML = ''; // clear old boxes
  const list = [...entries].sort((a, b) => b.created.localeCompare(a.created)); // newest first
  $('empty').style.display = list.length ? 'none' : 'block';
  list.forEach(en => { // build one square box per entry
    const c = document.createElement('div'); c.className = 'card';
    const d = document.createElement('b'); d.textContent = fmtDate(en.created);
    const t = document.createElement('small'); t.textContent = fmtTime(en.created);
    const s = document.createElement('span'); s.textContent = en.title || en.text.slice(0, 90);
    c.append(d, t, s);
    c.onclick = () => openEditor(en); // tapping a box opens it for editing
    grid.appendChild(c);
  });
  show('home');
}

// + button: open today's entry if it exists, otherwise start a new one
$('fab').onclick = () => openEditor(entries.find(e => e.day === dayKey(new Date())) || null);

// ---------- Editor ----------
function openEditor(en) {
  current = en;
  $('title').value = en ? en.title : '';
  $('text').value = en ? en.text : '';
  stamp();
  $('saved').textContent = '';
  show('editor');
  $('text').focus();
}

// Shows when the entry was started and last edited
function stamp() {
  $('stamp').innerHTML = current
    ? 'Started ' + fmtDate(current.created) + ', ' + fmtTime(current.created) + '<br>Edited ' + fmtDate(current.edited) + ', ' + fmtTime(current.edited)
    : fmtDate(new Date());
}

function saveNow() {
  const title = $('title').value, text = $('text').value;
  if (!current) {
    if (!title.trim() && !text.trim()) return; // nothing written yet, so do not create an entry
    const now = new Date().toISOString();      // the date and time of the first entry of the day, saved once
    current = { id: Date.now(), day: dayKey(now), created: now, edited: now, title, text };
    entries.push(current);
  } else {
    current.title = title; current.text = text;
    current.edited = new Date().toISOString(); // "created" is never changed again
  }
  save(); stamp();
  $('saved').textContent = 'Saved ' + fmtTime(new Date());
}

// Auto-save 0.4 seconds after the user stops typing
function queueSave() { clearTimeout(timer); timer = setTimeout(saveNow, 400); }
$('title').oninput = $('text').oninput = queueSave;

// Back button: save straight away, then return to the home screen
$('back').onclick = () => { clearTimeout(timer); saveNow(); openHome(); };