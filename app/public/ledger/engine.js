/* Reads workbooks, finds months and columns, and reconciles two sources by month.
   Nothing here knows about one company's wording: groups come from the file itself. */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(require('xlsx')); else root.Engine = make(root.XLSX); })(this, function (XLSX) {
'use strict';
const plain = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/\s+/g, ' ').trim();
const colName = i => { let s = ''; for (i++; i; i = (i - 1) / 26 | 0) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
const blank = v => v == null || (typeof v === 'string' && !v.trim());

/* ---------- numbers, dates, months ---------- */
function num(v) {                                   // null = blank, NaN = not a number
  if (typeof v === 'number') return v;
  if (blank(v)) return null;
  let s = String(v).replace(/[\s\u00a0₫]|VND|USD/gi, ''), neg = false;
  if (/^-+$/.test(s)) return 0;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s.replace(/^-/, ''))) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d+,\d{1,2}$/.test(s)) s = s.replace(',', '.');
  else s = s.replace(/,/g, '');
  const n = /^-?\d*\.?\d+(e[+-]?\d+)?$/i.test(s) ? +s : NaN;
  return neg ? -n : n;
}
const serial = n => { const d = new Date(Math.round((n - 25569) * 864e5)); return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()]; };
function toDate(v) {                                // [year, month, day] or null
  if (typeof v === 'number') return v > 20000 && v < 80000 ? serial(v) : null;
  if (typeof v !== 'string') return null;
  let m = /^\s*(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(v); let r = m && [+m[1], +m[2], +m[3]];
  if (!r && (m = /^\s*(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?!\d)/.exec(v))) { r = [+m[3] < 100 ? 2000 + +m[3] : +m[3], +m[2], +m[1]]; if (r[1] > 12 && r[2] <= 12) r = [r[0], r[2], r[1]]; }
  return r && r[1] >= 1 && r[1] <= 12 && r[2] >= 1 && r[2] <= new Date(r[0], r[1], 0).getDate() ? r : null;
}
const NAMES = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const FULL = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
function toMonth(v, year, bare) {                   // 202601, or null. bare = allow 1..12
  if (typeof v === 'number') {
    if (bare && Number.isInteger(v) && v >= 1 && v <= 12) return year * 100 + v;
    if (v >= 190001 && v <= 210012 && v % 100 >= 1 && v % 100 <= 12 && Number.isInteger(v)) return v;
    const d = toDate(v); return d ? d[0] * 100 + d[1] : null;
  }
  const d = toDate(v); if (d) return d[0] * 100 + d[1];
  const s = plain(v); if (!s || s.length > 24) return null;
  let m = /^(?:thang|month|ky|period|t|m)?\s*\.?\s*(\d{1,2})\s*[-/.]\s*(20\d\d|\d\d)$/.exec(s);
  if (m && +m[1] >= 1 && +m[1] <= 12) return (+m[2] < 100 ? 2000 + +m[2] : +m[2]) * 100 + +m[1];
  if ((m = /^(20\d\d)\s*[-/.]\s*(\d{1,2})$/.exec(s)) && +m[2] >= 1 && +m[2] <= 12) return +m[1] * 100 + +m[2];
  if ((m = /^(?:thang|month|ky|period|t|m)\s*\.?\s*(\d{1,2})$/.exec(s)) && +m[1] >= 1 && +m[1] <= 12) return year * 100 + +m[1];
  if ((m = /^([a-z]{3,9})\.?[\s'/-]*(20\d\d|\d\d)?$/.exec(s))) { const i = NAMES.findIndex((n, k) => m[1] === n || m[1] === FULL[k] || (k === 8 && m[1] === 'sept')); if (i >= 0) return (m[2] ? (+m[2] < 100 ? 2000 + +m[2] : +m[2]) : year) * 100 + i + 1; }
  if (bare && /^\d{1,2}$/.test(s) && +s >= 1 && +s <= 12) return year * 100 + +s;
  return null;
}

/* ---------- workbook ---------- */
function readBook(name, data) {
  const wb = typeof data === 'string' ? XLSX.read(data, { type: 'string', raw: true }) : XLSX.read(data, { type: 'array', cellStyles: true, cellHTML: false });
  const meta = (wb.Workbook && wb.Workbook.Sheets) || [];
  return { name, sheets: wb.SheetNames.map((n, i) => sheetOf(wb.Sheets[n], n, !!(meta[i] && meta[i].Hidden), name)).filter(s => s.rows.length) };
}
function sheetOf(ws, name, hidden, file) {
  let R = -1, C = -1;
  for (const k in ws) if (k[0] !== '!' && ws[k].v !== undefined && ws[k].v !== '') { const a = XLSX.utils.decode_cell(k); if (a.r > R) R = a.r; if (a.c > C) C = a.c; }
  const rows = Array.from({ length: R + 1 }, () => []); let errors = 0;
  for (const k in ws) if (k[0] !== '!') { const c = ws[k], a = XLSX.utils.decode_cell(k); if (a.r > R || a.c > C) continue; if (c.t === 'e') errors++; else if (c.v !== undefined) rows[a.r][a.c] = c.v; }
  const hid = []; (ws['!rows'] || []).forEach((r, i) => { if (r && r.hidden && i <= R) hid.push(i + 1); });
  return { file, name, hidden, rows, cols: C + 1, hiddenRows: hid, errors };
}

/* ---------- ledger columns ---------- */
const WORDS = {
  corr: /doi ung|tkdu|tk du\b|corresponding|contra|offset acc|counter acc|balancing acc/,
  drAcc: /^(tk|tai khoan|account|acc)\.? ?(no|debit|dr)$|^(debit|dr)\.? (account|acc)|^no tk/, crAcc: /^(tk|tai khoan|account|acc)\.? ?(co|credit|cr)$|^(credit|cr)\.? (account|acc)|^co tk/,
  date: /posting date|ngay (hach toan|ghi so|ht)|^date$|^ngay|document date|^date/, month: /^(month|thang|period|ky)$/,
  voucher: /doc(ument)? ?(no|num)|voucher|so (ct|chung tu|phieu)|chung tu|^ref(erence)?\b|^so hieu$/,
  desc: /description|dien giai|noi dung|narration|^text$|mo ta|particulars|memo/,
  account: /ledger account|g\/?l account|^(account|acc|tk|tai khoan)( ?(no|number|code|so))?\.?$|so hieu tk|^main account/,
  debit: /^(phat sinh |ps |so tien |amount )?(no|debit|dr)\b|debit amount/, credit: /^(phat sinh |ps |so tien |amount )?(co|credit|cr)\b|credit amount/,
  net: /^net$|^amount|so tien|thanh tien|gia tri|net amount|amount in local/
};
const ORDER = ['corr', 'drAcc', 'crAcc', 'date', 'month', 'voucher', 'desc', 'account', 'debit', 'credit', 'net'];
function guessLedger(sheet) {
  let best = { score: -1, header: 1, cols: {} };
  for (let r = 0; r < Math.min(40, sheet.rows.length); r++) {
    const row = sheet.rows[r], cols = {}; let texts = 0;
    for (let c = 0; c < sheet.cols; c++) {
      if (typeof row[c] !== 'string' || !row[c].trim() || row[c].length > 60) continue; texts++;
      const p = plain(row[c]); const k = ORDER.find(k => cols[k] === undefined && WORDS[k].test(p)); if (k) cols[k] = c;
    }
    const n = Object.keys(cols).length, score = n * 4 + Math.min(texts, 10) / 10 + ((cols.net ?? cols.debit) !== undefined ? 3 : 0);
    if (n >= 2 && score > best.score) best = { score, header: r + 1, cols };
  }
  const c = best.cols;
  return { header: best.header, layout: c.drAcc !== undefined && c.crAcc !== undefined ? 'pair' : 'line', mode: c.debit !== undefined && c.credit !== undefined ? 'dc' : 'net', cols: c, score: best.score };
}
const starts = (v, list) => list.some(p => v.startsWith(p));
const prefixes = s => String(s || '').split(/[,;\s]+/).filter(Boolean);
const TOTAL = /^(total|sub ?total|grand total|tong( cong)?|cong( phat sinh)?|so du|opening balance|closing balance|balance)\b/;

/* One line per ledger row that belongs to "main account with corresponding account". */
function ledgerLines(sheet, s) {
  const c = s.cols, at = (row, k) => c[k] === undefined || c[k] === null || c[k] === '' ? undefined : row[c[k]];
  const main = prefixes(s.main), corr = prefixes(s.corr), lines = [], all = [], hid = new Set(sheet.hiddenRows);
  const stat = { rows: 0, noDate: 0, noDateAmt: 0, textAmt: 0, badAmt: 0, noAcc: 0, totals: [], hidden: 0, from: null, to: null, mixed: [], dup: [], other: 0 };
  const acc = v => String(v == null ? '' : v).trim().replace(/\.0$/, '');
  for (let i = s.header; i < sheet.rows.length; i++) {
    const row = sheet.rows[i]; if (!row.some(v => !blank(v))) continue;
    const first = row.find(v => typeof v === 'string' && v.trim()), vou = acc(at(row, 'voucher'));
    const d = toDate(at(row, 'date')); let m = d ? d[0] * 100 + d[1] : toMonth(at(row, 'month'), s.year, true);
    if (!d && !vou && first && TOTAL.test(plain(first))) { stat.totals.push(i + 1); continue; }
    let dr, cr;
    const read = v => { const n = num(v); if (typeof v === 'string' && n !== null) { if (isNaN(n)) stat.badAmt++; else stat.textAmt++; } return n || 0; };
    if (s.layout === 'pair' || s.mode === 'net') { const n = read(at(row, 'net') ?? at(row, 'debit')); dr = n; cr = 0; }
    else { dr = read(at(row, 'debit')); cr = read(at(row, 'credit')); }
    if (!dr && !cr && !vou && !m) continue;
    stat.rows++; if (hid.has(i + 1)) stat.hidden++;
    if (!m) { stat.noDate++; stat.noDateAmt += dr - cr; m = 0; }
    if (d) { const k = d[0] * 1e4 + d[1] * 100 + d[2]; if (!stat.from || k < stat.from) stat.from = k; if (!stat.to || k > stat.to) stat.to = k; }
    all.push({ row: i + 1, m, d, vou, desc: String(at(row, 'desc') ?? '').trim(), a: acc(at(row, 'account')), x: acc(at(row, 'corr')), da: acc(at(row, 'drAcc')), ca: acc(at(row, 'crAcc')), net: dr - cr });
  }
  const push = (r, other, credit) => lines.push({ row: r.row, m: r.m, d: r.d, vou: r.vou, desc: r.desc, acc: other, amt: s.basis === 'debit' ? -credit : credit });   // credit = effect on main, credit +
  if (s.layout === 'pair') {
    for (const r of all) { if (!r.da && !r.ca) stat.noAcc++; if (starts(r.ca, main) && starts(r.da, corr)) push(r, r.da, r.net); else if (starts(r.da, main) && starts(r.ca, corr)) push(r, r.ca, -r.net); }
  } else if (c.corr !== undefined && c.corr !== null && c.corr !== '') {
    const has = c.account !== undefined && c.account !== null && c.account !== '';
    for (const r of all) { if (!r.x) stat.noAcc++; if ((!has || starts(r.a, main)) && starts(r.x, corr)) push(r, r.x, -r.net); }
  } else {
    const V = new Map(); for (const r of all) { if (!r.a) stat.noAcc++; const k = r.vou + '|' + r.m; if (!V.has(k)) V.set(k, []); V.get(k).push(r); }
    for (const rs of V.values()) {
      if (!rs[0].vou) { stat.other += rs.filter(r => starts(r.a, corr)).length; continue; }
      const M = rs.filter(r => starts(r.a, main)), X = rs.filter(r => !starts(r.a, main) && starts(r.a, corr)); if (!M.length || !X.length) continue;
      const sm = M.reduce((t, r) => t + r.net, 0), sx = X.reduce((t, r) => t + r.net, 0);
      if (Math.abs(sm + sx) > 0.5 && X.some(r => r.net)) stat.mixed.push({ vou: rs[0].vou, main: sm, other: sx });
      for (const r of X) push(r, r.a, r.net);
    }
  }
  const seen = new Map(); for (const l of lines) if (l.amt) { const k = [l.m, l.d, l.vou, l.acc, l.desc, l.amt].join('|'); if (seen.has(k)) stat.dup.push([seen.get(k), l.row]); else seen.set(k, l.row); }
  for (const l of lines) { l.key = groupKey(l.desc); const q = monthInText(l.desc); l.late = q && l.m && q !== l.m % 100 ? q : 0; }
  stat.accounts = {}; for (const r of all) { const k = (r.a || r.x || r.da).slice(0, 3); if (k) stat.accounts[k] = (stat.accounts[k] || 0) + 1; }
  return { lines, stat };
}

/* ---------- grouping any company's descriptions ---------- */
const REV = /^\s*(rv|rev|reversal|reverse|đ|dc|dao|đảo|huỷ|hủy|adj)\s*[:.\-]\s*/i;
function groupKey(d) {
  let s = ' ' + plain(String(d).replace(REV, '')) + ' ';
  s = s.replace(/\b(thang|month|ky|t|m)\s*\.?\s*\d{1,2}(\s*[-/.]\s*\d{2,4})?(?=\W)/g, ' # ').replace(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]{0,6}\.?(?=\W)/g, ' # ');
  s = s.replace(/[a-z]{0,4}[-/]?\d[\d.,/\-]*/g, ' # ').replace(/[_\s]+/g, ' ').replace(/(# ?)+/g, '# ').trim();
  return s || '(blank)';
}
function monthInText(d) { const m = /(?:^|[^a-z0-9])(?:thang|t|month|m)\s*\.?\s*(0?[1-9]|1[0-2])\s*[-/.]\s*(?:20)?\d\d(?!\d)/.exec(plain(d)); return m ? +m[1] : 0; }
function groupsOf(lines) {
  const G = new Map();
  for (const l of lines) { let g = G.get(l.key); if (!g) G.set(l.key, g = { key: l.key, text: l.desc.replace(REV, '') || '(blank)', n: 0, sum: 0, months: new Set(), accs: new Set() }); g.n++; g.sum += l.amt; g.months.add(l.m); g.accs.add(l.acc.slice(0, 3)); }
  return [...G.values()].filter(g => g.sum || g.n).sort((a, b) => Math.abs(b.sum) - Math.abs(a.sum));
}

/* ---------- the other side: any table with months down or across ---------- */
function findSeries(sheet, year) {
  const out = [], R = sheet.rows, H = R.length, W = Math.min(sheet.cols, 120), used = [];
  const label = (r, c) => { for (let i = r - 1, k = 0; i >= 0 && k < 5; i--, k++) { const v = R[i][c]; if (typeof v === 'string' && v.trim() && !/^\{.*\}$/.test(v.trim()) && num(v) !== num(v)) return v.trim().replace(/\s+/g, ' ').slice(0, 60); } return ''; };
  const block = (r, c) => {                        // title above the header row, such as an office name
    let h = r - 1; while (h >= 0 && R[h].filter((v, q) => q >= c && q <= c + 6 && typeof v === 'string' && v.trim()).length < 2) h--;
    for (let i = h - 1, k = 0; i >= 0 && k < 4; i--, k++) for (let q = c; q <= Math.min(c + 2, W - 1); q++) { const v = R[i][q]; if (typeof v === 'string' && v.trim().length > 3 && !/^\[|^\{/.test(v.trim())) return v.trim().replace(/\s+/g, ' ').slice(0, 60); }
    return ''; };
  for (let c = 0; c < W; c++) for (let r = 0; r < H; r++) {
    const named = /^(month|thang|period|ky)\b/.test(plain(label(r, c)) || plain((R[r - 1] || [])[c]));
    const a = toMonth(R[r][c], year, named); if (!a) continue;
    let e = r, n = 1, distinct = new Set([a]); while (e + 1 < H) { const b = toMonth(R[e + 1][c], year, named); if (!b) break; e++; n++; distinct.add(b); }
    if (distinct.size >= 2 && n >= 3 || named && n >= 2) used.push({ c, r0: r, r1: e }); r = e;
  }
  for (const u of used) {
    const stop = Math.min(W, ...used.filter(v => v.c > u.c && v.r0 <= u.r1 && v.r1 >= u.r0).map(v => v.c));
    const title = block(u.r0, u.c);
    for (let c = u.c + 1; c < stop; c++) {
      let k = 0, t = 0; for (let r = u.r0; r <= u.r1; r++) { const v = num(R[r][c]); if (v !== null && !isNaN(v)) { if (v) k++; t += v; } }
      if (!k || Math.abs(t) < 100) continue;
      out.push({ id: `${sheet.file}|${sheet.name}|v|${u.c}|${c}|${u.r0}|${u.r1}`, file: sheet.file, sheet: sheet.name, dir: 'v', mc: u.c, c, r0: u.r0, r1: u.r1, title, label: label(u.r0, c), ref: `${colName(c)}${u.r0 + 1}:${colName(c)}${u.r1 + 1}`, total: t });
    }
  }
  for (let r = 0; r < Math.min(H, 60); r++) {
    let c0 = -1, c1 = -1; const ms = new Set();
    for (let c = 0; c < W; c++) { const m = toMonth(R[r][c], year); if (m) { if (c0 < 0) c0 = c; c1 = c; ms.add(m); } }
    if (ms.size < 3) continue;
    for (let q = r + 1; q < Math.min(H, r + 80); q++) {
      let k = 0, t = 0; for (let c = c0; c <= c1; c++) if (toMonth(R[r][c], year)) { const v = num(R[q][c]); if (v !== null && !isNaN(v) && v) { k++; t += v; } }
      if (k < 2 || Math.abs(t) < 100) continue;
      const name = R[q].slice(0, c0).filter(v => typeof v === 'string' && v.trim()).pop() || '';
      out.push({ id: `${sheet.file}|${sheet.name}|h|${r}|${q}|${c0}|${c1}`, file: sheet.file, sheet: sheet.name, dir: 'h', mr: r, r: q, c0, c1, title: '', label: name.slice(0, 60), ref: `${colName(c0)}${q + 1}:${colName(c1)}${q + 1}`, total: t });
    }
    r += 2;
  }
  return out.slice(0, 400);
}
function seriesValues(sheet, x, year) {
  const o = [], R = sheet.rows, add = (mv, v, ref) => { const m = toMonth(mv, year, true), n = num(v); if (m && n !== null && !isNaN(n) && n) o.push({ m, v: n, ref }); };
  if (x.dir === 'v') for (let r = x.r0; r <= x.r1; r++) add(R[r][x.mc], R[r][x.c], colName(x.c) + (r + 1));
  else for (let c = x.c0; c <= x.c1; c++) add(R[x.mr][c], R[x.r][c], colName(c) + (x.r + 1));
  return o;
}
function share(s) {                                // "21.5/32", "21.5%", "0.5"
  const t = String(s == null ? '' : s).replace(/\s/g, '').replace(/,/g, '.'); if (!t) return 1;
  const m = /^(-?\d*\.?\d+)(%)?(?:\/(\d*\.?\d+)(%)?)?$/.exec(t); if (!m) return NaN;
  const v = +m[1] / (m[2] ? 100 : 1) / (m[3] ? +m[3] / (m[4] ? 100 : 1) : 1); return isFinite(v) ? v : NaN;
}
/* Which tables add up to a control total? Tries up to five at once. */
function matchTotal(list, target) {                  // one sheet at a time first, then all together
  const S = new Map(); for (const x of list) { const k = x.file + '|' + x.sheet; if (!S.has(k)) S.set(k, []); S.get(k).push(x); }
  for (const l of S.values()) { const m = matchIn(l, target); if (m) return m; }
  return S.size > 1 ? matchIn(list, target) : null;
}
function matchIn(list, target) {
  const seen = new Set(), L = list.filter(x => { const k = Math.round(x.total); if (!k || seen.has(k)) return false; seen.add(k); return true; }).slice(0, 45); let found = null, steps = 0;
  const go = (i, left, pick, max) => { if (found || steps++ > 3e6) return; if (pick.length && Math.abs(left) < 1.01) { found = pick.slice(); return; } if (pick.length >= max) return; for (let k = i; k < L.length && !found; k++) { pick.push(L[k]); go(k + 1, left - L[k].total, pick, max); pick.pop(); } };
  for (let max = 1; max <= 5 && !found; max++) go(0, target, [], max);
  return found;
}
function findCell(books, target) {
  const o = []; if (!target) return o;
  for (const b of books) for (const s of b.sheets) s.rows.forEach((row, r) => row.forEach((v, c) => { if (typeof v === 'number' && Math.abs(Math.abs(v) - Math.abs(target)) < 1 && o.length < 12) {
    let col = ''; for (let i = r - 1; i >= 0 && !col; i--) if (typeof s.rows[i][c] === 'string' && s.rows[i][c].trim()) col = s.rows[i][c].trim().slice(0, 50);
    const left = row.slice(0, c).filter(x => typeof x === 'string' && x.trim()).pop() || ''; o.push({ file: b.name, sheet: s.name, ref: colName(c) + (r + 1), row: left.slice(0, 50), col }); } }));
  return o;
}

/* ---------- reconciliation ----------
   A group or table with a cause is a reconciling item. Everything else is compared. */
function reconcile({ lines, tables, groups, manual }) {
  const items = [], byKey = new Map(), P = new Map(), per = m => { if (!P.has(m)) P.set(m, { m, a: 0, b: 0, conf: 0, poss: 0, why: new Map(), ref: new Map(), cr: 0, dr: 0 }); return P.get(m); };
  for (const l of lines) {
    const p = per(l.m); p.a += l.amt; if (l.amt > 0) p.cr += l.amt; else p.dr -= l.amt; p.ref.set(l.vou, (p.ref.get(l.vou) || 0) + Math.abs(l.amt)); l.item = 0;
    const g = groups[l.key]; if (!g || !g.cause) continue;
    const k = [l.m, l.vou, l.desc, l.acc].join('\u0001'); let it = byKey.get(k);
    if (!it) { it = { id: items.length + 1, kind: 'gl', m: l.m, vou: l.vou, d: l.d, desc: l.desc, acc: l.acc, amt: 0, cause: g.cause, status: g.status || 'POSSIBLE', note: g.note || '', rows: [], group: l.key }; items.push(it); byKey.set(k, it); }
    it.amt += l.amt; it.rows.push(l.row); l.item = it.id;
  }
  for (const t of tables) for (const v of t.values) { const p = per(v.m); v.amt = v.v * t.factor; p.b += v.amt; v.item = 0; if (!t.cause) continue;
    const it = { id: items.length + 1, kind: 'other', m: v.m, vou: '', d: null, desc: t.name, acc: '', amt: -v.amt, cause: t.cause, status: t.status || 'POSSIBLE', note: t.note || '', src: `${t.sheet}!${v.ref}`, group: t.id }; items.push(it); v.item = it.id; }
  for (const x of manual) { if (!x.amt || !x.m) continue; per(x.m); items.push({ id: items.length + 1, kind: 'manual', m: x.m, vou: x.vou || '', d: null, desc: x.desc || '', acc: '', amt: x.amt, cause: x.cause || 'Other', status: x.status || 'POSSIBLE', note: x.note || '', src: x.src || 'Entered by hand', group: 'manual' }); }
  const live = items.filter(i => Math.abs(i.amt) > 0.004);
  for (const i of items) { const p = per(i.m); if (i.status === 'CONFIRMED') p.conf += i.amt; else p.poss += i.amt; const k = i.cause; p.why.set(k, (p.why.get(k) || 0) + i.amt); }
  const months = [...P.values()].sort((a, b) => a.m - b.m).map(p => { p.v = p.a - p.b; p.un = p.v - p.conf - p.poss; p.reason = [...p.why].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 2).map(x => x[0]).join('; '); p.refs = [...p.ref].sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]).filter(Boolean); p.nref = p.ref.size; return p; });
  const sum = k => months.reduce((t, p) => t + p[k], 0);
  return { items, live, months, total: { a: sum('a'), b: sum('b'), v: sum('v'), conf: sum('conf'), poss: sum('poss'), un: sum('un'), cr: sum('cr'), dr: sum('dr') } };
}
return { plain, num, toDate, toMonth, readBook, guessLedger, ledgerLines, groupKey, groupsOf, findSeries, seriesValues, share, matchTotal, findCell, reconcile, monthInText, colName, prefixes };
});
