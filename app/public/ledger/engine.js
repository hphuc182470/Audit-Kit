/* Reads workbooks, finds months and columns, and reconciles two sources by month.
   Nothing here knows about one company's wording: groups come from the file itself. */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(require('xlsx')); else root.Engine = make(root.XLSX); })(this, function (XLSX) {
'use strict';
const plain = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/\s+/g, ' ').trim();
const colName = i => { let s = ''; for (i++; i; i = (i - 1) / 26 | 0) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
const blank = v => v == null || (typeof v === 'string' && !v.trim());

/* ---------- numbers, dates, months ---------- */
function num(v, loc) {                              // null = blank, NaN = not a number. loc: 'vi' 1.234,5 or 'en' 1,234.5
  if (typeof v === 'number') return v;
  if (blank(v)) return null;
  let s = String(v).replace(/[\s\u00a0\u202f₫$€£¥']|VND|VNĐ|USD|EUR|đ$/gi, '').replace(/[\u2212\u2013]/g, '-'), neg = false;
  if (!s || /^-+$/.test(s)) return 0;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  if (/^[\d.,]+-$/.test(s)) { neg = true; s = s.slice(0, -1); }          // SAP writes 1,234-
  if (s[0] === '-' || s[0] === '+') { if (s[0] === '-') neg = !neg; s = s.slice(1); }
  if (!/^\d[\d.,]*$|^[.,]\d+$/.test(s)) return NaN;
  const dots = s.split('.').length - 1, commas = s.split(',').length - 1, dec = dots && commas ? (s.lastIndexOf('.') > s.lastIndexOf(',') ? '.' : ',') : dots > 1 || commas > 1 ? '' : dots ? (loc === 'vi' || !loc && /^\d{1,3}\.\d{3}$/.test(s) ? '' : '.') : commas ? (loc === 'en' || /^\d{1,3},\d{3}$/.test(s) && loc !== 'vi' ? '' : ',') : '';
  if (dots && commas && s.split(dec).length > 2) return NaN;
  const [a, b] = dec ? s.split(dec) : [s, ''], n = +(a.replace(/[.,]/g, '') + (b ? '.' + b : ''));
  return neg ? -n : n;
}
// One column is written one way, so a clear number in it settles the unclear ones
function numStyle(list) {
  let vi = 0, en = 0;
  for (const v of list) { if (typeof v !== 'string') continue; const s = v.replace(/[^\d.,]/g, ''), d = s.lastIndexOf('.'), c = s.lastIndexOf(','); if (d < 0 && c < 0) continue;
    if (d >= 0 && c >= 0) d > c ? en++ : vi++; else if (/\..*\./.test(s)) vi++; else if (/,.*,/.test(s)) en++; else if (d >= 0) { if (s.length - d - 1 !== 3) en++; } else if (s.length - c - 1 !== 3) vi++; }
  return vi > en ? 'vi' : en > vi ? 'en' : undefined;
}
const serial = n => { const d = new Date(Math.round((n - 25569) * 864e5)); return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()]; };
const real = (y, m, d) => m >= 1 && m <= 12 && d >= 1 && d <= new Date(y, m, 0).getDate() && y >= 1990 && y <= 2100 ? [y, m, d] : null, full = y => +y < 100 ? 2000 + +y : +y;
function toDate(v, order) {                         // [year, month, day] or null. order: 'mdy' for American dates
  if (v instanceof Date) return [v.getFullYear(), v.getMonth() + 1, v.getDate()];
  if (typeof v === 'number') return v > 20000 && v < 80000 ? serial(v) : v > 19900101 && v < 21001231 && Number.isInteger(v) ? real(v / 1e4 | 0, (v / 100 | 0) % 100, v % 100) : null;
  if (typeof v !== 'string') return null;
  let m = /^\s*(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/.exec(v) || /^\s*((?:19|20)\d\d)(\d\d)(\d\d)\s*$/.exec(v); if (m) return real(+m[1], +m[2], +m[3]);
  if ((m = /^\s*(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{4}|\d{2})(?!\d)/.exec(v))) { const a = +m[1], b = +m[2], y = full(m[3]); return order === 'mdy' ? real(y, a, b) || real(y, b, a) : real(y, b, a) || real(y, a, b); }
  const p = plain(v); if (p.length > 30) return null;
  if ((m = /^(?:[a-z]{3,9},? )?(\d{1,2})[-/. ]+([a-z]{3,9})\.?,?[-/. ]+(\d{4}|\d{2})(?!\d)/.exec(p))) { const i = NAMES.indexOf(m[2].slice(0, 3)); return i < 0 ? null : real(full(m[3]), i + 1, +m[1]); }
  if ((m = /^([a-z]{3,9})\.? (\d{1,2}),? (\d{4})(?!\d)/.exec(p))) { const i = NAMES.indexOf(m[1].slice(0, 3)); return i < 0 ? null : real(+m[3], i + 1, +m[2]); }
  if ((m = /^ngay (\d{1,2}) thang (\d{1,2}) nam (\d{4})/.exec(p))) return real(+m[3], +m[2], +m[1]);
  return null;
}
// 03/04 is 3 April or March 4. A day above 12 settles it; if none, a ledger in date order does
function dateOrder(list) {
  const D = []; for (const v of list) { const m = typeof v === 'string' && /^\s*(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{4}|\d{2})(?!\d)/.exec(v); if (m) D.push([+m[1], +m[2], full(m[3])]); }
  if (!D.length) return { order: 'dmy', sure: true };
  const a = D.filter(d => d[0] > 12).length, b = D.filter(d => d[1] > 12).length; if (a && !b) return { order: 'dmy', sure: true }; if (b && !a) return { order: 'mdy', sure: true };
  if (a && b) return { order: a >= b ? 'dmy' : 'mdy', sure: false };
  const back = k => { let n = 0; for (let i = 1; i < D.length; i++) { const f = d => d[2] * 1e4 + (k === 'dmy' ? d[1] * 100 + d[0] : d[0] * 100 + d[1]); if (f(D[i]) < f(D[i - 1])) n++; } return n; }, x = back('dmy'), y = back('mdy');
  return D.every(d => d[0] === d[1]) ? { order: 'dmy', sure: true } : { order: y < x ? 'mdy' : 'dmy', sure: D.length > 5 && Math.min(x, y) <= D.length * .05 && Math.max(x, y) >= 3 && Math.max(x, y) > Math.min(x, y) * 4 };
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
  const s = plain(v); if (!s || s.length > 30) return null;
  let m = /^(?:thang|month|ky|period|t|m)?\s*\.?\s*(\d{1,2})\s*[-/.]\s*(20\d\d|\d\d)$/.exec(s);
  if (m && +m[1] >= 1 && +m[1] <= 12) return (+m[2] < 100 ? 2000 + +m[2] : +m[2]) * 100 + +m[1];
  if ((m = /^(?:thang|month)\s*(\d{1,2})\s*(?:nam|year|,)\s*(20\d\d)$/.exec(s)) && +m[1] >= 1 && +m[1] <= 12) return +m[2] * 100 + +m[1];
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

/* ---------- ledger columns ----------
   A column is judged by its heading and by what is in it: "Nợ" over 6421 is an account, over 1,500,000 an amount. */
const HEAD = {                                      // [pattern, points]; the best one counts
  date: [[/hach toan|ghi so|posting|gl date|effective|entry date|transaction date|ngay gd/, 12], [/^(ngay|date)$|^ngay thang$/, 10], [/chung tu.*ngay|ngay (ct|chung tu|hoa don|hd)|(document|doc|invoice|due|value|created|tax) date/, 5], [/ngay|date/, 6]],
  month: [[/^(month|thang|period|ky|ky ke toan|fiscal period|posting period)$/, 10]],
  voucher: [[/^(so )?(ct|chung tu|phieu)$|so (ct|chung tu|phieu)|chung tu.*so|voucher|document (no|num)|doc\.? ?(no|num|seq)|journal (no|num|entry)|^je\b|transaction (no|num|id)|^entry (no|num)/, 10], [/^vch|^je ?#|^phieu/, 10], [/^(num|no\.?|so|so hieu)$|^ref(erence)?( no\.?)?$|journal|^batch|^trans/, 4]],
  desc: [[/dien giai|description|noi dung|narration|particulars|memo|explanation/, 10], [/text$|^label$|mo ta|details?$|remarks?|ghi chu|line desc/, 7]],
  account: [[/^(g\/?l |ledger |main |nominal |so hieu )?(account|acc|acct|tk|tai khoan)\.?( ?(no|number|code|num|#))?\.?$|so hieu t(k|ai khoan)|^ma t(k|ai khoan)|account (code|no|num)|^(ledger|nominal) code$/, 10], [/account|tai khoan|\btk\b|\bacct?\b/, 5]],
  corr: [[/doi ung|d\.? ?u\.?$|tkdu|corresponding|contra|offset|counter|balancing acc|^split$/, 14]],
  debit: [[/(^|[ (.])(debit|dr)\.?\)?$|^(debit|dr)s?\b|(debit|dr) (amount|amt)|amount \(?(debit|dr)/, 10], [/\bdebit\b/, 7]],
  credit: [[/(^|[ (.])(credit|cr)\.?\)?$|^(credit|cr)s?\b|(credit|cr) (amount|amt)|amount \(?(credit|cr)/, 10], [/\bcredit\b/, 7]],
  net: [[/^net( amount)?$|amount in (local|company|functional)|amount in lc|so tien (vnd|quy doi)|tien (vnd|quy doi)|(local|base|functional|reporting) (currency )?amount/, 12], [/^(amount|so tien|thanh tien|gia tri|value|so tien \(vnd\)|amount \(?vnd\)?)$/, 10], [/amount|so tien|thanh tien|gia tri|\btien\b/, 6]],
  ind: [[/^(d\/c|dr?\/cr?|debit\/credit( ind.*)?|dc|drcr|sign|dr cr)$/, 14]]
};
const NOT = { debit: /so du|balance|luy ke|cumul|running|nguyen te|ngoai te|transaction currency|foreign|so luong/, net: /so du|balance|luy ke|cumul|running|so luong|qty|quantity|don gia|unit price|rate|ty gia/, voucher: /ngay|date|type|loai/, account: /name|ten\b|ten tk|desc|type|loai/, desc: /account|tk|tai khoan/ }; NOT.credit = NOT.debit;
const FOREIGN = /nguyen te|ngoai te|transaction currency|foreign|document currency|in (doc|dc)\b|usd/;
// "TK 3383", "3383 - BHXH" and 3383 are all account 3383
const codeOf = v => String(v == null ? '' : v).trim().replace(/^(tk|tài khoản|account|acct?)\.?\s*:?\s*(?=\d)/i, '').replace(/\.0$/, '');
const codeLike = v => { const t = typeof v === 'number' ? (Number.isInteger(v) ? String(v) : '') : codeOf(v).replace(/^(\d{3,10})\s*[-–:]?\s+\D.*$/, '$1'); return /^[1-9]\d{2,9}([.\-_/ ][\w.\-]*)?-*$/.test(t) && !/^\d{1,3}([.,]\d{3})+([.,]\d+)?$/.test(t); };   // 136.196.873 is an amount
const SIDE = { d: 1, dr: 1, debit: 1, no: 1, n: 1, s: 1, 40: 1, c: -1, cr: -1, credit: -1, co: -1, h: -1, 50: -1 };
function columnFacts(sheet, from, W) {
  const rows = sheet.rows, n = Math.min(rows.length, from + 400), F = [];
  for (let c = 0; c < W; c++) {
    const v = []; for (let r = from; r < n; r++) if (!blank(rows[r][c])) v.push(rows[r][c]);
    const k = v.length || 1, loc = numStyle(v), nums = v.map(x => num(x, loc)).filter(x => x !== null && !isNaN(x)), codes = v.filter(codeLike), kinds = new Set(codes.map(x => String(x).trim())), digits = codes.map(x => String(x).replace(/\D.*$/, '').length).sort((a, b) => a - b), text = v.filter(x => typeof x === 'string' && /[^\d\s.,()\-/]/.test(x));
    F.push({ n: v.length, date: v.filter(x => toDate(x)).length / k, num: nums.length / k, big: nums.filter(x => Math.abs(x) >= 1e4 || x % 1).length / k, code: codes.length / k, kinds: kinds.size, len: digits[digits.length >> 1] || 0, text: text.length / k, width: text.reduce((a, x) => a + x.length, 0) / (text.length || 1), ind: v.filter(x => SIDE[plain(x)]).length / k, distinct: new Set(v.map(String)).size / k });
  }
  return F;
}
const isCodes = f => f.code > .5 && f.len <= 8 && (f.distinct < (f.len <= 5 ? .7 : .6) || f.n < 8 && f.len <= 5);   // amounts are rarely repeated, accounts are
// Does the content allow this role? 0 = no, up to 1
const FITS = {
  date: f => f.date >= .5 ? f.date : 0, month: f => f.n && f.width < 14 ? .8 : 0, voucher: f => f.date < .5 && f.width < 30 ? .5 + f.distinct / 2 : 0,
  desc: f => f.text > .5 && f.ind < .5 ? Math.min(1, .5 + f.width / 40) : 0, account: f => f.code > .5 && f.len <= 8 ? .7 + (f.len <= 6 ? .3 : 0) : 0, corr: f => f.code > .5 && f.len <= 8 ? 1 : 0,
  debit: f => f.num > .5 && f.date < .5 && !(f.code > .9 && isCodes(f)) ? 1 : 0, net: f => f.num > .6 && f.date < .5 ? (f.big > .05 ? 1 : .6) : 0, ind: f => f.ind > .6 ? 1 : 0
}; FITS.credit = FITS.debit; FITS.drAcc = FITS.crAcc = FITS.corr;
function guessLedger(sheet) {
  const W = Math.min(sheet.cols, 80), rows = sheet.rows; let best = { score: -1, header: 1, cols: {} };
  // "Nợ" and "Có" become debit and credit here, so the English "No." is never mistaken for "Nợ"
  const txt = (r, c) => { const v = rows[r] && rows[r][c]; return typeof v === 'string' && v.trim() && v.length < 70 ? plain(v.normalize('NFC').replace(/nợ/gi, 'debit').replace(/(^|[\s/(.])có(?=$|[\s/).])/gi, '$1credit')).replace(/\(\*+\)|\*+/g, '').replace(/\s*\((vnd|usd|eur|dong)\)$/, '').replace(/[\s:]+$/, '') : ''; };
  const bareVi = h => h.some(x => /(^| )no$/.test(x)) && h.some(x => /(^| )co$/.test(x)) ? h.map(x => x.replace(/(^| )no$/, '$1debit').replace(/(^| )co$/, '$1credit')) : h;
  for (let r = 0; r < Math.min(60, rows.length - 1); r++) {
    const own = bareVi(Array.from({ length: W }, (_, c) => txt(r, c))); if (own.filter(Boolean).length < 2 || rows[r].some(v => !blank(v) && (toDate(v) || codeLike(v) || typeof v === 'number' && Math.abs(v) > 99 || typeof v === 'string' && num(v) > 99))) continue;   // headings hold no dates, accounts or amounts
    const ways = [own], up = Array.from({ length: W }, (_, c) => r ? txt(r - 1, c) : '');
    if (up.filter(Boolean).length >= 3 && own.some((x, c) => !x && up[c]) && own.filter(Boolean).length <= up.filter(Boolean).length + 4) { let p = ''; ways.push(own.map((x, c) => { if (up[c]) p = up[c]; else if (!x) p = ''; return x ? (p + ' ' + x).trim() : up[c]; })); }
    let F = null;
    for (const H of ways) {
      const hit = (k, c) => { if (!H[c] || NOT[k] && NOT[k].test(H[c])) return 0; let p = 0; for (const [re, w] of HEAD[k]) if (w > p && re.test(H[c])) p = w; return p; };
      let words = 0; for (let c = 0; c < W; c++) if (Object.keys(HEAD).some(k => hit(k, c))) words++; if (words < 2) continue;
      F = F || columnFacts(sheet, r + 1, W); const cand = [];
      for (let c = 0; c < W; c++) for (const k in HEAD) { let p = hit(k, c); if (!p || !F[c].n) { if (p && (k === 'debit' || k === 'credit')) cand.push([1, k, c]); continue; } if ((k === 'debit' || k === 'credit') && isCodes(F[c])) { cand.push([p + 3, k === 'debit' ? 'drAcc' : 'crAcc', c]); continue; } const raw = p; p *= FITS[k](F[c]); if (!p && (k === 'debit' || k === 'credit') && F[c].num > .5) cand.push([raw / 10, k, c]); if (k === 'net' && FOREIGN.test(H[c])) p *= .5; if (p) cand.push([p - c * .01, k, c]); }
      cand.sort((a, b) => b[0] - a[0]); const cols = {}, used = new Set(); let sc = 0;
      for (const [p, k, c] of cand) if (cols[k] === undefined && !used.has(c)) { cols[k] = c; used.add(c); sc += p; }
      const free = f => Array.from({ length: W }, (_, c) => c).filter(c => !used.has(c) && F[c].n && H[c] && f(F[c], c)), take = (k, c) => { if (c !== undefined) { cols[k] = c; used.add(c); guess.push(k); sc += 4; } }, guess = [];
      if (cols.date === undefined && cols.month === undefined) take('date', free(f => f.date > .9)[0]);
      if (cols.account === undefined && cols.corr === undefined && cols.drAcc === undefined) take('account', free(f => isCodes(f) && f.code > .9 && f.len >= 3 && f.len <= 6 && f.kinds > 1).sort((a, b) => F[b].code - F[a].code)[0]);
      if (cols.net === undefined && (cols.debit === undefined || cols.credit === undefined)) {
        const N = free((f, c) => f.num > .9 && f.date < .5 && !isCodes(f) && !/so du|balance|luy ke|cumul|running/.test(H[c])).concat([cols.debit, cols.credit].filter(c => c !== undefined)).sort((a, b) => a - b); let two = null;
        for (let i = 0; i < N.length && !two; i++) for (let j = i + 1; j < N.length && !two; j++) { let one = 0, all = 0; for (let q = r + 1; q < Math.min(rows.length, r + 300); q++) { const a = !blank(rows[q][N[i]]) && num(rows[q][N[i]]) !== 0, b = !blank(rows[q][N[j]]) && num(rows[q][N[j]]) !== 0; if (a || b) { all++; if (a !== b) one++; } } if (all > 3 && one / all > .9) two = [N[i], N[j]]; }
        if (two) { delete cols.debit; delete cols.credit; take('debit', two[0]); take('credit', two[1]); } else if (N.length === 1) take('net', N[0]);
      }
      if (cols.drAcc !== undefined && cols.crAcc !== undefined) { delete cols.account; delete cols.corr; } else { for (const k of ['drAcc', 'crAcc']) if (cols[k] !== undefined) { sc -= 8; delete cols[k]; } }
      const amount = cols.net !== undefined || cols.debit !== undefined && cols.credit !== undefined, who = cols.account !== undefined || cols.corr !== undefined || cols.drAcc !== undefined; sc += (amount ? 12 : -15) + (who ? 12 : -15) + (cols.date !== undefined ? 8 : cols.month !== undefined ? 2 : -8) + Math.min(4, Math.log10(Math.max(1, rows.length - r)) * 2);
      if (sc > best.score) best = { score: sc, header: r + 1, cols, guess };
    }
  }
  const c = best.cols, dc = c.debit !== undefined && c.credit !== undefined; if (dc && c.net !== undefined) delete c.net; if (!dc) { delete c.debit; delete c.credit; }
  if (c.net === undefined) delete c.ind;
  return { header: best.header, layout: c.drAcc !== undefined ? 'pair' : 'line', mode: dc ? 'dc' : c.ind !== undefined ? 'ind' : 'net', cols: c, score: best.score, guess: (best.guess || []).filter(k => c[k] !== undefined) };
}
/* The sheet that looks most like a ledger, or null */
function chooseLedger(sheets) {
  const l = sheets.map(sheet => ({ sheet, ...guessLedger(sheet) })).filter(x => x.score > 24).map(x => ({ ...x, rank: x.score + (/\bgl\b|ledger|so cai|nkc|nhat ky/.test(plain(x.sheet.name)) ? 4 : 0) - (x.sheet.hidden ? 6 : 0) + Math.min(6, Math.log2(x.sheet.rows.length) / 2) }));
  return l.sort((a, b) => b.rank - a.rank)[0] || null;
}
/* Sheets with the same headings as the chosen one: a ledger with one sheet per month */
function sameShape(sheets, g) {
  const line = (s, h) => (s.rows[h - 1] || []).map(v => plain(v)).join('|').replace(/\|+$/, ''), want = line(g.sheet, g.header); return [g.sheet, ...sheets.filter(s => s !== g.sheet && s.file === g.sheet.file && !s.hidden && s.rows.slice(0, 60).some((_, i) => line(s, i + 1) === want))];
}
/* Every account code in the ledger and how often it is used, to offer only what is there */
function accountsOf(sheet, g) { const n = {}; for (const k of g.layout === 'pair' ? ['drAcc', 'crAcc'] : ['account', 'corr']) if (g.cols[k] !== undefined) for (let i = g.header; i < sheet.rows.length; i++) { const v = sheet.rows[i][g.cols[k]], c = blank(v) ? '' : /^\d+/.exec(codeOf(v))?.[0]; if (c && c.length > 2 && c.length < 11) n[c] = (n[c] || 0) + 1; } return n; }
function joinSheets(sheets, header) {
  if (!Array.isArray(sheets)) return sheets; if (sheets.length < 2) return sheets[0]; const a = sheets[0], want = a.rows[header - 1].map(v => plain(v)).join('|').replace(/\|+$/, ''), rows = a.rows.slice(), from = rows.map((_, i) => [a.name, i + 1]), hiddenRows = a.hiddenRows.slice();
  for (const s of sheets.slice(1)) { const h = s.rows.findIndex(r => r.map(v => plain(v)).join('|').replace(/\|+$/, '') === want); s.rows.slice(h + 1).forEach((r, i) => { if (s.hiddenRows.includes(h + 2 + i)) hiddenRows.push(rows.length + 1); rows.push(r); from.push([s.name, h + 2 + i]); }); }
  return { ...a, rows, hiddenRows, from, cols: Math.max(...sheets.map(s => s.cols)) };
}
const starts = (v, list) => list.some(p => v.startsWith(p));
const prefixes = s => String(s || '').split(/[,;\s]+/).filter(Boolean);
const TOTAL = /^(total|sub ?-?total|grand total|tong( cong| so)?|cong( phat sinh| luy ke| so phat sinh| thang| quy| mang sang| chuyen sang)?( thang| quy| nam)?( \d{1,2}([\/.-]\d{2,4})?)?$|cong (phat sinh|thang|luy ke|so)|so du|opening balance|closing balance|balance (b|c)\/|brought forward|carried forward|luy ke)/;

/* One line per ledger row that belongs to "main account with corresponding account". */
function ledgerLines(sheets, s) {
  const sheet = joinSheets(sheets, s.header);
  const c = s.cols, at = (row, k) => c[k] === undefined || c[k] === null || c[k] === '' ? undefined : row[c[k]];
  const main = prefixes(s.main), corr = prefixes(s.corr), lines = [], all = [], hid = new Set(sheet.hiddenRows);
  const stat = { rows: 0, noDate: 0, noDateAmt: 0, textAmt: 0, badAmt: 0, noAcc: 0, totals: [], hidden: 0, from: null, to: null, mixed: [], dup: [], other: 0, skipped: [], filled: 0, dr: 0, cr: 0 }; let prev = null;
  const acc = codeOf, body = sheet.rows.slice(s.header), column = k => c[k] === undefined || c[k] === '' || c[k] === null ? [] : body.map(r => r[c[k]]).filter(v => !blank(v));
  const way = dateOrder(column('date')); stat.order = s.order || way.order; stat.orderSure = !!s.order || way.sure; const loc = numStyle([...column('net'), ...column('debit'), ...column('credit')]), own = [];
  for (let i = s.header; i < sheet.rows.length; i++) {
    const row = sheet.rows[i], cells = row.filter(v => !blank(v)); if (!cells.length) { if (prev && prev.i === i - 1) prev.i = i; continue; }   // an empty row does not end an entry
    if (i < s.header + 2 && cells.length > 2 && cells.every(v => /^[(\[]?\w{1,2}[)\]]?$/.test(String(v).trim()))) continue;   // a row that only numbers the columns
    let vou = codeOf(at(row, 'voucher'));
    let d = toDate(at(row, 'date'), stat.order); let m = d ? d[0] * 100 + d[1] : blank(at(row, 'date')) || c.date === undefined ? toMonth(at(row, 'month'), s.year, true) : null;
    const texts = row.filter(v => typeof v === 'string').map(plain), isTotal = texts.some(t => TOTAL.test(t)) && !(d && vou), who = ['account', 'corr', 'drAcc', 'crAcc'].some(k => !blank(at(row, k)));
    let dr = 0, cr = 0, bad = 0, asText = 0;
    const read = v => { const n = num(v, loc); if (typeof v === 'string' && n !== null) { if (isNaN(n)) bad++; else asText++; } return n || 0; };
    if (s.layout === 'pair') dr = read(at(row, 'net') ?? at(row, 'debit'));
    else if (s.mode === 'ind') { const n = read(at(row, 'net')), k = SIDE[plain(at(row, 'ind'))] || (n ? (bad++, 1) : 1); if (k > 0) dr = n; else cr = n; }
    else if (s.mode === 'net') { const n = read(at(row, 'net') ?? at(row, 'debit')); if (n < 0) cr = -n; else dr = n; }
    else { dr = read(at(row, 'debit')); cr = read(at(row, 'credit')); }
    // date and voucher shown only on the first line of an entry
    if (!isTotal && !d && !vou && who && (dr || cr) && blank(at(row, 'date')) && blank(at(row, 'month')) && prev && prev.i === i - 1) { d = prev.d; m = prev.m; vou = prev.vou; stat.filled++; }
    if (isTotal || !d && !m && !vou && !who) { if (isTotal) { stat.totals.push(i + 1); own.push({ row: i + 1, dr, cr, bal: texts.some(t => /so du|balance/.test(t)) }); } else if (dr || cr) stat.skipped.push(i + 1); continue; }
    if (!dr && !cr && !d && !m && !bad) continue;   // signatures, notes
    stat.badAmt += bad; stat.textAmt += asText; stat.rows++; if (hid.has(i + 1)) stat.hidden++; stat.dr += dr; stat.cr += cr;
    if (!m) { stat.noDate++; stat.noDateAmt += dr - cr; m = 0; }
    if (d) { const k = d[0] * 1e4 + d[1] * 100 + d[2]; if (!stat.from || k < stat.from) stat.from = k; if (!stat.to || k > stat.to) stat.to = k; }
    const desc = String(at(row, 'desc') ?? '').trim() || (prev && prev.i === i - 1 && prev.vou === vou ? prev.desc : ''); prev = { i, d, m, vou, desc };
    all.push({ row: sheet.from ? sheet.from[i].join('!') : i + 1, m, d, vou, desc, a: acc(at(row, 'account')), x: acc(at(row, 'corr')), da: acc(at(row, 'drAcc')), ca: acc(at(row, 'crAcc')), net: dr - cr });
  }
  // The file's own total rows are a free check that every amount was read. A running set of subtotals must add up too
  const close = (a, b) => Math.abs(a - b) < Math.max(1, Math.abs(b) * 1e-9), T = own.filter(t => !t.bal && (t.dr || t.cr)), agree = (d, k) => (!d || close(d, stat.dr)) && (!k || close(k, stat.cr) || s.layout === 'pair' || s.mode === 'net');
  stat.own = !T.length || s.mode === 'ind' || s.mode === 'net' && s.layout !== 'pair' ? null : T.some(t => agree(t.dr, t.cr)) || agree(T.reduce((a, t) => a + t.dr, 0), T.reduce((a, t) => a + t.cr, 0)) ? true : false; stat.ownRow = T.length ? T[T.length - 1].row : 0;
  stat.balance = s.layout === 'line' && c.account !== undefined && new Set(all.map(r => r.a.slice(0, 3))).size > 1 ? stat.dr - stat.cr : 0;
  const push = (r, other, credit) => lines.push({ row: r.row, m: r.m, d: r.d, vou: r.vou, desc: r.desc, acc: other, amt: s.basis === 'debit' ? -credit : credit });   // credit = effect on main, credit +
  if (s.layout === 'pair') {
    for (const r of all) { if (!r.da && !r.ca) stat.noAcc++; if (starts(r.ca, main) && starts(r.da, corr)) push(r, r.da, r.net); else if (starts(r.da, main) && starts(r.ca, corr)) push(r, r.ca, -r.net); }
  } else if (c.corr !== undefined && c.corr !== null && c.corr !== '') {
    const has = c.account !== undefined && c.account !== null && c.account !== '';
    for (const r of all) { if (!r.x) stat.noAcc++; if ((!has || starts(r.a, main)) && starts(r.x, corr)) push(r, r.x, -r.net); }
  } else {
    const V = new Map(), sum = l => l.reduce((t, r) => t + r.net, 0), even = l => Math.abs(sum(l)) < Math.max(.5, l.length * .01); let run = 0;
    for (const r of all) { if (!r.a) stat.noAcc++; const k = r.vou ? r.vou + '|' + r.m : 'run' + run; if (r.vou) run++; if (!V.has(k)) V.set(k, []); V.get(k).push(r); }
    for (const rs of V.values()) {
      if (!rs.some(r => starts(r.a, main)) || !rs.some(r => !starts(r.a, main) && starts(r.a, corr))) continue;
      // the same number may be used again on another day; inside a voucher, each run of lines that balances is one entry
      const days = new Map(); for (const r of rs) { const k = String(r.d); if (!days.has(k)) days.set(k, []); days.get(k).push(r); }
      const groups = days.size > 1 && [...days.values()].every(even) ? [...days.values()] : [rs], blocks = [];
      for (const g of groups) { let b = []; for (const r of g) { b.push(r); if (b.length > 1 && even(b)) { blocks.push(b); b = []; } } if (b.length) blocks.push(b); }
      for (const b of blocks) {
        const M = b.filter(r => starts(r.a, main)), X = b.filter(r => !starts(r.a, main) && starts(r.a, corr)); if (!M.length || !X.length) continue;
        const m = sum(M), side = Math.sign(m), rest = b.filter(r => !M.includes(r) && !X.includes(r) && r.net), same = l => l.some(r => Math.sign(r.net) === side), x = sum(X); let share = 1, clear = even(b);
        if (!m) clear = clear && !x; else if (same(rest) || X.some(r => r.net && Math.sign(r.net) === side) && rest.length) { if (rest.every(r => Math.sign(r.net) === side) && Math.sign(x) === -side) share = Math.min(1, -m / x); else clear = false; }
        if (!clear && X.some(r => r.net)) stat.mixed.push({ vou: b[0].vou || 'row ' + b[0].row, main: m, other: x });
        for (const r of X) push(r, r.a, share === 1 ? r.net : r.net * share);
      }
    }
  }
  const seen = new Map(); for (const l of lines) if (l.amt) { const k = [l.m, l.d, l.vou, l.acc, l.desc, l.amt].join('|'); if (seen.has(k)) stat.dup.push([seen.get(k), l.row]); else seen.set(k, l.row); }
  for (const l of lines) { l.key = groupKey(l.desc); const q = monthInText(l.desc); l.late = q && l.m && q !== l.m % 100 ? q : 0; }
  stat.accounts = {}; for (const r of all) { const k = (r.a || r.x || r.da).slice(0, 3); if (k) stat.accounts[k] = (stat.accounts[k] || 0) + 1; }
  return { lines, stat };
}

/* Anything that could make the ledger total wrong. Empty = every check on the reading passed */
function warnings(L) {
  const s = L.stat, o = []; if (!L.lines.length) o.push('empty'); if (s.noDate) o.push('noDate'); if (s.badAmt) o.push('badAmt'); if (!s.orderSure) o.push('order'); if (s.own === false) o.push('own'); if (Math.abs(s.balance) >= 1) o.push('balance'); if (s.mixed.length) o.push('mixed'); if (s.skipped.length) o.push('skipped'); return o;
}

/* ---------- grouping any company's descriptions ---------- */
const REV = /^\s*(rv|rev|reversal|reverse|đ|dc|dao|đảo|huỷ|hủy)\s*[:.\-]\s*/i;
function groupKey(d) {
  let s = ' ' + plain(String(d).replace(REV, '')) + ' ';
  s = s.replace(/\b(thang|month|ky|quy|t|m|q)\s*\.?\s*\d{1,2}(\s*([-/.]|nam|year)\s*\d{2,4})?(?=\W)/g, ' # ').replace(/\b(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sept?(ember)?|oct(ober)?|nov(ember)?|dec(ember)?)\b(?!-[a-z])/g, ' # ');
  s = s.replace(/[a-z]{0,4}[-/]?\d[\d.,/\-]*/g, ' # ').replace(/[_\s]+/g, ' ').replace(/(# ?(nam|year) ?)?(# ?)+/g, '# ').trim();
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
  const isMonthHead = v => /^(month|thang|period|ky|months?|thang\/nam)\b/.test(plain(v)), SKIP = /^(q|quy|quarter|total|sub ?total|tong|cong|6 thang|half|h[12])\b|^q[1-4]/;
  const consecutive = l => l.length >= 3 && l.every((v, i) => !i || +v === +l[i - 1] + 1);
  for (let c = 0; c < W; c++) for (let r = 0; r < H; r++) {
    const above = R.slice(Math.max(0, r - 3), r).map(x => x[c]).filter(v => !blank(v)).pop(), named = isMonthHead(above);
    const a = toMonth(R[r][c], year, named); if (!a) continue;
    let e = r, n = 1, gap = 0; const distinct = new Set([a]);
    for (let q = r + 1; q < H; q++) { const v = R[q][c], b = toMonth(v, year, named); if (b) { e = q; n++; gap = 0; distinct.add(b); } else if (++gap > 1 || !(blank(v) || SKIP.test(plain(v)))) break; }
    if (distinct.size >= 2 && n >= 3 || named && n >= 2) used.push({ c, r0: r, r1: e, named }); r = e;
  }
  for (const u of used) {
    const stop = Math.min(W, ...used.filter(v => v.c > u.c && v.r0 <= u.r1 && v.r1 >= u.r0).map(v => v.c)), title = block(u.r0, u.c);
    for (let c = u.c + 1; c < stop; c++) {
      const x = { file: sheet.file, sheet: sheet.name, dir: 'v', mc: u.c, c, r0: u.r0, r1: u.r1, named: u.named }, v = seriesValues(sheet, x, year), t = v.reduce((s, y) => s + y.v, 0); if (!v.length || Math.abs(t) < 100) continue;
      if (v.every(y => toDate(y.v) && y.v % 1 === 0) && v.length > 1 && !num(String(R[u.r0][c])) ) continue;
      out.push({ ...x, id: `${sheet.file}|${sheet.name}|v|${u.c}|${c}|${u.r0}|${u.r1}`, title, label: label(u.r0, c), ref: `${colName(c)}${u.r0 + 1}:${colName(c)}${u.r1 + 1}`, total: t });
    }
  }
  for (let r = 0; r < Math.min(H, 80); r++) {
    const cs = []; for (let c = 0; c < W; c++) if (toMonth(R[r][c], year)) cs.push(c);
    let bare = false; if (new Set(cs.map(c => toMonth(R[r][c], year))).size < 2) { const k = []; for (let c = 0; c < W; c++) { const v = R[r][c]; if (/^\d{1,2}$/.test(String(v ?? '').trim()) && +v >= 1 && +v <= 12) k.push(c); } if (!consecutive(k.map(c => R[r][c]))) continue; cs.splice(0, 99, ...k); bare = true; }
    const c0 = cs[0], c1 = cs[cs.length - 1]; if (cs.length > 24) continue;
    let found = 0; for (let q = r + 1; q < Math.min(H, r + 200); q++) {
      if (cs.filter(c => toMonth(R[q][c], year)).length > 1 && !bare) break;
      const x = { file: sheet.file, sheet: sheet.name, dir: 'h', mr: r, r: q, c0, c1, bare }, v = seriesValues(sheet, x, year), t = v.reduce((s, y) => s + y.v, 0); if (v.length < 2 && cs.length > 2 || !v.length || Math.abs(t) < 100) continue;
      found++; const name = R[q].slice(0, c0).filter(v => typeof v === 'string' && v.trim()).pop() || '';
      out.push({ ...x, id: `${sheet.file}|${sheet.name}|h|${r}|${q}|${c0}|${c1}`, title: '', label: name.slice(0, 60), ref: `${colName(c0)}${q + 1}:${colName(c1)}${q + 1}`, total: t });
    }
    if (found) r++;
  }
  return out.slice(0, 400);
}
function seriesValues(sheet, x, year) {
  const o = [], R = sheet.rows, cells = []; if (x.dir === 'v') for (let r = x.r0; r <= x.r1; r++) cells.push([R[r][x.mc], R[r][x.c], colName(x.c) + (r + 1)]); else for (let c = x.c0; c <= x.c1; c++) cells.push([R[x.mr][c], R[x.r][c], colName(c) + (x.r + 1)]);
  const loc = numStyle(cells.map(c => c[1])), bare = x.dir === 'v' ? x.named !== false : x.bare !== false;
  for (const [mv, v, ref] of cells) { const m = toMonth(mv, year, bare), n = num(v, loc); if (m && n !== null && !isNaN(n) && n) o.push({ m, v: n, ref }); }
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
  const seen = new Set(), L = list.filter(x => { const k = Math.round(x.total * 100); if (!k || seen.has(k)) return false; seen.add(k); return true; }).slice(0, 45); let found = null, steps = 0; const tol = Number.isInteger(target) && Math.abs(target) > 1e6 ? 1.01 : 0.02;
  const go = (i, left, pick, max) => { if (found || steps++ > 3e6) return; if (pick.length && Math.abs(left) < tol) { found = pick.slice(); return; } if (pick.length >= max) return; for (let k = i; k < L.length && !found; k++) { pick.push(L[k]); go(k + 1, left - L[k].total, pick, max); pick.pop(); } };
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
return { plain, num, numStyle, dateOrder, chooseLedger, sameShape, accountsOf, warnings, toDate, toMonth, readBook, guessLedger, ledgerLines, groupKey, groupsOf, findSeries, seriesValues, share, matchTotal, findCell, reconcile, monthInText, colName, prefixes };
});
