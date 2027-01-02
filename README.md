# Nanh Kit

Audit tools in one simple page on claude.ai. English and Vietnamese.

**Open the tool: https://claude.ai/artifact/VRqntZVmvV4fiCRDfaENoi**

Private page: only its owner can open it, signed in to claude.ai. / Trang riêng: chỉ chủ sở hữu mở được, sau khi đăng nhập claude.ai.

**How to use it: [Hướng dẫn tiếng Việt / English guide](GUIDE.md)**

| Tool | What it does |
|---|---|
| Fill a working paper | Fills an Excel sheet from payslips, contracts, invoices or statements, and rechecks the formulas |
| Explain expense changes | Rolls last year's analysis forward, using the table, charts and tickmarks |
| Translate | Translates Excel, PDF, scans and Word into Vietnamese or English |
| Ledger match | Reconciles a ledger with another monthly source, for any company's own descriptions |

It is a private page. Its owner signs in to claude.ai on any laptop and opens it. There is nothing to install and no API key.

## Client data

- Files stay in the browser tab. Only what Claude needs to read is sent to Claude. Make sure your firm allows this.
- Closing the tab clears the work, so download the result first.
- Always review the result before you use it.
- Never add client files to this repository. The settings and a test block the usual file types.

## Change it

- Rules for each tool are in `app/tools`. Copy a file there to add a tool.
- Ledger match has its own screens, in `app/public/ledger`. It works without Claude, which is only used for suggestions.
- Ledger match is tested on made-up companies with known answers, in `test/ledger`. For a bigger run: `cd web && npm ci`, then `node ../test/ledger/score.js 0 5000` and the same with `hard`.
- `npm test` checks the engine with a pretend Claude, at no cost.
- The page is in `web`. Build and test it with `npm ci --ignore-scripts`, `npm run build` and `npm test` in that folder.
- The build makes `web/dist`. Upload those files to claude.ai as an artifact with the `sample` (with images) and `downloads` capabilities. This step is done by hand.
- GitHub runs all tests on every push.
