# Life Ledger tests

Put this `tests-e2e` folder inside the project folder (next to `index.html`), then:

    cd tests-e2e
    npm install
    npx playwright install chromium
    npm test              # everything
    npm run test:chat     # chat only

`npm run test:headed` shows the browser. `npm run report` opens the HTML report.
If the app is elsewhere, set `APP_DIR=/path/to/LifeLedger`.

Each test starts with a fresh browser profile and blocks internet access, so your real data and Google Sheet are never touched.

| File | Covers |
|---|---|
| navigation | every page opens (desktop and phone size) |
| planning | daily plans, goals, habits, diary |
| trading | trade journal and P&L, strategies, risk and position size, market plan, checklists, watchlist, styles, knowledge |
| other | money, psychology, learning, strengths, quotes, notes, search, profile, theme, backup/restore, wipe, activity log |
| sync-script | Code.gs: token checks, push/pull, conflicts, delete, wipe, restore |

## AI chat tests (`tests/chat/`, run alone with `npm run test:chat`)

| File | Covers |
|---|---|
| chat-crud | add, edit, delete by chat for all 17 item types |
| chat-commands | edit phrases, approval, No, undo, delete all, two tasks in one message |
| chat-routing | which tab's data each question picks; general questions get none |
| chat-agent | what the model receives, tool calls, no changes without approval |
| chat-safety | outside MCP tools ask first, outside data is labelled, secrets, HTML in messages |
| chat-system | slash commands, memory, /clear, long chat trimming, Gemini request (faked) |
| chat-mobile | chat on a phone screen |

Add a phrase that fails for you to `EDITS` in `chat-commands.spec.js` or `CASES` in `chat-routing.spec.js`.

Most create/edit/delete actions call the same function the on-screen button calls, then click the real Save button.

## Not covered
Real AI models (a stand-in replaces them) and voice, live Google Sheet sync from the app, end-to-end encryption, service worker / offline,
pet, tab drag-reorder, charts and analytics values, calendar contents, market/sector/stock detail pages (open only).
