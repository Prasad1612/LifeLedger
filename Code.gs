// LifeOS Cloud Sync v6 (v5 + a View_Settings tab so settings/layout/pet/categories/MCP are visible and rescue-restorable) — paste into Google Sheet > Extensions > Apps Script
// IMPORTANT: after pasting, click Deploy > Manage deployments > (pencil) > Version: "New version" > Deploy.
// Saving the code alone does NOT update the live /exec URL.
//
// v4 adds:  * Wipe now saves a full backup tab (Backup_YYYYMMDD_HHMMSS) BEFORE deleting anything
//           * Restore from any backup (list + restore actions)
//           * Import can rebuild data from the View_ tabs if Life_Ledger_Data was cleared
const TOKEN = 'CHANGE_THIS_TO_YOUR_OWN_SECRET';   // same secret goes in LifeOS Settings
const CHUNK = 40000;                               // cell limit is 50k chars
const VERSION = 6;                                 // app checks this to detect an outdated deployment
const DATA_SHEET = 'Life_Ledger_Data';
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

    // rebuild data from View_ tabs (used when Life_Ledger_Data is empty / wiped but View_ tabs still hold records)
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
    if (b.action === 'mcp') return out_(mcpRelay_(b));       // NSE MCP relay: no lock, never touches the Sheet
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
    if (b.data._enc) deleteViewTabs_([]);            // encrypted: no readable View_ tabs (they would leak the data)
    else mirror_(b.data);
    SpreadsheetApp.flush();
    return out_({ok:true, updatedAt:ts});
  } catch (err) {
    return out_({ok:false, error:String(err)});
  } finally { if (lock) { try { lock.releaseLock(); } catch (x) {} } }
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
  if (d._enc) return 1;                              // encrypted envelope: counts as data so backups/wipe-protection still work
  return Object.keys(d).reduce((n, k) => n + ((k.charAt(0) !== '_' && Array.isArray(d[k])) ? d[k].length : 0), 0);
}

// Best available copy of what is in the sheet right now:
// Life_Ledger_Data if it has records, otherwise rebuilt from View_ tabs, otherwise nothing.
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
  // rotation: automatic daily backups keep their own 7 slots, so they can never push out a before-wipe / before-restore safety copy
  const all = listBackups_(), isDaily = b => String(b.reason).indexOf('daily') === 0;
  all.filter(isDaily).slice(7).concat(all.filter(b => !isDaily(b)).slice(KEEP_BACKUPS)).forEach(b => { const x = ss.getSheetByName(b.name); if (x) ss.deleteSheet(x); });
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
  if (data._enc) deleteViewTabs_([]); else mirror_(data);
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

// Human-readable view-only tabs (View_tasks, View_trades ...).
function mirror_(d){
  const keep = [];
  Object.keys(d).forEach(k => {
    const v = d[k];
    if (Array.isArray(v) && v.length && typeof v[0] === 'object' && v[0] !== null) keep.push('View_' + k);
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
// Menu "LifeOS > Read encrypted data" opens a window; you type your passphrase and it decrypts IN YOUR BROWSER.
// The passphrase and the readable data are never written to the Sheet.
function onOpen(){
  SpreadsheetApp.getUi().createMenu('🔐 LifeOS')
    .addItem('🔓 Read encrypted data', 'showReader')
    .addItem('🧹 Delete readable View_ tabs', 'clearViews')
    .addItem('⏰ Turn on daily auto-backup', 'installDailyBackup')
    .addToUi();
}
// Daily safety copy (only when the data changed since the last copy). Menu: LifeOS > Turn on daily auto-backup (asks Google permission once).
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
  SpreadsheetApp.getUi().showModalDialog(html, 'LifeOS: read encrypted data');
}
function lifeosGetCipher(){ const d = readData_().data; return d ? JSON.stringify(d) : ''; }   // public on purpose: called by the dialog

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
function go(){
  var m=document.getElementById('msg');m.textContent='Working...';
  google.script.run.withFailureHandler(function(e){m.textContent=String(e)}).withSuccessHandler(async function(txt){
    try{
      if(!txt){m.textContent='Sheet is empty.';return}
      var env=JSON.parse(txt);
      if(!env._enc){DATA=env}else{
        var base=await crypto.subtle.importKey('raw',new TextEncoder().encode(document.getElementById('p').value),'PBKDF2',false,['deriveKey']);
        var k=await crypto.subtle.deriveKey({name:'PBKDF2',salt:u(env.salt),iterations:250000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['decrypt']);
        DATA=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:u(env.iv)},k,u(env.ct))));
      }
      document.getElementById('p').value='';document.getElementById('login').style.display='none';document.getElementById('bar').style.display='block';
      var sel=document.getElementById('t');sel.innerHTML='';
      Object.keys(DATA).forEach(function(k){if(Array.isArray(DATA[k])&&DATA[k].length&&typeof DATA[k][0]==='object')sel.add(new Option(k+' ('+DATA[k].length+')',k))});
      show();
    }catch(e){m.textContent='Wrong passphrase or damaged data'}
  }).lifeosGetCipher();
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
