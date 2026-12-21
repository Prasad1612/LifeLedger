// LifeOS Cloud Sync v8 — DELTA SYNC: one Sheet row per record, only changed records travel (both directions).
// Paste into Google Sheet > Extensions > Apps Script
// IMPORTANT: after pasting, click Deploy > Manage deployments > (pencil) > Version: "New version" > Deploy.
// Saving the code alone does NOT update the live /exec URL.
//
// v8.1:    Life_Ledger_Data again shows a readable full copy of your data (read-only, refreshed after syncs). The live data stays in Life_Ledger_Rows.
// v8 adds:  * New tab Life_Ledger_Rows (one row per record). The app sends ONLY changed records and receives ONLY records changed by other devices.
//           * Conflict check per record (no more "last full upload wins"), deletes travel as small markers.
//           * Each record is encrypted on its own when encryption is ON (the Sheet still cannot read it).
//           * View_ tabs are refreshed only for the tabs that changed. Backups / wipe / restore / daily backup work on the rows.
//           * The old Life_Ledger_Data tab is imported once by the app, saved as a backup tab, then left as a marker.
// v4 adds:  * Wipe now saves a full backup tab (Backup_YYYYMMDD_HHMMSS) BEFORE deleting anything
//           * Restore from any backup (list + restore actions)
//           * Import can rebuild data from the View_ tabs if Life_Ledger_Data was cleared
const TOKEN = 'CHANGE_THIS_TO_YOUR_OWN_SECRET';   // same secret goes in Life_Ledger Settings
const CHUNK = 40000;                               // cell limit is 50k chars
const VERSION = 8;                                 // app checks this to detect an outdated deployment
const DATA_SHEET = 'Life_Ledger_Data';
const BACKUP_PREFIX = 'Backup_';
const KEEP_BACKUPS = 10;                           // newest N backups are kept, older ones auto-deleted

function sh_(n){ const ss = SpreadsheetApp.getActive(); return ss.getSheetByName(n) || ss.insertSheet(n); }
function out_(o){ o.v = VERSION; return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

// Refuse to run with the placeholder token: anyone who knew the URL could otherwise read, overwrite or wipe the data.
function guard_(){
  if (TOKEN === 'CHANGE_THIS_TO_YOUR_OWN_SECRET' || String(TOKEN).length < 12)
    return out_({ok:false, error:'Set your own TOKEN (at least 12 characters) at the top of Code.gs, then Deploy > New version.'});
  return null;
}

// Reads. The app now calls these through POST (so the token is not in the URL); GET stays only for old app copies.
function handleRead_(p){
  if (p.action === 'backups') return out_({ok:true, backups:listBackups_()});
  // rebuild data from View_ tabs (used when Life_Ledger_Data is empty / wiped but View_ tabs still hold records)
  if (p.action === 'views') {
    const d = rebuildFromViews_();
    return out_({ok:true, records:countRecords_(d), updatedAt:readTs_(), data:d});
  }
  const ts = readTs_();                                   // cheap: reads ONE cell, so polling no longer parses the whole data set
  if (p.since && Number(p.since) !== 0 && Number(p.since) === ts) return out_({ok:true, unchanged:true, updatedAt:ts});
  const cur = readData_();
  const viewTabs = SpreadsheetApp.getActive().getSheets().filter(s => s.getName().indexOf('View_') === 0).length;
  const o = {ok:true, updatedAt:cur.ts, viewTabs:viewTabs, data:cur.data};
  if (cur.corrupt) o.corrupt = true;
  return out_(o);
}

function doGet(e){
  try {
    const p = (e && e.parameter) || {};
    const bad = guard_(); if (bad) return bad;
    if (p.token !== TOKEN) return out_({ok:false, error:'bad token'});
    return handleRead_(p);
  } catch (err) { return out_({ok:false, error:String(err)}); }
}

function doPost(e){
  let lock;
  try {
    const b = JSON.parse(e.postData.contents);
    const bad = guard_(); if (bad) return bad;
    if (b.token !== TOKEN) return out_({ok:false, error:'bad token'});
    if (b.action === 'read' || b.action === 'backups' || b.action === 'views') return handleRead_({action:b.action, since:b.since});   // no lock needed
    if (b.action === 'rows_full') return out_(rowsFull_());                                   // every live record (import / verify / new device)
    if (b.action === 'rows' && !(Array.isArray(b.changes) && b.changes.length)) return out_(rowsSync_(b));   // pure pull: no lock
    if (b.action === 'mcp') return out_(mcpRelay_(b));       // NSE MCP relay: no lock, never touches the Sheet
    lock = LockService.getScriptLock(); lock.waitLock(20000);

    if (b.action === 'rows') { const r = rowsSync_(b); SpreadsheetApp.flush(); return out_(r); }   // push changed records + pull others' changes
    if (b.action === 'legacy_done') return out_(legacyDone_());
    if (b.action === 'mirror') { const rs = rowsSheet_(); mirrorRows_((Array.isArray(b.colls) ? b.colls : []).slice(0, 3).map(String), readRows_(rs)); return out_({ok:true}); }   // readable View_ tabs for the listed collections

    // ---- WIPE: back up everything first, then reset the spreadsheet ----
    if (b.action === 'wipe') {
      const snap = snapshot_();
      let backup = null;
      if (snap.records > 0) backup = saveBackup_(snap.data, 'before-wipe');   // throws on failure -> nothing is wiped
      const ts = Date.now();
      const rs = rowsSheet_(), m = rowMeta_(rs), ep = newEpoch_();
      clearRows_(rs);
      setMeta_(rs, m.rev + 1, ep);                                   // new epoch: other devices see "wiped"
      writeData_({_version:2, _wiped:true, _migrated:true, _wipedAt:new Date(ts).toISOString()}, ts);   // old-format marker
      const deleted = deleteViewTabs_([]);
      SpreadsheetApp.flush();
      return out_({ok:true, updatedAt:ts, wiped:true, rev:m.rev + 1, epoch:ep, deletedTabs:deleted, backup:backup, backedUpRecords:snap.records});
    }

    // ---- RESTORE a backup tab into the live data ----
    if (b.action === 'restore') {
      const r = restore_(String(b.name || ''));
      SpreadsheetApp.flush();
      return out_(Object.assign({ok:true, restored:r.name, plainBackups:plainBackupCount_()}, r.out));
    }

    // ---- old whole-data upload: no longer accepted (it would overwrite the record rows) ----
    return out_({ok:false, error:'This copy of the app is old (it uploads everything). Reload the app to get the new delta-sync version.'});
  } catch (err) {
    return out_({ok:false, error:String(err)});
  } finally { if (lock) { try { lock.releaseLock(); } catch (x) {} } }
}

// ================= v8: record rows (delta sync) =================
// Life_Ledger_Rows layout: row 1 = [rev, N, epoch, E]; row 2 = headers; rows 3.. = one record each:
//   key | collection | id | rev | updated | deleted | data1..data6 (record JSON, split in 45k parts; encrypted per record when encryption is ON)
const ROWS_SHEET = 'Life_Ledger_Rows', RCOLS = 12, PCHUNK = 45000, PPARTS = 6, MAXP = PCHUNK * PPARTS;
function newEpoch_(){ return 'e' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36); }
function rowsSheet_(){
  const ss = SpreadsheetApp.getActive();
  let s = ss.getSheetByName(ROWS_SHEET);
  if (!s) {
    s = ss.insertSheet(ROWS_SHEET);
    s.getRange(1, 1, 1, 4).setNumberFormat('@').setValues([['rev', '0', 'epoch', newEpoch_()]]);
    s.getRange(2, 1, 1, RCOLS).setValues([['key', 'collection', 'id', 'rev', 'updated', 'deleted', 'data1', 'data2', 'data3', 'data4', 'data5', 'data6']]);
    s.setFrozenRows(2);
  }
  return s;
}
function rowMeta_(s){ const v = s.getRange(1, 1, 1, 4).getValues()[0]; return {rev:Number(v[1]) || 0, epoch:String(v[3] || 'e0')}; }
function setMeta_(s, rev, epoch){ s.getRange(1, 2).setValue(String(rev)); s.getRange(1, 4).setValue(String(epoch)); }
function clearRows_(s){ const last = s.getLastRow(); if (last >= 3) s.getRange(3, 1, last - 2, RCOLS).clearContent(); }
function readRows_(s){ const last = s.getLastRow(); return last >= 3 ? s.getRange(3, 1, last - 2, RCOLS).getValues() : []; }
function rowObj_(r){ return {c:String(r[1]), id:String(r[2]), r:Number(r[3]) || 0, u:String(r[4] || ''), d:Number(r[5]) ? 1 : 0, p:r.slice(6).join('')}; }
function rowArr_(ch, rev){
  const p = ch.del ? '' : String(ch.p || '');
  const a = [ch.c + '|' + ch.id, String(ch.c), String(ch.id), rev, String(ch.u || ''), ch.del ? 1 : 0];
  for (let i = 0; i < PPARTS; i++) a.push(p.substr(i * PCHUNK, PCHUNK));
  return a;
}

// PURE logic (no Sheet calls, so it can be tested): applies the client's changes to `vals` in place.
function rowsCore_(vals, rev0, b){
  const since = Number(b.since) || 0, changes = Array.isArray(b.changes) ? b.changes : [];
  const idx = new Map(); vals.forEach((r, i) => idx.set(String(r[0]), i));
  const origLen = vals.length;
  let rev = rev0; const applied = {}, conflicts = [], toobig = [], dirty = [];
  changes.forEach(ch => {
    if (!ch || !ch.c || ch.id == null || String(ch.c).indexOf('|') >= 0) return;
    const key = ch.c + '|' + ch.id, del = ch.del ? 1 : 0, p = del ? '' : String(ch.p || '');
    if (p.length > MAXP) { toobig.push(key); return; }
    const i = idx.get(key);
    if (i === undefined) {
      if (del) { applied[key] = 0; return; }                         // deleting something the Sheet never had
      rev++; vals.push(rowArr_(ch, rev)); idx.set(key, vals.length - 1); applied[key] = rev; return;
    }
    const row = vals[i], exRev = Number(row[3]) || 0, same = (Number(row[5]) ? 1 : 0) === del && row.slice(6).join('') === p;
    if (same) { applied[key] = exRev; return; }                      // already identical
    if (exRev > (Number(ch.br) || 0)) { conflicts.push(key); return; }   // someone else changed it since this device last saw it
    rev++; vals[i] = rowArr_(ch, rev); dirty.push(i); applied[key] = rev;
  });
  const cset = new Set(conflicts), rows = [];
  vals.forEach(r => { const k = String(r[0]), rv = Number(r[3]) || 0; if (applied[k] !== undefined && cset.has(k) === false) return; if (rv > since || cset.has(k)) rows.push(rowObj_(r)); });
  const colls = {}; dirty.forEach(i => colls[vals[i][1]] = 1); for (let i = origLen; i < vals.length; i++) colls[vals[i][1]] = 1;
  return {rev:rev, applied:applied, conflicts:conflicts, toobig:toobig, dirty:dirty, origLen:origLen, rows:rows, colls:Object.keys(colls)};
}

function rowsWrite_(s, vals, core){
  const total = vals.length, need = total + 2;
  if (s.getMaxRows() < need) s.insertRowsAfter(s.getMaxRows(), need - s.getMaxRows());
  if (core.dirty.length + (total - core.origLen) > 25) {
    const rng = s.getRange(3, 1, total, RCOLS); rng.setNumberFormat('@'); rng.setValues(vals);
  } else {
    core.dirty.forEach(i => { const r = s.getRange(3 + i, 1, 1, RCOLS); r.setNumberFormat('@'); r.setValues([vals[i]]); });
    if (total > core.origLen) { const r = s.getRange(3 + core.origLen, 1, total - core.origLen, RCOLS); r.setNumberFormat('@'); r.setValues(vals.slice(core.origLen)); }
  }
}

function liveRows_(vals){ return vals.filter(r => !Number(r[5])).map(rowObj_); }
function rowsFull_(){
  const s = rowsSheet_(), m = rowMeta_(s);
  return {ok:true, rev:m.rev, epoch:m.epoch, rows:liveRows_(readRows_(s))};
}
function legacyPending_(){
  try { const d = readData_().data; return !!(d && !d._migrated && !d._wiped && countRecords_(d) > 0); } catch (e) { return false; }
}
function rowsSync_(b){
  const s = rowsSheet_(), m = rowMeta_(s), ce = String(b.epoch || ''), hasChanges = Array.isArray(b.changes) && b.changes.length > 0;
  if (!hasChanges && ce && ce === m.epoch && Number(b.since) === m.rev) return {ok:true, unchanged:true, rev:m.rev, epoch:m.epoch};
  let later = null;
  const vals = readRows_(s);
  if (ce && ce !== m.epoch) return {ok:true, epochChanged:true, rev:m.rev, epoch:m.epoch, rows:liveRows_(vals)};   // wiped / restored: client must resync fully
  const core = rowsCore_(vals, m.rev, b);
  if (core.dirty.length || vals.length > core.origLen) {
    rowsWrite_(s, vals, core);
    setMeta_(s, core.rev, m.epoch);                                   // the revision is written LAST
    if (core.dirty.length + (vals.length - core.origLen) <= 150) { try { mirrorRows_(core.colls, vals); } catch (err) { console.error('mirror: ' + err); } }   // small change: refresh the readable tabs now
    else later = core.colls;                                                                                                                       // bulk: the app asks for the tabs afterwards, one by one (keeps this request fast)
  }
  const o = {ok:true, rev:core.rev, epoch:m.epoch, applied:core.applied, conflicts:core.conflicts, rows:core.rows};
  if (core.toobig.length) o.toobig = core.toobig;
  if (later) o.mirrorLater = later;
  if ((ce === '' || Number(b.since) === 0) && legacyPending_()) o.legacy = true;     // the old data tab has not been imported yet: the app imports it once
  return o;
}

// After the app imported the old Life_Ledger_Data tab into rows: keep one backup copy, leave a marker so it is never imported twice.
function legacyDone_(){
  const cur = readData_();
  if (cur.data && !cur.data._migrated && !cur.data._wiped && countRecords_(cur.data) > 0) saveBackup_(cur.data, 'before-v8');
  writeData_({_version:2, _migrated:true}, Date.now());
  return {ok:true};
}

// Readable View_ tabs: only the collections that changed are rewritten (plain data only).
function writeViewTab_(name, recs){
  const cols = [...new Set(recs.flatMap(o => Object.keys(o || {})))];
  const rows = [cols].concat(recs.map(o => cols.map(c => cell_(o ? o[c] : null))));
  const s = sh_(name); s.clear();
  s.getRange(1, 1, rows.length, cols.length).setValues(rows);
}
function mirrorRows_(colls, vals){
  const live = liveRows_(vals);
  if (live.some(r => r.p.indexOf('{"_enc"') === 0)) { deleteViewTabs_([]); try { writeData_({_version:2, _migrated:true}, Date.now()); } catch (e) {} return; }    // encrypted: no readable tabs, no readable copy
  try { mirrorData_(live, false); } catch (err) { console.error('data copy: ' + err); }     // readable full copy in Life_Ledger_Data (never blocks a sync)
  const ss = SpreadsheetApp.getActive();
  let settings = false;
  colls.forEach(c => {
    if (c === '_o' || c === '_g') { settings = true; return; }
    const recs = live.filter(r => r.c === c).map(r => { try { return JSON.parse(r.p); } catch (e) { return null; } }).filter(x => x && typeof x === 'object');
    const name = 'View_' + c, ex = ss.getSheetByName(name);
    if (!recs.length) { if (ex) { sh_(DATA_SHEET); ss.deleteSheet(ex); } return; }
    try { writeViewTab_(name, recs); } catch (err) { console.error('mirror ' + name + ': ' + err); }
  });
  if (settings) {
    const d = {};
    live.forEach(r => { try { const v = JSON.parse(r.p); if (r.c === '_o') d[r.id] = v; else if (r.c === '_g' && v && v.v != null) d[r.id] = v.v; } catch (e) {} });
    const SET = settingsRows_(d), ex = ss.getSheetByName(SETTINGS_TAB);
    if (!SET.length) { if (ex) { sh_(DATA_SHEET); ss.deleteSheet(ex); } }
    else { const s = sh_(SETTINGS_TAB); s.clear(); s.getRange(1, 1, SET.length + 1, 3).setNumberFormat('@'); s.getRange(1, 1, SET.length + 1, 3).setValues([['key', 'part', 'value (JSON)']].concat(SET)); }
  }
}

// ---------- readable full copy in Life_Ledger_Data (like the old LifeOS sheet) ----------
// READ-ONLY COPY for you to look at. The app never reads it: the record rows (Life_Ledger_Rows) are the live data.
// It carries _migrated:true so the app never mistakes it for an old, un-imported data tab.
// Rewritten at most every 15 s (a big write on every edit would slow syncing); menu "Refresh Life_Ledger_Data copy" forces it.
function mirrorData_(live, force){
  const cache = CacheService.getScriptCache();
  if (!force && cache.get('datacopy')) return;
  const d = {_version:2, _migrated:true, _mirror:true, _synced:new Date().toISOString()};
  live.forEach(r => {
    try {
      const v = JSON.parse(r.p);
      if (r.c === '_o') d[r.id] = v;
      else if (r.c === '_g') d[r.id] = v && v.v;
      else if (r.c === 'stickynotes') (d.lifeos_stickynotes = d.lifeos_stickynotes || []).push(v);
      else (d[r.c] = d[r.c] || []).push(v);
    } catch (e) {}
  });
  writeData_(d, Date.now());
  cache.put('datacopy', '1', 15);
}
function refreshDataCopy(){
  const live = liveRows_(readRows_(rowsSheet_()));
  if (!live.length) { SpreadsheetApp.getUi().alert('Life_Ledger_Rows has no records yet.'); return; }
  if (live.some(r => r.p.indexOf('{"_enc"') === 0)) { SpreadsheetApp.getUi().alert('Encryption is ON: no readable copy is made.'); return; }
  mirrorData_(live, true);
  SpreadsheetApp.getUi().alert('Life_Ledger_Data now holds a readable copy (' + live.length + ' records).');
}

// ---------- NSE MCP relay (a browser cannot call NSE directly) ----------
// Run authorizeMcp once from the editor (Run button) to give permission, then deploy a New version.
function authorizeMcp(){ UrlFetchApp.fetch('https://mcp.nseindia.in/cmmkt/mcp', {muteHttpExceptions:true}); }
function mcpRelay_(b){
  if (String(b.url).indexOf('https://mcp.nseindia.in/') !== 0) return {ok:false, error:'only mcp.nseindia.in is allowed'};
  const headers = {};
  ['Accept', 'Authorization', 'Mcp-Session-Id'].forEach(k => { if (b.headers && b.headers[k]) headers[k] = b.headers[k]; });
  const r = UrlFetchApp.fetch(b.url, {method:'post', contentType:'application/json', headers:headers, payload:JSON.stringify(b.body), muteHttpExceptions:true});
  const got = r.getHeaders(), keep = {};
  Object.keys(got).forEach(k => { const n = k.toLowerCase(); if (n === 'content-type' || n === 'mcp-session-id') keep[n] = got[k]; });
  return {ok:true, status:r.getResponseCode(), headers:keep, body:r.getContentText()};
}

// ---------- data sheet helpers ----------
function readTs_(){ return Number(sh_(DATA_SHEET).getRange(1, 2).getValue()) || 0; }

function readData_(){
  const rows = sh_(DATA_SHEET).getDataRange().getValues();
  const ts = Number(rows[0] && rows[0][1]) || 0;
  const json = rows.slice(1).map(r => r[0]).join('');
  if (!json) return {ts:ts, data:null};
  try { return {ts:ts, data:JSON.parse(json)}; }
  catch (err) { console.error('Life_Ledger_Data is damaged: ' + err); return {ts:ts, data:null, corrupt:true}; }   // app re-uploads its own copy; Backup_ tabs are untouched
}

// Chunks are written first, leftovers removed, and the timestamp LAST, so a reader never sees a new timestamp with half-written data.
function fillChunks_(s, data, ts){
  const json = JSON.stringify(data);
  const chunks = [];
  for (let i = 0; i < json.length; i += CHUNK) chunks.push([json.substr(i, CHUNK)]);
  const need = chunks.length + 1, last = s.getLastRow();
  s.getRange(1, 1, need, 2).setNumberFormat('@');
  s.getRange(1, 1).setValue('updatedAt');
  s.getRange(2, 1, chunks.length, 1).setValues(chunks);
  if (last > need) s.getRange(need + 1, 1, last - need, s.getMaxColumns()).clearContent();
  s.getRange(1, 2).setValue(String(ts));
}
function writeData_(data, ts){ fillChunks_(sh_(DATA_SHEET), data, ts); }

function countRecords_(d){
  if (!d || typeof d !== 'object') return 0;
  if (d._enc) return 1;                              // encrypted envelope: counts as data so backups/wipe-protection still work
  if (Array.isArray(d._rows)) return d._rows.length;   // v8 record backup
  return Object.keys(d).reduce((n, k) => n + ((k.charAt(0) !== '_' && Array.isArray(d[k])) ? d[k].length : 0), 0);
}

// Best available copy of what is in the sheet right now:
// Life_Ledger_Data if it has records, otherwise rebuilt from View_ tabs, otherwise nothing.
function snapshot_(){
  const rr = liveRows_(readRows_(rowsSheet_()));                       // v8: the record rows are the live data
  if (rr.length > 0) return {data:{_version:3, _rows:rr.map(r => ({c:r.c, id:r.id, u:r.u, p:r.p}))}, records:rr.length, source:'rows'};
  const cur = readData_();
  if (cur.data && !cur.data._wiped && countRecords_(cur.data) > 0) return {data:cur.data, records:countRecords_(cur.data), source:'data'};
  const v = rebuildFromViews_();
  const n = countRecords_(v);
  return n > 0 ? {data:v, records:n, source:'views'} : {data:null, records:0, source:'none'};
}

// ---------- backups ----------
function listBackups_(){
  const ss = SpreadsheetApp.getActive();
  return ss.getSheets().map(s => s.getName()).filter(n => n.indexOf(BACKUP_PREFIX) === 0).sort().reverse().map(n => {
    const m = ss.getSheetByName(n).getRange(1, 1, 1, 6).getValues()[0];
    return {name:n, ts:Number(m[1]) || 0, records:Number(m[3]) || 0, reason:String(m[5] || '')};
  });
}

function saveBackup_(data, reason){
  const ss = SpreadsheetApp.getActive();
  const stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMdd_HHmmss');
  let name = BACKUP_PREFIX + stamp, i = 1;
  while (ss.getSheetByName(name)) name = BACKUP_PREFIX + stamp + '_' + (i++);
  const s = ss.insertSheet(name);
  fillChunks_(s, data, Date.now());
  s.getRange(1, 3, 1, 4).setValues([['records', countRecords_(data), 'reason', reason]]);
  // rotation: automatic daily backups keep their own 7 slots, so they can never push out a before-wipe / before-restore safety copy
  const all = listBackups_(), isDaily = b => String(b.reason).indexOf('daily') === 0;
  all.filter(isDaily).slice(7).concat(all.filter(b => !isDaily(b)).slice(KEEP_BACKUPS)).forEach(b => { const x = ss.getSheetByName(b.name); if (x) ss.deleteSheet(x); });
  return name;
}

// Backups made BEFORE encryption was switched on hold readable data. Count them so the app can warn once.
function isEncSheet_(s){
  if (s.getLastRow() < 2) return true;
  const t = String(s.getRange(2, 1).getValue());
  if (t.indexOf('{"_enc"') === 0) return true;
  if (t.indexOf('{"_version":3') === 0) return t.indexOf('"p":"{\\"_enc\\"') >= 0 || t.length < 60;      // v8 record backup: records encrypted one by one
  return false;
}
function plainBackups_(){ return SpreadsheetApp.getActive().getSheets().filter(s => s.getName().indexOf(BACKUP_PREFIX) === 0 && !isEncSheet_(s)); }
function plainBackupCount_(){
  const c = CacheService.getScriptCache(), hit = c.get('plainN');
  if (hit !== null) return Number(hit);
  const n = plainBackups_().length; c.put('plainN', String(n), 21600); return n;
}
function clearPlainBackups(){
  const ui = SpreadsheetApp.getUi(), list = plainBackups_();
  if (!list.length) { ui.alert('No readable (unencrypted) backups found.'); return; }
  if (ui.alert('Delete ' + list.length + ' readable backup tab(s)?', 'They hold your data as plain text. New backups are encrypted. Also check File > Version history for older readable copies.', ui.ButtonSet.OK_CANCEL) !== ui.Button.OK) return;
  const ss = SpreadsheetApp.getActive(); list.forEach(s => ss.deleteSheet(s));
  CacheService.getScriptCache().remove('plainN');
  ui.alert('Deleted ' + list.length + ' tab(s).');
}

function restore_(name){
  const s = SpreadsheetApp.getActive().getSheetByName(name);
  if (!s || name.indexOf(BACKUP_PREFIX) !== 0) throw new Error('backup not found: ' + name);
  const json = s.getDataRange().getValues().slice(1).map(r => r[0]).join('');
  if (!json) throw new Error('backup is empty');
  const data = JSON.parse(json);
  const snap = snapshot_();                                   // protect whatever is there now
  if (snap.records > 0) saveBackup_(snap.data, 'before-restore');
  const rs = rowsSheet_(), m = rowMeta_(rs), ep = newEpoch_();
  if (Array.isArray(data._rows)) {                            // v8 record backup: rebuild the rows
    clearRows_(rs);
    let rev = m.rev; const vals = data._rows.map(r => { rev++; return rowArr_({c:r.c, id:r.id, u:r.u, p:r.p}, rev); });
    if (vals.length) { if (rs.getMaxRows() < vals.length + 2) rs.insertRowsAfter(rs.getMaxRows(), vals.length + 2 - rs.getMaxRows()); const rng = rs.getRange(3, 1, vals.length, RCOLS); rng.setNumberFormat('@'); rng.setValues(vals); }
    setMeta_(rs, rev, ep);
    writeData_({_version:2, _migrated:true}, Date.now());
    try { if (vals.length) { const colls = {}; vals.forEach(v => colls[v[1]] = 1); mirrorRows_(Object.keys(colls), vals); } } catch (e) { console.error('mirror: ' + e); }
    return {name:name, out:{rows:liveRows_(vals), rev:rev, epoch:ep}};
  }
  // old whole-data backup: hand it to the app, which re-uploads it record by record
  clearRows_(rs); setMeta_(rs, m.rev + 1, ep);
  writeData_({_version:2, _migrated:true}, Date.now());
  deleteViewTabs_([]);
  return {name:name, out:{legacy:true, data:data, rev:m.rev + 1, epoch:ep}};
}

// ---------- View_ tabs ----------
// Delete every View_ tab except the names in `keep`. Returns deleted names.
function deleteViewTabs_(keep){
  const ss = SpreadsheetApp.getActive();
  sh_(DATA_SHEET);                                   // make sure at least one non-View sheet exists
  const deleted = [];
  ss.getSheets().forEach(s => {
    const n = s.getName();
    if (n.indexOf('View_') === 0 && keep.indexOf(n) < 0) { ss.deleteSheet(s); deleted.push(n); }
  });
  return deleted;
}

// Everything that is NOT a list of records (profile, settings, layout, custom categories, budgets, theme, pet, MCP/AI settings, view prefs ...)
// goes into ONE readable tab: View_Settings. Long values are split in 40k parts (cell limit is 50k).
const SETTINGS_TAB = 'View_Settings';
function settingsRows_(d){
  const rows = [];
  Object.keys(d).forEach(k => {
    if (k.charAt(0) === '_') return;
    const v = d[k];
    if (Array.isArray(v) && v.length && typeof v[0] === 'object' && v[0] !== null) return;   // those get their own View_<name> tab
    if (v === null || v === undefined) return;
    const json = JSON.stringify(v);
    for (let i = 0, n = 0; i < json.length || n === 0; i += CHUNK, n++) rows.push([k, String(n), json.substr(i, CHUNK)]);
  });
  return rows;
}

// A string that Sheets would turn into a formula, number, date, time or TRUE/FALSE gets a leading ' so it stays exactly as typed
// (also stops text like =IMPORTDATA(...) from running as a formula). Real numbers and booleans are written as they are.
function needsText_(t){
  return /^[=+\-@'\s]/.test(t) || /^[-+]?[\d.,]+(e[-+]?\d+)?%?$/i.test(t) || /^\d{1,4}[\/.\-]\d{1,2}([\/.\-]\d{1,4})?/.test(t) || /^\d{1,2}:\d{2}/.test(t) || /^(true|false)$/i.test(t);
}
function cell_(x){
  if (x == null) return '';
  let t = typeof x === 'object' ? JSON.stringify(x) : x;
  if (typeof t !== 'string') return t;
  if (t.length > 49000) t = t.substr(0, 49000);
  return needsText_(t) ? "'" + t : t;
}

// Human-readable view-only tabs (View_tasks, View_trades ...).
function mirror_(d){
  const keep = [];
  Object.keys(d).forEach(k => {
    const v = d[k];
    if (k.charAt(0) !== '_' && Array.isArray(v) && v.length && typeof v[0] === 'object' && v[0] !== null) keep.push('View_' + k);
  });
  const SET = settingsRows_(d);
  if (SET.length) keep.push(SETTINGS_TAB);
  deleteViewTabs_(keep);
  if (SET.length) {
    try {
      const s = sh_(SETTINGS_TAB); s.clear();
      s.getRange(1, 1, SET.length + 1, 3).setNumberFormat('@');
      s.getRange(1, 1, SET.length + 1, 3).setValues([['key', 'part', 'value (JSON)']].concat(SET));
    } catch (err) { console.error('mirror_ settings: ' + err); }
  }
  keep.filter(n => n !== SETTINGS_TAB).forEach(name => {
    try {
      const v = d[name.substring(5)];
      const cols = [...new Set(v.flatMap(o => Object.keys(o || {})))];
      const rows = [cols].concat(v.map(o => cols.map(c => cell_(o ? o[c] : null))));
      const s = sh_(name); s.clear();
      s.getRange(1, 1, rows.length, cols.length).setValues(rows);
    } catch (err) { console.error('mirror_ ' + name + ': ' + err); }
  });
}

// Rebuild {tasks:[...], trades:[...], ...} from the View_ tabs (rescue path).
// Empty cells are dropped, TRUE/FALSE stay booleans, dates/times use the text shown in the cell,
// JSON objects/arrays are parsed back.
function rebuildFromViews_(){
  const d = {_version:2, _rebuilt:true, _rebuiltAt:new Date().toISOString()};
  SpreadsheetApp.getActive().getSheets().forEach(s => {
    const n = s.getName();
    if (n.indexOf('View_') !== 0) return;
    if (n === SETTINGS_TAB) {                                   // settings rows -> back into d[key]
      const sv = s.getDataRange().getValues(), parts = {};
      for (let r = 1; r < sv.length; r++) { const k = String(sv[r][0] || ''); if (!k) continue; (parts[k] = parts[k] || []).push([Number(sv[r][1]) || 0, String(sv[r][2] == null ? '' : sv[r][2])]); }
      Object.keys(parts).forEach(k => { try { d[k] = JSON.parse(parts[k].sort((a, b) => a[0] - b[0]).map(x => x[1]).join('')); } catch (e) { console.error('settings ' + k + ': ' + e); } });
      return;
    }
    const lr = s.getLastRow(), lc = s.getLastColumn();
    if (lr < 2 || lc < 1) return;
    const rng = s.getRange(1, 1, lr, lc);
    const vals = rng.getValues(), disp = rng.getDisplayValues();
    const arr = [];
    for (let r = 1; r < lr; r++) {
      const o = {};
      for (let c = 0; c < lc; c++) {
        const key = String(vals[0][c] || '');
        if (!key) continue;
        let x = vals[r][c];
        if (x === '' || x === null) continue;
        if (x instanceof Date) x = disp[r][c];
        else if (typeof x === 'string' && (x.charAt(0) === '{' || x.charAt(0) === '[')) { try { x = JSON.parse(x); } catch (e) {} }
        o[key] = x;
      }
      if (Object.keys(o).length) arr.push(o);
    }
    d[n.substring(5)] = arr;
  });
  return d;
}


// ================= Encryption: read your data inside the Sheet =================
// The app encrypts before upload, so the Sheet only holds scrambled text.
// Menu "Life_Ledger > Read encrypted data" opens a window; you type your passphrase and it decrypts IN YOUR BROWSER.
// The passphrase and the readable data are never written to the Sheet.
function onOpen(){
  SpreadsheetApp.getUi().createMenu('🔐 Life_Ledger')
    .addItem('🔄 Refresh Life_Ledger_Data copy', 'refreshDataCopy')
    .addItem('🔓 Read encrypted data', 'showReader')
    .addItem('🧹 Delete readable View_ tabs', 'clearViews')
    .addItem('🗑 Delete readable backups', 'clearPlainBackups')
    .addItem('⏰ Turn on daily auto-backup', 'installDailyBackup')
    .addToUi();
}
// Daily safety copy (only when the data changed since the last copy). Menu: Life_Ledger > Turn on daily auto-backup (asks Google permission once).
function dailyBackup(){
  const snap = snapshot_();
  if (!snap.data || snap.records === 0) return;
  const json = JSON.stringify(snap.data);
  const last = listBackups_().filter(b => String(b.reason).indexOf('daily') === 0)[0];
  if (last) {
    const s = SpreadsheetApp.getActive().getSheetByName(last.name);
    if (s && s.getDataRange().getValues().slice(1).map(r => r[0]).join('') === json) return;   // unchanged: no duplicate
  }
  saveBackup_(snap.data, 'daily-auto');
}
function installDailyBackup(){
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'dailyBackup').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('dailyBackup').timeBased().everyDays(1).atHour(3).create();
  SpreadsheetApp.getUi().alert('Daily auto-backup is ON (about 3 AM, newest 7 kept as Backup_ tabs).');
}
function clearViews(){ const n = deleteViewTabs_([]).length; SpreadsheetApp.getUi().alert('Deleted ' + n + ' View_ tab(s).'); }
function showReader(){
  const html = HtmlService.createHtmlOutput(READER_HTML).setWidth(900).setHeight(620);
  SpreadsheetApp.getUi().showModalDialog(html, 'Life_Ledger: read encrypted data');
}
function lifeledgerGetCipher(){ const d = readData_().data; return d ? JSON.stringify(d) : ''; }   // public on purpose: called by the dialog (old format)
function lifeledgerGetRows(){ return JSON.stringify(liveRows_(readRows_(rowsSheet_())).map(r => ({c:r.c, id:r.id, p:r.p}))); }   // public on purpose: v8 records

const READER_HTML = `<!DOCTYPE html><html><head><base target="_top"><meta charset="utf-8"><style>
body{font:13px Arial,sans-serif;margin:12px;color:#222}input,select,button{font:inherit;padding:6px 8px}#out{margin-top:10px}
table{border-collapse:collapse;margin:6px 0 18px;font-size:12px}th,td{border:1px solid #ccc;padding:3px 6px;max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left}
th{background:#f1f3f4;position:sticky;top:0}.w{max-height:360px;overflow:auto}.e{color:#b00020}
</style></head><body>
<div id="login"><b>Passphrase</b> <input id="p" type="password" size="28" autofocus> <button onclick="go()">Decrypt</button> <span id="msg" class="e"></span></div>
<div id="bar" style="display:none">Table: <select id="t" onchange="show()"></select> Search: <input id="q" oninput="show()" size="20"> <button onclick="location.reload()">Lock</button></div>
<div id="out"></div>
<script>
var DATA=null;
function u(s){var b=atob(s),a=new Uint8Array(b.length);for(var i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a}
function esc(x){return String(x==null?'':x).replace(/[&<>]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;'}[c]})}
async function pass(env,keys){var kk=env.salt;if(!keys[kk]){var base=await crypto.subtle.importKey('raw',new TextEncoder().encode(document.getElementById('p').value),'PBKDF2',false,['deriveKey']);keys[kk]=await crypto.subtle.deriveKey({name:'PBKDF2',salt:u(env.salt),iterations:250000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['decrypt'])}
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:u(env.iv)},keys[kk],u(env.ct))))}
function done(){
  document.getElementById('p').value='';document.getElementById('login').style.display='none';document.getElementById('bar').style.display='block';
  var sel=document.getElementById('t');sel.innerHTML='';
  Object.keys(DATA).forEach(function(k){if(Array.isArray(DATA[k])&&DATA[k].length&&typeof DATA[k][0]==='object')sel.add(new Option(k+' ('+DATA[k].length+')',k))});
  show();
}
function go(){
  var m=document.getElementById('msg');m.textContent='Working...';
  google.script.run.withFailureHandler(function(e){m.textContent=String(e)}).withSuccessHandler(async function(txt){
    try{
      var rows=JSON.parse(txt||'[]'),keys={};
      if(rows.length){
        DATA={};
        for(var i=0;i<rows.length;i++){
          var o=JSON.parse(rows[i].p);if(o&&o._enc)o=await pass(o,keys);
          if(rows[i].c.charAt(0)==='_')continue;
          (DATA[rows[i].c]=DATA[rows[i].c]||[]).push(o);
        }
        return done();
      }
      google.script.run.withFailureHandler(function(e){m.textContent=String(e)}).withSuccessHandler(async function(t2){
        try{
          if(!t2){m.textContent='Sheet is empty.';return}
          var env=JSON.parse(t2);
          DATA=env._enc?await pass(env,keys):env;
          done();
        }catch(e){m.textContent='Wrong passphrase or damaged data'}
      }).lifeledgerGetCipher();
    }catch(e){m.textContent='Wrong passphrase or damaged data'}
  }).lifeledgerGetRows();
}
document.getElementById('p').addEventListener('keydown',function(e){if(e.key==='Enter')go()});
function show(){
  var k=document.getElementById('t').value,q=document.getElementById('q').value.toLowerCase(),rows=(DATA&&DATA[k])||[];
  var cols=[];rows.forEach(function(o){Object.keys(o||{}).forEach(function(c){if(cols.indexOf(c)<0)cols.push(c)})});
  var h='<div class="w"><table><tr>'+cols.map(function(c){return'<th>'+esc(c)+'</th>'}).join('')+'</tr>',n=0;
  rows.forEach(function(o){
    var cells=cols.map(function(c){var v=o[c];return v&&typeof v==='object'?JSON.stringify(v):v});
    if(q&&cells.join(' ').toLowerCase().indexOf(q)<0)return;
    if(n++>=500)return;
    h+='<tr>'+cells.map(function(v){return'<td title="'+esc(v)+'">'+esc(v)+'</td>'}).join('')+'</tr>';
  });
  document.getElementById('out').innerHTML=h+'</table></div><div>'+Math.min(n,500)+' of '+n+' rows shown</div>';
}
</script></body></html>`;
