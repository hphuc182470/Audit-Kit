# Nanh Kit

Audit tools in one simple app. English and Vietnamese.

**Use it on the web, on any computer: https://hphuc182470.github.io/Audit-Kit/**

**How to use it: [Hướng dẫn tiếng Việt / English guide](GUIDE.md)**

| Tool | What it does |
|---|---|
| Fill a working paper | Fills an Excel sheet from payslips, contracts, invoices or statements, and rechecks the formulas |
| Explain expense changes | Rolls last year's analysis forward, using the table, charts and tickmarks |
| Translate | Translates Excel, PDF, scans and Word into Vietnamese or English |

## Two ways to use it

| | Website | Laptop app (Windows) |
|---|---|---|
| Install | Nothing, just open the link | See below |
| Claude | Your own [API key](https://platform.claude.com/settings/keys), paid by use | Your Claude Code sign-in |
| Saved work | Gone when the tab closes, so download the result | Kept until you clear it |
| Full-page preview | No, only the changed rows | Yes, with LibreOffice |

## Install the laptop app (Windows)

1. Open **Releases** on this page, download the newest `NanhKit` zip and extract it.
2. Install [Claude Code](https://claude.com/claude-code) and sign in once. No API key is needed.
3. Install [LibreOffice](https://www.libreoffice.org), for previews and recalculation.
4. For PDFs that contain text, install [Git for Windows](https://git-scm.com), which includes the text reader. Scans work without it.
5. Double-click `Start Nanh Kit.cmd`.

## Use

Pick a tool, then add files or whole folders, as many as you like. Press **Run**. A note is optional; a few words are enough. Your original file is never changed.

Always review the result before you use it.

## Client data

- There is no shared server. On the website, files stay in the browser tab, and the page can connect only to Claude. The laptop app listens only on your own computer.
- An API key is kept only in your browser. Tick "Remember" only on your own computer, and never share a key or put it in this repository.
- The content of your files is sent to Claude to be read. Make sure your firm allows this.
- The laptop app keeps copies in the `NanhKit` folder of your user account until you press **Clear saved data**.
- Never add client files to this repository. The settings and a test block the usual file types.

## Change and release

- Rules for each tool are in `app/tools`. Copy a file there to add a tool.
- `npm test` runs all checks with a pretend Claude, at no cost. GitHub runs them on every change.
- The website is in `web` and shares the tools in `app`. Build and test it with `npm ci --ignore-scripts`, `npm run build` and `npm test` in that folder.
- Every push to `main` updates the website after all tests pass.
- The build also makes `web/dist-account`, a version to upload to claude.ai as an artifact. There it uses the Claude account of the person who opens it, with no API key. It needs the `sample` (with images) and `downloads` capabilities.
- To publish a new laptop download, raise `version` in `package.json` and push to `main`. GitHub tests it and adds the download.
