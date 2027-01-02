# 📒 Life Ledger

**A personal diary, trading journal and life-lessons tracker that runs entirely in your browser.**

Plan your day, build habits, track goals, journal every trade, manage money and risk, and keep your trading psychology in front of you. It works on phone and desktop, installs as an app, works offline, and needs no server, no build step and no sign-up.

> Your data lives in **your browser**. Optionally it syncs to **your own private Google Sheet**, with optional **end-to-end encryption**. There is no Life Ledger server.

---

## Table of contents

1. [Features](#-features)
2. [Quick start](#-quick-start)
3. [Google Sheet sync](#%EF%B8%8F-google-sheet-sync-optional)
4. [End-to-end encryption](#-end-to-end-encryption)
5. [Backup, restore and wipe](#-backup-restore-and-wipe)
6. [Assistant (on-device AI)](#-assistant-optional-ai)
7. [Chat examples for every tab](#%EF%B8%8F-chat-examples-for-every-tab)
8. [Offline, PWA and service worker](#-offline-pwa-and-service-worker)
9. [Privacy and security](#-privacy-and-security)
10. [Tech stack and project structure](#%EF%B8%8F-tech-stack)
11. [Updating and troubleshooting](#-updating-and-troubleshooting)
12. [Disclaimer](#%EF%B8%8F-disclaimer)

---

## ✨ Features

| Area | What you get |
|---|---|
| ⚡ **Dashboard** | Daily score, recent activity, 12 live tiles (Diary, Checklists, Watchlist, Market Knowledge, Trading Styles, Market Plan, Goals, Money, Trades, Learning, Strengths, Notes), mindset quote, today's market plan, task and habit score, goals progress, risk and money status, week view, overdue warnings |
| 🎯 **Goals** | Milestones, progress history, linked habits, tap-to-expand cards, duplicate goal |
| 🔥 **Habits** | Weekly consistency grid, streaks, drag to reorder, daily reminders |
| 📔 **Diary** | Notebook with page-flip. Left page is the previous day, right page is the selected day split into Morning / Afternoon / Evening / Night. Rich text (headings, bold, highlight, colours, bullets, checklists), mood, special-day ribbon, calendar and search, full look customisation |
| 📋 **Daily Plans** | Tasks with priority, time of day and repeat (daily / weekdays / weekly / monthly / yearly / custom days), bulk actions for overdue tasks |
| 🗺️ **Market Plan** | Pre-market bull / bear / neutral scenarios, key levels, post-market analysis, duplicate plan |
| 🏛️ **Market hub** | One tab with four sub-tabs: Checklists, Watchlist, Trading Styles, Market Knowledge |
| ✅ **Checklists** | Day, Trading and time-based Market Analysis checklists (daily / weekly / monthly / yearly), notes, auto-create for the next period, copy |
| ⭐ **Watchlist** | F&O stock search, reason for adding, 11-star bearish ↔ bullish strength, evening review, hit rate |
| 🧭 **Trading Styles** | Intraday / Swing / Long-term plans per market view (bullish, bearish, sideways) for Stocks, Futures, Options Buyer and Options Writer, with rating, confidence, improvements and results log |
| 🎓 **Market Knowledge** | Daily "what I learned", institution and algo thinking, tags, recall mode with spaced review, learning streak |
| 📈 **Trading** | Risk settings, position-size calculator, strategies with pre-trade rule checklists, win / loss / drawdown stats |
| 📓 **Trade Journal** | Live and Paper trades, ongoing trades with live P&L, filters, R:R, duplicate trade |
| 💰 **Money Tracker** | Income and expenses, categories, budgets, calendar heatmap, duplicate entry |
| 🧘 **Psychology / ✨ Motivation** | Your own rules and quotes that rotate on the dashboard |
| 🧠 **Learning** | Searchable learning journal with tags |
| 📊 **Analytics** | Daily score, diary words and mood, knowledge, checklists, watchlist bias, strategies, plan follow rate, money, task and habit trends, P&L curve, drawdown, activity heatmap, pie charts |
| 🧾 **Log** | Last 150 activities (added / edited / deleted / completed) across every tab, filter and search, tap to jump to the item. Stored locally and synced |
| 📅 **Calendar** | Tasks, habits, trades and money in one monthly view |
| 💪 **Strengths** | Strengths and weaknesses with a self-assessment radar |
| 📝 **Notes** | Colourful sticky-note board |
| 🤖 **Assistant** | Optional chat and voice helper with agents, skills and MCP tools: on-device Gemma 3 270M, Gemma 4 E2B, Qwen3 / Qwen3.5, or the Gemini API |
| 🐾 **Pet** | Tiny pet (cat, dog, dino, lion or tiger) with its own settings; layout and pet preferences sync with your data |
| ⚙️ **Settings** | Profile, theme, backup and restore, tab order, Google Sheet sync and encryption, pet, storage and performance panel |

### Quality of life

- ☁️ **Automatic sync, no prompts.** Opening the app pulls the Sheet; every edit uploads about 1.5 s later. If two devices both changed, they are merged automatically.
- 📴 **Offline mode.** A header pill and banner show when you are offline. Keep editing: changes are saved on the device and uploaded when you are back online.
- 📲 **Installable PWA.** Add it to your home screen. A service worker keeps the app and the assistant's engine files available with no internet.
- 📲 **One-tap device setup.** *Copy setup link* in Settings gives a link that connects another device to your Sheet automatically.
- 🔀 **Rearrangeable tabs.** Hold a tab in the bar for half a second and drag it, or open *Settings → Tab Order & Visibility* to drag tabs by their handle, switch tabs on or off, or reset. Dashboard and Settings always stay visible. Keyboard: `Alt+Shift+←/→` on a tab, or arrow keys on a handle. Saved per device.
- 🌙 / ☀️ **Dark and light theme**, 🔎 **global search**, ⏱ **12-hour header clock**.
- ↺ **Popup recovery.** If a popup closes by accident, half-filled details come back; the **↺** button resets to a fresh form.
- 🛡️ Selecting text in a popup and releasing the mouse outside no longer closes it.
- 📋 **Duplicate** buttons on goals, market plans, strategies, trades and money entries.

---

## 🚀 Quick start

### Use it locally

1. Download the project files.
2. Open `index.html` in any modern browser. The planner works right away.
3. For the **assistant**, **offline install** and **sync encryption**, serve the files over `https://` or `http://localhost`. Browsers block the service worker, model storage and Web Crypto on `file://`. Keep `llai-engine.js`, `sw.js`, `manifest.webmanifest` and the two icons next to `index.html`.

```bash
# quick local server (any one of these)
python3 -m http.server 8080
npx serve .
```

Then open `http://localhost:8080`.

### Host it free on GitHub Pages

1. Create a new GitHub repository.
2. Upload `index.html`, `llai-engine.js`, `sw.js`, `manifest.webmanifest`, `icon-192.png`, `icon-512.png` and `README.md`.
3. Go to **Settings → Pages**, choose **Deploy from a branch → `main` → `/ (root)`**, and save.
4. Open `https://<your-username>.github.io/<repo-name>/` on any device and use *Add to Home Screen* / *Install*.

> ⚠️ `icon-192.png` and `icon-512.png` are listed in the service worker's install list. If either file is missing, the service worker install fails and offline mode will not work.

---

## ☁️ Google Sheet sync (optional)

Sync uses **your own Google Sheet** and a small Google Apps Script web app (`Code.gs`, version 6). Nothing passes through any other server.

### Set up the Sheet

1. Create a new Google Sheet.
2. Open **Extensions → Apps Script** and paste the contents of `Code.gs`.
3. Replace `CHANGE_THIS_TO_YOUR_OWN_SECRET` with a long random token (30+ characters). **Never commit your real token to GitHub.**
4. Click **Deploy → New deployment → Web app**. Set *Execute as* **Me** and *Who has access* **Anyone**, then deploy and copy the **Web App URL** (ends in `/exec`).
5. Reload the Sheet once so the **🔐 LifeOS** menu appears.
6. *(Optional)* For the NSE MCP relay, run `authorizeMcp` once from the Apps Script editor (Run button) to grant permission, then deploy a **New version**.
7. *(Optional)* Menu **🔐 LifeOS → ⏰ Turn on daily auto-backup** adds a daily trigger (about 3 AM) that saves a `Backup_` tab only when the data changed.

### Connect the app

1. In the app open **Settings → ☁️ Google Sheet Sync**.
2. Enter the **Web App URL** and **Secret token**, then click **🔗 Save & Connect**.
3. On another device, either repeat step 2 or open the **📲 setup link** you copied (it contains the URL and token, so share it with nobody).

The URL, token and passphrase are stored only in that device's browser storage, never in this repository.

### Sync controls

| Button | What it does |
|---|---|
| 🔄 Sync Now | Pull and merge immediately |
| 📲 Copy setup link | Connect another device without typing |
| ⬇️ Import from Sheet | Copy the Sheet's data to this device. If the main data tab is empty, it is rebuilt from the `View_` tabs |
| ⬆️ Import Backup File | Merge a `.json` backup into this device |
| 🕘 Load Backups / ♻️ Restore Selected | List and restore Sheet backup tabs |
| ⚠️ Wipe All Data (Sync section) | Clears **only the Sheet**, after saving a full backup tab. This device keeps its data |
| Disconnect | Stop syncing on this device |

### What the Sheet contains

| Tab | Purpose |
|---|---|
| `Life_Ledger_Data` | The real data store: your whole dataset as JSON, split into 40,000-character chunks, with an `updatedAt` stamp in `B1` |
| `View_<name>` | Readable, **view-only** tables (for example `View_tasks`, `View_trades`) created when encryption is **off**. Edit data in the app, not here |
| `View_Settings` | Everything that is not a list of records (profile, settings, layout, pet, custom categories, budgets, theme, AI and MCP settings), so it can be seen and rescue-restored |
| `Backup_YYYYMMDD_HHMMSS` | Snapshots taken before a wipe or restore (newest **10** kept) plus optional daily auto-backups (newest **7** kept in separate slots, so they never push out a safety copy) |

### Apps Script endpoints

All requests need the `token`. Responses include `v` (script version) so the app can detect an outdated deployment.

| Method | Parameters | Result |
|---|---|---|
| `GET` | `since=<timestamp>` | `unchanged: true` if nothing changed, otherwise `updatedAt` and `data` |
| `GET` | `action=backups` | List of backup tabs (name, time, record count, reason) |
| `GET` | `action=views` | Data rebuilt from the `View_` tabs (rescue path) |
| `POST` | `{token, data}` | Upload and mirror to `View_` tabs |
| `POST` | `{token, action:"wipe"}` | Back up, then reset the Sheet |
| `POST` | `{token, action:"restore", name}` | Restore a backup tab (current data is backed up first) |
| `POST` | `{token, action:"mcp", url, headers, body}` | NSE MCP relay: forwards a request to `https://mcp.nseindia.in/` only (a browser cannot call NSE directly). Never touches the Sheet data |

> **After editing `Code.gs`:** saving is not enough. Click **Deploy → Manage deployments → ✏️ → Version: New version → Deploy**, otherwise the live `/exec` URL keeps running the old code.

---

## 🔐 End-to-end encryption

Turn this on if you do not want your data readable in the Sheet (or by anyone with access to it).

- **Algorithm:** AES-256-GCM, key derived from your passphrase with PBKDF2-SHA256 (250,000 iterations), random salt and IV. Done in your browser with Web Crypto.
- **The passphrase never leaves the device.** The Sheet only stores scrambled text.
- **Turn it on:** *Settings → Google Sheet Sync → 🔐 Encryption passphrase* (minimum 8 characters, **the same on every device**), then switch **ON**. Switch **OFF** to store readable text again.
- **Readable `View_` tabs are deleted** while encryption is on, because they would leak the data.
- **Read it inside the Sheet:** menu **🔐 LifeOS → 🔓 Read encrypted data**. A dialog asks for your passphrase and decrypts **in your browser**; nothing readable is written to the Sheet. **🧹 Delete readable View_ tabs** removes any leftover plain tabs.
- ⚠️ **Lost passphrase = unrecoverable data in the Sheet.** Keep a local backup file too.
- Encrypted data is counted as data by the backup and wipe protections, so backups still work.

---

## 💾 Backup, restore and wipe

There are three independent safety layers.

**1. Local backup files** (*Settings → 💾 Backup & Restore*)

- **⬇️ Export Backup:** choose exactly which sections (Tasks, Habits, Market Plans, Trades, Money, Goals, and more) and optionally **a single year** to keep each JSON file small.
- **⬆️ Import Backup:** year-based and partial files are **merged**, so nothing else is overwritten. A full backup restores everything.

**2. Sheet backups** (automatic): every Sheet wipe or restore first saves a `Backup_…` tab; the newest 10 are kept. The optional daily auto-backup keeps its own 7 slots. Restore any of them with **🕘 Load Backups → ♻️ Restore Selected**.

**3. Two different "Wipe All Data" buttons**

| Location | Clears | Safety |
|---|---|---|
| Backup & Restore section | **This browser only**. The Sheet is untouched | Two confirmations. If sync is linked, auto-sync pauses so an empty device cannot overwrite the Sheet. Use *Sync Now* or *Import from Sheet* to bring data back |
| Google Sheet Sync section | **The Sheet only**. This device keeps its data | A full backup tab is saved first. If the backup fails, nothing is wiped |

Keep regular backups. Clearing browser data erases the local copy.

---

## 🤖 Assistant (optional, AI)

Tap the **🤖 AI** pill in the header. It works on phone and desktop. With the on-device engines, nothing leaves your device.

### Engines

| ID | Engine | Model | Best for |
|---|---|---|---|
| `cpu` | wllama (llama.cpp WebAssembly) | Gemma 3 270M GGUF, about 280 MB | Phones and any device. No WebGPU needed |
| `gpu` | MediaPipe LLM (WebGPU) | Gemma 3 270M `.task`, about 276 MB | Desktop, fast |
| `e2b` | LiteRT-LM JS (WebGPU) | Gemma 4 E2B `.litertlm`, about 2.5 GB | Desktop. Thinking, pictures, audio, video, MTP speed-up |
| `e2bg` | wllama 3.x (CPU) | Gemma 4 E2B GGUF (import your own, about 3.2 GB) | **Desktop only.** Blocked on phones: a 3 GB model does not fit in a phone browser tab |
| `srv` | Phone server (llama.cpp via Termux) | Gemma 4 E2B GGUF, runs **outside** the browser | **Phones.** Gemma 4 E2B without any browser memory limit |
| `lrt` | LiteRT-LM (experimental) | Gemma 3 270M `.litertlm` | Gated: needs a token or a file import |
| `qwen` | wllama 3.x (CPU) | Qwen3 0.6B GGUF, about 397 MB | Small model, better at agent tasks than 270M. Thinking on/off, tools |
| `qwenl` / `qwenl4` | LiteRT-LM (WebGPU, experimental) | Qwen3 0.6B `.litertlm`, about 614 MB (int4 about 343 MB) | Desktop with WebGPU |
| `q35` | wllama 3.x (CPU) | Qwen3.5 0.8B GGUF, about 533 MB | Phones and desktop |
| `q35l` | LiteRT-LM | Qwen3.5 0.8B `.litertlm` (import your own file) | Desktop with WebGPU |
| – | Gemini API | Google Gemini Flash models (pick in *Settings*) | Optional cloud mode. Attachments and prompts are sent to Google, and the app says so |

The engine is chosen automatically (desktop with WebGPU tries `gpu` then `cpu`; phones try `cpu` then `gpu`) and verified with a smoke test. An engine that fails to load or fails its test is remembered as bad on that device for 14 days and skipped.

### 📱 Gemma 4 E2B on an Android phone (phone server)

Phone browsers cannot hold a 2 to 3 GB model in one tab: Chrome shows **"Aw, Snap!"** or freezes. Google AI Edge Gallery works because it is a native app. Life Ledger uses the same idea: run the model in a native Android app that offers a local **OpenAI-compatible server**, and let Life Ledger chat with it. Nothing leaves the phone.

**Option A: Android server app (no Termux)** — these apps run the same Google `.litertlm` Gemma 4 E2B file on the same LiteRT-LM runtime as AI Edge Gallery:

1. Install a local-server app, for example [OlliteRT](https://github.com/NightMean/OlliteRT) (open source, Android 12+). Others exist, such as Cyclenerd's *android-llm-server* and *LocalLLM*.
2. In that app download or import **Gemma 4 E2B** (the same 2.4 to 2.6 GB `.litertlm` file) and tap **Start Server**. Keep the app open or set its battery use to *Unrestricted* so Android does not stop it.
3. In Life Ledger open **🤖 AI → Settings & Model Status**, set **Engine** to **Gemma 4 E2B · Phone server**, and set the URL shown by the server app (OlliteRT: `http://127.0.0.1:8000`; others often `:8080`). Then load.
4. If Chrome asks to allow local network access, tap **Allow**.

**Option B: Termux + llama.cpp** (more work, runs on the CPU)

```bash
pkg update && pkg upgrade -y
pkg install -y git cmake clang make wget
git clone https://github.com/ggml-org/llama.cpp
cd llama.cpp && cmake -B build -DBUILD_SHARED_LIBS=OFF
cmake --build build --target llama-server -j 4
# download a Gemma 4 E2B Q4 .gguf from huggingface.co/unsloth/gemma-4-E2B-it-GGUF (Files tab, copy the link)
wget -c "PASTE_THE_FILE_LINK_HERE" -O ~/gemma4-e2b.gguf
termux-wake-lock
./build/bin/llama-server -m ~/gemma4-e2b.gguf -c 4096 -t 4 --host 127.0.0.1 --port 8080 --jinja
```

Then use `http://127.0.0.1:8080` as the server URL.

Notes: picture and audio input are not available in this mode; chat, thinking and the tab assistant work. The server app must allow requests from a web page (CORS). If Life Ledger says it cannot reach the server although the app is running, that is the most likely cause: try another server app or Option B.

**Model files** download once (or load a local `.gguf`, `.task` or `.litertlm` file from *Settings & Model Status*) and are stored inside the app's private browser storage. On later starts the assistant only asks **Load now / Not now**. The model unloads when idle to save memory.

### 🧠 Thinking, 📎 attachments and chat view

**Think** (button under the chat, or `/think on|off`, off by default because it makes answers slower)

- **Gemini API:** streams a live thought summary. Pick the effort (Low / Medium / High / Auto) in *Settings*.
- **Qwen3 / Qwen3.5:** native thinking switch from the chat template.
- **Gemma 4 E2B:** reasons inside `<thinking>` tags and answers inside `<answer>` tags; Gemma's own thought channel is understood too. If the model skips the tags you still get the normal reply.
- Thinking shows in a collapsible 🧠 box, can be hidden in *Settings*, and is never saved to chat memory or downloads.
- Gemma 3 270M ignores Think (too small to reason reliably).

**Gemma 4 E2B with everything on** (*Settings → Engine → Gemma 4 E2B*, needs WebGPU)

- Switches: 🖼️🎬 picture + video, 🎧 audio, ⚡ MTP (multi-token prediction). If the device or file cannot load one, the app drops only that one and tells you.
- Larger context (4096 tokens, 6144 with picture or audio), real system prompt, 8 earlier messages of history, answers up to 1024 tokens (2048 when thinking).
- The status line shows whether MTP really ran (rounds and accepted tokens).
- The model stays loaded 5 minutes when idle.
- Default download is `gemma-4-E2B-it-web.litertlm`. Use *Custom model URL* or load a file from your device for another build. MTP needs a model file that includes the drafter.

**📎 Attach** (or drag a file onto the chat): pictures, audio and video, up to 6 files. **🔴 Record** captures up to 30 s of sound.

- Pictures are shrunk to 768 px; audio is converted to 16 kHz mono (first 30 s).
- Video is read as evenly spaced frames (4, 6 or 8) plus its soundtrack. The model takes at most 8 pictures per question, shared between frames and pictures.

**Chat view** (button ◱, or `/side`, `/full`, `/float`): floating window, right side panel (the app shrinks to sit beside it on wide screens), or full-screen. Your choice is remembered.

**Header and panel:** on/off switch, 🗑️ clear chat, minimize / maximize, ✕ close. The input grows as you type (**Enter** sends, **Shift+Enter** new line, ➤ becomes ⏹ while answering). 🎤 voice input, optional spoken replies and hands-free mode. Quick chips: Summarize this tab, Today, Overall, Tip.

### 🧩 Agents, skills, MCP and memory

- **Master agent + sub agents:** the master combines answers; you can create, save and switch sub agents on or off. *Agent chat* shows or hides the agents' messages (the final answer is always shown). *Just talk* turns the agent off for plain chat with the model.
- **Skills:** short instruction sets the assistant reads and applies when they match your question (a chip under the answer shows which). Three defaults can be reset.
- **🔌 MCP servers (🔧 MCP button):** add Resources (data to read), Tools (functions to call) and Prompts by hand, import / export JSON, or connect a remote MCP server over HTTP. Tools you switch on become tools the AI may call; it still asks before changing anything.
- **NSE MCP:** `https://mcp.nseindia.in/` cannot be called from a browser (CORS). The app sends it through your Apps Script relay (sync must be connected), or use a relay URL from `nse-mcp-local.mjs` / `nse-mcp-worker.js` (separate helper scripts, not included in this repository's files).
- **Agent memory and chats:** the last 3 chats and agent memory can be exported / imported (merged) and are synced with your data.
- **Health button:** quick check of engine, tools and data access.

### 🧪 AI examples: Rules vs AI only vs multi-agent

Tap the mode button beside 🎤 to switch. Model must be loaded for 🤖 and 🔀.

**⚙️ Rules (instant, no model)**

| Type this | Result |
|---|---|
| `add task call mom tomorrow at 6 pm` | Task added (asks first) |
| `spent 250 on lunch` | Expense added |
| `/gemma how am I doing overall?` | Forces one answer from the model even in Rules mode |

**🤖 AI only (every message goes to the model; slash commands and Yes/No buttons still work)**

| Type this | Result |
|---|---|
| `how am I doing overall?` | Answer from your tasks, habits, goals and money |
| `what should I focus on today?` | Short plan from today's tasks and overdue items |
| `/deep how is my win rate and where do I lose money?` | Long structured analysis of the Trade Journal |
| `/quick summarize my week` | One or two sentences |
| `/think on` then `why did my last 3 trades fail?` | Shows a 🧠 thinking box before the answer |
| `i spent 500 on petrol` | Rewritten to `spent 500 on petrol`, shown as "🧭 Understood as", saved only after you tap Yes |
| `create 10 intraday trading checklist` | Model drafts the items, you confirm |
| `mentor review my trading` | Win rate, reward:risk, missing stop-loss or review, losing streaks (education only) |

**🔀 Mixed (default):** `add task gym 6 am` is answered by a rule; `how can I stay consistent?` goes to the model.

**Just talk (plain chat):** turn on *Just talk* in the assistant. Only you and the model talk: no agents, rules, tools or skills. Example: `explain risk:reward like I am 10`. Turn it off to get the agent back.

**🧩 Multi-agent (master + sub agents)**

1. Type `/agents` to open and manage agents (create, edit, save, switch on or off).
2. Create a sub agent, for example a *Risk checker* ("check stop-loss, position size and plan breaks") and a *Habit coach* ("look at streaks and missed days").
3. Ask a question that needs both, or pick agents directly with `@finance`, `@risk`, or **`@all`**:
   `Review my trading and my habits this week and tell me one thing to fix`
4. Each sub agent reads only its own tabs (word-boundary trigger matching), shows its **match reasons, chars read, timing and reliability score** (`40%` data fallback · `60%` low · `80%` medium · `95%` high), and falls back safely to saved data if a model reply fails or is empty.
5. When multiple specialists run, the Master detects **cross-agent tensions** (`⚖️ Balance`), ranks results by reliability, and displays the average score (`avg XX%`).
6. Temporary task specialists (`⏳ temp sub agent`) ask once afterwards to **Keep** (locked permanently) or **Delete**.
7. Type `/agent show` to see the agents talking (tasks, data used, answers) or hide it again. When hidden you only see the final answer.

**Skills and MCP with the agent**

| Type this | Result |
|---|---|
| `/skills on` / `/skills` | Turn skills on and see which ones were applied to an answer |
| `/mcp` | Open MCP tools; switch on the ones the AI may call |
| `what is India VIX now?` (NSE MCP on) | Agent calls the NSE tool through your Apps Script relay and answers from the result |

The model never changes your data by itself: it shows the change and asks first, and `undo` reverses it.

### Modes (tap the button beside 🎤 to cycle)

| Icon | Mode | Behaviour |
|---|---|---|
| ⚙️ | **Rules** | Instant commands only, no model. `/gemma` or `ai …` still asks Gemma |
| 🔀 | **Mixed** (default) | Rules answer commands first; anything else goes to Gemma |
| 🤖 | **AI only** | Every message goes to Gemma. Slash commands and Yes/No buttons still work |

**Answer length:** ⚡ Quick · ⚖️ Normal · 🔬 Deep. Save an answer with `/save`, open **📚 Saved**, or `/download` it as `.md`.

**Slash commands:** `/gemma` (`/g`, `/ai`), `/quick`, `/normal`, `/deep`, `/think`, `/side`, `/full`, `/float`, `/save`, `/saved`, `/download`, `/stop`, `/clear`, `/help`.

### How it understands you (in this order)

1. `/slash` commands, and `/gemma …` or `ai …` (always the model)
2. **Rules:** exact commands, instant
3. **Page-aware text:** plain text typed while you are on a tab is read as a new entry for that tab (Daily Plans, Goals, Habits, Notes, Learning, Diary, Motivation, Money, Watchlist). It always asks first. Questions are never treated as entries.
4. **App guide:** "how do I…" and "where is…" are answered instantly from the built-in guide
5. **Gemma rewrite:** a plain sentence such as `please remind me to pay rent on 5 jan` is rewritten into one command (model must be loaded)
6. **Gemma answer:** everything else is a normal answer from your data or general chat. If the small model only repeats its instructions, a direct answer from your data is shown instead

### Safety by design

- **The model never edits your data on its own.** It only rewrites a sentence into a command, shows it ("🧭 Understood as: …") and asks before saving. Changes can be undone with `undo`.
- Your sync token, Web App URL, encryption passphrase and Hugging Face token are **never** read, shown or sent to the model. Questions about them are refused and such text is hidden.
- The bubble tag shows where an answer came from: rule, guide, data or chat.

### The assistant does the work (all tabs)

The 270M model is too small to plan or fill forms, so the app does the work and uses Gemma only to draft text.

- **Create** (`add trade`, `create checklist`, `add strategy`, `add market plan`, `add rule`, `add strength`, `add learning`, `add goal` …): the assistant fills in the full item from your topic and data, shows it, and asks to confirm. Built-in drafts appear instantly; Gemma writes on top if loaded; 🔁 *Gemma redraft* makes a new version; ✏️ *Change a field* edits one value. Things it cannot invent (trade symbol and prices, money amount, watchlist symbol) are asked one short question at a time.
- **`/gemma create|add|edit|change|delete|copy …`:** Gemma writes or understands it, the app validates every field, you confirm, related tabs are updated and re-checked (✔ Checked line plus 📄 Open button).
- **Edit / Copy / Delete:** `edit trade RELIANCE review followed plan`, `set goal X deadline 5 jan`, `copy strategy X`, `delete rule X`. If several records match you pick one; every change shows before → after.
- **Tab menu:** type a tab name such as `checklist` for Create / Edit / Copy / Delete / List / Analyse / Guide / Open.
- **Explain:** `what fields does a trade need`, `how to edit a goal`, `tell me about this page`, or the ℹ️ chip. Answers come from the app's own field list.
- **Follow-ups:** `follow ups` lists overdue tasks, trades without review or stop-loss, goals near deadline, and a missing plan or diary.
- **Trading mentor:** `mentor review my trading` reads your journal, plans and rules (win rate, reward:risk, stop-loss and review gaps, losing streaks, plan breaks) and suggests next steps. Education only, never a buy or sell call.
- **Memory:** `remember that I trade only the first hour`, `what do you remember`, `forget …`.
- **JSON fill:** when Gemma drafts or edits it receives the tab's purpose and exact form. The reply is parsed tolerantly, placeholders and wrong values are dropped, and a looping model is stopped automatically.

---

## 🗣️ Chat examples for every tab

⚙️ **Rules** work instantly with no model. 📄 **Page-aware** text is read as an entry when you are on that tab. 🤖 **AI** needs a model loaded. Dates understand `today`, `tomorrow`, `friday`, `next monday`, `12 Dec`, `on 5 jan`, `in 3 days`, `2026-12-31`.

### ⚡ Dashboard
| | Type this | What happens |
|---|---|---|
| ⚙️ | `hi` · `summarize dashboard` | Greeting and overview |
| ⚙️ | `today plan` · `tomorrow plan` · `overdue` | Task lists |
| ⚙️ | `open money tab` · `undo` | Open a tab / undo last change |
| 🤖 | `/gemma how am I doing overall?` | Answer from your data |
| 🤖 | `/deep how am I doing overall?` | Long structured analysis |
| 🤖 | `/quick what should I focus on today?` | One or two sentences |

### 📋 Daily Plans
| | Type this | What happens |
|---|---|---|
| ⚙️ | `add task call mom tomorrow at 6 pm` | Adds a task |
| ⚙️ | `add task finish report friday high priority` | High-priority task for Friday |
| ⚙️ | `complete task call mom` · `reopen task call mom` | Done / re-open |
| ⚙️ | `move task call mom to 12 Dec` | Change date |
| ⚙️ | `rename task call mom to call dad` | Rename |
| ⚙️ | `set task call mom priority high` · `set task call mom time 7 pm` | Priority / time |
| ⚙️ | `delete task call mom` | Delete (undo available) |
| 📄 | `call mom friday at 7 pm urgent` | Read as a new task, asks first |
| 🤖 | `please remind me to call mom tomorrow evening` | Rewritten to a command, asks first |

### 🎯 Goals
| | Type this | What happens |
|---|---|---|
| ⚙️ | `add goal read 12 books by 31 December` | Goal with deadline |
| ⚙️ | `set goal read to 40%` · `complete goal fitness` | Progress / complete |
| ⚙️ | `set goal read deadline 15 Jan` | Change deadline |
| ⚙️ | `rename goal read to read more` · `delete goal read` | Rename / delete |
| 📄 | `learn guitar by 31 dec` | Read as a new goal |
| 🤖 | `i want to read 12 books this year` | Rewritten to `add goal …` |

### 🔥 Habits
| | Type this | What happens |
|---|---|---|
| ⚙️ | `add habit walk` · `tick habit walk` | Add / tick for today |
| ⚙️ | `rename habit walk to evening walk` · `delete habit walk` | Rename / delete |
| 📄 | `meditate` | Read as a new habit |
| 🤖 | `i did my walk today` | Rewritten to `tick habit walk` |

### 📔 Diary
| | Type this | What happens |
|---|---|---|
| ⚙️ | `diary good day` · `write in diary: felt calm today` | Adds a line to the current part of today's page |
| 📄 | `today was a great day` | Read as a diary line |

### 💰 Money
| | Type this | What happens |
|---|---|---|
| ⚙️ | `spent 250 on lunch` · `earned 5000 salary` | Add expense / income |
| ⚙️ | `how much did I spend on food this month` | Total from your data |
| 📄 | `250 lunch` · `salary 50000` | Read as an entry |
| 🤖 | `petrol cost me 500` | Rewritten to `spent 500 on petrol` |

### 📝 Notes · 🧠 Learning · ⭐ Watchlist · ✅ Checklists · ✨ Motivation
| | Type this | What happens |
|---|---|---|
| ⚙️ | `note: buy milk` | Sticky note |
| ⚙️ | `add learning: gap fill rules` | Learning entry |
| ⚙️ | `add RELIANCE to watchlist because breakout` · `watch TCS` | Watchlist stock |
| ⚙️ | `create checklist Morning: wake up, walk, plan` · `tick checklist item walk` | Checklist |
| ⚙️ | `add quote: calm mind wins by Me` | Saves one quote |
| ⚙️ | `create 3 discipline quotes` | Shows 3 built-in quotes, asks before saving. **🤖 Ask Gemma instead** for AI-written ones |
| 🤖 | `create 10 intraday trading checklist` | Gemma drafts items, you confirm |
| 📄 | `never average a loser` · `reliance breakout` · `buy milk` | Read as an entry for the current tab |

### Tabs you can open, summarize and ask about
Create entries with the tab's own buttons; the chat can open them, summarize them and answer questions.

| Tab | ⚙️ Rules | 🤖 AI / guide |
|---|---|---|
| 🗺️ Market Plan | `open market plan tab` · `summarize market plan` | `how do I make a plan before market?` |
| 🧭 Trading Styles | `open trading styles tab` · `summarize trading styles` | `where do I save a strategy?` |
| 🎓 Market Knowledge | `open market knowledge tab` · `summarize market knowledge` | `how do I revise what I saved?` |
| 📈 Trading | `open trading tab` · `summarize trading` | `where do I set my risk?` |
| 📓 Trade Journal | `open trade journal tab` · `summarize trade journal` | `/gemma how is my win rate?` |
| 🧘 Psychology | `open psychology tab` | `where are my trading rules?` |
| 📊 Analytics | `open analytics tab` · `summarize analytics` | `how do I see my last 30 days?` |
| 💪 Strengths | `open strengths tab` · `summarize strengths` | `how do I see my strengths as a chart?` |
| 📅 Calendar | `open calendar tab` · `summarize calendar` | `how do I see another month?` |
| 🧾 Log | `open log tab` · `summarize log` | `where is my activity history?` |
| ⚙️ Settings | `open settings tab` | `how do I back up my data?` |

Tip: use rules to *change* things (they are exact) and Gemma to *explain, summarize or advise*. A small model can be wrong, so check numbers against the tab.

---

## 📲 Offline, PWA and service worker

`sw.js` provides an offline app shell.

| Request | Strategy |
|---|---|
| App files (same origin) | Served instantly from cache, refreshed in the background for next time. Navigations fall back to `index.html` |
| Google Fonts | Cached as used, served from cache offline |
| AI engine scripts (`cdn.jsdelivr.net`, exact pinned versions) | Cache-first in a **separate, unversioned** cache (`llai-runtime`), so app updates never re-download the engine |
| Google Apps Script (sync) and all non-GET requests | Always live network, never touched |

**Cross-origin isolation.** To allow multi-threaded WebAssembly for the assistant, the service worker adds `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: credentialless` to the app's responses. It applies to this app only. After the very first install, reload once so the page is controlled by the service worker. If anything misbehaves, set `ENABLE_ISOLATION = false` in `sw.js` and bump `CACHE_VERSION`.

**Cached shell:** `./`, `index.html`, `manifest.webmanifest`, `llai-engine.js`, `icon-192.png`, `icon-512.png`.

---

## 🔒 Privacy and security

- ✅ App data is stored in your browser (`localStorage`, with model files in private browser storage) and, if you enable sync, in your private Google Sheet.
- ✅ No analytics, no accounts, no Life Ledger backend.
- 🔐 Turn on [end-to-end encryption](#-end-to-end-encryption) if the Sheet must not be readable.
- ❌ **Never commit** backup `.json` files, your sync token, Web App URL or setup link to a public repository.
- ❌ **Never hard-code** the token in `index.html`.
- 🔑 Use a long random token (30+ characters) and a strong passphrase. Keep the Sheet private and use 2-step verification on your Google account.
- ℹ️ GitHub Pages sites are public. Anyone can open the app, but they see an empty app because the data is not in the file.

**What the browser contacts**

| Destination | Why | When |
|---|---|---|
| Your Apps Script URL | Sheet sync and NSE MCP relay | Only if sync is connected |
| `fonts.googleapis.com`, `fonts.gstatic.com` | Fonts | Page load (cached afterwards) |
| `cdn.jsdelivr.net` | AI engine scripts (pinned versions) | First time you use the assistant |
| `huggingface.co` | Model file download | Once, when you download a model |
| `mcp.nseindia.in` (via your Apps Script relay) | NSE MCP tools | Only if you add that MCP server |
| Google Gemini API | Cloud AI answers | Only if you choose Gemini and add your key |

---

## 🛠️ Tech stack

- **App:** one file of plain HTML + CSS + vanilla JavaScript. No framework, no build step. Charts are drawn on `<canvas>`.
- **Fonts:** Space Grotesk, JetBrains Mono, Instrument Serif (Google Fonts).
- **Storage:** browser `localStorage` (plus IndexedDB / private storage for model files and some AI data); optional Google Apps Script + Google Sheet sync.
- **Encryption:** Web Crypto, AES-256-GCM with PBKDF2-SHA256 (250k iterations).
- **AI:** `llai-engine.js` exposes one API (`window.LLAI`) over pinned engines: wllama 2.x and 3.x (llama.cpp WASM), MediaPipe LLM (WebGPU), LiteRT-LM JS (WebGPU) and a local phone server. To upgrade a model later, edit `MODELS` in `llai-engine.js` or call `LLAI.register(id, {...})`.
- **PWA:** `sw.js` (cache version `v148`) and `manifest.webmanifest`.

### 🗂️ Project structure

```
.
├── index.html             # the whole app, including the assistant
├── llai-engine.js         # on-device model loader / runner (window.LLAI)
├── sw.js                  # service worker: offline cache + cross-origin isolation
├── manifest.webmanifest   # installable app info
├── icon-192.png           # app icon (required by sw.js and the manifest)
├── icon-512.png           # app icon (required by sw.js and the manifest)
├── Code.gs                # Google Apps Script for Sheet sync v6 (keep TOKEN as a placeholder in Git!)
└── README.md
```

---

## 🔧 Updating and troubleshooting

**Publishing an app update:** upload the changed files, then bump `CACHE_VERSION` in `sw.js` so every device refreshes its cached copy.

**Updating `Code.gs` (now v6):** paste the new code, then *Deploy → Manage deployments → ✏️ → New version → Deploy*. Saving alone does not update the live URL, and the app flags an outdated deployment using the `v` value the script returns.

| Problem | Fix |
|---|---|
| Assistant or install does not work | Use `https://` or `http://localhost`, not `file://`. Keep all project files together |
| Offline mode never activates | Check that `icon-192.png` and `icon-512.png` exist, then bump `CACHE_VERSION` and reload twice |
| `bad token` | The token in the app must exactly match `TOKEN` in `Code.gs` |
| Sync ignores new Apps Script features | Redeploy as **New version** |
| "Sheet data is encrypted" / "Wrong passphrase" | Enter the same passphrase on this device and switch Encryption **ON** |
| Sheet looks empty after a wipe | *Load Backups → Restore Selected*. Or *Import from Sheet*, which rebuilds from `View_` tabs when present |
| Device wiped, sync paused | Use **Sync Now** or **Import from Sheet** to bring Sheet data back |
| Gemma 4 feature fails to load | The app drops only that feature (picture, audio or MTP) and keeps the rest. Try the other engine in Settings |
| Chrome shows "Aw, Snap!" while loading Gemma 4 E2B on a phone | The tab ran out of memory. Use the [phone server](#-gemma-4-e2b-on-an-android-phone-phone-server) engine with an Android server app such as OlliteRT instead. After a crash the app stops retrying the heavy in-browser model automatically; *Retry all engines* clears that |
| Engine marked "bad" on this device | It is skipped for 14 days; reset it from the assistant's model settings |
| Everything slow or full | Open *Settings → 📦 Storage & Performance* and refresh the stats |

---

## ⚠️ Disclaimer

This is a personal journaling and planning tool. It is **not** financial advice, and nothing in it recommends any trade or investment. The on-device AI is a small model and can be wrong. Always verify numbers against your own records.
