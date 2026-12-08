/* Life Ledger AI engine layer (window.LLAI)
   One API, three interchangeable engines, chosen automatically per device and verified with a smoke test:
     cpu  = llama.cpp in WebAssembly (wllama) + Gemma 3 270M GGUF   -> works on phones (no WebGPU needed), also desktop
     gpu  = MediaPipe LLM + Gemma 3 270M .task (WebGPU)             -> fast on desktop
     e2b  = LiteRT-LM JS + Gemma 4 E2B (WebGPU)                     -> future / high-end upgrade (big download)
   'auto' order: desktop with WebGPU = gpu, cpu ; phone or no WebGPU = cpu, gpu.
   An engine that fails to load OR fails its smoke test is remembered as "bad on this device" for 14 days and skipped.
   UPGRADE LATER: edit MODELS below (new url / new id) or call LLAI.register(id, {...}). Nothing else needs to change. */
(() => {
'use strict';
const CDN = 'https://cdn.jsdelivr.net/npm/';
const VER = { mediapipe: '@0.10.30', wllama: '@2.4.0', litertlm: '@0.20.1' };   // pinned: engine files download once and API changes cannot break the app
const MODELS = {
  cpu: { engine: 'wllama', label: 'Gemma 3 270M · CPU', file: 'll-model.gguf', ext: 'gguf', mb: 278,
         url: 'https://huggingface.co/unsloth/gemma-3-270m-it-GGUF/resolve/main/gemma-3-270m-it-Q8_0.gguf' },
  gpu: { engine: 'mediapipe', label: 'Gemma 3 270M · WebGPU', file: 'll-model.task', ext: 'task', mb: 276,
         url: 'https://huggingface.co/litert-community/gemma-3-270m-it/resolve/main/gemma3-270m-it-q8-web.task' },
  lrt: { engine: 'litertlm', label: 'Gemma 3 270M · LiteRT-LM (experimental)', file: 'll-model-270m.litertlm', ext: 'litertlm', mb: 304,
         url: 'https://huggingface.co/litert-community/gemma-3-270m-it/resolve/main/gemma3-270m-it-q8.litertlm' },   // gated: needs token or file import
  e2b: { engine: 'litertlm', label: 'Gemma 4 E2B · WebGPU', file: 'll-model.litertlm', ext: 'litertlm', mb: 2500,
         url: 'https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm/resolve/main/gemma-4-E2B-it-gpu.litertlm' }
};
const CACHE = 'll-llai-models', BAD_DAYS = 14;
const ls = { get: k => { try { return localStorage.getItem('llai_' + k); } catch { return null; } },
             set: (k, v) => { try { localStorage.setItem('llai_' + k, v); } catch {} },
             del: k => { try { localStorage.removeItem('llai_' + k); } catch {} } };
const H = { status: () => {}, progress: () => {} };
const S = { id: null, h: null, ctx: 1024, loading: null, busy: false, epoch: 0, net: null, gen: null };

/* ───────────── helpers ───────────── */
function fmtErr(e) {
  const one = x => (x && x.message) || (x && x.constructor && x.constructor.name !== 'Object' ? x.constructor.name : '') || String(x);
  let t = Array.isArray(e) ? [...new Set(e.map(one))].join(', ') : one(e);
  if (/GPU(Internal|Validation|OutOfMemory)?Error/i.test(t) || /WebGPU|GPUDevice|device lost/i.test(t)) t = 'WebGPU driver error on this device (' + t.slice(0, 80) + ')';
  return t || 'unknown error';
}
async function caps() {
  const c = { mobile: /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent), gpu: false, f16: false, bufMB: 0, ram: navigator.deviceMemory || 0, info: '' };
  try { const a = navigator.gpu && await navigator.gpu.requestAdapter();
    if (a) { c.gpu = true; c.f16 = a.features.has('shader-f16'); c.bufMB = Math.round(a.limits.maxStorageBufferBindingSize / 1048576);
      const i = a.info || {}; c.info = [i.vendor, i.architecture, i.description].filter(Boolean).join(' '); } } catch {}
  return c;
}
const isBad = id => { const t = +ls.get('bad2_' + id); return t && Date.now() - t < BAD_DAYS * 864e5; };
const markBad = id => { ls.set('bad2_' + id, Date.now()); ls.del('ok2_' + id); };
function order(c) {
  let o = (c.mobile || !c.gpu) ? ['cpu', 'gpu'] : ['gpu', 'cpu'];
  if (!c.gpu) o = o.filter(x => x !== 'gpu');
  const ok = o.filter(id => !isBad(id));
  return ok.length ? ok : o;                                  // if everything was flagged, try again
}

/* ───────────── model storage: OPFS, falls back to Cache Storage ───────────── */
async function stored(name) {
  try { const r = await navigator.storage.getDirectory(); const f = await (await r.getFileHandle(name)).getFile(); if (f.size > 1048576) return f; } catch {}
  try { const m = await (await caches.open(CACHE)).match('/' + name); if (m) { const b = await m.blob(); if (b.size > 1048576) return b; } } catch {}
  return null;
}
async function store(name, stream, total, prog) {
  let got = 0; const rd = stream.getReader();
  let fh = null; try { fh = await (await navigator.storage.getDirectory()).getFileHandle(name, { create: true }); } catch {}
  if (fh && typeof fh.createWritable === 'function') {
    const w = await fh.createWritable();
    try { for (;;) { const { done, value } = await rd.read(); if (done) break; await w.write(value); got += value.byteLength; prog && prog(got, total); }
      if (total && got < total) throw new Error('Download was cut off, please retry');
      await w.close(); }
    catch (e) { try { await w.abort(); } catch {} throw e; }
    return;
  }
  const counted = new ReadableStream({ async pull(c) { const { done, value } = await rd.read(); if (done) { c.close(); return; } got += value.byteLength; prog && prog(got, total); c.enqueue(value); } });
  await (await caches.open(CACHE)).put('/' + name, new Response(counted));
}
const progress = (got, total) => { H.progress(total ? got / total * 100 : 30); H.status('Downloading ' + (got / 1048576).toFixed(0) + (total ? ' / ' + (total / 1048576).toFixed(0) : '') + ' MB…'); };
async function download(url, name, token) {
  H.status('Connecting…');
  S.net = new AbortController();
  let host = ''; try { const u = new URL(url); if (u.protocol === 'https:') host = u.hostname; } catch {}
  const hfOk = /(^|\.)(huggingface\.co|hf\.co)$/i.test(host);                 // the HF token is only ever sent to Hugging Face, never to a custom URL
  const r = await fetch(url, { signal: S.net.signal, headers: token && hfOk ? { Authorization: 'Bearer ' + token } : {} });
  if (r.status === 401 || r.status === 403) throw new Error('HTTP ' + r.status + ': file is gated. Accept the licence on Hugging Face and paste an hf_ token, or import the file from your device.');
  if (!r.ok) throw new Error('Download failed (HTTP ' + r.status + ')');
  await store(name, r.body, +r.headers.get('content-length') || 0, progress);
  H.progress(0);
}

/* ───────────── prompt shaping (small models: keep it short) ───────────── */
function norm(messages) {
  const sys = messages.filter(m => m.role === 'system').map(m => String(m.content)).join('\n');
  let rest = messages.filter(m => m.role !== 'system').map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content) }));
  while (rest.length && rest[0].role !== 'user') rest.shift();
  return { sys, rest: rest.length ? rest : [{ role: 'user', content: '' }] };
}
function fit(messages, ctxTokens, reserve = 220) {
  const budget = Math.max(300, Math.floor((ctxTokens - reserve - 40) * 3.2));      // chars; leaves room for the answer
  let { sys, rest } = norm(messages);
  const last = { role: 'user', content: rest[rest.length - 1].content.slice(0, 1200) };
  let hist = rest.slice(0, -1).slice(-2).map(m => ({ role: m.role, content: m.content.slice(0, 240) }));
  if (hist.length && hist[0].role !== 'user') hist.shift();
  const len = () => sys.length + [...hist, last].reduce((n, m) => n + m.content.length + 30, 0);
  if (len() > budget) hist = [];
  if (len() > budget) sys = sys.slice(0, Math.max(120, budget - last.content.length - 60)) + '\nReply briefly.';
  const msgs = [...hist, last];
  msgs[0] = { role: 'user', content: (sys ? sys + '\n\n' : '') + msgs[0].content };      // Gemma has no system role
  return msgs;
}
const toGemma = msgs => msgs.map(m => `<start_of_turn>${m.role === 'assistant' ? 'model' : 'user'}\n${m.content}<end_of_turn>\n`).join('') + '<start_of_turn>model\n';
const sane = t => { t = String(t || '').trim(); if (!t) return false; const a = (t.match(/[A-Za-z]/g) || []).length; return a / t.length >= 0.4 && !/[\u3000-\u9fff]/.test(t); };

/* ───────────── engine adapters: each returns { ctx, gen(msgs, {onToken,maxTokens}), close() } ───────────── */
const ADAPT = {
  async mediapipe(src) {
    if (!navigator.gpu) throw new Error('No WebGPU in this browser');
    const base = CDN + '@mediapipe/tasks-genai' + VER.mediapipe;
    const mod = await import(base + '/+esm'), fs = await mod.FilesetResolver.forGenAiTasks(base + '/wasm');
    let llm = null, ctx = 0, err = null;
    for (const mt of [1024, 512]) {
      try { llm = await mod.LlmInference.createFromOptions(fs, { baseOptions: { modelAssetBuffer: src.stream().getReader() }, maxTokens: mt, temperature: 0.4, topK: 40 }); ctx = mt; break; }
      catch (e) { err = e; }
    }
    if (!llm) throw err;
    return { ctx, close() { try { llm.close(); } catch {} },
      gen: (msgs, o) => new Promise((res, rej) => { let out = '';
        try { const p = llm.generateResponse(toGemma(msgs), (part, done) => { out += part; o.onToken && o.onToken(out); if (done) res(out); });
              if (p && typeof p.then === 'function') p.then(() => res(out), rej); } catch (e) { rej(e); } }) };
  },
  async wllama(src) {
    const base = CDN + '@wllama/wllama' + VER.wllama + '/esm/';
    const { Wllama } = await import(base + 'index.js');
    const w = new Wllama({ 'single-thread/wllama.wasm': base + 'single-thread/wllama.wasm', 'multi-thread/wllama.wasm': base + 'multi-thread/wllama.wasm' });
    const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent), cores = navigator.hardwareConcurrency || 4, ctx = mobile ? 2048 : 4096;
    // multi-thread only works when the page is cross-origin isolated (sw.js now enables that); otherwise wllama quietly uses 1 thread
    await w.loadModel([src], { n_ctx: ctx, n_batch: 512, n_threads: mobile ? Math.min(3, Math.max(1, cores >> 1)) : Math.max(2, Math.min(6, cores - 2)) });
    return { ctx, close() { try { w.exit(); } catch {} },
      // wllama 2.x signature is (messages, options) and it returns the text
      async gen(msgs, o) {
        let part = '';
        try {
          return await w.createChatCompletion(msgs, { nPredict: o.maxTokens || 160, abortSignal: o.signal, useCache: true,     // useCache: reuse the already-read start of the prompt
            sampling: { temp: o.temp == null ? 0.4 : o.temp, top_k: 40, penalty_repeat: 1.1 },
            onNewToken: (token, piece, text) => { part = text; o.onToken && o.onToken(text); } });
        } catch (err) { if (o.signal && o.signal.aborted) return part; throw err; }       // Stop button: keep what was written
      } };
  },
  async litertlm(src) {
    if (!navigator.gpu) throw new Error('No WebGPU in this browser');
    const { Engine } = await import(CDN + '@litert-lm/core' + VER.litertlm + '/+esm');
    const eng = await Engine.create({ model: src, mainExecutorSettings: { maxNumTokens: 4096 } });
    return { ctx: 4096, close() { try { eng.delete(); } catch {} },
      async gen(msgs, o) {
        const conv = await eng.createConversation({ preface: { messages: msgs.slice(0, -1) } }); let out = '';
        for await (const ch of conv.sendMessageStreaming(msgs[msgs.length - 1].content)) { out += (ch.content && ch.content[0] && ch.content[0].text) || ''; o.onToken && o.onToken(out); }
        try { conv.delete && conv.delete(); } catch {}
        return out;
      } };
  }
};

/* ───────────── public API ───────────── */
function abort() { try { S.gen && S.gen.abort(); } catch {} }
async function close() { const h = S.h; S.h = null; S.id = null; try { h && await h.close(); } catch {} }
async function unload() {            // also cancels a running download, load or answer
  S.epoch++; try { S.net && S.net.abort(); } catch {} try { S.gen && S.gen.abort(); } catch {}
  S.loading = null; await close();
}
const alive = epoch => { if (epoch !== S.epoch) throw new Error('Cancelled'); };
async function start(id, opt, explicit, epoch) {
  const m = MODELS[id]; H.status('Preparing ' + m.label + '…');
  let src = await stored(m.file);
  if (!src) {
    try { await download((explicit && opt.url) || m.url, m.file, opt.token); src = await stored(m.file); if (!src) throw new Error('Could not save the model (storage full or private window?)'); }
    catch (e) { e.network = true; throw e; }              // not the engine's fault: do not flag it as bad
  }
  alive(epoch);
  H.status('Starting ' + m.label + '…');
  const h = await ADAPT[m.engine](src, m);
  if (epoch !== S.epoch) { try { h.close(); } catch {} alive(epoch); }
  S.h = h; S.id = id; S.ctx = h.ctx;
  if (ls.get('ok2_' + id) !== '1') {                                   // verify once, then never spend CPU on it again
    H.status('Testing ' + m.label + '…');
    const t = await h.gen(fit([{ role: 'user', content: 'Reply with only the word: OK' }], S.ctx), { maxTokens: 12 });
    alive(epoch);
    if (!sane(t)) throw new Error('model output looked corrupted');
    ls.set('ok2_' + id, '1');
  }
  H.status('Ready: ' + m.label);
}
async function load(choice = 'auto', opt = {}) {
  if (S.h && (choice === 'auto' || choice === S.id)) return S.id;
  if (S.loading) return S.loading;
  await close();
  const epoch = S.epoch;
  const job = (async () => {
    const c = await caps(); let plan = choice === 'auto' ? order(c) : [choice]; const errs = [];
    // the WebGPU .task file is gated on Hugging Face: only try it automatically if it can actually be obtained
    if (choice === 'auto' && !opt.token && !await stored(MODELS.gpu.file)) plan = ['cpu'];
    for (const id of plan) {
      if (!MODELS[id]) { errs.push('unknown engine ' + id); continue; }
      try { await start(id, opt, choice !== 'auto', epoch); return id; }
      catch (e) { alive(epoch); errs.push(MODELS[id].label + ': ' + fmtErr(e)); await close(); if (choice === 'auto' && !e.network) markBad(id); }
    }
    throw new Error(errs.join('  |  ') || 'No usable AI engine on this device');
  })();
  S.loading = job;
  try { return await job; } finally { if (S.loading === job) S.loading = null; }
}
async function generate(messages, o = {}) {
  if (!S.h) throw new Error('AI engine not loaded');
  if (S.busy) throw new Error('Still answering the last question…');
  S.busy = true; S.gen = new AbortController();
  try { return String(await S.h.gen(fit(messages, S.ctx, o.maxTokens || 160), { onToken: o.onToken, maxTokens: o.maxTokens || 160, temp: o.temp, signal: S.gen.signal }) || '').trim(); }
  catch (e) { throw new Error(fmtErr(e)); }
  finally { S.busy = false; }
}
async function importFile(file) {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  let id = Object.keys(MODELS).find(k => MODELS[k].ext === ext);
  if (ext === 'litertlm') id = /270m/i.test(file.name) ? 'lrt' : 'e2b';
  if (!id) throw new Error('Unsupported file type .' + ext + ' (use .gguf, .task or .litertlm)');
  H.status('Saving ' + file.name + '…'); await store(MODELS[id].file, file.stream(), file.size, progress); H.progress(0);
  return id;
}
async function saved(choice = 'auto') {      // is a model already stored on this device? (never loads or downloads)
  const ids = choice === 'auto' ? Object.keys(MODELS) : [choice];
  for (const id of ids) { if (!MODELS[id]) continue; const f = await stored(MODELS[id].file); if (f) return { id, label: MODELS[id].label, mb: f.size / 1048576 }; }
  return null;
}
async function info() {
  const c = await caps(), L = [];
  for (const id in MODELS) { const f = await stored(MODELS[id].file); L.push((f ? '✅ ' : '⬇️ ') + MODELS[id].label + (f ? ' · ' + (f.size / 1048576).toFixed(0) + ' MB stored' : ' · not downloaded (~' + MODELS[id].mb + ' MB)') + (isBad(id) ? ' · ⚠️ failed on this device' : '')); }
  L.push('Speed: ' + (self.crossOriginIsolated ? '✅ multi-thread ready' : '⚠️ single-thread (reload the app once after updating to enable multi-thread)'));
  L.push('Device: ' + (c.mobile ? 'phone' : 'desktop') + ' · WebGPU ' + (c.gpu ? 'yes' + (c.bufMB ? ' (buffer ' + c.bufMB + ' MB)' : '') : 'no') + (S.id ? ' · active: ' + MODELS[S.id].label : ''));
  return L.join('\n');
}
async function selfTest(opt = {}) {
  const out = [await info()];
  try { const id = await load(opt.choice || 'auto', opt); out.push('Engine ' + MODELS[id].label + ' loaded and passed its smoke test.');
    out.push('Reply: ' + await generate([{ role: 'user', content: 'Say hello in one short sentence.' }], { maxTokens: 40 })); }
  catch (e) { out.push('FAILED: ' + fmtErr(e)); }
  return out.join('\n');
}
async function deleteAll() {
  try { const r = await navigator.storage.getDirectory(); for (const id in MODELS) try { await r.removeEntry(MODELS[id].file); } catch {} } catch {}
  try { await caches.delete(CACHE); } catch {}
  resetBad();
}
function resetBad() { for (const id in MODELS) { ls.del('bad2_' + id); ls.del('ok2_' + id); } }
function register(id, def) { MODELS[id] = def; }

window.LLAI = { MODELS, saved, abort, load, unload, generate, importFile, info, selfTest, deleteAll, resetBad, register, caps, hooks: H,
  get loaded() { return !!S.h; }, get ctx() { return S.ctx; }, get active() { return S.id ? MODELS[S.id] : null; }, _t: { fit, norm, order, sane, toGemma, fmtErr, isBad, markBad } };
})();
