/* Life Ledger AI engine layer (window.LLAI)
   One API, three interchangeable engines, chosen automatically per device and verified with a smoke test:
     cpu  = llama.cpp in WebAssembly (wllama) + Gemma 3 270M GGUF   -> works on phones (no WebGPU needed), also desktop
     gpu  = MediaPipe LLM + Gemma 3 270M .task (WebGPU)             -> fast on desktop
     e2b  = LiteRT-LM JS + Gemma 4 E2B (WebGPU)                     -> thinking + image + audio + video + MTP speed-up (big download)
   'auto' order: desktop with WebGPU = gpu, cpu ; phone or no WebGPU = cpu, gpu.
   An engine that fails to load OR fails its smoke test is remembered as "bad on this device" for 14 days and skipped.
   UPGRADE LATER: edit MODELS below (new url / new id) or call LLAI.register(id, {...}). Nothing else needs to change. */
(() => {
'use strict';
const CDN = 'https://cdn.jsdelivr.net/npm/';
const VER = { mediapipe: '@0.10.30', wllama: '@2.4.0', wllama3: '@3.8.1', litertlm: '@0.20.1' };   // pinned: engine files download once and API changes cannot break the app
const MODELS = {
  cpu: { engine: 'wllama', label: 'Gemma 3 270M · CPU', file: 'll-model.gguf', ext: 'gguf', mb: 278,
         url: 'https://huggingface.co/unsloth/gemma-3-270m-it-GGUF/resolve/main/gemma-3-270m-it-Q8_0.gguf' },
  gpu: { engine: 'mediapipe', label: 'Gemma 3 270M · WebGPU', file: 'll-model.task', ext: 'task', mb: 276,
         url: 'https://huggingface.co/litert-community/gemma-3-270m-it/resolve/main/gemma3-270m-it-q8-web.task' },
  lrt: { engine: 'litertlm', label: 'Gemma 3 270M · LiteRT-LM (experimental)', file: 'll-model-270m.litertlm', ext: 'litertlm', mb: 304,
         url: 'https://huggingface.co/litert-community/gemma-3-270m-it/resolve/main/gemma3-270m-it-q8.litertlm' },   // gated: needs token or file import
  e2bg: { engine: 'wllama3', label: 'Gemma 4 E2B · CPU (GGUF)', file: 'll-model-e2b.gguf', ext: 'gguf', mb: 3200, rich: true, url: '' },   // import a Gemma 4 E2B .gguf (Q4_K_M ~3.2 GB); wllama 3.x knows the gemma4 architecture
  srv: { engine: 'server', label: 'Gemma 4 E2B · Phone server', file: '', ext: null, mb: 0, rich: true, noFile: true },   // no file in the browser: talks to llama-server running natively on the phone (Termux)
  e2b: { engine: 'litertlm', label: 'Gemma 4 E2B · WebGPU', file: 'll-model.litertlm', ext: 'litertlm', mb: 2500, full: true,   // full = thinking, image, audio, video, MTP
         url: 'https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm/resolve/main/gemma-4-E2B-it-web.litertlm' }
};
const CACHE = 'll-llai-models', BAD_DAYS = 14;
const ls = { get: k => { try { return localStorage.getItem('llai_' + k); } catch { return null; } },
             set: (k, v) => { try { localStorage.setItem('llai_' + k, v); } catch {} },
             del: k => { try { localStorage.removeItem('llai_' + k); } catch {} } };
const H = { status: () => {}, progress: () => {} };
if (ls.get('fix') !== 'f32-1') { for (const id in MODELS) { ls.del('bad2_' + id); ls.del('ok2_' + id); } ls.set('fix', 'f32-1'); }   // engines flagged as failed before the float32 fix get a fresh chance
const DIRECT = {};   // picked files that could not be copied into app storage: loaded straight from the file instead
const S = { id: null, h: null, ctx: 1024, loading: null, busy: false, epoch: 0, net: null, gen: null, feat: {}, key: '', stats: null, thought: '' };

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
async function stored(name, allowDirect) {
  if (allowDirect && DIRECT[name]) return DIRECT[name];
  try { const r = await navigator.storage.getDirectory(); const f = await (await r.getFileHandle(name)).getFile(); if (f.size > 1048576) return f; } catch {}
  try { const m = await (await caches.open(CACHE)).match('/' + name); if (m) { const b = await m.blob(); if (b.size > 1048576) return b; } } catch {}
  return null;
}
async function store(name, stream, total, prog) {
  try { navigator.storage?.persist?.().catch?.(() => {}); } catch (e) {}   // fire-and-forget: awaiting it can hang forever (permission prompt) and froze imports at 0 MB
  let got = 0; const rd0 = stream.getReader();
  const rd = { read: () => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('Saving stalled (no data for 30 s)')), 30000); rd0.read().then(v => { clearTimeout(t); res(v); }, e => { clearTimeout(t); rej(e); }); }) };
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
const progressWith = verb => (got, total) => { H.progress(total ? got / total * 100 : 30); H.status(verb + ' ' + (got / 1048576).toFixed(0) + (total ? ' / ' + (total / 1048576).toFixed(0) : '') + ' MB…'); };
const progress = progressWith('Downloading');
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

/* Gemma 4 E2B has a real system role and a big context: keep much more history instead of the tiny 270M budget. */
function fitRich(messages, ctxTokens, reserve = 512) {
  const budget = Math.max(1500, Math.floor((ctxTokens - reserve - 300) * 3.2));
  let { sys, rest } = norm(messages);
  const last = { role: 'user', content: rest[rest.length - 1].content.slice(0, 9000) };
  let hist = rest.slice(0, -1).slice(-8).map(m => ({ role: m.role, content: m.content.slice(0, 1500) }));
  while (hist.length && hist[0].role !== 'user') hist.shift();
  const len = () => sys.length + [...hist, last].reduce((n, m) => n + m.content.length + 30, 0);
  while (hist.length && len() > budget) hist.splice(0, 2);
  if (len() > budget) sys = sys.slice(0, Math.max(300, budget - last.content.length - 60));
  return [...(sys ? [{ role: 'system', content: sys }] : []), ...hist, last];
}
/* Thinking: the model is asked to reason inside <thinking>…</thinking> and answer inside <answer>…</answer> (same method as gemma-webchat-claude.html).
   splitThink also understands Gemma's own markers (<|channel>thought … <channel|>) and <think>…</think>, and copes with half-arrived tags while streaming. */
const THINK_INSTR = '\n\n(Before answering, reason step-by-step inside <thinking>…</thinking> tags. Keep the reasoning concise. Then give ONLY your final answer inside <answer>…</answer> tags. Always include both tags, in that order.)';
const cleanAns = t => String(t).replace(/<\/?answer>/g, '').replace(/<\/?(?:a(?:n(?:s(?:w(?:e(?:r)?)?)?)?)?)?$/, '').trim();
function splitThink(raw) {
  const s = String(raw).replace(/<\|channel>\s*thought\s*/g, '<thinking>').replace(/<channel\|>/g, '</thinking>').replace(/<think>/g, '<thinking>').replace(/<\/think>/g, '</thinking>');
  const o = s.indexOf('<thinking>');
  if (o < 0) { const t = s.trimStart(); if (t && t.length < 10 && '<thinking>'.startsWith(t)) return { thought: '', answer: '', thinking: true }; return { thought: '', answer: cleanAns(s), thinking: false }; }
  const c = s.indexOf('</thinking>', o), pre = s.slice(0, o);
  if (c < 0) {
    const body = s.slice(o + 10), a = body.indexOf('<answer>');
    if (a >= 0) return { thought: body.slice(0, a).trim(), answer: cleanAns(body.slice(a)), thinking: false };
    return { thought: body.trim(), answer: '', thinking: true };
  }
  return { thought: s.slice(o + 10, c).trim(), answer: cleanAns(pre + s.slice(c + 11)), thinking: false };
}
const chunkText = ch => { if (!ch) return ''; if (typeof ch === 'string') return ch; if (typeof ch.text === 'string') return ch.text; const c = ch.content;
  if (!c) return ''; if (typeof c === 'string') return c;
  if (Array.isArray(c)) return c.map(x => (typeof x === 'string' ? x : x && typeof x.text === 'string' ? x.text : '')).join('');
  return typeof c.text === 'string' ? c.text : ''; };

/* ───────────── engine adapters: each returns { ctx, gen(msgs, {onToken,maxTokens}), close() } ───────────── */
const ADAPT = {
  async mediapipe(src, m, opt) {
    if (!navigator.gpu) throw new Error('No WebGPU in this browser');
    const base = CDN + '@mediapipe/tasks-genai' + VER.mediapipe;
    const mod = await import(base + '/+esm'), fs = await mod.FilesetResolver.forGenAiTasks(base + '/wasm');
    let llm = null, ctx = 0, err = null;
    const phoneGpu = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);      // phone GPUs often overflow in half precision (f16) with Gemma 3 270M -> empty / garbage output, so phones compute in float32
    const known = +ls.get('mpctx') || 0;                                 // remember the biggest window this device accepted, so later loads skip failed tries
    for (const mt of (known ? [known, 1024, 512] : [2048, 1280, 1024, 512])) {
      try { llm = await mod.LlmInference.createFromOptions(fs, { baseOptions: { modelAssetBuffer: src.stream().getReader() }, maxTokens: mt, temperature: 0.3, topK: 30, ...(phoneGpu ? { forceF32: true } : {}) }); ctx = mt; ls.set('mpctx', mt); break; }
      catch (e) { err = e; ls.del('mpctx'); }
    }
    if (!llm) throw err;
    return { ctx, feat: {}, close() { try { llm.close(); } catch {} },
      gen: (msgs, o) => new Promise((res, rej) => { let out = '';
        try { const p = llm.generateResponse(toGemma(msgs), (part, done) => { out += part; o.onToken && o.onToken(out); if (done) res(out); });
              if (p && typeof p.then === 'function') p.then(() => res(out), rej); } catch (e) { rej(e); } }) };
  },
  async wllama(src, m, opt) {
    const base = CDN + '@wllama/wllama' + VER.wllama + '/esm/';
    const { Wllama } = await import(base + 'index.js');
    const w = new Wllama({ 'single-thread/wllama.wasm': base + 'single-thread/wllama.wasm', 'multi-thread/wllama.wasm': base + 'multi-thread/wllama.wasm' });
    const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent), cores = navigator.hardwareConcurrency || 4, ctx = mobile ? 2048 : 4096;
    // multi-thread only works when the page is cross-origin isolated (sw.js now enables that); otherwise wllama quietly uses 1 thread
    await w.loadModel([src], { n_ctx: ctx, n_batch: 512, n_threads: mobile ? Math.min(3, Math.max(1, cores >> 1)) : Math.max(2, Math.min(6, cores - 2)) });
    return { ctx, feat: {}, close() { try { w.exit(); } catch {} },
      // wllama 2.x signature is (messages, options) and it returns the text
      async gen(msgs, o) {
        let part = '';
        try {
          return await w.createChatCompletion(msgs, { nPredict: o.maxTokens || 160, abortSignal: o.signal, useCache: true,     // useCache: reuse the already-read start of the prompt
            sampling: { temp: o.temp == null ? 0.3 : o.temp, top_k: 30, top_p: 0.9, penalty_repeat: 1.12 },
            onNewToken: (token, piece, text) => { part = text; o.onToken && o.onToken(text); } });
        } catch (err) { if (o.signal && o.signal.aborted) return part; throw err; }       // Stop button: keep what was written
      } };
  },
  async wllama3(src, m, opt) {
    const base = CDN + '@wllama/wllama' + VER.wllama3 + '/esm/';
    const mod = await import(base + 'index.js'), { Wllama } = mod;
    let paths = null; try { paths = (await import(base + 'wasm-from-cdn.js')).default; } catch {}
    const w = new Wllama(paths || { default: base + 'wasm/wllama.wasm' });
    const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent), cores = navigator.hardwareConcurrency || 4, ctx = mobile ? 1536 : 4096;
    /* Phone freeze guard: without JSPI wllama falls back to mmap = copies the WHOLE file (3+ GB) into WASM memory => tab hangs / is killed.
       With JSPI the file is streamed from disk, so a 3 GB model is fine. Refuse early with a clear message instead of freezing. */
    const jspi = !!(WebAssembly && WebAssembly.Suspending), big = (src.size || 0) > 1.5e9;
    if (mobile && big && !(opt && opt.forceGguf)) { try { w.exit(); } catch {} throw Object.assign(new Error('Gemma 4 E2B as a .gguf is too heavy for a phone browser (' + (src.size / 1e9).toFixed(1) + ' GB must fit inside a WebAssembly tab and runs on the CPU only, so the tab freezes). Use the "Gemma 4 E2B · WebGPU" (.litertlm, 2.5 GB) engine instead: it runs on the phone GPU like the AI Edge Gallery app does. Needs Chrome on Android 12+ with WebGPU.'), { network: true }); }
    if (mobile && big && !jspi) { try { w.exit(); } catch {} throw Object.assign(new Error('This browser cannot stream a ' + (src.size / 1e9).toFixed(1) + ' GB model (no WebAssembly JSPI), so loading would freeze the phone. Update Chrome, or turn on chrome://flags "Experimental WebAssembly JSPI", or use a smaller model.'), { network: true }); }
    const t0 = Date.now(), tick = setInterval(() => H.status('Loading ' + m.label + ' into memory… ' + Math.round((Date.now() - t0) / 1000) + ' s (first load can take 1 to 3 min)'), 1000);
    let dog; const timeout = new Promise((_, rej) => { dog = setTimeout(() => rej(Object.assign(new Error('Model load timed out after 5 min (phone ran out of memory?). Close other apps/tabs, or use a smaller quant.'), { network: true })), 300000); });
    try {
      await Promise.race([ w.loadModel([src], { n_ctx: ctx, n_batch: mobile ? 128 : 512, n_ubatch: mobile ? 128 : 512, n_parallel: 1,        // n_parallel 1: default is 4 and costs extra memory
        n_threads: mobile ? Math.min(4, Math.max(2, cores >> 1)) : Math.max(2, Math.min(8, cores - 2)) }), timeout ]);
    } catch (e) { try { w.exit(); } catch {} throw e; }
    finally { clearInterval(tick); clearTimeout(dog); }
    const clean = t => /<\|channel>|<channel\|>|<think>|<thinking>/.test(t) ? (splitThink(t).answer || '') : t;      // hide Gemma 4's own thinking markers
    return { ctx, feat: {}, rich: !!m.rich, close() { try { w.exit(); } catch {} },
      async gen(msgs, o) {
        let part = '';
        try {
          const stream = await w.createChatCompletion({ messages: msgs, max_tokens: o.maxTokens || 256, stream: true,
            temperature: o.temp == null ? 0.4 : o.temp, top_k: 64, top_p: 0.95, chat_template_kwargs: { enable_thinking: false } });
          for await (const ch of stream) {
            if (o.signal && o.signal.aborted) break;
            part += (ch && ch.choices && ch.choices[0] && ch.choices[0].delta && ch.choices[0].delta.content) || '';
            o.onToken && o.onToken(clean(part));
          }
        } catch (err) { if (!(o.signal && o.signal.aborted)) throw err; }                     // Stop button: keep what was written
        return clean(part);
      } };
  },
  async server(src, m, opt) {                // OpenAI-compatible llama-server running natively on the phone (Termux): no browser memory limit, no WASM
    let base = String(opt.serverUrl || ls.get('surl') || 'http://127.0.0.1:8080').trim().replace(/\/+$/, '');
    if (!/^https?:\/\//i.test(base)) base = 'http://' + base;
    const ac = new AbortController(), to = setTimeout(() => ac.abort(), 8000);
    let modelId = '';
    try { const r = await fetch(base + '/v1/models', { signal: ac.signal });                    // any HTTP answer (even 404) proves the server is there; only a network error means it is not
      if (r.ok) { try { const j = await r.json(), d = j && j.data && j.data[0]; modelId = (d && (d.id || d.name)) || ''; } catch {} }
      else if (r.status >= 500) throw new Error('HTTP ' + r.status); }
    catch (e) { throw Object.assign(new Error('Cannot reach the phone server at ' + base + '. Open your server app (OlliteRT, llama-server ...), load Gemma 4 E2B, tap Start Server, then try again. If Chrome asks for local network access tap Allow. If it still fails the server may not allow browser (CORS) requests. (' + fmtErr(e) + ')'), { network: true }); }
    finally { clearTimeout(to); }
    const clean = t => /<\|channel>|<channel\|>|<think>|<thinking>/.test(t) ? (splitThink(t).answer || '') : t;
    return { ctx: 4096, feat: { think: true }, rich: true, close() {},
      async gen(msgs, o) {
        const think = !!o.think, body = msgs.map(x => ({ role: x.role, content: x.content }));
        if (think) { const l = body[body.length - 1]; body[body.length - 1] = { role: l.role, content: l.content + THINK_INSTR }; }
        const r = await fetch(base + '/v1/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: o.signal,
          body: JSON.stringify({ ...(modelId ? { model: modelId } : {}), messages: body, max_tokens: o.maxTokens || 512, stream: true, temperature: o.temp == null ? 0.4 : (think ? Math.max(o.temp, 0.5) : o.temp), top_k: 64, top_p: 0.95, chat_template_kwargs: { enable_thinking: false } }) });
        if (!r.ok) throw new Error('Phone server error HTTP ' + r.status + ' ' + (await r.text()).slice(0, 160));
        const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '', raw = '';
        const emit = () => {
          if (!think) { o.onToken && o.onToken(clean(raw)); return; }
          const sp = splitThink(raw); S.thought = sp.thought;
          if (sp.thought && o.onThought) o.onThought(sp.thought, sp.thinking);
          if (sp.answer) o.onToken && o.onToken(sp.answer);
        };
        S.stats = null;
        try {
          for (;;) {
            const { done, value } = await rd.read(); if (done) break;
            buf += dec.decode(value, { stream: true }); let i;
            while ((i = buf.indexOf('\n')) >= 0) {
              const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
              if (line.indexOf('data:') !== 0) continue; const d = line.slice(5).trim(); if (!d || d === '[DONE]') continue;
              try { const j = JSON.parse(d), t = j.choices && j.choices[0] && j.choices[0].delta && j.choices[0].delta.content; if (t) { raw += t; emit(); } } catch {}
            }
          }
        } catch (e) { if (!(o.signal && o.signal.aborted)) throw e; }
        if (!think) return clean(raw);
        const sp = splitThink(raw); S.thought = sp.thought;
        return sp.answer || (sp.thinking ? '' : raw.replace(/<\/?(?:thinking|answer)>/g, '').trim());
      } };
  },
  async litertlm(src, m, opt = {}) {
    if (!navigator.gpu) throw new Error('No WebGPU in this browser');
    const LM = await import(CDN + '@litert-lm/core' + VER.litertlm + '/+esm'), { Engine } = LM;
    const full = !!m.full;                                                    // Gemma 4 E2B: every capability on unless switched off
    const phone = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
    // Phone profile: image/audio encoders and the MTP drafter each need extra GPU memory; a phone shares RAM with Android, so start text-only and let the person opt in.
    const want = phone ? { v: full && opt.vision === true && opt.phoneFull === true, a: full && opt.audio === true && opt.phoneFull === true, m: full && opt.mtp === true && opt.phoneFull === true }
                       : { v: full && opt.vision !== false, a: full && opt.audio !== false, m: full && opt.mtp !== false };
    const B = LM.Backend || { CPU: 2, GPU: 3 }, SDM = LM.SpeculativeDecodingMode || { ON: 1, ADAPTIVE: 2 };
    const media = want.v || want.a, ctx = opt.ctx || (phone && full ? (media ? 3072 : 2048) : (full ? (media ? 6144 : 4096) : 4096));
    const build = (v, a, mt, plain) => {
      const o = { model: src, mainExecutorSettings: { maxNumTokens: ctx } };
      if (phone && !full && LM.ActivationDataType && LM.ActivationDataType.FLOAT32 !== undefined) o.activationDataType = LM.ActivationDataType.FLOAT32;   // same f16-overflow fix as MediaPipe, applied to every attempt incl. the plain one
      if (plain) return o;                                                    // last resort: exactly what older versions of this app used
      o.backend = B.GPU;
      if (v) { o.visionBackend = B.GPU; o.mainExecutorSettings.maxNumImages = 8; }
      if (a) o.audioBackend = B.GPU;
      if (mt) o.speculativeDecodingConfig = { mode: SDM.ADAPTIVE !== undefined ? SDM.ADAPTIVE : SDM.ON };      // ADAPTIVE = speculate only while it is really faster (planner answers are mixed text, ON can be slower on creative text)
      return o;
    };
    // Fallback ladder: drop the most likely culprit first and report exactly what ended up loaded.
    const tries = [], seen = new Set(), add = (v, a, mt, plain) => { const k = [+v, +a, +mt, +!!plain].join(''); if (!seen.has(k)) { seen.add(k); tries.push({ v, a, m: mt, plain }); } };
    add(want.v, want.a, want.m); if (want.m) add(want.v, want.a, false);
    if (want.v && want.a) { add(true, false, false); add(false, true, false); }
    if (media) add(false, false, false);
    add(false, false, false, true);
    let eng = null, got = null, lastErr = null; const dropped = [];
    for (let i = 0; i < tries.length; i++) {
      const t = tries[i], nx = tries[i + 1];
      try { eng = await Engine.create(build(t.v, t.a, t.m, t.plain)); got = t; break; }
      catch (e) { lastErr = e; eng = null; const why = fmtErr(e).slice(0, 120);
        if (nx) {                                                         // what the next attempt gives up, and why the failed one did not work
          if (t.m && !nx.m && !dropped.some(x => x.startsWith('MTP'))) dropped.push('MTP (' + why + ')');
          if (t.v && !nx.v && !dropped.some(x => x.startsWith('Image'))) dropped.push('Image/video (' + why + ')');
          if (t.a && !nx.a && !dropped.some(x => x.startsWith('Audio'))) dropped.push('Audio (' + why + ')');
        }
        await new Promise(r => setTimeout(r, 200)); }
    }
    if (!eng) throw lastErr || new Error('Engine.create failed');
    const eff = eng.settings, has = (flag, key) => !!flag && (!eff || eff[key] !== undefined);
    const feat = { vision: has(got.v, 'visionBackend'), audio: has(got.a, 'audioBackend'), mtp: has(got.m, 'speculativeDecodingConfig'), think: full, maxImages: 8, dropped };
    const ST = LM.SamplerType;
    return { ctx, feat, rich: full, close() { try { eng.delete(); } catch {} },
      async gen(msgs, o) {
        const sys = msgs.filter(x => x.role === 'system'), body = msgs.filter(x => x.role !== 'system'), last = body[body.length - 1];
        const imgs = (o.media && o.media.images) || [], aud = o.media && o.media.audio;
        if (imgs.length && !feat.vision) throw new Error('The image encoder is not loaded (' + (dropped.find(x => /^Image/.test(x)) || 'turn it on in Settings and reload the model') + ')');
        if (aud && !feat.audio) throw new Error('The audio encoder is not loaded (' + (dropped.find(x => /^Audio/.test(x)) || 'turn it on in Settings and reload the model') + ')');
        const think = !!(o.think && feat.think);
        const text = last.content + (think ? THINK_INSTR : '');
        const preface = [...sys, ...body.slice(0, -1)].map(x => ({ role: x.role, content: x.content }));
        const temp = think ? Math.max(o.temp == null ? 0.3 : o.temp, 0.5) : (o.temp == null ? 0.3 : o.temp);
        const sc = { maxOutputTokens: o.maxTokens || 512 };
        if (ST) sc.samplerParams = temp <= 0 ? { type: ST.GREEDY } : { type: ST.TOP_P, k: 40, p: 0.9, temperature: temp };
        let conv; try { conv = await eng.createConversation({ preface: { messages: preface }, sessionConfig: sc }); }
        catch (e) { conv = await eng.createConversation({ preface: { messages: preface } }); }     // sampler knobs are a bonus: never block chatting
        let payload = text;
        if (imgs.length || aud) {
          const parts = []; imgs.forEach(b => parts.push({ type: 'image', data: b })); if (aud) parts.push({ type: 'audio', data: aud });
          parts.push({ type: 'text', text: text || (imgs.length ? 'Describe what you see.' : 'Transcribe this audio, then briefly summarize it.') });
          payload = { role: 'user', content: parts };
        }
        let raw = '';
        const emit = () => {
          if (!think) { o.onToken && o.onToken(raw); return; }
          const sp = splitThink(raw); S.thought = sp.thought;
          if (sp.thought && o.onThought) o.onThought(sp.thought, sp.thinking);
          if (sp.answer) o.onToken && o.onToken(sp.answer);
        };
        S.stats = null;
        try {
          for await (const ch of conv.sendMessageStreaming(payload)) {
            if (o.signal && o.signal.aborted) { try { conv.cancel(); } catch {} break; }
            if (ch && ch.executor_stats) S.stats = ch.executor_stats;
            const t = chunkText(ch); if (t) { raw += t; emit(); }
          }
        } catch (e) { if (!(o.signal && o.signal.aborted)) throw e; }
        finally { try { conv.delete && conv.delete(); } catch {} }
        if (!think) return raw;
        const sp = splitThink(raw); S.thought = sp.thought;
        return sp.answer || (sp.thinking ? '' : raw.replace(/<\/?(?:thinking|answer)>/g, '').trim());       // never lose a reply just because the tags were skipped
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
const featKey = o => JSON.stringify([o.vision !== false, o.audio !== false, o.mtp !== false]);
const featTail = () => { const f = S.feat || {}; if (!S.h || !S.h.rich) return ''; const on = [f.think && 'thinking', f.vision && 'image+video', f.audio && 'audio', f.mtp && 'MTP'].filter(Boolean);
  return ' · ' + on.join(' · ') + (f.dropped && f.dropped.length ? ' (not loaded: ' + f.dropped.map(x => x.split(' (')[0]).join(', ') + ')' : ''); };
async function start(id, opt, explicit, epoch) {
  const m = MODELS[id]; H.status('Preparing ' + m.label + '…');
  const phone = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent), heavy = phone && !m.noFile && (m.full || m.engine === 'wllama3');
  if (heavy && ls.get('crash_' + id) === '1') { const er = new Error('The last attempt to load ' + m.label + ' crashed this browser tab (out of memory), so it is not tried again automatically. Use \u201cGemma 4 E2B \u00b7 Phone server\u201d (an Android server app such as OlliteRT) instead, or tap \u201cRetry all engines\u201d to try once more.'); er.network = true; throw er; }
  let src = m.noFile ? null : await stored(m.file, true);
  if (!m.noFile && !src && !m.url && !(explicit && opt.url)) { const er = new Error('No file yet: tap \u201cLoad model file\u201d and pick your Gemma 4 E2B .gguf'); er.network = true; throw er; }
  if (!m.noFile && !src) {
    try { await download((explicit && opt.url) || m.url, m.file, opt.token); src = await stored(m.file, true); if (!src) throw new Error('Could not save the model (storage full or private window?)'); }
    catch (e) { e.network = true; throw e; }              // not the engine's fault: do not flag it as bad
  }
  alive(epoch);
  H.status('Starting ' + m.label + '…');
  if (heavy) ls.set('crash_' + id, '1');                 // if the tab dies while loading, this stays set and the next start explains why
  let h; try { h = await ADAPT[m.engine](src, m, opt); } finally { if (heavy) ls.del('crash_' + id); }
  if (epoch !== S.epoch) { try { h.close(); } catch {} alive(epoch); }
  S.h = h; S.id = id; S.ctx = h.ctx; S.feat = h.feat || {}; S.key = featKey(opt); S.stats = null;
  if (ls.get('ok2_' + id) !== '1') {                                   // verify once, then never spend CPU on it again
    H.status('Testing ' + m.label + '…');
    const t = await h.gen(fit([{ role: 'user', content: 'Reply with only the word: OK' }], S.ctx), { maxTokens: 12 });
    alive(epoch);
    if (!sane(t)) throw new Error('model output was empty or corrupted (' + JSON.stringify(String(t || '').slice(0, 40)) + '). On phones this is usually a GPU precision problem; use Gemma 3 270M \u00b7 CPU (.gguf)');
    ls.set('ok2_' + id, '1');
  }
  H.status('Ready: ' + m.label + featTail());
}
async function load(choice = 'auto', opt = {}) {
  if (S.h && (choice === 'auto' || choice === S.id) && (!MODELS[S.id].full || featKey(opt) === S.key)) return S.id;      // E2B reloads when image / audio / MTP switches changed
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
  try {
    const rich = !!S.h.rich, base = o.maxTokens || 160;
    const mt = rich ? Math.min(Math.floor(S.ctx / 2), o.think ? Math.min(2048, base * 4 + 1024) : Math.min(1024, base * 4)) : base;     // E2B may write much longer answers than the 270M models
    const msgs = rich ? fitRich(messages, S.ctx, mt) : fit(messages, S.ctx, mt);
    return String(await S.h.gen(msgs, { onToken: o.onToken, onThought: o.onThought, think: o.think, media: o.media, maxTokens: mt, temp: o.temp, signal: S.gen.signal }) || '').trim();
  }
  catch (e) { throw new Error(fmtErr(e)); }
  finally { S.busy = false; }
}
async function importFile(file) {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (/embed/i.test(file.name)) throw new Error('"' + file.name + '" is an EmbeddingGemma (embedding / decision) model. It scores options but cannot chat, so it cannot be the assistant model. Pick a Gemma 3 270M chat file instead (.gguf works on every device; a Gemma 4 E2B .gguf is accepted too).');
  let id = Object.keys(MODELS).find(k => MODELS[k].ext === ext);
  if (ext === 'litertlm') id = /270m/i.test(file.name) ? 'lrt' : 'e2b';
  if (ext === 'gguf' && (/e2b|e4b|gemma[-_ .]?4/i.test(file.name) || file.size > 1.2e9)) id = 'e2bg';      // Gemma 4 E2B .gguf -> wllama 3 adapter (270M .gguf keeps the old one)
  if (!id) throw new Error('Unsupported file type .' + ext + ' (use .gguf, .task or .litertlm)');
  const m = MODELS[id]; delete DIRECT[m.file];
  H.status('Saving ' + file.name + ' to app storage…');
  try { await store(m.file, file.stream(), file.size, progressWith('Saving')); }
  catch (e) {                                   // quota / stalled / no OPFS: do not fail, load straight from the picked file for this session
    try { const r = await navigator.storage.getDirectory(); await r.removeEntry(m.file); } catch {}
    try { await (await caches.open(CACHE)).delete('/' + m.file); } catch {}
    DIRECT[m.file] = file; H.status('Could not keep a copy (' + fmtErr(e) + '). Using the file directly for this session…');
  }
  H.progress(0);
  return id;
}
async function saved(choice = 'auto') {      // is a model already stored on this device? (never loads or downloads)
  const ids = choice === 'auto' ? Object.keys(MODELS) : [choice];
  for (const id of ids) { if (!MODELS[id] || MODELS[id].noFile) continue; const f = await stored(MODELS[id].file); if (f) return { id, label: MODELS[id].label, mb: f.size / 1048576 }; }
  return null;
}
async function info() {
  const c = await caps(), L = [];
  for (const id in MODELS) { if (MODELS[id].noFile) { L.push('🔌 ' + MODELS[id].label + ' · no download, uses ' + (ls.get('surl') || 'http://127.0.0.1:8080')); continue; } const f = await stored(MODELS[id].file); L.push((f ? '✅ ' : '⬇️ ') + MODELS[id].label + (f ? ' · ' + (f.size / 1048576).toFixed(0) + ' MB stored' : ' · not downloaded (~' + MODELS[id].mb + ' MB)') + (isBad(id) ? ' · ⚠️ failed on this device' : '')); }
  if (S.h && S.h.rich) L.push('Gemma 4 E2B features:' + featTail().replace(/^ ·/, '') + ' · context ' + S.ctx + ' tokens');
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
  try { const r = await navigator.storage.getDirectory(); for (const id in MODELS) if (!MODELS[id].noFile) try { await r.removeEntry(MODELS[id].file); } catch {} } catch {}
  try { await caches.delete(CACHE); } catch {}
  resetBad();
}
function resetBad() { for (const id in MODELS) { ls.del('bad2_' + id); ls.del('ok2_' + id); ls.del('crash_' + id); } }
function register(id, def) { MODELS[id] = def; }


/* ───────────── media helpers (browser side): image / audio / video -> bytes the model accepts ─────────────
   image : JPEG/PNG, longest side <= 768 px            audio : 16 kHz mono WAV, first 30 s
   video : N evenly spaced JPEG frames (+ the soundtrack as audio) - Gemma 4 reads video as a sequence of pictures */
const MEDIA = {
  async image(file, maxDim = 768) {
    try {
      const bmp = await createImageBitmap(file), scale = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
      if (scale >= 1 && /^image\/(jpeg|png)$/.test(file.type)) { bmp.close(); return new Uint8Array(await file.arrayBuffer()); }
      const w = Math.max(1, Math.round(bmp.width * scale)), h = Math.max(1, Math.round(bmp.height * scale)), c = document.createElement('canvas'); c.width = w; c.height = h;
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(bmp, 0, 0, w, h); bmp.close();
      return new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9))).arrayBuffer());
    } catch { return new Uint8Array(await file.arrayBuffer()); }
  },
  wav(samples, sr) {
    const buf = new ArrayBuffer(44 + samples.length * 2), v = new DataView(buf), wr = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
    wr(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); wr(8, 'WAVE'); wr(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); wr(36, 'data'); v.setUint32(40, samples.length * 2, true);
    let o = 44; for (let i = 0; i < samples.length; i++, o += 2) { const x = Math.max(-1, Math.min(1, samples[i])); v.setInt16(o, x < 0 ? x * 0x8000 : x * 0x7fff, true); }
    return new Uint8Array(buf);
  },
  async audio(file, maxSec = 30) {                    // returns { bytes, seconds, cut }
    const AC = window.AudioContext || window.webkitAudioContext, ctx = new AC();
    try {
      const dec = await ctx.decodeAudioData(await file.arrayBuffer()), SR = 16000, use = Math.min(dec.duration, maxSec);
      const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(use * SR)), SR), src = off.createBufferSource(); src.buffer = dec; src.connect(off.destination); src.start(0);
      const r = await off.startRendering(); return { bytes: MEDIA.wav(r.getChannelData(0), SR), seconds: use, cut: dec.duration > maxSec };
    } finally { try { ctx.close(); } catch {} }
  },
  async video(file, o = {}) {                          // returns { frames:[Uint8Array], times:[s], duration, audio:{bytes,seconds,cut}|null, poster:dataURL }
    const n = Math.max(1, Math.min(8, o.frames || 6)), maxDim = o.maxDim || 512, url = URL.createObjectURL(file), v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
    const wait = (ev, ms = 20000) => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('Video ' + ev + ' timed out (this browser may not support the format)')), ms); v.addEventListener(ev, () => { clearTimeout(t); res(); }, { once: true }); v.addEventListener('error', () => { clearTimeout(t); rej(new Error('This browser cannot read that video (try MP4 or WebM)')); }, { once: true }); });
    try {
      await wait('loadedmetadata');
      const dur = isFinite(v.duration) && v.duration > 0 ? v.duration : 1, sc = Math.min(1, maxDim / Math.max(v.videoWidth || maxDim, v.videoHeight || maxDim));
      const w = Math.max(2, Math.round((v.videoWidth || maxDim) * sc)), h = Math.max(2, Math.round((v.videoHeight || maxDim) * sc)), c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
      const frames = [], times = []; let poster = '';
      for (let i = 0; i < n; i++) {
        const t = Math.min(dur - 0.05, Math.max(0, (i + 0.5) / n * dur)); const sk = wait('seeked'); v.currentTime = t; await sk;
        x.drawImage(v, 0, 0, w, h); const b = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.8));
        frames.push(new Uint8Array(await b.arrayBuffer())); times.push(Math.round(t * 10) / 10); if (!poster) poster = c.toDataURL('image/jpeg', 0.5);
      }
      let audio = null; if (file.size <= 120 * 1048576) { try { audio = await MEDIA.audio(file, o.maxAudioSec || 30); } catch {} }      // no soundtrack / undecodable: frames only
      return { frames, times, duration: dur, audio, poster };
    } finally { URL.revokeObjectURL(url); v.removeAttribute('src'); try { v.load(); } catch {} }
  }
};

window.LLAI = { MODELS, saved, abort, load, unload, generate, importFile, info, selfTest, deleteAll, resetBad, register, caps, hooks: H,
  get loaded() { return !!S.h; }, get ctx() { return S.ctx; }, get active() { return S.id ? MODELS[S.id] : null; },
  get activeId() { return S.id; }, get features() { return { ...(S.feat || {}), rich: !!(S.h && S.h.rich) }; }, get thought() { return S.thought; }, media: MEDIA,
  mtpLine() {                                                           // did speculative decoding really run? (counters arrive with the last chunk of a turn)
    if (!S.feat || !S.feat.mtp) return ''; const st = S.stats; if (!st) return '⚡ MTP on';
    const f = {}; (function walk(x) { if (!x) return; Object.entries(x.metrics || {}).forEach(([k, v]) => { f[k] = (f[k] || 0) + (Number(v) || 0); }); (x.substats || []).forEach(walk); })(st);
    const pick = re => { const k = Object.keys(f).find(n => /mtp|specul|draft/i.test(n) && re.test(n)); return k ? f[k] : null; };
    const acc = pick(/accept/i), dr = pick(/draft/i), rd = pick(/round/i), em = pick(/emit/i);
    if (![acc, dr, rd, em].some(v => v > 0)) return '⚡ MTP on (adaptive: not needed this turn)';
    return '⚡ MTP ' + (acc != null && dr ? acc + '/' + dr + ' drafted tokens accepted' : rd != null ? rd + ' rounds' : (em || acc) + ' tokens'); }, _t: { fit, norm, order, sane, toGemma, fmtErr, isBad, markBad } };
})();
