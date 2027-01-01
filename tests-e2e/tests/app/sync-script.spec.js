// Code.gs (Google Apps Script) run in Node against an in-memory spreadsheet. No browser, no Google account.
const { test, expect } = require('@playwright/test');
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(process.env.APP_DIR || path.resolve(__dirname, '../../..'), 'Code.gs'), 'utf8');
const TOKEN = 'test-token-1234567890';

function load(token = TOKEN) {
  const sheets = new Map();
  const sheet = name => {
    const g = [];
    const lastRow = () => { for (let i = g.length; i > 0; i--) if ((g[i - 1] || []).some(v => v !== '' && v != null)) return i; return 0; };
    const range = (r, c, h = 1, w = 1) => {
      const api = {
        getValues: () => Array.from({ length: h }, (_, i) => Array.from({ length: w }, (_, j) => g[r - 1 + i]?.[c - 1 + j] ?? '')),
        getValue: () => api.getValues()[0][0],
        setValues: v => { v.forEach((row, i) => row.forEach((x, j) => { (g[r - 1 + i] ||= [])[c - 1 + j] = x; })); return api; },
        setValue: v => api.setValues([[v]]),
        clearContent: () => api.setValues(Array.from({ length: h }, () => Array(w).fill(''))),
        setNumberFormat: () => api,
      };
      return api;
    };
    return { getName: () => name, getRange: range, getLastRow: lastRow, getMaxRows: () => 1e5, getMaxColumns: () => 20,
      getDataRange: () => range(1, 1, Math.max(1, lastRow()), Math.max(1, ...g.map(x => (x || []).length))),
      insertRowsAfter() {}, setFrozenRows() {}, clear() { g.length = 0; } };
  };
  const ss = {
    getSheetByName: n => sheets.get(n) || null,
    insertSheet: n => { const s = sheet(n); sheets.set(n, s); return s; },
    getSheets: () => [...sheets.values()],
    deleteSheet: s => sheets.delete(s.getName()),
  };
  const ctx = vm.createContext({
    console: { log() {}, error() {} },
    SpreadsheetApp: { getActive: () => ss, flush() {} },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ text: t, setMimeType() { return this; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    CacheService: { getScriptCache: () => ({ get: () => null, put() {}, remove() {} }) },
    Utilities: { formatDate: () => '20260101_000000' },
    Session: { getScriptTimeZone: () => 'UTC' },
  });
  vm.runInContext(src.replace("'CHANGE_THIS_TO_YOUR_OWN_SECRET';", `'${token}';`), ctx);
  const post = body => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify({ token, ...body }) } }).text);
  return { ctx, post, sheets };
}
const change = (id, text, extra = {}) => ({ c: 'tasks', id, p: JSON.stringify({ id, title: text }), u: '2026-01-01', ...extra });

test('placeholder token is refused', () => {
  expect(load('CHANGE_THIS_TO_YOUR_OWN_SECRET').post({ action: 'rows_full' }).ok).toBe(false);
});
test('wrong token is refused', () => {
  expect(load().post({ token: 'wrong', action: 'rows_full' })).toMatchObject({ ok: false, error: 'bad token' });
});
test('push then pull a record', () => {
  const s = load();
  expect(s.post({ action: 'rows', changes: [change('a', 'one')] })).toMatchObject({ ok: true, rev: 1 });
  expect(s.post({ action: 'rows_full' }).rows).toHaveLength(1);
});
test('stale edit is reported as a conflict', () => {
  const s = load();
  s.post({ action: 'rows', changes: [change('a', 'one')] });
  s.post({ action: 'rows', changes: [change('a', 'two', { br: 1 })] });
  const r = s.post({ action: 'rows', changes: [change('a', 'old', { br: 1 })] });
  expect(r.conflicts).toEqual(['tasks|a']);
  expect(r.rows[0].p).toContain('two');
});
test('delete removes the live record', () => {
  const s = load();
  s.post({ action: 'rows', changes: [change('a', 'one')] });
  s.post({ action: 'rows', changes: [{ c: 'tasks', id: 'a', del: 1, br: 1 }] });
  expect(s.post({ action: 'rows_full' }).rows).toHaveLength(0);
});
test('wipe makes a backup, restore brings data back', () => {
  const s = load();
  s.post({ action: 'rows', changes: [change('a', 'one')] });
  const w = s.post({ action: 'wipe' });
  expect(w).toMatchObject({ ok: true, wiped: true, backedUpRecords: 1 });
  expect(s.post({ action: 'rows_full' }).rows).toHaveLength(0);
  expect(s.post({ action: 'backups' }).backups).toHaveLength(1);
  expect(s.post({ action: 'restore', name: w.backup }).ok).toBe(true);
  expect(s.post({ action: 'rows_full' }).rows).toHaveLength(1);
});
