// StudySpot: everything is stored on this phone (localStorage). No accounts, no tracking.
'use strict';

/* ---------- Storage ---------- */
const KEY = 'studyspot.v1';
const blank = () => ({ spots: [], log: [], loc: null, introDone: false });
function load() {
  try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && Array.isArray(d.spots)) return Object.assign(blank(), d); } catch (e) {}
  return blank();
}
let db = load();
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); return true; }
  catch (e) { toast('Could not save. Is the phone storage full?'); return false; }
}
// Ask the browser not to clear our data when space runs low.
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

/* ---------- Options ---------- */
const OPT = {
  type:   [['cafe', 'Café'], ['library', 'Library']],
  outlet: [['every', 'Outlet every seat', 'g', 'Every seat'], ['some', 'Some outlets', 'a', 'Some'], ['few', 'Few outlets', 'r', 'Few']],
  wifi:   [['stable', 'Wi-Fi stable', 'g', 'Stable'], ['drops', 'Wi-Fi drops', 'a', 'Drops'], ['none', 'No Wi-Fi', 'r', 'None']],
  seat:   [['comfy', 'Comfy seats', 'g', 'Comfy'], ['mixed', 'Mixed seats', 'a', 'Mixed'], ['hard', 'Hard chairs', 'r', 'Hard']],
  prep:   [['book', '📞 Book Ahead'], ['early', '⏰ Early Arrival']],
  energy: [['', 'Any'], ['tired', '😴 Tired'], ['focused', '⚡ Focused']],
};
const optLabel = (k, v) => (OPT[k].find(o => o[0] === v) || OPT[k][0])[1];
const optClass = (k, v) => (OPT[k].find(o => o[0] === v) || OPT[k][0])[2] || '';

/* ---------- Helpers ---------- */
const $ = s => document.querySelector(s);
const screen = $('#screen');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const pad = n => String(n).padStart(2, '0');
const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
let toastTimer;
function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => e.classList.remove('show'), 2200); }

function km(a, b) {
  const R = 6371, rad = x => x * Math.PI / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const hasCoords = s => typeof s.lat === 'number' && typeof s.lng === 'number';
function distanceOf(s) { return db.loc && hasCoords(s) ? km(db.loc, s) : null; }
function distText(d) {
  if (d == null) return null;
  // Streets aren't straight: assume the ride is ~1.3x the straight line at ~12 km/h on a YouBike.
  const mins = Math.max(1, Math.round(d * 1.3 / 12 * 60));
  return { d: d < 1 ? Math.round(d * 1000) + ' m' : d.toFixed(1) + ' km', m: `~${mins} min ride` };
}
function ago(ts) {
  const m = Math.round((Date.now() - ts) / 60000);
  if (m < 1) return 'just now'; if (m < 60) return m + ' min ago';
  const h = Math.round(m / 60); if (h < 24) return h + ' h ago';
  return Math.round(h / 24) + ' days ago';
}
function lastVisit(id) {
  const l = db.log.filter(x => x.spotId === id).sort((a, b) => b.ts - a.ts)[0];
  if (!l) return 'Never logged';
  const today = dayKey(), y = new Date(); y.setDate(y.getDate() - 1);
  if (l.date === today) return 'Today';
  if (l.date === dayKey(y)) return 'Yesterday';
  return ago(l.ts);
}

// Pull coordinates out of whatever the person pasted: "24.83, 121.01", or a Google Maps link.
function parseCoords(text) {
  if (!text) return null;
  const t = decodeURIComponent(String(text));
  const pats = [/@(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/, /!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/,
    /[?&](?:q|query|destination|ll)=(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/, /^\s*\(?(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)\)?\s*$/];
  for (const p of pats) { const m = t.match(p); if (m) { const lat = +m[1], lng = +m[2]; if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat, lng }; } }
  return null;
}
const isUrl = s => /^https?:\/\//i.test(String(s || '').trim());

function mapsUrl(s) {
  // Hand the actual ride over to Google Maps (bicycle directions where available).
  if (hasCoords(s)) return `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}&travelmode=bicycling`;
  if (isUrl(s.mapsLink)) return s.mapsLink.trim();
  const q = [s.name, s.area, 'Zhubei'].filter(Boolean).join(' ');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

function getLocation() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('This phone does not support location.'));
    navigator.geolocation.getCurrentPosition(
      p => resolve({ lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6), ts: Date.now() }),
      err => reject(new Error(err.code === 1 ? 'Location is turned off for StudySpot. You can allow it in your phone settings.' : 'Could not find your location. Try again outside or near a window.')),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
  });
}

/* ---------- State ---------- */
const state = { tab: 'home', spot: null, editing: null, filter: 'all', form: null };

/* ---------- Screens ---------- */
function badges(s) {
  return `<div class="badges">
    <span class="badge ${optClass('outlet', s.outlet)}">🔌 ${optLabel('outlet', s.outlet)}</span>
    <span class="badge ${optClass('wifi', s.wifi)}">📶 ${optLabel('wifi', s.wifi)}</span>
    <span class="badge ${optClass('seat', s.seat)}">🪑 ${optLabel('seat', s.seat)}</span></div>`;
}
const prepColor = p => p === 'early' ? 'var(--blue)' : 'var(--amber)';

function homeScreen() {
  const filters = [['all', 'All'], ['cafe', 'Café'], ['library', 'Library'], ['tired', '😴 Tired'], ['focused', '⚡ Focused']];
  let list = db.spots.filter(s => state.filter === 'all' || s.type === state.filter || s.energy === state.filter)
    .map(s => ({ s, d: distanceOf(s) }));
  list.sort((a, b) => (a.d == null) - (b.d == null) || (a.d - b.d) || a.s.name.localeCompare(b.s.name));

  const online = navigator.onLine;
  const locTxt = db.loc
    ? `<b>Sorted by distance from you</b>Location checked ${ago(db.loc.ts)} · not tracking`
    : `<b>Sort spots by distance</b>Checks your location once. Nothing is tracked or sent anywhere.`;
  const installTip = !isStandalone() && !db.introDone ? `<div class="install">📲 <b>Tip:</b> add StudySpot to your home screen so it opens like a normal app and works with no internet. <button class="linkbtn" data-act="howinstall">How?</button> · <button class="linkbtn" data-act="hidetip">Hide</button></div>` : '';

  if (!db.spots.length) {
    return `<div class="top"><h2>Study spots</h2><span class="pill ${online ? '' : 'off'}">${online ? '✓ Works offline' : 'Offline'}</span></div>${installTip}
      <div class="empty"><div class="big">📍</div><b>No spots saved yet.</b><br>Add the cafés and libraries you study at, with their YouBike docks and landmark notes.<br><br>
      <button class="btn cta" data-act="goadd">Add your first spot</button>
      <button class="btn cta ghost" data-act="samples">Try with 3 sample spots</button></div>`;
  }
  return `<div class="top"><h2>Study spots</h2><span class="pill ${online ? '' : 'off'}">${online ? '✓ Works offline' : 'Offline'}</span></div>${installTip}
    <div class="locbar"><span style="font-size:20px">📍</span><div class="t">${locTxt}</div><button class="btn small" data-act="locate">${db.loc ? 'Update' : 'Use my location'}</button></div>
    <div class="chips">${filters.map(([k, l]) => `<button class="chip ${state.filter === k ? 'on' : ''}" data-f="${k}">${l}</button>`).join('')}</div>
    ${list.map(({ s, d }) => {
      const dt = distText(d);
      return `<div class="spot" data-id="${s.id}" role="button" tabindex="0">
        <div class="spot-head"><div><h3>${esc(s.name)}</h3><div class="sub">${optLabel('type', s.type)}${s.area ? ' · ' + esc(s.area) : ''} · <b style="color:${prepColor(s.prep)}">${optLabel('prep', s.prep).replace(/^\S+\s/, '')}</b></div></div>
        <div class="dist">${dt ? `<b>${dt.d}</b>${dt.m}` : (hasCoords(s) ? '' : '<span title="No location saved for this spot">no pin</span>')}</div></div>
        ${badges(s)}
        ${s.endDock ? `<div class="yb-line"><span class="ybdot">YB</span>Dock at ${esc(s.endDock)}</div>` : ''}
      </div>`;
    }).join('') || `<p class="empty">No spots match this filter.</p>`}`;
}

function detailScreen(s) {
  const today = dayKey();
  const done = db.log.some(l => l.spotId === s.id && l.date === today);
  const dt = distText(distanceOf(s));
  const notes = (s.notes || '').split('\n').map(x => x.trim()).filter(Boolean);
  return `<button class="back" data-act="back">‹ Spots</button>
    <div class="hero"><h3>${esc(s.name)}</h3><div class="sub">${optLabel('type', s.type)}${s.area ? ' · ' + esc(s.area) : ''}${s.hours ? ' · ' + esc(s.hours) : ''}${dt ? ' · ' + dt.d : ''}</div>
      <span class="prep" style="color:${prepColor(s.prep)}">${optLabel('prep', s.prep)}</span></div>
    <div class="grid3">
      <div class="stat"><div class="ic">🔌</div><b>${optLabel('outlet', s.outlet)}</b></div>
      <div class="stat"><div class="ic">📶</div><b>${optLabel('wifi', s.wifi)}</b></div>
      <div class="stat"><div class="ic">🪑</div><b>${optLabel('seat', s.seat)}</b></div>
    </div>
    <div class="sec"><h4>Your route${dt ? ' · ' + dt.m.replace('~', '') : ''}</h4>
      <div class="route">
        <div class="stop yb"><b>YouBike: ${esc(s.startDock || 'start dock not set')}</b><small>Your usual start dock</small></div>
        ${notes.length ? `<div class="stop"><b>Landmark notes</b>${notes.map(n => `<div class="note">${esc(n)}</div>`).join('')}</div>` : ''}
        <div class="stop yb"><b>YouBike: ${esc(s.endDock || 'end dock not set')}</b><small>${s.endNote ? esc(s.endNote) : 'End dock near the spot'}</small></div>
      </div>
    </div>
    <a class="btn cta" href="${esc(mapsUrl(s))}" target="_blank" rel="noopener">Open in Google Maps ↗</a>
    <button class="btn cta ${done ? 'done' : 'ghost'}" data-act="logit">${done ? '✓ Logged for today (tap to undo)' : 'Studied here today'}</button>
    <p class="sub" style="text-align:center;margin:2px 0 16px">Last visit: ${lastVisit(s.id)}${s.energy ? ' · Good when: ' + optLabel('energy', s.energy).replace(/^(\S+) (.*)$/, (m, e, w) => e + ' ' + w.toLowerCase()) : ''}</p>
    <div class="row2"><button class="btn cta ghost" data-act="edit">Edit</button><button class="btn cta danger" data-act="delete">Delete</button></div>`;
}

function emptyForm() {
  return { name: '', type: 'cafe', area: '', hours: '', outlet: 'every', wifi: 'stable', seat: 'comfy', prep: 'book', energy: '',
    startDock: '', endDock: '', endNote: '', notes: '', where: '' };
}
function seg(key, val) {
  return `<div class="seg" data-key="${key}">${OPT[key].map(([v, l, , short]) => `<button type="button" data-v="${v}" class="${v === val ? 'on' : ''}">${short || l}</button>`).join('')}</div>`;
}
function formScreen() {
  const f = state.form;
  const editing = !!state.editing;
  const c = parseCoords(f.where);
  return `${editing ? '<button class="back" data-act="cancel">‹ Cancel</button>' : ''}
    <div class="top"><h2>${editing ? 'Edit spot' : 'Add a spot'}</h2></div>
    <form id="spotForm" autocomplete="off">
    <div class="field"><label for="f-name">Name</label><input id="f-name" name="name" required maxlength="80" value="${esc(f.name)}" placeholder="e.g. Maple Corner Café"></div>
    <div class="field"><label>Type</label>${seg('type', f.type)}</div>
    <div class="field"><label>🔌 Outlets</label>${seg('outlet', f.outlet)}</div>
    <div class="field"><label>📶 Wi-Fi</label>${seg('wifi', f.wifi)}</div>
    <div class="field"><label>🪑 Seats</label>${seg('seat', f.seat)}</div>
    <div class="field"><label for="f-start">YouBike start → end station</label><input id="f-start" name="startDock" maxlength="80" value="${esc(f.startDock)}" placeholder="Start dock">
      <div style="height:6px"></div><input name="endDock" maxlength="80" value="${esc(f.endDock)}" placeholder="End dock near the spot"></div>
    <div class="field"><label for="f-notes">Landmark notes</label><textarea id="f-notes" name="notes" rows="2" maxlength="600" placeholder="e.g. Turn right at the big temple">${esc(f.notes)}</textarea><div class="hint">One note per line.</div></div>
    <div class="field"><label>Prep tag</label>${seg('prep', f.prep)}</div>
    <details class="more" ${editing || f.where || f.area || f.hours || f.energy || f.endNote ? 'open' : ''}><summary>More details (optional)</summary>
    <div class="field"><label for="f-where">📍 Where is it? (for distance + Google Maps)</label>
      <div class="coords"><input id="f-where" name="where" value="${esc(f.where)}" placeholder="Paste a Google Maps link, or tap 📍"><button type="button" class="btn small" data-act="here">📍 I'm here</button></div>
      <div class="hint" id="whereHint">${c ? `✓ Pin saved (${c.lat.toFixed(4)}, ${c.lng.toFixed(4)})` : isUrl(f.where) ? 'Link saved. It opens in Google Maps, but distance needs a pin: tap 📍 when you are at the spot.' : 'Tap 📍 while you are at the spot so it can be sorted by distance.'}</div></div>
    <div class="field"><label for="f-area">Area</label><input id="f-area" name="area" maxlength="80" value="${esc(f.area)}" placeholder="e.g. Near Zhubei Station"></div>
    <div class="field"><label for="f-hours">Opening hours</label><input id="f-hours" name="hours" maxlength="40" value="${esc(f.hours)}" placeholder="e.g. 10:00–22:00"></div>
    <div class="field"><label for="f-endnote">How to find the end dock</label><input id="f-endnote" name="endNote" maxlength="80" value="${esc(f.endNote)}" placeholder="e.g. Dock faces the 7-Eleven"></div>
    <div class="field"><label>Good when I'm…</label>${seg('energy', f.energy)}</div>
    </details>
    <button class="btn cta" type="submit">${editing ? 'Save changes' : 'Save spot'}</button>
    </form>`;
}

function logScreen() {
  const now = new Date();
  const monday = new Date(now); monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  const days = [...Array(7)].map((_, i) => { const d = new Date(monday); d.setDate(monday.getDate() + i); return d; });
  const studied = new Set(db.log.map(l => l.date));
  const weekCount = days.filter(d => studied.has(dayKey(d))).length;
  const recent = [...db.log].sort((a, b) => b.ts - a.ts).slice(0, 50);
  const nameOf = l => (db.spots.find(s => s.id === l.spotId) || {}).name || l.spotName || 'Deleted spot';
  const fmt = l => { const [y, m, d] = l.date.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'short', day: 'numeric', weekday: 'short' }); };
  return `<div class="top"><h2>Study log</h2></div>
    <div class="sec"><h4>This week</h4>
      <div class="streak">${days.map(d => `<i class="${studied.has(dayKey(d)) ? 'on' : ''} ${dayKey(d) === dayKey() ? 'today' : ''}" title="${d.toLocaleDateString(undefined, { weekday: 'long' })}"></i>`).join('')}</div>
      <p class="sub" style="margin-top:8px">${weekCount} study day${weekCount === 1 ? '' : 's'} this week</p></div>
    <div class="sec"><h4>Recent</h4>${recent.length ? recent.map(l => `<div class="log-item"><span>${esc(nameOf(l))}</span><span class="sub">${fmt(l)} <button class="x" data-del="${l.id}" aria-label="Remove">×</button></span></div>`).join('')
      : '<p class="sub">Nothing yet. Open a spot and tap "Studied here today".</p>'}</div>
    <div class="sec"><h4>Your data</h4>
      <p class="sub" style="margin-bottom:10px">Everything is stored only on this phone. Save a backup file now and then, in case you change phones or clear your browser.</p>
      <div class="row2"><button class="btn cta ghost" data-act="export">Save backup</button><button class="btn cta ghost" data-act="import">Restore backup</button></div>
      <button class="linkbtn" data-act="howinstall" style="font-size:13px">How to add StudySpot to your home screen</button>
    </div>`;
}

/* ---------- Render ---------- */
function render(keepScroll) {
  const y = screen.scrollTop;
  document.querySelectorAll('.tabbar button').forEach(b => b.classList.toggle('on', b.dataset.tab === state.tab));
  const spot = state.spot && db.spots.find(s => s.id === state.spot);
  if (state.spot && !spot) state.spot = null;
  if (state.tab === 'add' && !state.form) state.form = emptyForm();
  screen.innerHTML = spot ? detailScreen(spot) : state.tab === 'home' ? homeScreen() : state.tab === 'add' ? formScreen() : logScreen();
  screen.scrollTop = keepScroll ? y : 0;
}
function go(tab) {
  if (tab !== 'add' && state.editing) { state.editing = null; state.form = null; }
  state.tab = tab; state.spot = null; render();
}

/* ---------- Form handling ---------- */
function readForm() {
  const form = $('#spotForm'); if (!form) return;
  for (const el of form.elements) if (el.name) state.form[el.name] = el.value;
}
function submitForm() {
  readForm();
  const f = state.form;
  if (!f.name.trim()) { toast('Give the spot a name first'); $('#f-name').focus(); return; }
  const c = parseCoords(f.where);
  const spot = {
    id: state.editing || uid(), name: f.name.trim(), type: f.type, area: f.area.trim(), hours: f.hours.trim(),
    outlet: f.outlet, wifi: f.wifi, seat: f.seat, prep: f.prep, energy: f.energy,
    startDock: f.startDock.trim(), endDock: f.endDock.trim(), endNote: f.endNote.trim(), notes: f.notes.trim(),
    lat: c ? c.lat : null, lng: c ? c.lng : null, mapsLink: !c && isUrl(f.where) ? f.where.trim() : '',
    created: Date.now()
  };
  const i = db.spots.findIndex(s => s.id === spot.id);
  if (i >= 0) { spot.created = db.spots[i].created; db.spots[i] = spot; } else db.spots.push(spot);
  if (!save()) return;
  toast(state.editing ? 'Changes saved on this phone' : 'Saved on this phone');
  state.form = null; state.editing = null; state.tab = 'home'; state.spot = spot.id; render();
}
function toForm(s) {
  return { name: s.name, type: s.type, area: s.area, hours: s.hours, outlet: s.outlet, wifi: s.wifi, seat: s.seat, prep: s.prep, energy: s.energy || '',
    startDock: s.startDock, endDock: s.endDock, endNote: s.endNote || '', notes: s.notes, where: hasCoords(s) ? `${s.lat}, ${s.lng}` : (s.mapsLink || '') };
}

/* ---------- Actions ---------- */
const actions = {
  async locate(btn) {
    btn.textContent = 'Checking…'; btn.disabled = true;
    try { db.loc = await getLocation(); save(); toast('Location checked once. Spots sorted.'); }
    catch (e) { toast(e.message); }
    render(true);
  },
  async here(btn) {
    readForm(); btn.textContent = '…'; btn.disabled = true;
    try { const p = await getLocation(); state.form.where = `${p.lat}, ${p.lng}`; db.loc = p; save(); toast('Pinned this spot at your current location'); }
    catch (e) { toast(e.message); }
    render(true);
  },
  back() { state.spot = null; render(); },
  cancel() { state.editing = null; state.form = null; state.tab = 'home'; render(); },
  goadd() { go('add'); },
  edit() { const s = db.spots.find(x => x.id === state.spot); state.editing = s.id; state.form = toForm(s); state.spot = null; state.tab = 'add'; render(); },
  delete() {
    const s = db.spots.find(x => x.id === state.spot);
    if (!confirm(`Delete "${s.name}"? Its log entries stay in your log.`)) return;
    db.spots = db.spots.filter(x => x.id !== s.id); save(); state.spot = null; toast('Spot deleted'); render();
  },
  logit() {
    const s = db.spots.find(x => x.id === state.spot); const today = dayKey();
    const existing = db.log.find(l => l.spotId === s.id && l.date === today);
    if (existing) { db.log = db.log.filter(l => l !== existing); toast('Removed today\'s log'); }
    else { db.log.push({ id: uid(), spotId: s.id, spotName: s.name, date: today, ts: Date.now() }); toast('Logged. Nice work today.'); }
    save(); render(true);
  },
  samples() {
    const base = { hours: '', energy: '', endNote: '', lat: null, lng: null, mapsLink: '', created: Date.now() };
    db.spots.push(
      Object.assign({}, base, { id: uid(), name: 'Maple Corner Café (sample)', lat: 24.8335, lng: 121.0120, type: 'cafe', area: 'Near Zhubei Station', hours: '10:00–22:00', outlet: 'every', wifi: 'stable', seat: 'comfy', prep: 'book', energy: 'tired',
        startDock: 'Home lane stop', endDock: 'Zhubei Station East exit', endNote: 'Faces the 7-Eleven', notes: 'Ride along the park path, not the main road\nGreen door above the bakery, 2F' }),
      Object.assign({}, base, { id: uid(), name: 'Zhubei City Library (sample)', lat: 24.8270, lng: 121.0190, type: 'library', area: 'Civic centre', hours: '08:30–21:00', outlet: 'some', wifi: 'stable', seat: 'hard', prep: 'early', energy: 'focused',
        startDock: 'Home lane stop', endDock: 'City Hall Plaza', endNote: 'Across from the fountain', notes: 'Use the riverside bike lane after the bridge\nStudy room on 3F; full by 9:30 on weekends' }),
      Object.assign({}, base, { id: uid(), name: 'Quiet Bean Study Café (sample)', lat: 24.8200, lng: 121.0300, type: 'cafe', area: 'Liudu area', hours: '11:00–23:00', outlet: 'few', wifi: 'drops', seat: 'mixed', prep: 'book', energy: 'tired',
        startDock: 'Home lane stop', endDock: 'Liudu Rd. & Section 2', endNote: 'Next to the pharmacy', notes: 'Turn right at the big temple\nBring a power bank; outlets only by the window' })
    );
    save(); toast('Added 3 samples. Edit or delete them any time.'); render();
  },
  hidetip() { db.introDone = true; save(); render(true); },
  howinstall() {
    alertBox(isIOS()
      ? 'iPhone: open this page in Safari, tap the Share button (square with an arrow), then "Add to Home Screen", then "Add".'
      : 'Android: open this page in Chrome, tap the ⋮ menu (top right), then "Add to Home screen" or "Install app", then "Install".');
  },
  export() {
    const blob = new Blob([JSON.stringify({ app: 'StudySpot', version: 1, saved: new Date().toISOString(), spots: db.spots, log: db.log }, null, 2)], { type: 'application/json' });
    const name = `studyspot-backup-${dayKey()}.json`;
    const file = typeof File === 'function' ? new File([blob], name, { type: 'application/json' }) : null;
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: 'StudySpot backup' }).catch(() => {});
    } else {
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    }
  },
  import() { $('#importFile').click(); },
};
function alertBox(msg) { alert(msg); }
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

$('#importFile').addEventListener('change', async e => {
  const file = e.target.files[0]; e.target.value = ''; if (!file) return;
  try {
    const d = JSON.parse(await file.text());
    if (!Array.isArray(d.spots) || !Array.isArray(d.log)) throw new Error();
    if (!confirm(`Restore ${d.spots.length} spots and ${d.log.length} log entries? This replaces what is on this phone now.`)) return;
    db.spots = d.spots; db.log = d.log; save(); toast('Backup restored'); render();
  } catch (_) { toast('That file is not a StudySpot backup'); }
});

/* ---------- Events ---------- */
screen.addEventListener('click', e => {
  const t = e.target;
  const act = t.closest('[data-act]'); if (act) { const fn = actions[act.dataset.act]; if (fn) { e.preventDefault(); fn(act); } return; }
  const del = t.closest('[data-del]'); if (del) { db.log = db.log.filter(l => l.id !== del.dataset.del); save(); render(true); return; }
  const card = t.closest('.spot'); if (card) { state.spot = card.dataset.id; render(); return; }
  const chip = t.closest('.chip'); if (chip) { state.filter = chip.dataset.f; render(true); return; }
  const sb = t.closest('.seg button');
  if (sb) { readForm(); state.form[sb.parentNode.dataset.key] = sb.dataset.v; sb.parentNode.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === sb)); }
});
screen.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.classList.contains('spot')) e.target.click(); });
screen.addEventListener('submit', e => { e.preventDefault(); submitForm(); });
screen.addEventListener('input', e => {
  if (e.target.name === 'where') {
    const c = parseCoords(e.target.value), h = $('#whereHint');
    if (h) h.textContent = c ? `✓ Pin found (${c.lat.toFixed(4)}, ${c.lng.toFixed(4)})` : isUrl(e.target.value) ? 'Link saved. It opens in Google Maps, but distance needs a pin: tap 📍 when you are at the spot.' : 'Tip: tap 📍 while you are at the spot. Optional.';
  }
});
document.querySelectorAll('.tabbar button').forEach(b => b.addEventListener('click', () => {
  if (b.dataset.tab === 'add' && state.editing) { state.editing = null; state.form = emptyForm(); }
  go(b.dataset.tab);
}));
addEventListener('online', () => render(true));
addEventListener('offline', () => render(true));

render();

/* ---------- Offline support ---------- */
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
