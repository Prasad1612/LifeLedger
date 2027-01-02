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
const VER = { mediapipe: '@0.10.30', wllama: '@2.4.0', wllama3: '@3.13.0', wllama3b: '@3.8.1', litertlm: '@0.20.1' };   // pinned: engine files download once and API changes cannot break the app
const MODELS = {
  cpu: { engine: 'wllama', tier: 'tiny', label: 'Gemma 3 270M · CPU', file: 'll-model.gguf', ext: 'gguf', mb: 278,
         url: 'https://huggingface.co/unsloth/gemma-3-270m-it-GGUF/resolve/main/gemma-3-270m-it-Q8_0.gguf' },
  gpu: { engine: 'mediapipe', tier: 'tiny', label: 'Gemma 3 270M · WebGPU', file: 'll-model.task', ext: 'task', mb: 276,
         url: 'https://huggingface.co/litert-community/gemma-3-270m-it/resolve/main/gemma3-270m-it-q8-web.task' },
  lrt: { engine: 'litertlm', tier: 'tiny', label: 'Gemma 3 270M · LiteRT-LM (experimental)', file: 'll-model-270m.litertlm', ext: 'litertlm', mb: 304,
         url: 'https://huggingface.co/litert-community/gemma-3-270m-it/resolve/main/gemma3-270m-it-q8.litertlm' },   // gated: needs token or file import
  /* Small models, better at agent tasks than 270M. sys = has a real system role; json = fmt 'auto' asks these for JSON */
  qwen: { engine: 'wllama3', tier: 'small', fam: 'qwen3', think: 'native', tools: 'native', sys: true, json: true, label: 'Qwen3 0.6B · CPU (GGUF)', file: 'll-model-qwen.gguf', ext: 'gguf', mb: 397,
         url: 'https://huggingface.co/unsloth/Qwen3-0.6B-GGUF/resolve/main/Qwen3-0.6B-Q4_K_M.gguf' },
  qwenl: { engine: 'litertlm', tier: 'small', fam: 'qwen3', think: 'native', tools: 'native', sys: true, label: 'Qwen3 0.6B · LiteRT-LM WebGPU (experimental)', file: 'll-model-qwen.litertlm', ext: 'litertlm', mb: 614,
         url: 'https://huggingface.co/litert-community/Qwen3-0.6B/resolve/main/Qwen3-0.6B.litertlm' },
  qwenl4: { engine: 'litertlm', tier: 'small', fam: 'qwen3', think: 'native', tools: 'native', sys: true, label: 'Qwen3 0.6B · LiteRT-LM WebGPU int4 (343 MB)', file: 'll-model-qwen4.litertlm', ext: 'litertlm', mb: 343,
         url: 'https://huggingface.co/litert-community/Qwen3-0.6B/resolve/main/Qwen3-0.6B_dynamic_wi4b32_afp32.litertlm' },
  /* family (fam) decides the chat format and the thinking markers; think: 'native' = the chat template has an on/off switch (Qwen3, Qwen3.5), 'prompt' = asked with a tag prompt */
  q35: { engine: 'wllama3', tier: 'small', fam: 'qwen35', think: 'native', tools: 'native', sys: true, json: true, label: 'Qwen3.5 0.8B · CPU (GGUF)', file: 'll-model-qwen35.gguf', ext: 'gguf', mb: 533,
         url: 'https://huggingface.co/unsloth/Qwen3.5-0.8B-GGUF/resolve/main/Qwen3.5-0.8B-Q4_K_M.gguf' },
  q35l: { engine: 'litertlm', tier: 'small', fam: 'qwen35', think: 'native', sys: true, label: 'Qwen3.5 0.8B · LiteRT-LM (import a file)', file: 'll-model-qwen35.litertlm', ext: 'litertlm', mb: 800, url: '' },
  e2bg: { engine: 'wllama3', label: 'Gemma 4 E2B · CPU (GGUF)', file: 'll-model-e2b.gguf', ext: 'gguf', mb: 3200, rich: true, url: '' },   // import a Gemma 4 E2B .gguf (Q4_K_M ~3.2 GB); wllama 3.x knows the gemma4 architecture
  srv: { engine: 'server', label: 'Gemma 4 E2B · Phone server', file: '', ext: null, mb: 0, rich: true, noFile: true },   // no file in the browser: talks to llama-server running natively on the phone (Termux)
  e2b: { engine: 'litertlm', label: 'Gemma 4 E2B · WebGPU', file: 'll-model.litertlm', ext: 'litertlm', mb: 2500, full: true,   // full = thinking, image, audio, video, MTP
         url: 'https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm/resolve/main/gemma-4-E2B-it-web.litertlm' }
};
const CACHE = 'll-llai-models', BAD_DAYS = 14;
/* wllama 3.x needs WebAssembly Memory64 (Chrome/Edge/Firefox recent; not Safari) */
const MEM64 = (() => { try { return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 5, 3, 1, 4, 1])); } catch { return false; } })();
const ls = { get: k => { try { return localStorage.getItem('llai_' + k); } catch { return null; } },
             set: (k, v) => { try { localStorage.setItem('llai_' + k, v); } catch {} },
             del: k => { try { localStorage.removeItem('llai_' + k); } catch {} } };
const H = { status: () => {}, progress: () => {} };
if (ls.get('fix') !== 'cpu-2') { for (const id in MODELS) { ls.del('bad2_' + id); ls.del('ok2_' + id); ls.del('safe_' + id); ls.del('crash_' + id); } ls.set('fix', 'cpu-2'); }   // one-time reset: earlier failures were caused by wllama 3 offloading to WebGPU   // engines flagged as failed before the float32 fix get a fresh chance
/* One-time cleanup: LFM2.5 350M, Granite 4.0 H 350M and Qwen2.5 0.5B were removed. Free their saved files and settings. */
if (ls.get('rm1') !== '1') { ls.set('rm1', '1');
  const gone = { lfm: 'll-model-lfm.gguf', lfml: 'll-model-lfm.litertlm', gran: 'll-model-granite.gguf', granl: 'll-model-granite.litertlm', q25: 'll-model-qwen25.gguf', q25t: 'll-model-qwen25.task' };
  for (const id in gone) { for (const k of ['bad2_', 'ok2_', 'safe_', 'crash_', 's_']) ls.del(k + id); if (ls.get('last') === id) ls.del('last'); }
  (async () => { try { const r = await navigator.storage.getDirectory(); for (const f of Object.values(gone)) try { await r.removeEntry(f); } catch {} } catch {}
                 try { const c = await caches.open('ll-llai-models'); for (const f of Object.values(gone)) await c.delete('/' + f); } catch {} })(); }
/* Performance profile (Settings): light = coolest / least battery, balanced = default, fast = most CPU.
   Threads beyond 4 barely speed up a 0.3 to 0.8B model but heat a phone, so even 'fast' is capped. */
const perfName = () => { const p = ls.get('perf'); return p === 'light' || p === 'fast' ? p : 'balanced'; };
function perf(mobile, cores) {
  const p = perfName(), half = Math.max(1, cores >> 1);
  if (p === 'light') return { threads: mobile ? Math.min(2, half) : Math.min(2, half), batch: mobile ? 64 : 128, ctxCap: mobile ? 1536 : 2048, extraThink: 150, name: p };
  if (p === 'fast') return { threads: mobile ? Math.min(4, Math.max(2, half)) : Math.max(2, Math.min(8, cores - 2)), batch: mobile ? 128 : 512, ctxCap: 8192, extraThink: 600, name: p };
  return { threads: mobile ? Math.min(3, half) : Math.max(2, Math.min(4, half)), batch: mobile ? 128 : 256, ctxCap: mobile ? 2048 : 4096, extraThink: mobile ? 300 : 600, name: p };
}
/* ───── Sampling: official recommendation per model, optional per-model overrides from Settings ─────
   Sources: Gemma 3 + Gemma 4 model cards (T 1.0, top-k 64, top-p 0.95), Qwen3 model card (thinking T 0.6 / p 0.95 / k 20, non-thinking T 0.7 / p 0.8 / k 20).
   top-k 0 and top-p 1 and repeat 1 mean "off". */
const OFFICIAL = {
  gemma3: { temp: 1.0, k: 64, p: 0.95, rp: 1.0 },
  gemma4: { temp: 1.0, k: 64, p: 0.95, rp: 1.0 },
  qwen3:  { temp: 0.7, k: 20, p: 0.8,  rp: 1.0, think: { temp: 0.6, k: 20, p: 0.95, rp: 1.0 } },
  qwen35: { temp: 0.7, k: 20, p: 0.8,  rp: 1.0, think: { temp: 1.0, k: 20, p: 0.95, rp: 1.0 } }
};
const famOf = id => { const m = MODELS[id] || {}; return m.fam || (id === 'e2b' || id === 'e2bg' || id === 'srv' ? 'gemma4' : 'gemma3'); };
const official = (id, think) => { const b = OFFICIAL[famOf(id)] || OFFICIAL.gemma3; return { temp: b.temp, k: b.k, p: b.p, rp: b.rp, ...(think && b.think ? b.think : {}) }; };
const userSamp = id => { try { const o = JSON.parse(ls.get('s_' + id) || 'null') || {}; const ok = (v, lo, hi) => (v == null || v === '' || !isFinite(+v) || +v < lo || +v > hi) ? null : +v;
  return { temp: ok(o.temp, 0, 2), k: ok(o.k, 0, 200), p: ok(o.p, 0.05, 1), rp: ok(o.rp, 1, 2) }; } catch { return { temp: null, k: null, p: null, rp: null }; } };
const effective = (id, think) => { const d = official(id, think), u = userSamp(id); return { temp: u.temp ?? d.temp, k: u.k ?? d.k, p: u.p ?? d.p, rp: u.rp ?? d.rp }; };
const DIRECT = {};   // picked files that could not be copied into app storage: loaded straight from the file instead
const S = { id: null, h: null, ctx: 1024, loading: null, busy: false, epoch: 0, net: null, gen: null, feat: {}, key: '', stats: null, thought: '' };

/* ───────────── helpers ───────────── */
function fmtErr(e) {
  const one = x => (typeof x === 'string' && x) || (x && x.message) || (x && typeof x.error === 'string' && x.error) || (x && typeof x.reason === 'string' && x.reason) || (x && x.type && x.type !== 'error' ? String(x.type) : '') || (x && x.constructor && x.constructor.name !== 'Object' ? x.constructor.name : '') || String(x);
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
/* Too long for the window: cut the middle (rules, skills), keep the start (who you are, pinned facts) AND the user's data, which the app puts last */
function squeeze(sys, max) {
  if (sys.length <= max) return sys;
  const i = sys.search(/\n(?:TOOL RESULTS:|DATA "|APP GUIDE:)/); if (i < 0) return sys.slice(0, max);
  const data = sys.slice(i), head = Math.min(i, max - Math.min(data.length, Math.floor(max * 0.6)));
  return sys.slice(0, head) + data.slice(0, max - head);
}
function fit(messages, ctxTokens, reserve = 220) {
  const budget = Math.max(300, Math.floor((ctxTokens - reserve - 40) * 3.2));      // chars; leaves room for the answer
  let { sys, rest } = norm(messages);
  const last = { role: 'user', content: rest[rest.length - 1].content.slice(0, 1200) };
  let hist = rest.slice(0, -1).slice(-2).map(m => ({ role: m.role, content: m.content.slice(0, 240) }));
  if (hist.length && hist[0].role !== 'user') hist.shift();
  const len = () => sys.length + [...hist, last].reduce((n, m) => n + m.content.length + 30, 0);
  if (len() > budget) hist = [];
  if (len() > budget) sys = squeeze(sys, Math.max(120, budget - last.content.length - 60)) + '\nReply briefly.';
  const msgs = [...hist, last];
  msgs[0] = { role: 'user', content: (sys ? sys + '\n\n' : '') + msgs[0].content };      // Gemma has no system role
  return msgs;
}
const toChatML = msgs => msgs.map(m => `<|im_start|>${m.role === 'system' ? 'system' : m.role === 'assistant' ? 'assistant' : 'user'}\n${m.content}<|im_end|>\n`).join('') + '<|im_start|>assistant\n';
const toGemma = msgs => msgs.map(m => `<start_of_turn>${m.role === 'assistant' ? 'model' : 'user'}\n${m.content}<end_of_turn>\n`).join('') + '<start_of_turn>model\n';
const sane = t => { t = String(t || '').trim(); if (!t) return false; const a = (t.match(/[A-Za-z]/g) || []).length; return a / t.length >= 0.4 && !/[\u3000-\u9fff]/.test(t); };

/* Gemma 4 E2B has a real system role and a big context: keep much more history instead of the tiny 270M budget. */
function fitRich(messages, ctxTokens, reserve = 512, small = false) {
  const budget = Math.max(1500, Math.floor((ctxTokens - reserve - 300) * 3.2));
  let { sys, rest } = norm(messages);
  const last = { role: 'user', content: rest[rest.length - 1].content.slice(0, small ? Math.floor(budget * 0.6) : 9000) };
  let hist = rest.slice(0, -1).slice(-8).map(m => ({ role: m.role, content: m.content.slice(0, 1500) }));
  while (hist.length && hist[0].role !== 'user') hist.shift();
  const len = () => sys.length + [...hist, last].reduce((n, m) => n + m.content.length + 30, 0);
  while (hist.length && len() > budget) hist.splice(0, 2);
  if (len() > budget) sys = squeeze(sys, Math.max(300, budget - last.content.length - 60));
  return [...(sys ? [{ role: 'system', content: sys }] : []), ...hist, last];
}
/* Thinking: the model is asked to reason inside <thinking>…</thinking> and answer inside <answer>…</answer> (same method as gemma-webchat-claude.html).
   splitThink also understands Gemma's own markers (<|channel>thought … <channel|>) and <think>…</think>, and copes with half-arrived tags while streaming. */
const THINK_INSTR = '\n\n(Before answering, reason step-by-step inside <thinking>…</thinking> tags. Keep the reasoning concise. Then give ONLY your final answer inside <answer>…</answer> tags. Always include both tags, in that order.)';
const cleanAns = t => String(t).replace(/<\/?answer>/g, '').replace(/<\/?(?:a(?:n(?:s(?:w(?:e(?:r)?)?)?)?)?)?$/, '').trim();
/* Chat-format / end-of-turn tokens that small models sometimes print as text (ChatML, Granite, Gemma, Llama, LFM) */
const SPECIAL = /<\|(?:im_start|im_end|endoftext|end_of_text|start_of_role|end_of_role|eot_id|start_header_id|end_header_id|tool_call_start|tool_call_end|startoftext)\|>|<(?:start|end)_of_turn>|<\/?s>/g;
const stripSpecial = t => String(t == null ? '' : t).replace(SPECIAL, '').replace(/^\s*(?:assistant|model)\s*\n/i, '');
/* Small models often write "Reason: … Answer: …" inside the thinking tag instead of closing it. A line that starts with "Answer:" (or Final answer / Response) ends the reasoning. */
const ANS_LABEL = /(?:^|\n)[ \t]*(?:\*\*|#+[ \t]*)?(?:final[ \t]+)?(?:answer|response|reply)(?:\*\*)?[ \t]*:(?:\*\*)?[ \t]*\n?/i;
const cleanReason = t => String(t == null ? '' : t).replace(/^\s*(?:\*\*)?(?:reason(?:ing)?|thoughts?|thinking)(?:\*\*)?\s*:\s*/i, '').trim();
function labelSplit(body) { const m = ANS_LABEL.exec(body); return m ? { thought: cleanReason(body.slice(0, m.index)), answer: body.slice(m.index + m[0].length).trim() } : null; }
function splitThink(raw, openByDefault, labels) {
  let s = String(raw).replace(/Here is my thought process:\s*/gi, '<thinking>').replace(/Here is my response:\s*/gi, '</thinking>')      // Granite 3.x reasoning markers
    .replace(/<\|channel>\s*thought\s*/g, '<thinking>').replace(/<channel\|>/g, '</thinking>').replace(/<think>/g, '<thinking>').replace(/<\/think>/g, '</thinking>');
  if (openByDefault && s.indexOf('<thinking>') < 0) s = '<thinking>' + s;       // the chat template already wrote the opening <think>
  const o = s.indexOf('<thinking>');
  if (o < 0 && s.indexOf('</thinking>') >= 0) { const k = s.indexOf('</thinking>'); return { thought: cleanReason(s.slice(0, k)), answer: cleanAns(s.slice(k + 11)), thinking: false }; }   // template already wrote the opening tag
  if (o < 0 && labels && /^\s*(?:\*\*)?(?:reason(?:ing)?|thinking|thoughts?)(?:\*\*)?[ \t]*:/i.test(s)) {    // no tags at all, but "Reasoning: … Answer: …"
    const L = labelSplit(s); return L ? { thought: L.thought, answer: cleanAns(L.answer), thinking: false } : { thought: cleanReason(s), answer: '', thinking: true }; }
  if (o < 0) { const t = s.trimStart(); if (t && t.length < 10 && '<thinking>'.startsWith(t)) return { thought: '', answer: '', thinking: true }; return { thought: '', answer: cleanAns(s), thinking: false }; }
  const c = s.indexOf('</thinking>', o), pre = s.slice(0, o);
  if (c < 0) {
    const body = s.slice(o + 10), a = body.indexOf('<answer>');
    if (a >= 0) return { thought: cleanReason(body.slice(0, a)), answer: cleanAns(body.slice(a)), thinking: false };
    const L = labelSplit(body); if (L) return { thought: L.thought, answer: cleanAns(L.answer), thinking: false };
    return { thought: cleanReason(body), answer: '', thinking: true };
  }
  const th = s.slice(o + 10, c), ans = cleanAns(pre + s.slice(c + 11));
  if (!ans) { const L = labelSplit(th); if (L && L.answer) return { thought: L.thought, answer: cleanAns(L.answer), thinking: false }; }
  return { thought: cleanReason(th), answer: ans, thinking: false };
}
/* One place that turns raw model text into { answer }, reports the thinking to the chat box, and never leaks markers.
   think = the person switched 🧠 Think on for this question. Without it a model that still thinks on its own has its thinking hidden. */
function shape(raw, o, think, final) {
  raw = stripSpecial(raw);
  const sp = splitThink(raw, !!think && !!o._open, !!think);
  if (think) { S.thought = sp.thought; if (sp.thought && o.onThought) o.onThought(sp.thought, sp.thinking); }
  let a = sp.answer;
  if (final && !a && !sp.thinking) a = raw.replace(/<\/?(?:think|thinking|answer)>/g, '').trim();
  if (final && !a && sp.thinking && sp.thought) a = sp.thought;               // ran out of tokens while thinking: show something rather than nothing
  return a;
}
const chunkText = ch => { if (!ch) return ''; if (typeof ch === 'string') return ch; if (typeof ch.text === 'string') return ch.text; const c = ch.content;
  if (!c) return ''; if (typeof c === 'string') return c;
  if (Array.isArray(c)) return c.map(x => (typeof x === 'string' ? x : x && typeof x.text === 'string' ? x.text : '')).join('');
  return typeof c.text === 'string' ? c.text : ''; };


/* ───────────── tool calling helpers ─────────────
   Native path: wllama 3 hands `tools` to the model's own chat template (Qwen / Granite / LFM2.5 formats) and parses the call.
   Fallback path (any engine): tools are described in the system prompt and the call is parsed from the text. */
let CALLN = 0;
function pyVal(v) { v = v.trim(); if (v === 'True') return true; if (v === 'False') return false; if (v === 'None') return null;
  try { return JSON.parse(v); } catch {} if (/^'.*'$/s.test(v)) return v.slice(1, -1); try { return JSON.parse(v.replace(/'/g, '"')); } catch {} return v; }
function splitTop(str) { const out = []; let d = 0, q = '', cur = ''; for (let i = 0; i < str.length; i++) { const c = str[i];
  if (q) { cur += c; if (c === '\\') { cur += str[++i] || ''; } else if (c === q) q = ''; continue; }
  if (c === '"' || c === "'") { q = c; cur += c; continue; } if ('([{'.includes(c)) d++; if (')]}'.includes(c)) d--;
  if (c === ',' && d === 0) { out.push(cur); cur = ''; } else cur += c; } if (cur.trim()) out.push(cur); return out; }
function pyCall(src) {      // LFM2.5 style:  fn(a="x", b=2)
  const m = /^\s*([A-Za-z_][\w.\-]*)\s*\(([\s\S]*)\)\s*$/.exec(src); if (!m) return null; const args = {};
  for (const part of splitTop(m[2])) { const i = part.indexOf('='); if (i < 0) continue; args[part.slice(0, i).trim()] = pyVal(part.slice(i + 1)); }
  return { name: m[1], arguments: args }; }
function mkCall(name, args) { return { id: 'call_' + (++CALLN), type: 'function', function: { name: String(name), arguments: typeof args === 'string' ? args : JSON.stringify(args || {}) } }; }
function jsonBlocks(s) {      // every {..} / [..] block in s that parses (a block cut off by the token limit is closed by hand)
  s = String(s || ''); const out = [];
  for (let i = 0; i < s.length;) {
    const c = s[i]; if (c !== '{' && c !== '[') { i++; continue; }
    const st = []; let q = false, j = i, end = -1, bad = false;
    for (; j < s.length; j++) { const ch = s[j];
      if (q) { if (ch === '\\') j++; else if (ch === '"') q = false; continue; }
      if (ch === '"') { q = true; continue; }
      if (ch === '{' || ch === '[') st.push(ch === '{' ? '}' : ']');
      else if (ch === '}' || ch === ']') { if (st.pop() !== ch) { bad = true; break; } if (!st.length) { end = j; break; } } }
    let t = end >= 0 ? s.slice(i, end + 1) : (!bad && st.length ? (s.slice(i) + (q ? '"' : '')).replace(/,\s*$/, '') + st.slice().reverse().join('') : '');
    let v, ok = false; if (t) for (const x of [t, t.replace(/,\s*([}\]])/g, '$1')]) { try { v = JSON.parse(x); ok = true; break; } catch {} }
    if (ok && v && typeof v === 'object') { out.push({ v, s: i, e: end >= 0 ? end + 1 : s.length }); i = end >= 0 ? end + 1 : s.length; } else i++;
  }
  return out;
}
function normCall(o, strict) {   // {name,arguments} | {name,parameters} | {tool,args} | {function:{name,arguments}} | {tool_name,input}
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  const fn = o.function && typeof o.function === 'object' ? o.function : o;
  const name = fn.name || fn.tool || fn.tool_name || fn.function_name || (typeof o.function === 'string' ? o.function : '') || o.name || o.tool || '';
  let args = [fn.arguments, fn.parameters, fn.args, fn.input, o.arguments, o.parameters, o.args, o.input].find(x => x !== undefined);
  if (typeof args === 'string') { try { args = JSON.parse(args); } catch { args = undefined; } }
  if (!name || typeof name !== 'string' || (strict && (args === undefined || args === null))) return null;
  return mkCall(name, args && typeof args === 'object' ? args : {});
}
function callsIn(v, strict) {    // one call, an array of calls, or {tool_calls:[..]} / {calls:[..]}
  const arr = Array.isArray(v) ? v : Array.isArray(v && v.tool_calls) ? v.tool_calls : Array.isArray(v && v.calls) ? v.calls : [v];
  return arr.map(o => normCall(o, strict)).filter(Boolean);
}
function parseToolCalls(text) {
  let t = String(text || ''), calls = [];
  t = t.replace(/<(tool_call|function_call|tool_use)>\s*([\s\S]*?)\s*(?:<\/\1>|$)/g, (all, tag, body) => { const got = []; jsonBlocks(body).forEach(b => got.push(...callsIn(b.v, false))); if (got.length) { calls.push(...got); return ''; } return all; });
  t = t.replace(/<\|tool_call_start\|>\s*([\s\S]*?)\s*(?:<\|tool_call_end\|>|$)/g, (all, body) => { const inner = body.trim().replace(/^\[|\]$/g, ''); const got = splitTop(inner).map(pyCall); if (got.length && got.every(Boolean)) { got.forEach(g => calls.push(mkCall(g.name, g.arguments))); return ''; } return all; });
  if (!calls.length) {   // markers already stripped: bare "[fn(a=1)]", or bare JSON (object / array / several objects) that is ONLY tool calls
    const b = /^\s*\[\s*([A-Za-z_][\w.\-]*\([\s\S]*\))\s*\]\s*$/.exec(t);
    if (b) { const got = splitTop(b[1]).map(pyCall); if (got.length && got.every(Boolean)) { got.forEach(g => calls.push(mkCall(g.name, g.arguments))); t = ''; } }
    else { const bl = jsonBlocks(t.replace(/```[a-zA-Z]*/g, ' ')); if (bl.length) { const rest = bl.reduceRight((s, x) => s.slice(0, x.s) + ' ' + s.slice(x.e), t.replace(/```[a-zA-Z]*/g, ' ')).replace(/[\s,;]+/g, '');
      const got = []; bl.forEach(x => got.push(...callsIn(x.v, true))); if (got.length && !rest) { calls.push(...got); t = ''; } } } }
  return { text: t.trim(), calls };
}
function withToolPrompt(messages, tools) {
  const spec = tools.map(x => JSON.stringify(x.type === 'function' ? x : { type: 'function', function: x })).join('\n');
  const note = 'You can call functions to help the user. Available functions (JSON schema):\n<tools>\n' + spec + '\n</tools>\nTo call a function, reply with ONLY this and nothing else:\n<tool_call>\n{"name": "<function-name>", "arguments": {<arguments-as-json>}}\n</tool_call>\nIf no function is needed, answer normally.';
  const out = []; let hasSys = false;
  for (const x of messages) {
    if (x.role === 'system' && !hasSys) { hasSys = true; out.push({ role: 'system', content: String(x.content) + '\n\n' + note }); continue; }
    if (x.role === 'tool') { out.push({ role: 'user', content: '<tool_response>\n' + String(x.content) + '\n</tool_response>' }); continue; }
    if (x.role === 'assistant' && x.tool_calls && x.tool_calls.length) { out.push({ role: 'assistant', content: (x.content ? String(x.content) + '\n' : '') + x.tool_calls.map(c => '<tool_call>\n' + JSON.stringify({ name: c.function.name, arguments: typeof c.function.arguments === 'string' ? JSON.parse(c.function.arguments || '{}') : c.function.arguments }) + '\n</tool_call>').join('\n') }); continue; }
    out.push(x);
  }
  if (!hasSys) out.unshift({ role: 'system', content: note });
  return out;
}
/* keeps tool_calls / tool messages intact (fit() and fitRich() flatten roles), trims only the oldest turns */
function fitRaw(messages, ctxTokens, reserve) {
  const budget = Math.max(1500, Math.floor((ctxTokens - reserve - 300) * 3.2)), len = a => a.reduce((n, x) => n + String(x.content || '').length + (x.tool_calls ? JSON.stringify(x.tool_calls).length : 0) + 30, 0);
  let sys = messages.filter(x => x.role === 'system'), rest = messages.filter(x => x.role !== 'system');
  while (rest.length > 1 && len([...sys, ...rest]) > budget) { rest.shift(); while (rest.length > 1 && rest[0].role !== 'user') rest.shift(); }
  return [...sys, ...rest];
}


/* Think mode for models WITHOUT a trained thinking mode (Granite 4.0 H, LFM2.5): asking a 350M model to juggle tags in one go makes it echo the tags or write numbered lists.
   Two small steps work far better: 1) a short private plan (shown in the 🧠 bubble), 2) the real answer written with that plan as a hint. */
const PLAN_INSTR = '\n\n(Before replying, write 1 to 3 short sentences of private planning: what the user wants and how to answer well. Do NOT write the reply itself. No tags, no lists.)';
const tidyPlan = t => { let s = stripSpecial(t).replace(/<\/?(?:thinking|think|answer|reasoning)>/gi, '').trim(); const L = labelSplit(s); if (L) s = L.thought; return cleanReason(s).replace(/^\s*(?:\d+[.)]|[-*•])\s*/gm, '').replace(/\n{2,}/g, '\n').trim().slice(0, 700); };
async function thinkTwoStep(w, m, msgs, o, E, P) {
  const last = msgs[msgs.length - 1], base = msgs.slice(0, -1);
  const stream = async (req, cb) => { let acc = ''; for await (const ch of await w.createChatCompletion({ ...req, stream: true, abortSignal: o.signal, ...(m.nocache ? { cache_prompt: false } : {}) })) {
      if (o.signal && o.signal.aborted) break; const t = ch && ch.choices && ch.choices[0] && ch.choices[0].delta && ch.choices[0].delta.content; if (t) { acc += t; cb && cb(acc); } } return acc; };
  let plan = '';
  try { plan = tidyPlan(await stream({ messages: [...base, { role: last.role, content: String(last.content) + PLAN_INSTR }], max_tokens: 110, temperature: 0.3, top_k: 40, top_p: 0.9, repeat_penalty: 1.15 },
        acc => { const p = tidyPlan(acc); S.thought = p; if (p && o.onThought) o.onThought(p, true); })); }
  catch (e) { if (!(o.signal && o.signal.aborted)) throw e; }
  S.thought = plan; if (plan && o.onThought) o.onThought(plan, false);
  if (o.signal && o.signal.aborted) return '';
  const hint = plan ? '\n\n(Private notes to help you: ' + plan.replace(/\n/g, ' ') + ' Now reply to the user directly and naturally. Do not mention these notes.)' : '';
  let out = '';
  const clean = t => stripSpecial(t).replace(/<\/?(?:thinking|think|answer)>/gi, '').trim();
  try { out = await stream({ messages: [...base, { role: last.role, content: String(last.content) + hint }], max_tokens: o.maxTokens || 256, temperature: E.temp, top_k: E.k, top_p: E.p, ...(E.rp > 1 ? { repeat_penalty: E.rp } : {}) },
        acc => { o.onToken && o.onToken(clean(acc)); }); }
  catch (e) { if (!(o.signal && o.signal.aborted)) throw e; }
  return clean(out) || plan;
}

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
      try { llm = await mod.LlmInference.createFromOptions(fs, { baseOptions: { modelAssetBuffer: src.stream().getReader() }, maxTokens: mt, temperature: effective(m.id).temp, topK: Math.max(1, effective(m.id).k || 64), ...(phoneGpu ? { forceF32: true } : {}) }); ctx = mt; ls.set('mpctx', mt); break; }
      catch (e) { err = e; ls.del('mpctx'); }
    }
    if (!llm) throw err;
    return { ctx, feat: {}, close() { try { llm.close(); } catch {} },
      gen: (msgs, o) => new Promise((res0, rej) => { let out = '', fin = false; const res = v => { if (fin) return; fin = true; res0(v); };
        if (o.signal) { const ab = () => { try { llm.cancelProcessing && llm.cancelProcessing(); } catch {} res(m.fam ? shape(out, o, false, true) : out); };      // Stop button: cancel the running answer at once, keep what was written
          if (o.signal.aborted) return ab(); o.signal.addEventListener('abort', ab, { once: true }); }
        try { const p = llm.generateResponse(m.fam ? toChatML(msgs) : toGemma(msgs), (part, done) => { if (fin) return; out += part; o.onToken && o.onToken(m.fam ? shape(out, o, false, false) : out); if (done) res(m.fam ? shape(out, o, false, true) : out); });
              if (p && typeof p.then === 'function') p.then(() => res(m.fam ? shape(out, o, false, true) : out), e => { if (!fin) rej(e); }); } catch (e) { rej(e); } }) };
  },
  async wllama(src, m, opt) {
    const base = CDN + '@wllama/wllama' + VER.wllama + '/esm/';
    const { Wllama } = await import(base + 'index.js');
    const w = new Wllama({ 'single-thread/wllama.wasm': base + 'single-thread/wllama.wasm', 'multi-thread/wllama.wasm': base + 'multi-thread/wllama.wasm' });
    const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent), cores = navigator.hardwareConcurrency || 4, P = perf(mobile, cores), ctx = Math.min(mobile ? 2048 : 4096, P.ctxCap);
    // multi-thread only works when the page is cross-origin isolated (sw.js now enables that); otherwise wllama quietly uses 1 thread
    await w.loadModel([src], { n_ctx: ctx, n_batch: P.batch, n_threads: P.threads });
    return { ctx, feat: {}, close() { try { w.exit(); } catch {} },
      // wllama 2.x signature is (messages, options) and it returns the text
      async gen(msgs, o) {
        let part = '';
        try {
          return await w.createChatCompletion(msgs, { nPredict: o.maxTokens || 160, abortSignal: o.signal, useCache: true,     // useCache: reuse the already-read start of the prompt
            sampling: (() => { const E = effective(m.id), U = userSamp(m.id); const t = (U.temp == null && o.temp != null && o.temp > 0) ? Math.min(E.temp, Math.max(o.temp, 0.3)) : E.temp;     // 270M: answers from your data use the app's low temperature (fewer wrong numbers) unless you set one in Settings
              return { temp: t, top_k: E.k, top_p: E.p, penalty_repeat: E.rp }; })(),
            onNewToken: (token, piece, text) => { part = text; o.onToken && o.onToken(text); } });
        } catch (err) { if (o.signal && o.signal.aborted) return part; throw err; }       // Stop button: keep what was written
      } };
  },
  async wllama3(src, m, opt = {}) {
    if (!MEM64) throw Object.assign(new Error('This browser has no WebAssembly Memory64, which wllama 3.x needs. Update Chrome to 133 or newer, or use a .litertlm model on WebGPU.'), { network: true });
    let mod = null, base = '', e0 = null;
    for (const v of [VER.wllama3, VER.wllama3b]) { base = CDN + '@wllama/wllama' + v + '/esm/'; try { mod = await import(base + 'index.js'); break; } catch (e) { e0 = e; } }
    if (!mod) throw Object.assign(e0 || new Error('Could not load the wllama engine'), { network: true });
    const { Wllama } = mod;
    let paths = null; try { paths = (await import(base + 'wasm-from-cdn.js')).default; } catch {}
    const w = new Wllama(paths || { default: base + 'wasm/wllama.wasm' });
    const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent), cores = navigator.hardwareConcurrency || 4, P = perf(mobile, cores);
    const safeTs = +ls.get('safe_' + (m.id || '')) || 0, safe = !!(opt._safe || (safeTs > 1e12 && Date.now() - safeTs < 3 * 864e5));   // safe mode (1 thread, small window) lasts 3 days after a crash, then the full speed is tried again; old permanent '1' flags are ignored                 // after a crash: smaller window, smaller batches, 1 thread
    const ctx = safe ? Math.min(1024, P.ctxCap) : Math.min(m.tier === 'small' ? (mobile ? 2048 : 4096) : (mobile ? 1536 : 4096), P.ctxCap);
    const batch = safe ? 32 : P.batch, threads = safe ? 1 : (m.tier === 'small' ? P.threads : (mobile ? Math.min(4, Math.max(2, cores >> 1)) : Math.max(2, Math.min(8, cores - 2))));
    /* wllama 3.1+ offloads EVERY layer to WebGPU unless told otherwise. On phones, and for the hybrid conv / Mamba models (LFM2.5, Granite 4.0 H), that path aborts with "wllama has crashed".
       These are the "CPU (GGUF)" engines, so GPU offload is off (n_gpu_layers: 0). Desktop users can opt in with localStorage llai_wgpu = 1. */
    const gpuPick = ls.get(mobile ? 'gpu_mobile' : 'gpu_desktop');          // "Run .gguf on": separate choice for desktop and phone (Settings). Default CPU. GPU = wllama WebGPU (experimental).
    const gpuLayers = (gpuPick === 'gpu' && !!navigator.gpu && !m.hybridNoGpu && !safe) ? 999 : 0;
    const jspi = !!(WebAssembly && WebAssembly.Suspending), big = (src.size || 0) > 1.5e9;
    if (mobile && big && !(opt && opt.forceGguf)) { try { w.exit(); } catch {} throw Object.assign(new Error('Gemma 4 E2B as a .gguf is too heavy for a phone browser (' + (src.size / 1e9).toFixed(1) + ' GB must fit inside a WebAssembly tab and runs on the CPU only, so the tab freezes). Use the "Gemma 4 E2B · WebGPU" (.litertlm, 2.5 GB) engine instead.'), { network: true }); }
    if (mobile && big && !jspi) { try { w.exit(); } catch {} throw Object.assign(new Error('This browser cannot stream a ' + (src.size / 1e9).toFixed(1) + ' GB model (no WebAssembly JSPI), so loading would freeze the phone. Update Chrome or use a smaller model.'), { network: true }); }
    const t0 = Date.now(), tick = setInterval(() => H.status('Loading ' + m.label + ' into memory… ' + Math.round((Date.now() - t0) / 1000) + ' s (first load can take 1 to 3 min)'), 1000);
    let dog; const timeout = new Promise((_, rej) => { dog = setTimeout(() => rej(Object.assign(new Error('Model load timed out after 5 min (phone ran out of memory?). Close other apps/tabs, or use a smaller quant.'), { network: true })), 300000); });
    try {
      await Promise.race([ w.loadModel([src], { n_ctx: ctx, n_batch: batch, n_ubatch: batch, n_parallel: 1, n_threads: threads, n_gpu_layers: gpuLayers }), timeout ]);
    } catch (e) { try { w.exit(); } catch {} throw e; }
    finally { clearInterval(tick); clearTimeout(dog); }
    const fam = m.fam || '';
    return { ctx, feat: { think: !!m.think, tools: m.tools === 'native' }, rich: !!m.rich, run: { threads, batch, ctx, iso: !!self.crossOriginIsolated, safe, gpu: gpuLayers > 0 }, close() { try { w.exit(); } catch {} },
      async gen(msgs, o) {
        if (o.json && o.think && m.think === 'native' && !(o.tools && o.tools.length)) o = { ...o, json: false, _soft: true };      // Think ON in an agent step: a JSON grammar cannot think, so ask for JSON in words instead; the caller parses it loosely
        let part = '', reason = '';
        const tools = (o.tools && o.tools.length && m.tools === 'native') ? o.tools : null;
        const think = !!(o.think && m.think && !o.json && !tools), native = think && m.think === 'native', open = think && fam === 'qwen35', tc = [];
        const raw = () => (reason ? '<thinking>' + reason + '</thinking>' : '') + part;                       // reasoning_content (if the server split it) is folded back into tags
        const clean = t => shape(t, { ...o, _open: open && !reason }, think, false);
        const E = effective(m.id, think), plain = !tools && !o.json;       // chat uses the model's official values (or your Settings); the JSON planner and tool calls keep a low, tight temperature
        if (think && !native) return shape(await thinkTwoStep(w, m, msgs, o, effective(m.id, false), P), o, false, true);      // Granite / LFM2.5: plan first, then answer
        const temp = plain ? E.temp : tools ? Math.min(o.temp == null ? 0.2 : o.temp, 0.3) : (o.temp == null ? Math.min(E.temp, 0.4) : o.temp);
        const req = { messages: msgs, max_tokens: (o.maxTokens || 256) + (think ? P.extraThink + (o._soft ? 400 : 0) : 0), stream: true, temperature: temp, top_k: E.k, top_p: E.p,
          return_progress: true,                                       // prompt_progress chunks while the prompt is read: shown in the UI so a slow phone does not look frozen
          chat_template_kwargs: { enable_thinking: native },           // the model's OWN template decides how thinking is switched (Qwen3 / Qwen3.5)
          reasoning_format: 'none',                                    // keep <think>…</think> in the text so shape() can show it in the thinking box
          ...(m.nocache ? { cache_prompt: false } : {}),               // hybrid (conv / Mamba) state cannot be partly reused
          ...(!o.json && E.rp > 1 ? { repeat_penalty: E.rp } : {}),
          ...(tools ? { tools, tool_choice: 'auto', parallel_tool_calls: false } : {}) };
        const run = async r => {
          const abortP = new Promise(res => { if (!o.signal) return; if (o.signal.aborted) res('A'); else o.signal.addEventListener('abort', () => res('A'), { once: true }); });      // Stop button: do not wait for the next token
          const nap = ms => new Promise(res => setTimeout(res, ms));
          const firstP = w.createChatCompletion({ ...r, abortSignal: o.signal });      // wllama 3: ONE options object, abortSignal goes INSIDE it (a 2nd argument is ignored, so Stop never reached the engine and the old answer kept running)
          const first = await Promise.race([firstP, abortP]);
          if (first === 'A') { await Promise.race([firstP.catch(() => {}), nap(45000)]); return; }      // Stop while reading the prompt: the UI is already free, but this promise ends only when the engine is really idle, so the next message does not queue behind it
          const it = first[Symbol.asyncIterator]();
          for (;;) {
            const np = it.next(), nx = await Promise.race([np, abortP]);
            if (nx === 'A') { await Promise.race([np.catch(() => {}), nap(45000)]); try { await Promise.race([Promise.resolve(it.return && it.return()).catch(() => {}), nap(5000)]); } catch {} break; }
            if (nx.done) break; const ch = nx.value;
            if (o.signal && o.signal.aborted) break;
            if (ch && ch.prompt_progress && ch.prompt_progress.total) { const pp = ch.prompt_progress; S.prog = 'prompt ' + Math.min(pp.total, pp.processed + (pp.cache || 0)) + '/' + pp.total + ' tokens'; }
            const d = ch && ch.choices && ch.choices[0] && ch.choices[0].delta; if (!d) continue;
            if (d.content || d.reasoning_content) S.prog = '';
            if (d.reasoning_content) reason += d.reasoning_content;
            if (d.content) part += d.content;
            if (d.tool_calls) for (const t of d.tool_calls) { const i = t.index == null ? tc.length : t.index; const c = tc[i] || (tc[i] = { id: '', type: 'function', function: { name: '', arguments: '' } });
              if (t.id) c.id = t.id; if (t.function) { if (t.function.name) c.function.name += t.function.name; if (t.function.arguments) c.function.arguments += t.function.arguments; } }
            if (d.content || d.reasoning_content) o.onToken && o.onToken(clean(raw()));
          }
        };
        S.toolCalls = [];
        try {
          try { await run(o.json ? { ...req, response_format: { type: 'json_object' } } : req); }      // agent steps: the output is forced to be valid JSON
          catch (e) { if (!o.json || part || (o.signal && o.signal.aborted)) throw e; await run(req); }
        } catch (err) { if (!(o.signal && o.signal.aborted)) throw err; }                     // Stop button: keep what was written
        if (tools) { S.toolCalls = tc.filter(c => c && c.function && c.function.name).map(c => ({ ...c, id: c.id || 'call_' + (++CALLN) })); }
        return shape(raw(), { ...o, _open: open && !reason }, think, true);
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
    const clean = t => /<\|channel>|<channel\|>|<think>|<thinking>/.test(t) ? (splitThink(t).answer || '') : stripSpecial(t);
    return { ctx: 4096, feat: { think: true }, rich: true, close() {},
      async gen(msgs, o) {
        const think = !!o.think, body = msgs.map(x => ({ role: x.role, content: x.content }));
        if (think) { const l = body[body.length - 1]; body[body.length - 1] = { role: l.role, content: l.content + THINK_INSTR }; }
        const r = await fetch(base + '/v1/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: o.signal,
          body: JSON.stringify({ ...(modelId ? { model: modelId } : {}), messages: body, max_tokens: o.maxTokens || 512, stream: true, temperature: (o.json || o.temp != null) && o.temp != null ? o.temp : effective('srv', think).temp, top_k: effective('srv', think).k, top_p: effective('srv', think).p, chat_template_kwargs: { enable_thinking: false } }) });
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
      if (phone && !full && !m.sys && LM.ActivationDataType && LM.ActivationDataType.FLOAT32 !== undefined) o.activationDataType = LM.ActivationDataType.FLOAT32;   // same f16-overflow fix as MediaPipe, applied to every attempt incl. the plain one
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
    const feat = { vision: has(got.v, 'visionBackend'), audio: has(got.a, 'audioBackend'), mtp: has(got.m, 'speculativeDecodingConfig'), think: full || !!m.think, maxImages: 8, dropped };
    const ST = LM.SamplerType;
    return { ctx, feat, rich: full, close() { try { eng.delete(); } catch {} },
      async gen(msgs, o) {
        const sys = msgs.filter(x => x.role === 'system'); let body = msgs.filter(x => x.role !== 'system'), last = body[body.length - 1];
        const tools = (o.tools && o.tools.length && m.tools === 'native') ? o.tools : null;      // native tool calling (Qwen3 .litertlm)
        let toolTail = null;
        if (tools) {
          const nameOf = {}; body.forEach(x => (x.tool_calls || []).forEach(c => { nameOf[c.id] = c.function && c.function.name; }));
          const resp = c => { try { const v = JSON.parse(String(c)); if (v && typeof v === 'object') return v; } catch {} return { result: String(c == null ? '' : c) }; };
          const args = a => { if (a && typeof a === 'object') return a; try { return JSON.parse(a || '{}'); } catch { return {}; } };
          const conv1 = x => x.role === 'assistant' && x.tool_calls && x.tool_calls.length
            ? { role: 'assistant', content: x.content || '', tool_calls: x.tool_calls.map(c => ({ type: 'function', id: c.id, function: { name: c.function.name, arguments: args(c.function.arguments) } })) }
            : { role: x.role, content: x.content };
          let k = body.length; while (k > 0 && body[k - 1].role === 'tool') k--;
          const group = body.slice(k);
          if (group.length) toolTail = { role: 'tool', content: group.map(x => ({ type: 'tool_response', name: nameOf[x.tool_call_id] || x.name || 'tool', response: resp(x.content) })) };
          body = body.slice(0, k).map(x => x.role === 'tool' ? { role: 'tool', content: [{ type: 'tool_response', name: nameOf[x.tool_call_id] || 'tool', response: resp(x.content) }] } : conv1(x));
          last = body[body.length - 1] || { role: 'user', content: '' };
        }
        const imgs = (o.media && o.media.images) || [], aud = o.media && o.media.audio;
        if (imgs.length && !feat.vision) throw new Error('The image encoder is not loaded (' + (dropped.find(x => /^Image/.test(x)) || 'turn it on in Settings and reload the model') + ')');
        if (aud && !feat.audio) throw new Error('The audio encoder is not loaded (' + (dropped.find(x => /^Audio/.test(x)) || 'turn it on in Settings and reload the model') + ')');
        const think = !!(o.think && feat.think);
        const qw = m.think === 'native' && /^qwen3/.test(m.fam || '');       // Qwen3 / 3.5 understand /think and /no_think
        const text = toolTail ? '' : last.content + (think ? (m.think === 'native' ? (qw ? ' /think' : '') : THINK_INSTR) : (qw ? ' /no_think' : ''));
        const clean = t => shape(t, o, think, false);
        const keep = toolTail ? body : body.slice(0, -1);
        const preface = [...sys, ...keep].map(x => x.tool_calls || Array.isArray(x.content) ? x : { role: x.role, content: x.content });
        const pf = { messages: preface };
        if (tools) pf.tools = tools;
        if (m.think === 'native' && /^qwen3/.test(m.fam || '')) pf.extra_context = { enable_thinking: think };   // Qwen3 chat-template switch (model card: thinking is ON unless enable_thinking is false)
        const E = effective(m.id, think), temp = (o.json && o.temp != null) ? o.temp : E.temp;
        const PL = perf(/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent), navigator.hardwareConcurrency || 4);
        const sc = { maxOutputTokens: (o.maxTokens || 512) + (think && !full ? PL.extraThink + 200 : 0) };      // thinking uses tokens first: give room for the answer
        if (ST) sc.samplerParams = temp <= 0 ? { type: ST.GREEDY } : { type: ST.TOP_P, k: E.k > 0 ? E.k : 1024, p: E.p, temperature: temp };
        let conv; try { conv = await eng.createConversation({ preface: pf, sessionConfig: sc }); }
        catch (e) { try { conv = await eng.createConversation({ preface: pf }); } catch (e2) { throw tools ? new Error('TOOLS_UNSUPPORTED ' + fmtErr(e2)) : e2; } }     // sampler knobs are a bonus: never block chatting
        let payload = toolTail || text;
        if (tools) S.toolCalls = [];
        if (imgs.length || aud) {
          const parts = []; imgs.forEach(b => parts.push({ type: 'image', data: b })); if (aud) parts.push({ type: 'audio', data: aud });
          parts.push({ type: 'text', text: text || (imgs.length ? 'Describe what you see.' : 'Transcribe this audio, then briefly summarize it.') });
          payload = { role: 'user', content: parts };
        }
        let raw = '', reason = '', part = '';
        const emit = () => {
          if (m.fam) { const a = shape(raw, o, think, false); if (a) o.onToken && o.onToken(a); return; }
          if (!think) { o.onToken && o.onToken(clean(raw)); return; }
          const sp = splitThink(raw); S.thought = sp.thought;
          if (sp.thought && o.onThought) o.onThought(sp.thought, sp.thinking);
          if (sp.answer) o.onToken && o.onToken(sp.answer);
        };
        S.stats = null;
        const dbg = ls.get('debug') === '1'; let dn = 0;                  // console.log: localStorage.llai_debug = '1' shows what the runtime sends back (to diagnose thinking / tool calls)
        if (dbg) console.log('[LLAI] ' + m.id + ' think=' + think + ' extra_context=' + JSON.stringify(pf.extra_context || null) + ' tools=' + (tools ? tools.length : 0) + ' payload=' + JSON.stringify(payload).slice(0, 200));
        const cancelNow = () => { try { conv.cancel(); } catch {} }; if (o.signal) { if (o.signal.aborted) cancelNow(); else o.signal.addEventListener('abort', cancelNow, { once: true }); }      // Stop button: cancel now, do not wait for the next chunk
        try {
          for await (const ch of conv.sendMessageStreaming(payload)) {
            if (dbg && dn++ < 8) console.log('[LLAI] chunk', JSON.stringify(ch).slice(0, 400));
            if (o.signal && o.signal.aborted) { try { conv.cancel(); } catch {} break; }
            if (ch && ch.executor_stats) S.stats = ch.executor_stats;
            if (tools && ch && Array.isArray(ch.tool_calls)) for (const c of ch.tool_calls) { if (!c || !c.function || !c.function.name) continue; const a = c.function.arguments; S.toolCalls.push({ id: c.id || 'call_' + (++CALLN), type: 'function', function: { name: c.function.name, arguments: typeof a === 'string' ? a : JSON.stringify(a || {}) } }); }
            let rc = ''; if (ch && ch.channels && typeof ch.channels === 'object') for (const k in ch.channels) if (typeof ch.channels[k] === 'string') rc += ch.channels[k];   // reasoning arrives on a separate channel ("thought"), not in the text
            if (rc) reason += rc;
            const t = chunkText(ch); if (t) part += t;
            if (t || rc) { raw = (think && reason) ? '<thinking>' + reason + (part ? '</thinking>' + part : '') : part; emit(); }      // Think OFF: reasoning that still arrives is hidden; Think ON: thinking stays open until the answer starts
          }
        } catch (e) { if (!(o.signal && o.signal.aborted)) throw e; }
        finally { try { conv.delete && conv.delete(); } catch {} }
        if (m.fam) { const fin = shape(raw, o, think, true); return fin || (!think && reason ? reason.trim() : fin); }
        if (!think) return clean(raw);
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
const runTail = () => { const r = S.h && S.h.run; if (!r) return ''; return ' · ' + (r.gpu ? 'WebGPU' : r.iso ? r.threads + ' CPU threads' : '⚠️ 1 CPU thread (page not isolated: close and reopen the app once to get ' + r.threads + ')') + ' · window ' + r.ctx + (r.safe ? ' · ⚠️ SAFE MODE (slow, after a crash; Retry all engines clears it)' : ''); };
const featTail = () => { const f = S.feat || {}; if (!S.h || !S.h.rich) return runTail(); const on = [f.think && 'thinking', f.vision && 'image+video', f.audio && 'audio', f.mtp && 'MTP'].filter(Boolean);
  return ' · ' + on.join(' · ') + (f.dropped && f.dropped.length ? ' (not loaded: ' + f.dropped.map(x => x.split(' (')[0]).join(', ') + ')' : '') + runTail(); };
async function start(id, opt, explicit, epoch) {
  const m = MODELS[id]; H.status('Preparing ' + m.label + '…');
  const phone = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent), heavy = phone && !m.noFile && (m.full || (m.engine === 'wllama3' && m.mb > 1500));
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
  let h; try { h = await ADAPT[m.engine](src, { ...m, id }, opt); } finally { if (heavy) ls.del('crash_' + id); }
  if (epoch !== S.epoch) { try { h.close(); } catch {} alive(epoch); }
  S.h = h; S.id = id; S.ctx = h.ctx; S.feat = h.feat || {}; S.key = featKey(opt); S.stats = null;
  if (ls.get('ok2_' + id) !== '1') {                                   // verify once, then never spend CPU on it again
    H.status('Testing ' + m.label + '…');
    const t = await h.gen(fit([{ role: 'user', content: 'Reply with only the word: OK' }], S.ctx), { maxTokens: 12 });
    alive(epoch);
    if (!sane(t)) throw new Error('model output was empty or corrupted (' + JSON.stringify(String(t || '').slice(0, 40)) + '). On phones this is usually a GPU precision problem; use Gemma 3 270M \u00b7 CPU (.gguf)');
    ls.set('ok2_' + id, '1');
  }
  ls.set('last', id);
  H.status('Ready: ' + m.label + featTail());
}
async function load(choice = 'auto', opt = {}) {
  if (choice !== 'auto' && !MODELS[choice]) choice = 'auto';      // a saved choice that no longer exists (removed model) falls back to Auto
  if (S.h && (choice === 'auto' || choice === S.id) && (!MODELS[S.id].full || featKey(opt) === S.key)) return S.id;      // E2B reloads when image / audio / MTP switches changed
  if (S.loading) return S.loading;
  await close();
  const epoch = S.epoch;
  const job = (async () => {
    const c = await caps(); let plan = choice === 'auto' ? order(c) : [choice]; const errs = [];
    // the WebGPU .task file is gated on Hugging Face: only try it automatically if it can actually be obtained
    if (choice === 'auto' && !opt.token && !await stored(MODELS.gpu.file)) plan = ['cpu'];
    if (choice === 'auto') { const last = ls.get('last'); if (last && MODELS[last] && !MODELS[last].noFile && !isBad(last) && await stored(MODELS[last].file, true)) plan = [last, ...plan.filter(x => x !== last)]; }      // reuse the model that worked last time: no re-download, no re-testing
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
/* chat(): like generate() but understands tools. Returns { text, tool_calls:[{id,type,function:{name,arguments(JSON string)}}] }.
   Feed results back as { role:'tool', tool_call_id, content } after pushing { role:'assistant', content:text, tool_calls }. */
async function chat(messages, o = {}) {
  const tools = (o.tools || []).map(x => x.type === 'function' ? x : { type: 'function', function: x });
  if (!tools.length) return { text: await generate(messages, o), tool_calls: [] };
  if (!S.h) throw new Error('AI engine not loaded');
  const native = MODELS[S.id].tools === 'native' && (MODELS[S.id].engine === 'wllama3' || MODELS[S.id].engine === 'litertlm');
  S.toolCalls = [];
  let text, useNative = native;
  try { text = await generate(native ? messages : withToolPrompt(messages, tools), { ...o, tools: native ? tools : null, think: false }); }
  catch (e) {                                                       // runtime / file cannot take native tools: fall back to the text prompt
    if (!native || !/TOOLS_UNSUPPORTED/.test(String(e && e.message))) throw e;
    useNative = false; S.toolCalls = []; text = await generate(withToolPrompt(messages, tools), { ...o, tools: null, think: false });
  }
  if (useNative && S.toolCalls.length) return { text, tool_calls: S.toolCalls };
  const p = parseToolCalls(text);                                   // native parser found nothing (or non-native engine): read the call from the text
  return { text: p.text, tool_calls: p.calls };
}
const CRASH = /crash|reload the module|unreachable|out of memory|memory access|abort/i;
/* A WebAssembly crash kills the whole engine instance. Reload the same model once (thinking off, shorter answer) and retry; if it crashes again say so clearly. */
async function generate(messages, o = {}) {
  try { return await generate1(messages, o); }
  catch (e) {
    if (o._retry || !CRASH.test(String(e && e.message)) || !S.crashId) throw e;
    const id = S.crashId, m = MODELS[id]; S.crashId = null; await close();
    if (!m || m.full) { throw new Error(fmtErr(e) + ' (the model was unloaded; ask again to reload it)'); }
    H.status('Engine crashed, reloading ' + m.label + ' in safe mode…');
    try { await load(id, { _safe: true }); const r = await generate1(messages, { ...o, think: false, maxTokens: Math.min(o.maxTokens || 160, 160), _retry: 1 }); ls.set('safe_' + id, String(Date.now())); return r; }
    catch (e2) { await close(); markBad(id); ls.del('safe_' + id);
      throw new Error(fmtErr(e2) + ' · ' + m.label + ' crashed twice on this device, so it was unloaded and will not be picked automatically. Try another model (Qwen3 0.6B or Gemma 3 270M GGUF), or the .litertlm version if your phone has WebGPU.'); }
  }
}
async function generate1(messages, o = {}) {
  if (!S.h) throw new Error('AI engine not loaded');
  if (S.busy) throw new Error('Still answering the last question…');
  S.busy = true; S.gen = new AbortController();
  if (S.tail) {                       // a stopped answer may still be winding down inside the engine (e.g. stopped while it was reading a long prompt)
    const t = S.tail; S.tail = null; let fin = false; t.then(() => { fin = true; });
    await Promise.race([t, new Promise(r => setTimeout(r, 600))]);
    if (!fin) { H.status('Finishing the stopped answer… (the model cannot be interrupted while reading the prompt)'); await Promise.race([t, new Promise(r => setTimeout(r, 50000))]); }
  }
  try {
    const rich = !!S.h.rich, base = o.maxTokens || 160;
    const mt = rich ? Math.min(Math.floor(S.ctx / 2), o.think ? Math.min(2048, base * 4 + 1024) : Math.min(1024, base * 4)) : base;     // E2B may write much longer answers than the 270M models
    const hasTools = !!(o.tools && o.tools.length) || messages.some(x => x.role === 'tool' || x.tool_calls);
    const msgs = hasTools ? fitRaw(messages, S.ctx, mt) : rich ? fitRich(messages, S.ctx, mt) : MODELS[S.id].sys ? fitRich(messages, S.ctx, mt, true) : fit(messages, S.ctx, mt);
    let last = '', lastTh = ''; const sig = S.gen.signal;
    const genP = S.h.gen(msgs, { onToken: t => { last = t; o.onToken && o.onToken(t); }, onThought: (t, l) => { lastTh = t; o.onThought && o.onThought(t, l); }, think: o.think, media: o.media, json: o.json, tools: o.tools, maxTokens: mt, temp: o.temp, signal: sig });
    const stopP = new Promise(res => { if (sig.aborted) res('S'); else sig.addEventListener('abort', () => res('S'), { once: true }); });
    const r = await Promise.race([genP, stopP]);
    if (r === 'S') { S.tail = genP.catch(() => {}); return String(last || '').trim(); }      // Stop: ready for the next message right away
    return String(r || '').trim();
  }
  catch (e) { if (CRASH.test(fmtErr(e))) S.crashId = S.id; throw new Error(fmtErr(e)); }
  finally { S.busy = false; S.prog = ''; }
}
/* file name -> family -> engine id. Order matters: Qwen3.5 / Qwen2.5 before Qwen3 (Qwen2.5 is only matched so it can be refused). */
const FAMS = [['qwen35', /qwen[-_ .]?3[-_.]?5/i], ['qwen25', /qwen[-_ .]?2[-_.]?5/i], ['qwen3', /qwen[-_ .]?3/i], ['lfm', /lfm[-_ .]?2/i], ['granite', /granite/i]];
const MATCH = { qwen35: { gguf: 'q35', litertlm: 'q35l' }, qwen3: { gguf: 'qwen', litertlm: 'qwenl' } };
const REMOVED_FAMS = { qwen25: 'Qwen2.5', lfm: 'LFM2.5', granite: 'Granite' };      // recognised only so an imported file gets a clear message instead of loading as Gemma 3
const matchFamily = name => { const f = FAMS.find(x => x[1].test(name)); return f ? f[0] : null; };
async function importFile(file) {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (/embed/i.test(file.name)) throw new Error('"' + file.name + '" is an EmbeddingGemma (embedding / decision) model. It scores options but cannot chat, so it cannot be the assistant model. Pick a Gemma 3 270M chat file instead (.gguf works on every device; a Gemma 4 E2B .gguf is accepted too).');
  let id = Object.keys(MODELS).find(k => MODELS[k].ext === ext && !MODELS[k].fam);
  if (ext === 'litertlm') id = /270m/i.test(file.name) ? 'lrt' : 'e2b';
  const fam = matchFamily(file.name);                                   // model family from the file name -> the right engine, chat format and thinking markers
  if (fam && REMOVED_FAMS[fam]) throw new Error(REMOVED_FAMS[fam] + ' models are no longer supported in this app. Use a Gemma 3 270M, Qwen3, Qwen3.5 or Gemma 4 E2B file.');
  if (fam && MATCH[fam] && MATCH[fam][ext]) id = MATCH[fam][ext];
  else if (fam && MATCH[fam]) throw new Error('A ' + fam + ' model is not supported as .' + ext + ' (use ' + Object.keys(MATCH[fam]).map(x => '.' + x).join(' or ') + ').');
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
function resetBad() { for (const id in MODELS) { ls.del('bad2_' + id); ls.del('ok2_' + id); ls.del('crash_' + id); ls.del('safe_' + id); } }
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

const sampling = { official, effective, get: id => userSamp(id),
  set(id, o) { const c = {}; for (const k of ['temp', 'k', 'p', 'rp']) if (o && o[k] != null && o[k] !== '' && isFinite(+o[k])) c[k] = +o[k]; Object.keys(c).length ? ls.set('s_' + id, JSON.stringify(c)) : ls.del('s_' + id); },
  reset(id) { ls.del('s_' + id); }, resetAll() { for (const id in MODELS) ls.del('s_' + id); } };
window.LLAI = { sampling, MODELS, saved, abort, load, unload, generate, chat, parseToolCalls, importFile, info, selfTest, deleteAll, resetBad, register, caps, hooks: H,
  setPerf(v) { ls.set('perf', v); }, get perf() { return perfName(); }, get loaded() { return !!S.h; }, get ctx() { return S.ctx; }, get active() { return S.id ? MODELS[S.id] : null; },
  get activeId() { return S.id; }, get prog() { return S.prog || ''; }, get features() { return { ...(S.feat || {}), rich: !!(S.h && S.h.rich) }; }, get thought() { return S.thought; }, media: MEDIA,
  mtpLine() {                                                           // did speculative decoding really run? (counters arrive with the last chunk of a turn)
    if (!S.feat || !S.feat.mtp) return ''; const st = S.stats; if (!st) return '⚡ MTP on';
    const f = {}; (function walk(x) { if (!x) return; Object.entries(x.metrics || {}).forEach(([k, v]) => { f[k] = (f[k] || 0) + (Number(v) || 0); }); (x.substats || []).forEach(walk); })(st);
    const pick = re => { const k = Object.keys(f).find(n => /mtp|specul|draft/i.test(n) && re.test(n)); return k ? f[k] : null; };
    const acc = pick(/accept/i), dr = pick(/draft/i), rd = pick(/round/i), em = pick(/emit/i);
    if (![acc, dr, rd, em].some(v => v > 0)) return '⚡ MTP on (adaptive: not needed this turn)';
    return '⚡ MTP ' + (acc != null && dr ? acc + '/' + dr + ' drafted tokens accepted' : rd != null ? rd + ' rounds' : (em || acc) + ' tokens'); }, _t: { parseToolCalls, withToolPrompt, splitThink, shape, stripSpecial, matchFamily, fit, norm, order, sane, toGemma, fmtErr, isBad, markBad } };
})();
