---
name: nanh-kit
description: Open, fix or extend Nanh Kit, the user's audit page on claude.ai - (1) fill a working paper from PDFs, payslips, contracts or invoices and recheck formulas, (2) roll forward an expense fluctuation analysis with tickmarks and text boxes, (3) translate Excel, PDF and Word into Vietnamese or English. Use whenever the user says "Nanh Kit", "open the kit", "my tools", asks for the UI, wants to add or change a tool in the kit, or reports a problem with it.
---

# Nanh Kit

A private page on claude.ai that uses the Claude account of the person who opens it. Code does the reading, writing and checking; Claude is called only for judgement. Never Opus.

## Open it
The user signs in to claude.ai and opens Nanh Kit under Artifacts. This is the only way they want; the API-key website and the laptop download were removed. The link is in README.md and GUIDE.md; the user approved this for the public repository (hphuc182470/Audit-Kit) while the page stays private.

`node app/server.js` still runs the same engine locally at http://127.0.0.1:4177, for tests only. The Desktop icon and starter were deleted at the user's request.

## Where things are
- `app/lib/api.js`: what the page can ask for, shared by the page and the local server.
- `web/`: the claude.ai page. `claude.js`, `pages.js` and `office.js` replace the files of the same name in `app/lib`; `shim/` keeps files in memory. After changing `app`, also run the web build and test.
- To update the page: build, copy `web/dist` to a folder outside `.claude`, then upload the changed files to the existing artifact.
- `app/tools/*.js`: one file per box (name, default job, rules for Claude). Most behaviour changes belong here.
- `app/lib/engine.js`: the flow. Choose workbook and sheet, read evidence (remembered per file, never paid for twice), find relevant rows, ask, guard, write, recalculate, check, save, undo, translate.
- `app/lib/xlsx.js`: edits only the needed XML, so formats, charts and links survive. Do not replace it with a library that rewrites the workbook.
- `app/lib/evidence.js`, `pages.ps1`: files to text or small page images. `office.py`: recalculation and previews. `docx.js`: Word output.
- Evidence: Claude returns `refs` (file and page) for each edit; `refsOf` in `engine.js` checks them against what was read. `addTrail` writes the optional evidence sheet (off by default), `evidence.page` gives one page for the viewer.
- `app/public/i18n.js`: every word on screen, English and Vietnamese. Add new words to both.
- `.github/workflows`: `check.yml` tests every change; `website.yml` only shows the notice in `closed/` at the old website address.

## Add a tool
Copy a file in `app/tools/`, give it a new number, `id`, `mark` (one letter), `name`, `blurb`, `add`, `get`, `time`, `tips`, `needs`, `sheetWords`, `request`, `extract` and `prompt`, then restart. Keep `editFormulas` false unless the job needs formula changes.

## Keep these promises
- The user should be able to pick a tool, add files or folders, write little or nothing, and press Run. Work it out from the files; ask only what they cannot answer.
- Never change the original file. Save one normal workbook in Downloads.
- Formula cells are protected by code when "Allow changes to formulas" is off, not just by instructions.
- Never invent figures or business reasons. Unknowns become questions.
- Put no client data in this folder: it is meant for GitHub.

## Test a change
`npm test` (free, uses a pretend Claude). For a real run set `NANH_HOME`, `NANH_OUT` and `NANH_PORT` to test values and start with `--no-open`, so tests do not touch real data or Downloads.
