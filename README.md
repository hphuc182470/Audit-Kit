# Nanh Kit

Audit tools in one simple app that runs on your own computer. English and Vietnamese.

| Tool | What it does |
|---|---|
| Fill a working paper | Fills an Excel sheet from payslips, contracts, invoices or statements, and rechecks the formulas |
| Explain expense changes | Rolls last year's analysis forward, using the table, charts and tickmarks |
| Translate | Translates Excel, PDF, scans and Word into Vietnamese or English |

## Install (Windows)

1. Open **Releases** on this page, download the newest `NanhKit` zip and extract it.
2. Install [Claude Code](https://claude.com/claude-code) and sign in once. No API key is needed.
3. Install [LibreOffice](https://www.libreoffice.org), for previews and recalculation.
4. For PDFs that contain text, install [Git for Windows](https://git-scm.com), which includes the text reader. Scans work without it.
5. Double-click `Start Nanh Kit.cmd`.

## Use

Pick a tool, then add files or whole folders, as many as you like. Press **Run**. A note is optional; a few words are enough. The finished file goes to Downloads, and your original file is never changed.

Always review the result before you use it.

## Client data

- The app listens only on your own computer. It has no website and no shared server.
- The content of your files is sent to Claude to be read. Make sure your firm allows this.
- Copies stay in the `NanhKit` folder of your user account until you press **Clear saved data**.
- Never add client files to this repository. The settings and a test block the usual file types.

## Change and release

- Rules for each tool are in `app/tools`. Copy a file there to add a tool.
- `npm test` runs all checks with a pretend Claude, at no cost. GitHub runs them on every change.
- To publish, raise `version` in `package.json` and push to `main`. GitHub tests it and adds the download.
