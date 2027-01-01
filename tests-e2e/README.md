# Life Ledger tests

Put this `tests-e2e` folder inside the project folder (next to `index.html`), then:

    cd tests-e2e
    npm install
    npx playwright install chromium
    npm test

| Command | Runs |
|---|---|
| `npm test` | everything |
| `npm run test:app` | app pages and the sync script |
| `npm run test:chat` | AI chat box |
| `npm run test:sync` | `Code.gs` only |
| `npm run test:headed` / `npm run report` | visible browser / HTML report |

If the app is elsewhere, set `APP_DIR=/path/to/LifeLedger`. Tests use a fresh browser profile and block the internet, so your data and Google Sheet are never touched.

## Layout

    tests/
      fixtures/   app.js         opens the app
                  cloud-chat.js  chat with a fake Gemini API
                  local-chat.js  chat with a fake on-device model
      app/        navigation, planning, trading, other, sync-script
      chat/       one file per topic (below)

| `tests/chat/` | Covers |
|---|---|
| window | open/close, typing, send, toolbar, views, modes, phone screen |
| commands | slash commands, opening tabs by chat |
| create-edit-delete | all 17 item types |
| phrases | real sentences, several requests at once |
| approval-undo | nothing saved without Yes, No, undo |
| data-selection | which tab's data each question picks |
| modes | Rules, Mixed, AI only, Just talk |
| agent | what the model receives, tool calls, API errors |
| safety | secrets, outside (MCP) tools, unsafe HTML, page policy |
| system | screens, storage, reload, memory, long chats |

## Adding a test

- A sentence that fails for you: add a line to `EDITS` in `phrases.spec.js`.
- A question that picks the wrong data: add it to `CASES` in `data-selection.spec.js`.

## Not covered

Real Gemma/Gemini answer quality, model download and loading, voice, attachments, MCP settings screens,
Decision tab, live Google Sheet sync, encryption, offline mode, pet, tab reorder, chart and calendar values.
