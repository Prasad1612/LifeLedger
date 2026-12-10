# 📒 Life Ledger

**Your personal diary, trading journal and life-lessons tracker in a single HTML file.**
Plan your day, build habits, track goals, journal every trade, manage money and risk, and keep your trading psychology in front of you, on phone and desktop, with no server and no sign-up.

> Your data stays in **your browser** (and optionally your **own** Google Sheet). Nothing is sent anywhere else.

---

## ✨ Features

| Area | What you get |
|---|---|
| ⚡ **Dashboard** | All-round daily score, recent activity from every tab, 12 live tiles (Diary, Checklists, Watchlist, Market Knowledge, Trading Styles, Market Plan, Goals, Money, Trades, Learning, Strengths, Notes), daily mindset quote, today's market plan, task & habit score, goals progress, risk & money status, week view, overdue warnings |
| 🎯 **Goals** | Milestones, progress history, linked habits, tap-to-expand cards, duplicate goal |
| 🔥 **Habits** | Weekly consistency grid, streaks, drag to reorder, daily reminders |
| 📔 **Diary** | Real notebook with page-flip. Left page = previous day, right page = selected day split into Morning / Afternoon / Evening / Night. Rich text (headings, sub-headings, bold, highlight, colours, bullets, checklists), mood, special-day ribbon, calendar + search, full look customisation |
| 📋 **Daily Plans** | Tasks with priority, time of day, repeat (daily / weekdays / weekly / monthly / yearly / custom days), bulk actions for overdue tasks |
| 🗺️ **Market Plan** | Pre-market bull / bear / neutral scenarios, key levels, post-market analysis, duplicate plan |
| 🏛️ **Market** (hub) | One tab with four sub-tabs: Checklists, Watchlist, Trading Styles and Market Knowledge |
| ✅ **Checklists** | Day, Trading and time-based Market Analysis checklists. Daily / weekly / monthly / yearly, tick boxes, notes, auto-create for the next period, copy / duplicate |
| ⭐ **Watchlist** | Search F&O stocks, reason for adding, 11-star bearish ↔ neutral ↔ bullish strength, evening review, hit rate |
| 🧭 **Trading Styles** | Intraday / Swing / Long-term plans by bullish, bearish or sideways market, for Stocks, Futures, Options Buyer or Options Writer (CE / PE), with rating, confidence, improvements and results log |
| 🎓 **Market Knowledge** | Daily "what I learned", institution and algo thinking, tags, recall mode with spaced review, learning streak |
| 📈 **Trading** | Risk settings, position-size calculator, strategies with pre-trade rule checklists, win / loss / drawdown stats |
| 📓 **Trade Journal** | Live and Paper trades, ongoing trades with live P&L, filters, R:R, duplicate trade |
| 💰 **Money Tracker** | Income & expenses, categories, budgets, calendar heatmap, duplicate entry |
| 🧘 **Psychology & ✨ Motivation** | Your own rules and quotes that rotate on the dashboard |
| 🧠 **Learning** | Searchable learning journal with tags |
| 📊 **Analytics** | All-tabs section (daily score, diary words & mood, knowledge, checklists, watchlist bias, strategies, market-plan follow rate, money, all-activity heatmap), task / habit trends, P&L curve, drawdown, activity heatmap, pie charts |
| 🧾 **Log** | Last 150 activities (added / edited / deleted / completed) across every tab, filter + search, tap an entry to jump to that item. Stored locally and synced to your Sheet |
| 📅 **Calendar** | Tasks, habits, trades and money in one monthly view |
| 💪 **Strengths** | Strengths & weaknesses with a self-assessment radar |
| 📝 **Notes** | Colourful sticky-note board |
| 🤖 **Assistant** | Optional chat + voice helper: on-device Gemma 3 270M or Gemma 4 E2B (thinking, picture, audio, video), or the Gemini API. Floating, right-side or full-screen chat (see below) |

### Quality-of-life
- 📴 **Offline mode**: a header pill and banner show when the internet is gone. Keep editing; changes are saved on the device and uploaded to your Sheet automatically when you are back online
- ☁️ **Automatic sync, no prompts**: opening the app pulls the Sheet to the device; if unsent offline changes exist they are merged with the Sheet and uploaded instead; every edit uploads a moment later
- 📲 **Installable & offline (PWA)**: add it to your home screen; a service worker keeps the app and assistant files available with no internet
- ⏱ **Header clock** in 12-hour AM/PM format (seconds hidden on phones to save room), visible on mobile too
- 🌙 Dark / ☀️ Light theme
- 🔎 Global search
- ↺ **Popup recovery**: if a popup closes by accident, your half-filled details come back automatically; the **↺** button resets it to a fresh form
- 🛡️ Selecting text in a popup and releasing the mouse outside no longer closes it
- 📋 Duplicate buttons on goals, market plans, strategies, trades and money entries

---

## 🤖 Assistant (optional, on-device AI)

Tap the **🤖 AI** pill in the header to open the chat. It works on phone and desktop. Nothing leaves your device.

### 🧠 Thinking, 📎 pictures / audio / video, and chat view

**🧠 Think** (button under the chat, or `/think on|off`). Off by default, because thinking makes every answer slower.
- **Gemini API**: asks Gemini to reason first and streams its thought summary live. Pick the effort (Low / Medium / High / Auto) in *Settings*. Gemini 3 models use a thinking level, Gemini 2.5 a token budget; if the model rejects one, the app tries the other automatically. With Think off, Gemini still runs with thinking switched off (fast).
- **Gemma 4 E2B** (on device): the model is asked to reason inside `<thinking>` tags and answer inside `<answer>` tags, the same method as `gemma-webchat-claude.html`. Gemma's own `<|channel>thought` markers are understood too. If the model skips the tags, you still get the normal reply.
- The thinking appears in a collapsible **🧠** box above the answer (open while thinking, folds when the answer starts). Untick *Show the thinking in chat* in Settings to hide it. Thinking is never saved into chat memory or downloads.
- Gemma 3 270M ignores Think (too small to reason reliably).

**Gemma 4 E2B with everything on** (Settings → Engine → *Gemma 4 E2B*, about 2.5 GB, needs WebGPU, best on a desktop).
- Switches in Settings: 🖼️🎬 picture + video, 🎧 audio, ⚡ MTP speed-up (multi-token prediction). All are on by default. If the device or the model file cannot load one of them, the app drops only that one, tells you which, and keeps the rest.
- Bigger brain: 4096-token context (6144 with picture/audio), a real system prompt, 8 earlier messages of history and longer answers (up to 1024 tokens, 2048 when thinking), instead of the tiny 270M limits.
- After each answer the status line shows whether MTP really ran (rounds and accepted tokens).
- The model stays loaded for 5 minutes when idle (it is slow to reload).
- Default download is `gemma-4-E2B-it-web.litertlm`. If you want another build, paste its URL in *Custom model URL*, or load a `.litertlm` file from your device. MTP needs a model file that contains the drafter.

**📎 Attach** (or drag a file onto the chat): pictures, audio and video, up to 6 files. **🔴 Record** records up to 30 s of sound for the model to listen to.
- Pictures are shrunk to 768 px. Audio is converted to 16 kHz mono, first 30 s.
- Video is read as evenly spaced **frames** (4, 6 or 8, set in Settings) plus its **soundtrack** (first 30 s). 8 pictures is the most the model takes in one question, so frames and pictures share that room.
- Works with Gemma 4 E2B on device, or with the Gemini API (attachments are then sent to Google; the app says so each time).

**Chat view** (button ◱ in the chat header, or `/side`, `/full`, `/float`):
- ◱ **Floating** window (as before, with minimize)
- ◨ **Right side**, top to bottom. On wide screens the app shrinks to sit beside it
- ⛶ **Full screen** with a centred reading column
Your choice is remembered.

**Header and panel**
- Switch on/off, 🗑️ clear chat, **–** minimize / **▢** maximize (remembered), ✕ close
- Chat box grows as you type: **Enter** sends, **Shift+Enter** adds a new line; ➤ becomes ⏹ while the AI is answering
- 🎤 voice input (and optional spoken replies / hands-free mode in *Settings & Model Status*)
- Quick chips: Summarize this tab, Today, Overall, Tip

**Mode button (beside 🎤): tap to cycle**

| Icon | Mode | What happens |
|---|---|---|
| ⚙️ | **Rules** | Instant commands only, no model. `/gemma` or `ai …` still asks Gemma |
| 🔀 | **Mixed** (default) | Rules answer commands first; anything else goes to Gemma |
| 🤖 | **AI only** | Every message goes to Gemma. Slash commands and Yes/No buttons still work |

Asking Gemma explicitly never changes your chosen mode.

**Answer length:** ⚡ Quick · ⚖️ Normal · 🔬 Deep (long structured analysis). Save an answer with **/save**, open **📚 Saved**, or **/download** it as `.md`.

**Slash commands:** `/gemma` (`/g`, `/ai`), `/quick`, `/normal`, `/deep`, `/think`, `/side`, `/full`, `/float`, `/save`, `/saved`, `/download`, `/stop`, `/clear`, `/help`.

**What it can do by rules (no model):** add / complete / delete tasks, goals, habits, money entries, notes, learning, quotes, watchlist stocks and checklists, open tabs, and summarize any tab. Changes ask you to confirm first (switchable) and can be undone. The model never edits your data on its own: when Gemma understands a sentence, it only rewrites it into a command, shows it to you ("🧭 Understood as: …") and always asks before saving.

**How it understands you (in this order)**
1. `/slash` commands, and `/gemma …` or `ai …` (always the model)
2. **Rules**: exact commands, instant, listed below
3. **Page-aware text**: plain text typed while you are *on* a tab is read as a new entry for that tab (Daily Plans, Goals, Habits, Notes, Learning, Diary, Motivation, Money, Watchlist). It always asks first. Questions ("how…", "what…", "?") are never treated as entries
4. **App guide**: "how do I…" and "where is…" questions are answered instantly from the guide, with no model
5. **Gemma rewrite**: a plain sentence such as `please remind me to pay rent on 5 jan` is rewritten into one command (needs the model loaded; short sentences work best)
6. **Gemma answer**: everything else is a normal answer from your data or general chat. If the small model only repeats its instructions, the app shows a direct answer from your data instead

---

## 🗣️ Chat examples for every tab

Type these in the 🤖 chat box. ⚙️ **Rules** work instantly with no model. 🤖 **AI** needs the Gemma model loaded. Dates understand `today`, `tomorrow`, `friday`, `next monday`, `12 Dec`, `on 5 jan`, `in 3 days`, `2026-12-31`.

### ⚡ Dashboard
| | Type this | What happens |
|---|---|---|
| ⚙️ | `hi` · `summarize dashboard` | Greeting with today's score / overview summary |
| ⚙️ | `today plan` · `tomorrow plan` · `overdue` | Lists tasks for that day / overdue tasks |
| ⚙️ | `open money tab` · `undo` | Opens a tab / undoes the last change |
| 🤖 | `/gemma how am I doing overall?` | Answer from your own data |
| 🤖 | `/deep how am I doing overall?` | Long structured analysis |
| 🤖 | `/quick what should I focus on today?` | One or two sentences |

### 📋 Daily Plans
| | Type this | What happens |
|---|---|---|
| ⚙️ | `add task call mom tomorrow at 6 pm` | Adds a task |
| ⚙️ | `add task finish report friday high priority` | Adds a high-priority task for the coming Friday |
| ⚙️ | `complete task call mom` · `reopen task call mom` | Marks done / re-opens |
| ⚙️ | `move task call mom to 12 Dec` | Changes the date |
| ⚙️ | `rename task call mom to call dad` | Renames |
| ⚙️ | `set task call mom priority high` · `set task call mom time 7 pm` | Changes priority / time |
| ⚙️ | `delete task call mom` | Deletes (undo available) |
| ⚙️ | `summarize daily plans` | Today / tomorrow / overdue summary |
| 📄 | *(on this tab)* `call mom friday at 7 pm urgent` | Read as a new task, asks first |
| 🤖 | `please remind me to call mom tomorrow evening` | Rewritten to `add task call mom tomorrow at 6 pm`, asks first |
| 🤖 | `/gemma what is pending today?` | Answer from your tasks |

### 🎯 Goals
| | Type this | What happens |
|---|---|---|
| ⚙️ | `add goal read 12 books by 31 December` | Adds a goal with a deadline |
| ⚙️ | `set goal read to 40%` · `complete goal fitness` | Sets progress / completes |
| ⚙️ | `set goal read deadline 15 Jan` | Changes the deadline |
| ⚙️ | `rename goal read to read more` · `delete goal read` | Renames / deletes |
| ⚙️ | `summarize goals` | Progress summary |
| 📄 | *(on this tab)* `learn guitar by 31 dec` | Read as a new goal, asks first |
| 🤖 | `i want to read 12 books this year` | Rewritten to an `add goal …` command, asks first |
| 🤖 | `/gemma which goal is behind?` | Answer from your goals |

### 🔥 Habits
| | Type this | What happens |
|---|---|---|
| ⚙️ | `add habit walk` · `tick habit walk` | Adds / ticks for today |
| ⚙️ | `rename habit walk to evening walk` · `delete habit walk` | Renames / deletes |
| ⚙️ | `summarize habits` | Streaks and today's ticks |
| 📄 | *(on this tab)* `meditate` | Read as a new habit, asks first |
| 🤖 | `i did my walk today` | Rewritten to `tick habit walk`, asks first |
| 🤖 | `where do I see my streaks?` | App guide |

### 📔 Diary
| | Type this | What happens |
|---|---|---|
| ⚙️ | `diary good day` · `write in diary: felt calm today` | Adds a line to the current part of today's page (morning / afternoon / evening / night) |
| ⚙️ | `summarize diary` | Diary summary |
| 📄 | *(on this tab)* `today was a great day` | Read as a diary line, asks first |
| 🤖 | `how do I write my diary?` | App guide |

### 💰 Money
| | Type this | What happens |
|---|---|---|
| ⚙️ | `spent 250 on lunch` · `earned 5000 salary` | Adds an expense / income |
| ⚙️ | `how much did I spend on food this month` | Total from your data |
| ⚙️ | `how much did I earn this month` · `summarize money` | Income total / money summary |
| 📄 | *(on this tab)* `250 lunch` · `salary 50000` | Read as an expense / income, asks first |
| 🤖 | `petrol cost me 500` | Rewritten to `spent 500 on petrol`, asks first |
| 🤖 | `how do I add an expense?` | App guide |

### 📝 Notes
| | Type this | What happens |
|---|---|---|
| ⚙️ | `note: buy milk` · `add sticky note: call plumber` | Adds a sticky note |
| ⚙️ | `summarize notes` | Notes summary |
| 📄 | *(on this tab)* `buy milk` | Read as a new note, asks first |
| 🤖 | `remember to buy milk` | Rewritten to `note: buy milk`, asks first |

### 🧠 Learning
| | Type this | What happens |
|---|---|---|
| ⚙️ | `add learning: gap fill rules` | Adds a learning entry |
| ⚙️ | `summarize learning` | Learning summary |
| 📄 | *(on this tab)* `never average a loser` | Read as a new learning, asks first |
| 🤖 | `today i learned that gap ups need volume` | Rewritten to `add learning: …`, asks first |

### ⭐ Watchlist
| | Type this | What happens |
|---|---|---|
| ⚙️ | `add RELIANCE to watchlist because breakout` | Adds a stock with a reason |
| ⚙️ | `watch TCS` | Adds a stock |
| ⚙️ | `summarize watchlist` | Today's watchlist summary |
| 📄 | *(on this tab)* `reliance breakout` | Read as a new stock, asks first |
| 🤖 | `watch reliance for breakout` | Rewritten to the command above, asks first |

### ✅ Checklists
| | Type this | What happens |
|---|---|---|
| ⚙️ | `create checklist Morning: wake up, walk, plan` | Makes a checklist from your items |
| ⚙️ | `tick checklist item walk` | Ticks an open item |
| ⚙️ | `summarize checklists` | Checklist summary |
| 🤖 | `create 10 intraday trading checklist` | Gemma drafts the items, you confirm before saving |
| 🤖 | `i need a 8 point options trading checklist` | Same, after a rewrite |

### ✨ Motivation
| | Type this | What happens |
|---|---|---|
| ⚙️ | `add quote: calm mind wins by Me` | Saves one quote (author optional, category guessed) |
| ⚙️ | `create 3 discipline quotes` | Shows 3 quotes from the built-in list and asks before saving. Tap **🤖 Ask Gemma instead** for AI-written ones |
| 📄 | *(on this tab)* `Calm mind wins` | Read as a new quote, asks first |
| 🤖 | `/gemma how many quotes do I have?` | Answer from your saved quotes |

### Tabs you can open, summarize and ask about
These tabs have no "add" chat command yet. Create entries with the tab's own buttons; the chat can still open them, summarize them and answer questions.

| Tab | ⚙️ Rules | 🤖 AI / guide |
|---|---|---|
| 🗺️ Market Plan | `open market plan tab` · `summarize market plan` | `how do I make a plan before market?` |
| 🧭 Trading Styles | `open trading styles tab` · `summarize trading styles` | `where do I save a strategy?` |
| 🎓 Market Knowledge | `open market knowledge tab` · `summarize market knowledge` | `how do I revise what I saved?` |
| 📈 Trading | `open trading tab` · `summarize trading` | `where do I set my risk?` |
| 📓 Trade Journal | `open trade journal tab` · `summarize trade journal` | `how do I log a trade?` · `/gemma how is my win rate?` |
| 🧘 Psychology | `open psychology tab` | `where are my trading rules?` |
| 📊 Analytics | `open analytics tab` · `summarize analytics` | `how do I see my last 30 days?` |
| 💪 Strengths | `open strengths tab` · `summarize strengths` | `how do I see my strengths as a chart?` |
| 📅 Calendar | `open calendar tab` · `summarize calendar` | `how do I see another month?` |
| 🧾 Log | `open log tab` · `summarize log` | `where is my activity history?` |
| ⚙️ Settings | `open settings tab` | `how do I back up my data?` |
| 🤖 Assistant | `help` | `what is Mixed mode?` |

Tip: use rules to *change* things (they are exact) and Gemma to *explain, summarize or advise*. A small model can be wrong, so check numbers against the tab. Secrets (sync token, Web App URL, Hugging Face token) are never read or shown.

**Smarter small-model answers (Gemma 3 270M)**
- Each tab has a built-in description (what it is, its fields, the commands it understands, examples). It is used both by the page-aware rules and in the instructions given to Gemma
- A built-in **app guide** answers "How do I…" and "where is…" questions instantly, without the model
- Questions about your planner (tasks, money, trades…) get a compact snapshot of your own data, with the question last
- General chat gets a short prompt and low randomness, so replies stay on topic
- If the model only repeats its instructions, a direct answer from your data or the guide is shown instead
- The bubble tag shows the source: rule, guide, data or chat

**Model file (Gemma 3 270M)**
- Download once (~280 MB) or **load a local file** (`.gguf`, `.task` or `.litertlm`) from *Settings & Model Status*
- The model is stored inside the app (browser storage, protected from auto-cleaning when the browser allows it). On later starts the assistant only asks **Load now / Not now**. You do not pick the file again
- Desktop browsers can also keep a link to the file for a one-tap re-link if the stored copy was cleared; phones rely on the stored copy
- The model unloads when idle to save memory

**Privacy:** the assistant never reads or shows your Google Sync secret token, Web App URL or Hugging Face token. Questions about them are refused and any such text is hidden before it reaches the model.

---

## 🚀 Quick start

### Use it locally
1. Download `index.html`.
2. Open it in any modern browser. That's it.
3. For the **AI assistant** and offline install, serve the project files over `https://` or `http://localhost` (browsers block the model and storage on `file://`). Keep `llai-engine.js`, `sw.js` and `manifest.webmanifest` next to `index.html`.

### Host it free on GitHub Pages (access from phone & desktop)
1. Create a new GitHub repository.
2. Upload `index.html`, `llai-engine.js`, `sw.js`, `manifest.webmanifest` and `README.md`.
3. Go to **Settings → Pages**, choose **Deploy from a branch → `main` → `/ (root)`**, and save.
4. Open `https://<your-username>.github.io/<repo-name>/` on any device.

---

## ☁️ Sync between devices (optional)

The app can sync through **your own Google Sheet** using a small Google Apps Script web app.

1. Paste `Code.gs` into your Google Sheet (Extensions → Apps Script), set your own secret `TOKEN` there (never in GitHub), then deploy it as a web app and note its **Web App URL**.
2. In the app, open **Settings → Google Sheet Sync**.
3. Enter the URL and token, then click **Save & Connect**.
4. Repeat on each device. Changes upload automatically a few seconds after you make them and download when you return to the app.

The URL and token are saved only in that device's browser storage. They are never part of this repository.

---

## 💾 Backup & restore

Open **⬇️ Backup** (header or Settings) to choose exactly what to export:

- Pick sections (Tasks, Habits, Market Plans, Trades, Money, Goals, and more)
- Pick **a single year** to keep each JSON file small
- Year-based / partial files are **merged** on import, so nothing else is overwritten
- A full backup restores everything

Keep regular backups. Clearing browser data erases the local copy.

---

## 🔒 Privacy & security checklist

- ✅ All data lives in your browser's `localStorage` (and your private Google Sheet if you enable sync)
- ❌ **Never commit backup `.json` files** to a public repo
- ❌ **Never hard-code** the sync URL or token in the HTML
- 🔑 Use a long, random token (30+ characters)
- 🔐 Keep the Google Sheet private and use 2-step verification on your Google account
- ℹ️ GitHub Pages sites are public. Anyone with the link can open the app, but they will see an empty app because the data is not in the file.

---

## 🛠️ Tech

- Single file: plain **HTML + CSS + vanilla JavaScript**, with no framework and no build step
- Charts drawn on `<canvas>`
- Fonts: Space Grotesk, JetBrains Mono, Instrument Serif (Google Fonts)
- Storage: browser `localStorage`, optional Google Apps Script sync
- AI: Gemma 3 270M on-device via `llai-engine.js` (wllama / llama.cpp WebAssembly for phones and desktop, optional MediaPipe WebGPU and LiteRT-LM engines); the model is kept in the browser's private file storage
- PWA: `sw.js` caches the app shell; `manifest.webmanifest` makes it installable

---

## 🗂️ Project structure

```
.
├── index.html            # the whole app (including the assistant)
├── llai-engine.js        # on-device model loader / runner for the assistant
├── sw.js                 # service worker (offline cache)
├── manifest.webmanifest  # installable app info
├── Code.gs               # Google Apps Script for Sheet sync (keep the TOKEN as a placeholder!)
└── README.md
```

---

## ⚠️ Disclaimer

This is a personal journaling and planning tool. It is **not** financial advice, and nothing in it recommends any trade or investment.

## Assistant does the work (all tabs)

The on-device Gemma 3 270M model is too small to plan or fill forms, so the app does the work itself and uses Gemma only to draft text.

- **Create** (`add trade`, `create checklist`, `add strategy`, `add market plan`, `add rule`, `add strength`, `add learning`, `add goal` …): for pages where text can be written for you, the assistant fills in everything itself (name, items, rules, details) from your topic and data, shows the full result, and only asks you to confirm. Built-in drafts appear instantly; if Gemma is loaded it writes the text on top, and 🔁 Gemma redraft makes a new version. ✏️ Change a field edits one item before saving. Things the app cannot invent (trade symbol and prices, money amount, watchlist symbol) are asked one short question at a time.
- **`/gemma …`**: questions and chat are always Gemma's own answer. If it starts with create / add / edit / change / delete / copy (for example `/gemma create day checklist`), Gemma writes or understands it, the app checks every field and that the record exists, you confirm, and then the related tabs are updated and re-checked (✔ Checked line + 📄 Open button).
- **Edit / Copy / Delete**: `edit trade RELIANCE review followed plan`, `set goal X deadline 5 jan`, `copy strategy X`, `delete rule X`. If several records match you pick one; every change shows a before → after preview and asks first; `undo` reverts the last change.
- **Tab menu**: type a tab name such as `checklist` for Create / Edit / Copy / Delete / List / Analyse / Guide / Open page.
- **Explain**: `what fields does a trade need`, `how to edit a goal`. Answers come from the app's own field list, even under `/gemma`.
- **Inform / follow up**: `what is pending today`, `follow ups` (overdue tasks, trades without review or stop-loss, goals near deadline, missing plan or diary).
- **Trading mentor**: `mentor review my trading` reads your journal, plans and rules (win rate, reward:risk, stop-loss and review gaps, losing streaks, plan breaks) and gives next steps. Education only, never a buy/sell call.
- **Memory**: `remember that I trade only the first hour`, `what do you remember`, `forget …`. The last item you worked on is used for "it / that".
- Sync token, Web App URL and HF token are still never read or shown.
- **Tab details first**: `tell me about this page`, `what is money tab`, `explain watchlist` (or the ℹ️ This page chip) show the tab's motive, what is on it, the inputs it needs (must-fill and optional, with allowed values), edit/copy/delete steps, your current data, a mentor tip and chat examples. The same tab facts are given to Gemma as context for every general question.
- **JSON fill**: when Gemma drafts or edits, it receives the tab's purpose and the exact JSON form (keys, types, allowed values). The app reads the reply tolerantly, drops placeholders and wrong values, keeps only keys that belong to the form, and fills the rest from the built-in draft. A looping model is stopped automatically.
