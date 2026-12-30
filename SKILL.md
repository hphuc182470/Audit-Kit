---
name: nanh-kit
description: Open, fix or extend Nanh Kit, the user's local audit app - (1) fill a working paper from PDFs, payslips, contracts or invoices and recheck formulas, (2) roll forward an expense fluctuation analysis with tickmarks and text boxes, (3) translate Excel, PDF and Word into Vietnamese or English. Use whenever the user says "Nanh Kit", "open the kit", "my tools", asks for the UI, wants to add, change or release a tool in the kit, or reports a problem with it.
---

# Nanh Kit

A local web app (Node.js, no packages). Code does the reading, writing and checking; Claude is called only for judgement, through the Claude Code login already on the computer.

## Open it
Run `Start Nanh Kit.cmd`, or `node app/server.js` in the background. It opens http://127.0.0.1:4177. If it is already running, the same command only opens the page; restart it after changing the code.

The website is https://hphuc182470.github.io/Audit-Kit/ (repository hphuc182470/Audit-Kit, public). It runs the same engine in the visitor's browser with their own API key.

## Where things are
- `app/lib/api.js`: what the page can ask for, shared by the laptop server and the website.
- `web/`: the website. `claude.js`, `pages.js` and `office.js` replace the files of the same name in `app/lib`; `shim/` keeps files in memory. After changing `app`, also run the web build and test.
- `web/account.js`: replaces `claude.js` in the claude.ai version (`web/dist-account`), which uses the account of the person who opens it. It is updated by hand: build, copy to a folder outside `.claude`, then upload the files to the existing artifact.
- `app/tools/*.js`: one file per box (name, default job, rules for Claude). Most behaviour changes belong here.
- `app/lib/engine.js`: the flow. Choose workbook and sheet, read evidence (remembered per file, never paid for twice), find relevant rows, ask, guard, write, recalculate, check, save, undo, translate.
- `app/lib/xlsx.js`: edits only the needed XML, so formats, charts and links survive. Do not replace it with a library that rewrites the workbook.
- `app/lib/evidence.js`, `pages.ps1`: files to text or small page images. `office.py`: recalculation and previews. `docx.js`: Word output.
- `app/public/i18n.js`: every word on screen, English and Vietnamese. Add new words to both.
- `.github/workflows`: `check.yml` tests every change; `website.yml` tests and then updates the website on every push to main; `release.yml` publishes a zip when `version` in `package.json` goes up.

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
