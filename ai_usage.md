# 🤖 Life Ledger AI Chat Box: Architecture, Features and Usage

> Everything about the **🤖 AI** pill in the header: what each feature is, **how** it works inside, **when** it runs, **why** it exists, and **how to use it** with copy‑paste samples.
>
> Source of truth: `index.html` (assistant block, "Life Ledger AI Assistant (Jarvis)"), `llai-engine.js` (`window.LLAI`), `sw.js`, `Code.gs` (MCP relay) and `README.md`.

---

## Table of contents

1. [The idea in 60 seconds](#1-the-idea-in-60-seconds)
2. [Architecture](#2-architecture)
3. [What happens when you press Send](#3-what-happens-when-you-press-send)
4. [The model engine layer (`llai-engine.js`)](#4-the-model-engine-layer-llai-enginejs)
5. [Feature guide (what / how / when / why / usage)](#5-feature-guide)
6. [Settings & Model Status, field by field](#6-settings--model-status-field-by-field)
7. [Privacy and safety design](#7-privacy-and-safety-design)
8. [Offline, caching and the service worker](#8-offline-caching-and-the-service-worker)
9. [Choosing a setup (decision table)](#9-choosing-a-setup)
10. [Troubleshooting](#10-troubleshooting)
11. [Cheat sheet](#11-cheat-sheet)

---

## 1. The idea in 60 seconds

The chat box is **not just a chatbot**. It is three things stacked together:

| Layer | What it is | Needs a model? |
|---|---|---|
| ⚙️ **Rules engine** | Exact, instant commands (`add task call mom tomorrow 6 pm`). They read and change your data safely. | No |
| 🧩 **Agent** | Plans a request, reads the right tabs through **MCP tools**, applies **skills** and **memory**, and shows a **plan card** you approve before anything changes. | Optional |
| 🧠 **Language model** | A small on‑device model (Gemma / Qwen) or the Gemini API that writes answers, drafts text and rewrites loose sentences into commands. | Yes |

**Golden rule of the design:** *the model never edits your data on its own.* It can only propose a change. The app validates every field, shows it (before → after), asks you to confirm, and `undo` reverses it.

**Why it exists:** a journal + trading + money app holds a lot of data. Typing `spent 250 on lunch` is faster than opening a form, and asking "where do I lose money?" is faster than building a chart. Because small on‑device models are weak at planning and form‑filling, the app does the reliable work (rules, validation, retrieval) and uses the model only for language.

---

## 2. Architecture

### 2.1 Big picture

```mermaid
flowchart TB
  subgraph UI["Chat UI (index.html)"]
    PILL["🤖 AI pill (header)"] --> PANEL["Panel: float / side / full"]
    PANEL --> INPUT["Input · 🎤 · ➤ · 📎 · 🔴 · 🧠 Think · ⚡ MTP"]
    PANEL --> LOG["Chat log · plan cards · 🧠 thinking box"]
  end

  INPUT --> ROUTER{"Router<br/>(mode: Rules / Mixed / AI only)"}

  ROUTER -->|"/slash, exact command"| RULES["⚙️ Rules engine<br/>(validated create / edit / copy / delete)"]
  ROUTER -->|"plain text on a tab"| PAGEAWARE["📄 Page‑aware entry"]
  ROUTER -->|"how do I… / where is…"| GUIDE["📘 Built‑in app guide"]
  ROUTER -->|"everything else"| AGENT["🧩 Agent pipeline"]

  AGENT --> SKILLS["Skills (instruction snippets)"]
  AGENT --> MEM["Memory (facts + success memory)"]
  AGENT --> RETR["Retrieval: BM25 + EmbeddingGemma<br/>Decision Maker (router)"]
  AGENT --> MCP["🔌 MCP tools<br/>(read tools · propose‑change tools)"]
  AGENT --> MULTI["🕸 Master + sub agents"]

  RULES --> DATA[("App data<br/>localStorage")]
  MCP --> DATA
  AGENT --> PLAN["Plan card → you approve → undo available"]
  PLAN --> RULES

  AGENT --> LLAI["window.LLAI (llai-engine.js)"]
  LLAI --> E1["wllama (CPU, WASM)"]
  LLAI --> E2["MediaPipe LLM (WebGPU)"]
  LLAI --> E3["LiteRT‑LM (WebGPU)"]
  LLAI --> E4["Phone server (OpenAI API)"]
  AGENT -.optional cloud.-> GEM["Gemini API"]

  LLAI --> STORE[("Model files<br/>OPFS / Cache Storage")]
  SW["sw.js"] -.caches engine scripts + app shell.-> LLAI
  DATA -.optional.-> SYNC["Google Sheet sync (Code.gs)"]
  MCP -.NSE relay.-> SYNC
```

### 2.2 Components and their jobs

| Component | Where | Job |
|---|---|---|
| **Chat UI** | `ui()` in `index.html` | Pill, panel, quick buttons, settings, chips, attachments, voice |
| **Config (`cfg`)** | `localStorage` keys `ll_ai_*` | All chat preferences, per device |
| **Rules engine** | `aiRules`, `agent`, `VERB`, `ENT` tables | Exact commands for every tab; field validation; undo |
| **Page‑aware parser** | rules layer | Reads plain text as a new entry for the tab you are on |
| **App guide** | `GUIDE`, `APPMAP`, `tab_info` | Answers "how do I…" without a model |
| **Agent pipeline** | `agent()`, `agentCard` | Understand → read → skills → memory → answer / plan card |
| **Multi‑agent** | `AG_DEF`, `agGet`, `showAgents` | Master coordinator + specialist sub agents |
| **Roles** | `ROLES`, `roleApply` | Chatbot / Assistant / Agent / Mentor behaviour |
| **Skills** | `SK_DEF`, `skillsBlock` | Short instruction sets injected when they match |
| **MCP layer** | `MCP`, `MCP_V1` | Tools the agent may call (read tools + change‑proposal tools) |
| **Brain** | `BRAIN` | BM25 retrieval, optional EmbeddingGemma vectors, Decision Maker router |
| **Context packer** | `chatBudget`, `optimizeContext`, `keyWords` | Keeps long chats inside the model's window |
| **Engine layer** | `llai-engine.js` → `window.LLAI` | Download, store, load, test, run models; tools; thinking; media |
| **Redaction** | `redact()`, `SECRET_ASK` | Keeps secrets out of every prompt |
| **Service worker** | `sw.js` | Offline shell, engine‑script cache, cross‑origin isolation |

### 2.3 Where things are stored

| Data | Location | Synced to Sheet? |
|---|---|---|
| Chat settings (mode, role, switches, engine choice) | `localStorage` → `ll_ai_*` | Settings are included in `View_Settings` (AI and MCP settings) |
| Agents, skills, MCP permissions, agent memory | `localStorage` (`ll_ai_agents`, `ll_ai_skills`, `ll_ai_mcp`, memory keys) | Yes (agent memory and last 3 chats are synced) |
| Engine state flags (bad engine, last good engine, sampling) | `localStorage` → `llai_*` | No (per device) |
| **Model files** (`.gguf`, `.task`, `.litertlm`) | OPFS (private browser storage), fallback Cache Storage `ll-llai-models` | No |
| Engine scripts (jsDelivr, pinned versions) | Cache `llai-runtime` (service worker) | No |
| Secrets (sync token, URL, HF token, Gemini key) | `localStorage` | Never given to the model |

---

## 3. What happens when you press Send

The order is fixed, so you always know who answers. Earlier steps are **exact and free**; later steps use the model.

1. **Slash commands**: `/gemma …`, `/deep …`, `/think on`, `/agents`. `/gemma …` and `ai …` always go to the model.
2. **Rules**: exact commands (`add task …`, `spent 250 on lunch`, `open money tab`, `undo`).
3. **Page‑aware text**: plain text typed on a tab becomes a *new entry for that tab* (always asks first; questions are never treated as entries).
4. **App guide**: "how do I…", "where is…", "what fields does a trade need" are answered instantly from the built‑in guide.
5. **Model rewrite**: a loose sentence such as `please remind me to pay rent on 5 jan` is rewritten into one command, shown as **🧭 Understood as: …**, and saved only after you tap **Yes**.
6. **Model answer**: everything else is answered from your data or as general chat. If a tiny model only repeats its instructions, the app shows a direct answer from your data instead.

> Routing is influenced by the **mode button beside 🎤** (⚙️ Rules / 🔀 Mixed / 🤖 AI only), **Role**, **Just talk**, **AI‑first**, and **AI only: rule‑based system OFF**. See §5.

### 3.1 The agent pipeline (what the status steps mean)

When a request goes to the agent, the chat shows short step lines (turn on **👁 Show agent work details** to see all of them):

| Step shown | What it did |
|---|---|
| **Understand request** | Classified the message (general, read, analysis, action, mentor) and found the target tab / item type |
| **Reading …** | Called MCP read tools on the tabs allowed for the AI |
| **🧩 Skills · …** | Added matching skills to the prompt |
| **💾 Memory · …** | Pulled similar earlier approved items and your saved facts |
| **Plan card** | For any change: shows fields, asks you to approve, links to the result |

Retrieval depends on the **model tier**:

| Tier | Models | Behaviour |
|---|---|---|
| **tiny** | Gemma 3 270M | Single-turn `ROUTER_SYS_TINY()` + `tinyGuess()` (1-word label `task` / `analysis` / `chat`, or command/question reply). Your named item wins when the rules already found a task command. Action field fill follows your **Output format** setting (Lines or JSON). 3 short retrieved chunks, 3 rounds |
| **mid** | Gemma 4 E2B and similar | Full capability briefing. The model may classify and plan. 6 chunks, 5 rounds |

---

## 4. The model engine layer (`llai-engine.js`)

`llai-engine.js` exposes one API (`window.LLAI`) and hides every engine behind it. The chat only calls `LLAI.load()`, `LLAI.generate()`, `LLAI.chat()` (with tools), `LLAI.abort()`, `LLAI.unload()`.

### 4.1 Engines

| ID | Engine | Model | Size | Best for |
|---|---|---|---|---|
| `cpu` | wllama 2.x (llama.cpp WASM) | Gemma 3 270M GGUF | ~278 MB | Any phone or PC. Default fallback |
| `gpu` | MediaPipe LLM (WebGPU) | Gemma 3 270M `.task` | ~276 MB | Desktop, fast. File is gated on Hugging Face |
| `lrt` | LiteRT‑LM | Gemma 3 270M `.litertlm` | ~304 MB | Experimental, gated |
| `qwen` | wllama 3.x (CPU) | Qwen3 0.6B GGUF | ~397 MB | Better at agent tasks, thinking on/off, native tools |
| `q35` | wllama 3.x (CPU) | Qwen3.5 0.8B GGUF | ~533 MB | Phones and desktop |
| `qwenl` / `qwenl4` | LiteRT‑LM (WebGPU) | Qwen3 0.6B `.litertlm` (int4 ≈ 343 MB) | 343–614 MB | Desktop with WebGPU |
| `q35l` | LiteRT‑LM | Qwen3.5 0.8B `.litertlm` | import your file | Desktop with WebGPU |
| `e2b` | LiteRT‑LM JS (WebGPU) | Gemma 4 E2B | ~2.5 GB | Desktop: thinking, picture, audio, video, MTP |
| `e2bg` | wllama 3.x (CPU) | Gemma 4 E2B GGUF | ~3.2 GB (import) | Desktop only; blocked on phones |
| `srv` | Phone server (OpenAI‑compatible) | Gemma 4 E2B running **outside** the browser | none | **Phones** that want E2B |
| – | Gemini API | Gemini Flash models | cloud | Optional; prompts leave the device |

### 4.2 Automatic engine choice ("Auto")

1. Detect device: phone or desktop, WebGPU, shader‑f16, buffer limit.
2. Order: **desktop with WebGPU → `gpu`, then `cpu`**. **Phone or no WebGPU → `cpu`, then `gpu`**. The gated `gpu` file is only tried if you gave a token or imported the file.
3. The model that worked last time is tried first (no re‑download, no re‑test).
4. **Smoke test once:** the model must answer "Reply with only the word: OK" with sane text. A failure marks the engine **bad on this device for 14 days**.
5. If a chosen engine fails, the next one in the list is tried, and the errors are shown together.

### 4.3 Safety nets built into the loader

| Problem | What the engine does |
|---|---|
| Phone tab runs out of memory loading a big model | Remembers a `crash_` flag and refuses to auto‑retry; tells you to use the **Phone server** engine |
| Download interrupted | Detects a short download ("cut off") and asks to retry; stalls after 30 s are reported |
| Storage full / no OPFS | Loads straight from the picked file for this session |
| WebAssembly crash during an answer | Unloads, reloads the same model **once in safe mode** (smaller context, 1 thread, thinking off), retries; if it crashes again the engine is flagged bad |
| Phone GPU gives garbage (f16 overflow) | Forces float32 on phone GPUs |
| Gemma 4 feature will not load | Drops only that feature (MTP, then image/video, then audio) and tells you what was dropped |
| Hugging Face token | Only ever sent to `huggingface.co` / `hf.co`, never to a custom URL |

### 4.4 Performance profile

*Settings → Storage & Performance* (`LLAI.setPerf`) picks **light** (coolest), **balanced** (default) or **fast**. It changes threads, batch size, context cap and the extra tokens reserved for thinking. Threads above 4 barely help sub‑1B models and only heat a phone, so even "fast" is capped.

Multi‑thread needs **cross‑origin isolation**, which `sw.js` turns on (see §8). Without it wllama silently uses one thread.

### 4.5 Sampling

Each model uses its **official recommended values** (Gemma: temp 1.0, top‑k 64, top‑p 0.95; Qwen3: separate thinking and non‑thinking sets). You can override temperature, Top‑K, Top‑P and repeat penalty **per model** in Settings. Blank = official value. The JSON planner and tool calls keep a low temperature on purpose.

### 4.6 Prompt shaping

Small models get a **short prompt**: tiny budgets for history, system text merged into the first user turn for Gemma (no system role), longer history and a real system role for E2B and Qwen. Tool calls and tool results are kept intact (`fitRaw`) and only the oldest turns are trimmed.

---

## 5. Feature guide

Each feature uses the same card: **What · How · When · Why · Use it**.

---

### 5.1 The 🤖 AI pill and the panel

| | |
|---|---|
| **What** | The entry point. The pill is in the header; the panel has an on/off switch, 🗑️ clear, ◱ view, – minimize, ✕ close. |
| **How** | `ui()` builds the panel once. The master switch (`ll_ai_on`) controls everything. |
| **When** | Any time. With the switch **OFF** the assistant costs nothing. |
| **Why** | A heavy feature should be zero‑cost until you want it. |
| **Use it** | Tap **🤖 AI** → turn the switch on. Quick chips under the log: **ℹ️ This page**, **📋 Today**, **🔬 Overall**, **💡 Tip**. |

**Input behaviour:** `Enter` sends, `Shift+Enter` new line, the ➤ button becomes ⏹ while answering (tap to stop). The text box grows as you type. Typing `/` shows suggestions (which commands appear is configurable).

---

### 5.2 Panel view: float, side, full

| | |
|---|---|
| **What** | Three layouts: floating window, right side panel (the app shrinks beside it on wide screens), full screen. |
| **How** | Button ◱, the **view** quick button, or `/float`, `/side`, `/full`. Remembered in `ll_ai_view`. |
| **When** | Side panel while working in a tab; full screen for long analysis on a phone. |
| **Why** | You can read data and chat at the same time. |
| **Use it** | `/side` |

Settings also has **⛶ Full** to show the settings panel full screen, and a drag grip to resize the chat height (double‑click resets).

---

### 5.3 Answer length: ⚡ Quick · ⚖️ Normal · 🔬 Deep

| Mode | Tokens | History kept | Style |
|---|---|---|---|
| ⚡ **Quick** | ~70 | 1 turn | 1–2 short sentences, fastest first word |
| ⚖️ **Normal** | ~180 | 4 turns | Up to 4 short sentences (default) |
| 🔬 **Deep** | ~450 | 6 turns | Headings: *Summary, What is going well, Risks, Next steps*, bullets, real numbers |

*How:* `MODES` sets token budget, temperature, history and a hint line added to the prompt. Larger models may write longer answers within their limits.
*When:* Quick for a fact, Deep for a review.
*Use it:* click the three mode buttons or type one‑off commands:

```text
/quick summarize my week
/normal what should I focus on today?
/deep how is my win rate and where do I lose money?
```

---

### 5.4 Routing mode (button beside 🎤): ⚙️ Rules · 🔀 Mixed · 🤖 AI only

| Icon | Mode | Behaviour | Why choose it |
|---|---|---|---|
| ⚙️ | **Rules** | Only exact commands. No model. `/gemma …` or `ai …` still asks the model | Fastest, cheapest, most predictable |
| 🔀 | **Mixed** (default) | Rules first; anything else goes to the model | Best everyday setting |
| 🤖 | **AI only** | Every message goes to the model. Slash commands and Yes/No buttons still work | You want natural language for everything |

*Use it:* tap the button to cycle, or `/aionly on|off` (that command toggles the stricter *rule‑based system OFF* option, §5.5).

| Type this | ⚙️ Rules | 🔀 Mixed | 🤖 AI only |
|---|---|---|---|
| `add task gym 6 am` | Task (rule) | Task (rule) | Model rewrites, then asks |
| `how can I stay consistent?` | "Unknown command" style reply | Model answers | Model answers |
| `/gemma how am I doing overall?` | Model answers | Model answers | Model answers |

---

### 5.5 Just talk · AI‑first · "AI only: rule‑based system OFF"

| Switch | What it does | Use when |
|---|---|---|
| **Just talk** (🗣 button) | Plain chat. No agents, rules, tools or skills. Only you and the model | General questions, e.g. `explain risk:reward like I am 10` |
| **🤖 AI‑first** (Settings → Embedding + Decision Maker) | The model reads every message and fills every field. The app only gives hints, verifies against your words and corrects. Off = rules skip the model when they are sure | You want richer parsing and have a capable model loaded |
| **AI only: rule‑based system OFF** (`/aionly`) | AI creates, edits, deletes, analyses and explains. You only give the final approval | Maximum natural language; every change still needs approval |

---

### 5.6 🎭 Roles: Auto · Chatbot · Assistant · Agent · Mentor

| Role | Does | Cannot |
|---|---|---|
| 💬 **Chatbot** | General knowledge only | Read your data, change anything |
| 🧭 **Assistant** | Understands your personal data and guides you | Change anything (read only) |
| 🛠 **Agent** | Plans tasks, creates / edits / deletes with your approval | Act without approval |
| 🎓 **Mentor** | Studies past decisions, names mistakes, helps you improve money and trading skills | Give buy/sell calls |
| 🎭 **Auto** (default) | Picks per message: question → Chatbot, your data → Assistant, create/edit/delete → Agent, mistakes/improvement → Mentor | – |

*How:* `roleApply` re‑classifies the message according to the role. The button shows the role Auto chose.
*Use it:* tap **🎭 Role** and pick one, for example **Mentor** then:

```text
why do I keep breaking my stop-loss rule?
```

---

### 5.7 ⚙️ Rule commands (instant, no model)

| | |
|---|---|
| **What** | Exact commands for every tab. Add, edit, copy, delete, complete, tick, summarize, open. |
| **How** | Regex verb tables (`VERB`) plus entity tables (`ENT`) validate each field (dates, priorities, amounts). Every change shows before → after. |
| **When** | Any time. Preferred for **changing** data because it is exact. |
| **Why** | A 270M model cannot be trusted with edits; rules can. |
| **Use it** | See the samples below. |

Dates understood: `today`, `tomorrow`, `friday`, `next monday`, `12 Dec`, `on 5 jan`, `in 3 days`, `2026-12-31`.

```text
add task call mom tomorrow at 6 pm
add task finish report friday high priority
complete task call mom         |  reopen task call mom
move task call mom to 12 Dec   |  rename task call mom to call dad
set task call mom priority high |  set task call mom time 7 pm
delete task call mom           |  undo

add goal read 12 books by 31 December
set goal read to 40%           |  set goal read deadline 15 Jan
add habit walk                 |  tick habit walk

spent 250 on lunch             |  earned 5000 salary
how much did I spend on food this month

diary good day                 |  note: buy milk
add learning: gap fill rules
add RELIANCE to watchlist because breakout
create checklist Morning: wake up, walk, plan
add quote: protect capital first

log trade RELIANCE long entry 2500 exit 2550 qty 10 sl 2480 setup breakout
edit trade RELIANCE review followed plan
copy strategy Breakout | delete rule Revenge trading

open money tab | summarize trade journal | tomorrow plan | overdue
```

**Market sub-tabs:**

```text
open market dashboard | open trading styles | open sector details
add market detail FII flows | add sector detail credit growth | add stock detail ROCE
delete sector detail deposit growth | summarize sector details
```

**Bulk tasks (one approval, one undo):**

```text
/tasks add call mom tomorrow 6pm; pay bill high; buy milk
/tasks delete pay bill; buy milk
/tasks edit gym; study to tomorrow high priority
```

---

### 5.8 📄 Page‑aware entries

| | |
|---|---|
| **What** | Plain text typed while you are on a tab is read as a **new entry for that tab**. |
| **How** | The active tab selects the entity (Daily Plans → task, Goals → goal, Habits, Notes, Learning, Diary, Motivation, Money, Watchlist). Always asks before saving. Questions are never treated as entries. |
| **When** | You are already on the tab you want to add to. On the Dashboard a phrase without `add` is treated as chat. |
| **Why** | Shortest possible typing. |

| On tab | You type | Result |
|---|---|---|
| Daily Plans | `call mom friday at 7 pm urgent` | New task |
| Goals | `learn guitar by 31 dec` | New goal |
| Habits | `meditate` | New habit |
| Money | `250 lunch` or `salary 50000` | Expense / income |
| Diary | `today was a great day` | Diary line |
| Watchlist | `reliance breakout` | Watchlist stock |
| Motivation | `never average a loser` | Quote |

---

### 5.9 📘 Built‑in app guide and "explain"

| | |
|---|---|
| **What** | Instant answers about the app itself: where things are, what a field means, how to create/edit/copy/delete. |
| **How** | `GUIDE` / `APPMAP` / `tab_info` tool. Contains **no personal data**. |
| **When** | "how do I…", "where is…", "what fields does a trade need", "tell me about this page". |
| **Why** | Accurate and instant; a small model would guess. |

```text
how do I back up my data?
list all tabs and forms
what fields does a sector detail need
tell me about the trade journal tab
where do I set my risk?
what fields does a trade need
how to edit a goal
tell me about this page      (or tap ℹ️ This page)
```

---

### 5.10 🧭 "Understood as…" (model rewrite into a command)

| | |
|---|---|
| **What** | The model turns a natural sentence into **one command**, then shows it for approval. |
| **How** | Common phrases are rewritten by built-in rules (shown as **✏️ Read as:**). Other action sentences go to the planner. Nothing is saved until you approve. |
| **When** | Any time for the phrases below. Other sentences need a model. |
| **Why** | Natural language without letting the model touch your data directly. |

| You type | Rewritten to |
|---|---|
| `i spent 500 on petrol` / `petrol cost me 500` | `spent 500 on petrol` |
| `i did my walk today` | `tick habit walk` |
| `i want to read 12 books this year` | `add goal read 12 books …` |
| `please remind me to pay rent on 5 jan` | `add task pay rent 5 jan` |

---

### 5.11 ✅ Plan cards, confirmation, Autopilot and undo

| | |
|---|---|
| **What** | Every change is first shown as a **plan card** with fields and buttons. |
| **How** | The agent proposes via change tools (`create_record`, `update_record`, `copy_record`, `delete_record`, `complete_record`). The app validates, you approve, related tabs are re‑checked (**✔ Checked** line + **📄 Open** button). `undo` reverses the last change. |
| **When** | Any create / edit / copy / delete / complete. |
| **Why** | A wrong small‑model guess must never silently corrupt data. |

Switches:

| Setting | Effect |
|---|---|
| **Confirm before changes** | Ask before saving rule commands |
| **💬 Step‑by‑step questions** | ON: asks one short question per missing field. OFF = **Autopilot**: AI does everything and asks only for final approval (`/auto on`) |
| **👁 Show agent work details** | ON: all steps visible. OFF: short status + thinking + answer (`/agent show|hide`) |

Fields the app cannot invent (trade symbol and prices, money amount, watchlist symbol) are always asked, one question at a time.

---

### 5.12 ➕ Create / ✏️ Edit / 📋 Copy / 🗑️ Delete with the model's help

| | |
|---|---|
| **What** | `add trade`, `create checklist`, `add strategy`, `add market plan`, `add rule`, `add strength`, `add learning`, `add goal` fill a **full item** from your topic and data. |
| **How** | Built‑in draft appears instantly; if a model is loaded it writes on top. Buttons: **🔁 Gemma redraft** (new version), **✏️ Change a field**. Gemma receives the tab's purpose and exact form; the reply is parsed tolerantly, placeholders and wrong values are dropped, and a looping model is stopped. |
| **When** | You want a complete item without filling the form. |
| **Why** | The form is long; the model drafts text, the app validates. |
| **Use it** | |

```text
add trade                           (shows what a trade needs, then asks each missing field)
create 10 intraday trading checklist
create 3 discipline quotes          (built-in quotes first; tap "Ask Gemma instead" for AI-written ones)
/gemma create strategy for first-hour breakout
/gemma edit goal read 12 books change deadline to 15 jan
/gemma delete rule revenge trade
```

If several records match, you pick one. Type a tab name (e.g. `checklist`) for its menu: **Create / Edit / Copy / Delete / List / Analyse / Guide / Open**.

---

### 5.13 🔌 MCP tools (what the agent can read and propose)

| | |
|---|---|
| **What** | A tool layer. The agent only sees your data through these tools, and each tool and each tab can be switched off. |
| **How** | 🔧 **MCP** button → master switch, per‑tool switches, **🗂 Tabs the AI may read**. Tools you switch on become tools the model may call. Resources, Tools and Prompts can be added by hand, imported/exported as JSON, or connected from a remote MCP server over HTTP. |
| **When** | Whenever the agent needs facts from your tabs. |
| **Why** | You control exactly what the AI can see. Settings and Activity Log tabs are **never** shared. |

**Built‑in read tools:** `tabs`, `gaps` (empty fields), `values` (names you already use), `tab_info`, `entities`, `schema`, `records`, `recall`, `search`, `summary`, `week`, `trading_review`, `how_to`, `facts`.
**Built‑in change tools (propose only):** `create_record`, `update_record`, `copy_record`, `delete_record`, `complete_record`.

**MCP verbs (type `/mcp`):** 📄 page · ➕ create · ✏️ edit · 📋 copy · 🗑️ delete · 📊 analyse · 🔧 settings. Synonyms work (`open`, `add`, `change`, `duplicate`, `remove`, `review`).

```text
/mcp                       (opens the verb menu)
/mcp page money            (read the Money page details)
/mcp analyse trading
/mcp create task
what is not filled in my trades?        (uses the gaps tool)
which categories do I use for money?    (uses the values tool)
```

**NSE MCP (market data):** browsers cannot call `https://mcp.nseindia.in/` (CORS). The app sends it through **your Apps Script relay** (`action:"mcp"` in `Code.gs`, which only forwards to that host and never touches Sheet data). Sync must be connected.

```text
what is India VIX now?          (with the NSE MCP server added and switched on)
```

---

### 5.14 🕸 Multi‑agent: master + sub agents

| | |
|---|---|
| **What** | A **Master Coordinator** picks specialists, each reads its own tabs and tools, then the master merges the notes into **one** answer. |
| **How** | `AG_DEF` defaults below. Manage with `/agents` (create, save, switch on/off) or long‑press the **🕸 Multi‑agent** button. A sub agent has name, icon, trigger words, allowed tabs, allowed tools and a prompt. |
| **When** | Questions that cross areas, e.g. trading + habits. |
| **Why** | Small models do better with narrow jobs than one huge prompt. |

| Default agent | Reads tabs | Tools | Focus |
|---|---|---|---|
| 🧠 **Master Coordinator** | – | – | Resolves conflicts, gives key finding, main risk, one next step |
| 💰 **Finance Agent** | money, goals | summary, records, week, search | Biggest leak, savings rate, budget |
| 📈 **Trading Agent** | journal, trading, watchlist | summary, records, trading_review, search | Win rate, reward:risk, best/worst setups |
| 🎓 **Personal Mentor** | journal, psychology, diary, habits | week, trading_review, summary, recall | Repeated mistakes, one habit for the week |
| 🛡 **Risk Manager** | trading, journal, money | trading_review, summary, records | Stop‑loss, position size, drawdown, loss limits |

```text
/agents                                   (open the manager)
Review my trading and my habits this week and tell me one thing to fix
@finance @risk check my money and stop loss
@all how am I doing this week?            (runs enabled sub agents: up to 4, 2 on tiny)
/agent show                               (watch master ↔ sub agent messages)
/agent hide                               (final answer only)
```

**Latest multi-agent behaviour:**
- **Smart picking:** uses word-boundary matching (`\b`) so trigger words never fire inside unrelated words, shows exact match reasons in the card, and supports **`@all`**.
- **Reliability & timing:** every handoff shows `chars` read, elapsed seconds, and a reliability score (`40%` `DATA FALLBACK`, `60%` low confidence, `80%` medium, `95%` high). The card footer displays `avg XX%`.
- **Conflict detection:** a 0-token check flags opposing signals across specialists (`⚖️ Cross-agent tension detected`) so the Master balances positives against risks.
- **Safe fallbacks:** empty/error sub-agent replies fall back to saved data instead of aborting the run; empty tabs skip pointless retries.
- **Temporary specialists:** if no permanent agent matches a data question, a `⏳ temp sub agent` runs and then asks **Keep** (locked permanently) or **Delete** once finished.

**👁 Agent chat: show/hide** controls whether the agents' messages appear. The final answer is always shown.

---

### 5.15 🧩 Skills

| | |
|---|---|
| **What** | Short instruction sets the assistant applies when they match your question. A chip under the answer shows which skill ran. |
| **How** | Stored in `ll_ai_skills`. Each has a trigger word list and `always` flag. Create, edit, copy, delete by plain sentences (`create skill …`) or the **🧩 Skills** button. |
| **When** | Your wording contains a trigger, or the skill is marked *always*. |
| **Why** | Teach the AI your house style without retraining anything. |

**Three defaults (resettable):**

| Skill | Trigger | Instruction (summary) |
|---|---|---|
| `brief` | always | Short plain sentences, lead with the answer, never invent numbers |
| `planner` | plan, schedule, break down, organise, roadmap | 3–6 small steps with a day/time, max 12 words per step |
| `risk-check` | trade, trading, stop loss, risk, position size, option | State risk per trade, stop‑loss, reward:risk, one discipline reminder; never promise profit |

```text
/skills on
/skills                      (lists, and shows which were applied to the last answer)
plan my week to finish the report      → planner skill applies
is my position size safe for this trade? → risk-check applies
```

---

### 5.16 🧠 Memory (three kinds)

| Kind | What | How you use it |
|---|---|---|
| **Facts** | Things you tell it to remember | `remember that I trade only the first hour` · `what do you remember` · `forget …` · `forget everything` |
| **Agent success memory** | Learns from approved actions and your ratings so similar requests are handled better | `/memory on|off|clear`, `/memory add <note>`, rate the last answer with `/good` or `/bad` (or 👍/👎) |
| **Chat history** | The last chats | **📜 History** / `/history`; export / import merges; synced |

*Why:* continuity across sessions without re‑explaining your rules.
Memory is on by default; turn it off in Settings if you want a stateless assistant.

---

### 5.17 🧬 Brain: retrieval, Embedding and Decision Maker

| | |
|---|---|
| **What** | Finds the right data chunks and the right route for a message. |
| **How** | **BM25** keyword retrieval always works and is instant. If you load **EmbeddingGemma** it is fused with BM25 (reciprocal‑rank fusion) for meaning‑based search. A **Decision Maker** model helps routing. Everything is **lazy**: nothing downloads until you press a button in *Settings → 🧬 Embedding + Decision Maker*. |
| **When** | Questions about your data, "search by meaning", smart routing. |
| **Why** | Small models cannot read your whole history; retrieval picks 3 to 6 relevant chunks. |

Buttons: **⬇️ Embedding (Hugging Face)**, **📁 Embedding (file)**, **⬇️ Decision Maker (Hugging Face)**, **📁 Decision Maker (file)**, **🔄 Re‑index my data**, **🧪 Check every tab**.
Tip: after adding lots of data, press **🔄 Re‑index my data**.

---

### 5.18 🧠 Think (reasoning)

| | |
|---|---|
| **What** | The model reasons first and shows a collapsible **🧠 thinking** box above the answer. |
| **How** | `🧠 Think: Off/On` button or `/think on|off` (off by default, slower). Per engine: |
| | **Gemini:** streams a thought summary; effort Low / Medium / High / Auto. |
| | **Qwen3 / Qwen3.5:** native thinking switch in the chat template. |
| | **Gemma 4 E2B:** reasons in `<thinking>` tags, answers in `<answer>` tags; Gemma's own thought channel is understood too. If tags are skipped you still get the reply. |
| | **Gemma 3 270M:** ignores Think (too small). |
| **When** | Multi‑step questions: "why did my last 3 trades fail?" |
| **Why** | Better reasoning on harder questions. Thinking is hidden by default setting *Show the thinking in chat* can be toggled, and is **never saved** to chat memory or downloads. |

```text
/think on
why did my last 3 trades fail?
```

---

### 5.19 📎 Attach, 🔴 Record, video (multimodal)

| | |
|---|---|
| **What** | Send pictures, audio or video with your question. Up to **6 files**. |
| **How** | Needs **Gemma 4 E2B (WebGPU)** or **Gemini**. Pictures shrink to 768 px; audio becomes 16 kHz mono (first 30 s); video becomes 4/6/8 evenly spaced frames plus its soundtrack. The model takes at most 8 pictures per question, shared between frames and pictures. 🔴 Record captures up to 30 s. You can also drag a file onto the chat. |
| **When** | Reading a chart screenshot, a receipt, a voice note, a short clip. |
| **Why** | Describe something instead of typing it. |

```text
[📎 chart.png]  What pattern is this and where would my stop go?
[📎 receipt.jpg] Add this as an expense
[🔴 voice]      Summarize what I said
```

Switches: **🖼️🎬 Picture + video**, **🎧 Audio**, **⚡ MTP**, **Video frames sent (4/6/8)**. A change reloads the model next use. On phones these start **off** (they need extra GPU memory) and are opt‑in.
**⚡ MTP** (multi‑token prediction) speeds up Gemma 4 E2B; the status line says whether it really ran (rounds and accepted tokens).

---

### 5.20 🎤 Voice: speak, listen, hands‑free

| Control | What it does |
|---|---|
| 🎤 | Voice input (browser speech recognition). Language box defaults to `en-IN` |
| **Speak replies** | Reads answers aloud |
| **Hands‑free** | Keeps listening after each reply |

*When:* driving, cooking, quick logging. *Use it:* tap 🎤 and say `spent two fifty on lunch`.

---

### 5.21 📚 Saved answers and downloads

| | |
|---|---|
| **What** | Keep long answers. |
| **How** | `/save` stores the last answer, **📚 Saved** (or `/saved`) lists them, `/download` exports as `.md`. |
| **When** | After a `/deep` analysis you want to keep. |

---

### 5.22 📄 Summarize Tab · ✨ Gemma Summary

| | |
|---|---|
| **What** | **📄 Summarize Tab** = instant rule‑based summary of the current tab (no model). **✨ Gemma Summary** = model‑written summary. |
| **Use it** | `summarize dashboard`, `summarize goals`, `summarize trade journal`, or tap the buttons. |

---

### 5.23 🧑‍🏫 Trading mentor and follow‑ups

| | |
|---|---|
| **What** | `mentor review my trading` reads journal, plans and rules and reports win rate, reward:risk, missing stop‑loss or review, losing streaks, plan breaks, then suggests next steps. `follow ups` lists overdue tasks, trades without review or stop‑loss, goals near deadline, and a missing plan or diary. |
| **How** | Uses `trading_review` and the follow‑up scan. **Education only. Never a buy or sell call.** |
| **Use it** | |

```text
mentor review my trading
follow ups
what is pending today?
```

---

### 5.24 📋 Context meter and long‑chat packing

| | |
|---|---|
| **What** | A bar showing tokens used vs the model's window (also in Settings). |
| **How** | `chatBudget()` keeps recent turns in full and folds older ones into an **extractive keyword summary** (no paraphrasing, so nothing is invented). Budget depends on model: 270M keeps 2 turns, Qwen ~3, Gemma 4 E2B ~5, Gemini ~6. |
| **Why** | Follow‑ups keep working without overflowing a small context. |

---

### 5.25 🎯 Task‑based instruction

Switch: **Send a task‑based instruction with every message**. It adds a short hint matched to the message kind (answer, plan, analyse, change). Turn off if a very small model starts echoing instructions.

---

### 5.26 🔋 Battery saver and background work

| | |
|---|---|
| **What** | Unloads the model after you leave the app and pauses background AI work. |
| **How** | **🔋 Battery saver** switch, **Unload after** 10 s – 5 min, optional **stricter at battery ≤ 20 %**. `/battery 30` sets 30 s and turns it on; `/battery on|off`. The model also unloads when idle (E2B stays 5 min). |
| **Why** | Models use RAM and CPU. Phones heat up. |

---

### 5.27 🔔 Notifications

`/notify on`, `/notify off`, `/notify test` (opens *Settings → Notifications*). Briefing and weekly summaries run through the app's notification module.

---

### 5.28 🌐 Gemini API (optional cloud)

| | |
|---|---|
| **What** | Use Google Gemini instead of a local model. |
| **How** | *AI source → Gemini API*, paste your own key (`AIza…`), set the model name and thinking effort. |
| **Privacy** | Prompts and attachments **are sent to Google**; the app says so. Key is stored in `ll_ai_gkey` and never put in a prompt. |
| **When** | Weak phone, or you want bigger‑model quality. |

---

### 5.29 📱 Phone server (Gemma 4 E2B on Android)

| | |
|---|---|
| **What** | The browser talks to a local OpenAI‑compatible server running outside the browser. |
| **Why** | A 2–3 GB model crashes a phone browser tab ("Aw, Snap!"). A native app has no such limit. |
| **How** | Install a server app (for example **OlliteRT**, URL `http://127.0.0.1:8000`) or run `llama-server` in Termux (`http://127.0.0.1:8080`). In **Settings → Engine** choose **Gemma 4 E2B · Phone server** and set the URL. If Chrome asks about local network access, tap **Allow**. |
| **Limits** | No picture/audio; chat, thinking and tab assistant work. The server must allow CORS. |

---

### 5.30 🩺 Health, self‑test and "Retry all engines"

| Button | Use it when |
|---|---|
| **Run self‑test** | Check device caps, stored models, engine loaded and one reply |
| **Retry all engines** | An engine was marked bad or crashed; clears the flags |
| **Delete model** | Free storage |
| **Download / Load Model** | First run; later it only asks **Load now / Not now** |
| **📁 Load local file** | Import `.gguf`, `.task` or `.litertlm` yourself |
| **🧪 Check every tab** | Verify the assistant can read each tab |

---

## 6. Settings & Model Status, field by field

| Setting | Meaning |
|---|---|
| Speak replies / Hands‑free / Voice language | Voice behaviour |
| Confirm before changes | Ask before rule commands save |
| Step‑by‑step questions | OFF = Autopilot (`/auto on`) |
| Show agent work details | `/agent show|hide` |
| Use skills | `/skills on|off` |
| Task‑based instruction | See §5.25 |
| Agent success memory | See §5.16 |
| Show message time & reply speed | Hover on a bubble |
| AI only: rule system OFF | See §5.5 |
| Battery saver (+ unload time, stricter at ≤ 20 %) | See §5.26 |
| **Engine** | Auto or a specific model |
| **.gguf runs on** Desktop / Phone | CPU (recommended) or WebGPU (experimental) |
| Picture / Audio / MTP / Video frames | Gemma 4 E2B switches |
| **AI source** | On this device or Gemini |
| Gemini key / model / thinking effort | Cloud options |
| Show the thinking in chat | Hide or show the 🧠 box |
| **Sampling** | Temperature, Top‑K, Top‑P, Repeat penalty per model |
| **Output format** | Auto / Lines (small models) / JSON (larger models) for agent planning |
| Phone server URL | `http://127.0.0.1:8000` or `:8080` |
| Custom model URL | Download another build instead of the default |
| HF token | Only for gated Hugging Face files |

---

## 7. Privacy and safety design

| Protection | How it works |
|---|---|
| **Model cannot edit data** | Only rules write data; the model proposes; you approve; `undo` exists |
| **Secrets hidden** | `redact()` replaces the sync token, Web App URL, HF token, Gemini key, `hf_…`, `AIza…` and Apps Script URLs with `[hidden]` in every prompt. Questions mentioning tokens, passwords, API keys or the sync URL are refused by rule |
| **Tab permissions** | 🔧 MCP → turn tabs off; Settings and Activity Log are never shared |
| **On‑device by default** | Local engines send nothing off the device |
| **Cloud is opt‑in** | Gemini is only used if you select it and add your own key |
| **Education only** | Mentor and trading answers never recommend a trade |
| **Bubble tag** | Shows whether an answer came from a rule, guide, data or chat |
| **Honesty note** | A small model can be wrong. Verify numbers against the tab. Use rules to change things, the model to explain |

What the browser contacts for AI: `cdn.jsdelivr.net` (pinned engine scripts, first use), `huggingface.co` (model download, once), your Apps Script URL (NSE relay only if used), Google Gemini (only if chosen).

---

## 8. Offline, caching and the service worker

`sw.js` (currently **`CACHE_VERSION = 'v148'`**; bump it on every deploy):

| Request | Strategy |
|---|---|
| Same‑origin app files (`index.html`, `llai-engine.js`, manifest, icons) | Cache first, refreshed in background; navigations fall back to `index.html` |
| Google Fonts | Cached as used |
| **`cdn.jsdelivr.net` engine scripts** | Cache‑first in the **unversioned `llai-runtime` cache** when the URL has an exact version (`@x.y.z`), so app updates never re‑download engines |
| Google Apps Script, Google domains, non‑GET | Always live network |

**Cross‑origin isolation:** the service worker adds `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: credentialless` to the app's responses. This unlocks multi‑threaded WebAssembly, so local models answer faster. After the very first install, **reload once**. If anything breaks, set `ENABLE_ISOLATION = false` in `sw.js` and bump `CACHE_VERSION`.

Offline: the app and rules work offline. A local model that is already stored also works offline. Gemini and the NSE relay need internet.

---

## 9. Choosing a setup

| Your device | Recommended setup | Why |
|---|---|---|
| Any phone, low RAM | **Gemma 3 270M · CPU** (Auto) | ~278 MB, no WebGPU needed |
| Phone, want smarter agent tasks | **Qwen3 0.6B** or **Qwen3.5 0.8B** GGUF | Better at tools and thinking |
| Android phone, want Gemma 4 E2B | **Phone server** (OlliteRT or Termux) | Avoids the browser memory limit |
| Desktop with WebGPU | **Gemma 4 E2B · WebGPU** | Thinking, picture, audio, video, MTP |
| Desktop, no WebGPU | Qwen3 / Gemma 3 270M CPU | Works everywhere |
| Weak device but want quality | **Gemini API** | Cloud (data leaves the device) |
| Want zero model cost | **⚙️ Rules** mode | Instant commands only |

---

## 10. Troubleshooting

| Problem | Fix |
|---|---|
| Assistant or install does not work | Use `https://` or `http://localhost`, not `file://`; keep `llai-engine.js`, `sw.js`, icons next to `index.html` |
| Model will not load / empty or garbled reply | Press **Retry all engines**; on phones use Gemma 3 270M CPU (`.gguf`) |
| Engine marked "bad" | It is skipped for 14 days; **Retry all engines** clears it |
| Chrome "Aw, Snap!" on phone with Gemma 4 | Tab out of memory. Use **Phone server**. After a crash the app stops retrying automatically |
| "No file yet" | Tap **Load model file** and pick your `.gguf` (Gemma 4 E2B GGUF has no default URL) |
| HTTP 401/403 on download | File is gated: accept licence on Hugging Face and paste an `hf_` token, or import the file |
| wllama 3.x error about Memory64 | Update Chrome to 133+ or use a `.litertlm` model on WebGPU |
| Slow answers | Settings → Performance **fast**, reload once so multi‑thread is active, use ⚡ Quick, switch Think off |
| Model "only repeats instructions" | Turn off **task‑based instruction**; the app already falls back to a direct data answer |
| Picture/audio refused | The encoder was dropped; turn the switch on and reload, desktop WebGPU only |
| Cannot reach phone server | Server app must be running and allow CORS; check URL and allow local network access |
| NSE tool does nothing | Connect Sheet sync, add the NSE MCP server, redeploy `Code.gs` as a **New version** |
| Answers ignore a tab | 🔧 MCP → check that tab is switched on; **🔄 Re‑index my data** |

Debug: set `localStorage.llai_debug = '1'` to log what the runtime returns (thinking and tool calls).

---

## 11. Cheat sheet

```text
MODES      ⚙️ Rules · 🔀 Mixed · 🤖 AI only      ⚡ Quick · ⚖️ Normal · 🔬 Deep
VIEW       /float  /side  /full
MODEL      /gemma <q> (/g /ai)   /quick  /normal  /deep   /think on|off   /stop   /clear
SAVE       /save   /saved   /download
AGENT      /agents   /agent show|hide   /auto on|off   /aionly on|off   /skills   /mcp
MEMORY     /memory on|off|clear   /history   /good   /bad   remember that …   what do you remember   forget …
BULK       /tasks add a; b; c    /tasks delete a; b    /tasks edit a; b to <change>
SYSTEM     /battery 30   /notify on|off|test   /help   undo

TRY FIRST
  add task call mom tomorrow at 6 pm
  spent 250 on lunch
  what should I focus on today?
  /deep how is my win rate and where do I lose money?
  mentor review my trading
  Review my trading and my habits this week and tell me one thing to fix
  follow ups
```

> **Disclaimer:** Life Ledger is a personal journaling and planning tool. Nothing in the assistant is financial advice, and a small on‑device model can be wrong. Always check numbers against your own records.
