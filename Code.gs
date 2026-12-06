// LifeOS Cloud Sync v4 — paste into Google Sheet > Extensions > Apps Script
// IMPORTANT: after pasting, click Deploy > Manage deployments > (pencil) > Version: "New version" > Deploy.
// Saving the code alone does NOT update the live /exec URL.
//
// v4 adds:  * Wipe now saves a full backup tab (Backup_YYYYMMDD_HHMMSS) BEFORE deleting anything
//           * Restore from any backup (list + restore actions)
//           * Import can rebuild data from the View_ tabs if LifeOS_Data was cleared
const TOKEN = 'CHANGE_THIS_TO_YOUR_OWN_SECRET';   // same secret goes in LifeOS Settings
const CHUNK = 40000;                               // cell limit is 50k chars
const VERSION = 4;                                 // app checks this to detect an outdated deployment
const DATA_SHEET = 'LifeOS_Data';
const BACKUP_PREFIX = 'Backup_';
const KEEP_BACKUPS = 10;                           // newest N backups are kept, older ones auto-deleted

function sh_(n){ const ss = SpreadsheetApp.getActive(); return ss.getSheetByName(n) || ss.insertSheet(n); }
function out_(o){ o.v = VERSION; return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function doGet(e){
  try {
    const p = (e && e.parameter) || {};
    if (p.token !== TOKEN) return out_({ok:false, error:'bad token'});

    // list backups
    if (p.action === 'backups') return out_({ok:true, backups:listBackups_()});

    // rebuild data from View_ tabs (used when LifeOS_Data is empty / wiped but View_ tabs still hold records)
    if (p.action === 'views') {
      const d = rebuildFromViews_();
      return out_({ok:true, records:countRecords_(d), updatedAt:readData_().ts, data:d});
    }

    const cur = readData_();
    const ts = cur.ts;
    if (p.since && Number(p.since) !== 0 && Number(p.since) === ts) return out_({ok:true, unchanged:true, updatedAt:ts});
    const viewTabs = SpreadsheetApp.getActive().getSheets().filter(s => s.getName().indexOf('View_') === 0).length;
    return out_({ok:true, updatedAt:ts, viewTabs:viewTabs, data:cur.data});
  } catch (err) { return out_({ok:false, error:String(err)}); }
}

function doPost(e){
  let lock;
  try {
    const b = JSON.parse(e.postData.contents);
    if (b.token !== TOKEN) return out_({ok:false, error:'bad token'});
    lock = LockService.getScriptLock(); lock.waitLock(20000);

    // ---- WIPE: back up everything first, then reset the spreadsheet ----
    if (b.action === 'wipe') {
      const snap = snapshot_();
      let backup = null;
      if (snap.records > 0) backup = saveBackup_(snap.data, 'before-wipe');   // throws on failure -> nothing is wiped
      const ts = Date.now();
      // marker payload: other devices that sync later will see the sheet was wiped
      writeData_({_version:2, _wiped:true, _wipedAt:new Date(ts).toISOString()}, ts);
      const deleted = deleteViewTabs_([]);
      SpreadsheetApp.flush();
      return out_({ok:true, updatedAt:ts, wiped:true, deletedTabs:deleted, backup:backup, backedUpRecords:snap.records});
    }

    // ---- RESTORE a backup tab into the live data ----
    if (b.action === 'restore') {
      const r = restore_(String(b.name || ''));
      SpreadsheetApp.flush();
      return out_({ok:true, updatedAt:r.updatedAt, restored:r.name, data:r.data});
    }

    // ---- normal upload ----
    if (!b.data) return out_({ok:false, error:'no data in request'});
    const ts = Date.now();
    writeData_(b.data, ts);
    mirror_(b.data);
    SpreadsheetApp.flush();
    return out_({ok:true, updatedAt:ts});
  } catch (err) {
    return out_({ok:false, error:String(err)});
  } finally { if (lock) { try { lock.releaseLock(); } catch (x) {} } }
}

// ---------- data sheet helpers ----------
function readData_(){
  const rows = sh_(DATA_SHEET).getDataRange().getValues();
  const ts = Number(rows[0] && rows[0][1]) || 0;
  const json = rows.slice(1).map(r => r[0]).join('');
  return {ts:ts, data: json ? JSON.parse(json) : null};
}

function fillChunks_(s, data, ts){
  const json = JSON.stringify(data);
  const chunks = [];
  for (let i = 0; i < json.length; i += CHUNK) chunks.push([json.substr(i, CHUNK)]);
  s.clear();
  s.getRange(1, 1, chunks.length + 1, 2).setNumberFormat('@');
  s.getRange(1, 1, 1, 2).setValues([['updatedAt', String(ts)]]);
  s.getRange(2, 1, chunks.length, 1).setValues(chunks);
}
function writeData_(data, ts){ fillChunks_(sh_(DATA_SHEET), data, ts); }

function countRecords_(d){
  if (!d || typeof d !== 'object') return 0;
  return Object.keys(d).reduce((n, k) => n + ((k.charAt(0) !== '_' && Array.isArray(d[k])) ? d[k].length : 0), 0);
}

// Best available copy of what is in the sheet right now:
// LifeOS_Data if it has records, otherwise rebuilt from View_ tabs, otherwise nothing.
function snapshot_(){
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
  // keep only the newest KEEP_BACKUPS
  listBackups_().slice(KEEP_BACKUPS).forEach(b => { const x = ss.getSheetByName(b.name); if (x) ss.deleteSheet(x); });
  return name;
}

function restore_(name){
  const s = SpreadsheetApp.getActive().getSheetByName(name);
  if (!s || name.indexOf(BACKUP_PREFIX) !== 0) throw new Error('backup not found: ' + name);
  const json = s.getDataRange().getValues().slice(1).map(r => r[0]).join('');
  if (!json) throw new Error('backup is empty');
  const data = JSON.parse(json);
  const snap = snapshot_();                                   // protect whatever is there now
  if (snap.records > 0) saveBackup_(snap.data, 'before-restore');
  const ts = Date.now();
  writeData_(data, ts);
  mirror_(data);
  return {updatedAt:ts, data:data, name:name};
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

// Human-readable view-only tabs (View_tasks, View_trades ...).
function mirror_(d){
  const keep = [];
  Object.keys(d).forEach(k => {
    const v = d[k];
    if (Array.isArray(v) && v.length && typeof v[0] === 'object' && v[0] !== null) keep.push('View_' + k);
  });
  deleteViewTabs_(keep);
  keep.forEach(name => {
    try {
      const v = d[name.substring(5)];
      const cols = [...new Set(v.flatMap(o => Object.keys(o || {})))];
      const rows = [cols].concat(v.map(o => cols.map(c => {
        const x = o ? o[c] : null;
        if (x == null) return '';
        const t = typeof x === 'object' ? JSON.stringify(x) : x;
        return (typeof t === 'string' && t.length > 49000) ? t.substr(0, 49000) : t;
      })));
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
