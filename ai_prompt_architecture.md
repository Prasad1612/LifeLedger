# AI instruction architecture (v2)

Code: `LLP` block in `index.html`. Switch it off: `localStorage.setItem('ll_ai_pv2','0')`, then reload.

## Pipeline
message → lane (what kind of request) → model size → tab focus → records → question

Rules of the design:
1. Instructions and saved data are kept in separate blocks.
2. Tiny models get a short direct instruction with plain-sentence facts (no `My notes:` label prefix to echo).
3. The question comes last.
4. Only rules write data. The model proposes, you approve, `undo` reverses.
5. Larger models (Qwen3 0.6B, Gemma 4 E2B, Gemini) always run the full router (`ROUTER_SYS()` → `ROUTER_SYS_LINES()`). Tiny (`Gemma 3 270M`) skips the router when rules already know the item or in Mixed mode (Rules + optional Decision Maker route cleanly with no echoes/hallucinations); AI-only mode still runs it.
6. Action field fill (`act()`) strictly respects the **Output format** setting (`Auto`, `Lines`, `JSON`) with concrete few-shot examples per action (`add`, `edit`, `delete`, `copy`, `complete`), plus a `rename <old> to <new>` verification check.

## By model size
| | Tiny (Gemma 3 270M) | Small (Qwen 0.6B) | Big (Gemma 4 E2B, Gemini) |
|---|---|---|---|
| Messages | system line + last exchange + user | system + history + user | system + history + user |
| Records limit (characters) | up to 1400 | 1800 | 6000 |
| Instruction | who, tab focus, length | lane + tab focus + data rule | adds tab description and memory |
| Skills | none | matching skills | matching skills |
| Remembered facts and pins | yes | yes | yes |

The limit also shrinks to fit the loaded context window.
Big models in the tool loop keep the existing tool prompt, with the tab focus added.

270M answer length: Quick stays short. Normal has up to 400 tokens and Deep up to 600, both within 40% of the context window, with no sentence limit.

## By lane
| Lane | Used for | What the model is told |
|---|---|---|
| data | questions about saved entries | answer from the records |
| analysis | totals, comparisons, reviews | key finding, exact numbers/dates, pattern, next action(s) |
| mentor | coaching | one good point, one mistake, one next step |
| guide | "how do I…" | numbered steps with tab and button names |
| app | other messages on a tab | answer; give the command to change data |
| chat | general questions | direct, natural reply (no app data) |
| action | create, edit, copy, delete, tick | existing form prompt plus the line below |

## By action
| Action | Rule |
|---|---|
| add | fill required fields the person gave; never invent them; suggest sensible optional fields outside Quick mode |
| edit | exact existing name; changed fields only |
| delete | exact existing name; no fields |
| copy | exact existing name; only fields that differ |
| complete | exact existing name; no fields |

## By tab
Each tab has a one-line focus in `LLP` → `FOCUS`. Edit that line to change how the AI talks about a tab.
Fields for create and edit still come from `ENT`, so a new form field needs no prompt change.

## Fixes to "instructions or data come back as the reply"
- The copy check compared replies with your data too, so a correct answer quoting a record was flagged. It now compares with instructions only.
- `llNoEcho()` also strips leaked `<records>` / `</records>` tags and `My notes:`, `About this page:`, `Good practice here:` prefixes.
- `act()`'s `leaked()` check detects `<existing name>`, `Reply with ONE JSON object only`, `^Keys: `, and echoed instruction prose.
- Tiny action prompts use concrete `EXAMPLE` blocks for both **JSON** and **Lines** modes instead of abstract prose.
- Any answer under 40 characters had raw data added below it. Now only an empty-style or copied reply does, and the data is collapsed.
- Identity, task-type and scope blocks are no longer stacked on top of each prompt.
- Tiny models no longer receive skill text, and `llJudge()` runs for `analysis` as well as `data` and `mentor`.

## Big models: extra page context
- For `data`, `analysis`, and `mentor` lanes, big models receive both `SCENE[tab]` and `APPMAP[tab]?.g` (good practice for that tab).

## Multi-agent synthesis
- Word-boundary trigger matching (`agPick`), `@all` support, and match reasons shown in the card.
- Per-agent timing, `chars` read, and reliability score (`40%` data fallback · `60%` low · `80%` medium · `95%` high), with `avg XX%` in the card footer.
- Zero-token cross-agent conflict detection (`agConflicts()`): opposing signals are passed to the Master and shown as `⚖️ Balance:` in code-combined tiny summaries.
- Safe fallbacks on empty/error replies and reliability-weighted ordering for tiny-mode summaries.

## Checking it by hand
Open "🔍 What the AI saw" on a reply. Try on each model:
1. `how much did I spend on food?` on Money: short answer, no data dump.
2. `/deep how is my win rate?` on Trade Journal.
3. `add task call mom friday 7 pm`, then edit, copy, tick and delete it.

## Limits
A 270M model can still give weak or wrong answers. Use rules to change data and verify numbers on the tab.
