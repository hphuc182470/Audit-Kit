/* Writes the result as an Excel workbook with live formulas. */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(require('exceljs')); else root.makeBook = (...a) => make(root.ExcelJS)(...a); })(this, function (ExcelJS) {
'use strict';
return async function makeBook(x) {          // x = {res, lines, tables, set, stat, checks, tests, profile}
  const { res, lines, tables, set } = x, A = set.nameA, B = set.nameB, T = res.total;
  const wb = new ExcelJS.Workbook(), F = 'Arial', N = '#,##0;(#,##0);"-"', Z = '#,##0;(#,##0);0', MF = '0000"-"00;;"No month"';
  wb.calcProperties.fullCalcOnLoad = true; const names = ['Summary', 'Monthly Rec', 'Variance Details', 'GL Extract', 'Open Items', 'Comparison Data'], W = {};
  for (const n of names) W[n] = wb.addWorksheet(n, { views: [{ showGridLines: false }], pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  const fm = (formula, result) => ({ formula, result }), q = n => `'${n}'!`;
  const put = (w, a, v, o = {}) => { const c = w.getCell(a); c.value = v; c.font = { name: F, size: o.size || 10, bold: !!o.b, color: { argb: 'FF' + (o.color || '000000') } }; c.alignment = { vertical: 'top', wrapText: !!o.wrap, horizontal: o.al }; if (o.nf) c.numFmt = o.nf; if (o.fill) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + o.fill } }; return c; };
  const IN = { color: '0000FF', nf: N }, LK = { color: '008000', nf: N }, CA = { nf: N };
  const L = i => { let s = ''; for (; i; i = (i - 1) / 26 | 0) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
  const head = (w, r, hs) => { hs.forEach((h, i) => { const c = put(w, L(i + 1) + r, h, { b: 1, color: 'FFFFFF', fill: '22614A', wrap: 1, al: 'center' }); c.alignment.vertical = 'middle'; }); w.getRow(r).height = 32; };
  const title = (w, a, b) => { put(w, 'A1', a, { size: 14, b: 1, color: '22614A' }); put(w, 'A2', b, { color: '666666' }); };
  const widths = (w, a) => a.forEach((v, i) => w.getColumn(i + 1).width = v);
  const total = (w, r, n) => { for (let i = 1; i <= n; i++) { const c = w.getCell(L(i) + r); c.font = { name: F, size: 10, bold: true }; c.border = { top: { style: 'thin' }, bottom: { style: 'double' } }; } };
  const dt = d => d ? new Date(Date.UTC(d[0], d[1] - 1, d[2])) : null;
  const ranges = a => { if (a.some(x => typeof x === 'string')) return a.slice(0, 15).join(', ') + (a.length > 15 ? '…' : ''); const s = [...new Set(a)].sort((p, r) => p - r), o = []; let i = 0; while (i < s.length) { let j = i; while (s[j + 1] === s[j] + 1) j++; o.push(i === j ? '' + s[i] : s[i] + '-' + s[j]); i = j + 1; } const t = o.join(', '); return t.length > 200 ? t.slice(0, 200) + '…' : t; };

  /* GL Extract */
  let w = W['GL Extract'], g0 = 5, g1 = g0 + Math.max(1, lines.length) - 1;
  title(w, `GL Extract: account ${set.main} with corresponding ${set.corr}`, `Source: ${set.glFile}, sheet "${set.glSheet}". Every line used, with its original row number. Item links a line to Variance Details.`);
  head(w, 4, ['Source row', 'Month', 'Date', 'Voucher', 'Corresponding account', 'Description', `Credit to ${set.main}`, `Debit to ${set.main}`, 'GL amount', 'Item', 'Flag']);
  lines.forEach((l, i) => { const r = g0 + i, c = set.basis === 'debit' ? -l.amt : l.amt;
    w.getRow(r).values = [l.row, l.m, dt(l.d), l.vou, l.acc, l.desc, c > 0 ? c : 0, c < 0 ? -c : 0, fm(set.basis === 'debit' ? `H${r}-G${r}` : `G${r}-H${r}`, l.amt), l.item || null, [l.late ? `Description names month ${l.late}; not moved` : '', /^\s*(rv|đ|rev)\s*[:.]/i.test(l.desc) ? 'Reversal or rebooking' : ''].filter(Boolean).join('; ')];
    w.getRow(r).font = { name: F, size: 10 }; w.getCell('B' + r).numFmt = MF; w.getCell('C' + r).numFmt = 'yyyy-mm-dd'; for (const k of 'GHI') w.getCell(k + r).numFmt = N; for (const k of 'GH') w.getCell(k + r).font = { name: F, size: 10, color: { argb: 'FF0000FF' } }; });
  put(w, 'F3', 'Total of rows shown', { b: 1, al: 'right' }); [['G', T.cr], ['H', T.dr], ['I', T.a]].forEach(([k, v]) => put(w, k + 3, fm(`SUBTOTAL(9,${k}${g0}:${k}${g1})`, set.basis === 'debit' && k !== 'I' ? (k === 'G' ? T.dr : T.cr) : v), { b: 1, nf: N }));
  w.autoFilter = `A4:K${g1}`; w.views = [{ showGridLines: false, state: 'frozen', ySplit: 4 }]; widths(w, [10, 11, 12, 16, 16, 56, 18, 18, 18, 8, 40]);
  const G = k => `${q('GL Extract')}$${k}$${g0}:$${k}$${g1}`;

  /* Comparison Data */
  w = W['Comparison Data']; const cv = tables.flatMap(t => t.values.map(v => ({ t, v }))), c1 = 5 + Math.max(1, cv.length) - 1;
  title(w, `Comparison Data: ${B}`, 'Blue figures are copied from the source cells. Amount = source figure x share.');
  head(w, 4, ['Month', 'Table', 'Source cell', 'Source figure', 'Share used', 'Amount', 'Item']);
  cv.forEach(({ t, v }, i) => { const r = 5 + i; put(w, 'A' + r, v.m, { nf: MF }); put(w, 'B' + r, t.name); put(w, 'C' + r, `${t.file}, ${t.sheet}!${v.ref}`); put(w, 'D' + r, v.v, { color: '0000FF', nf: '#,##0.##;(#,##0.##);"-"' }); put(w, 'E' + r, t.factor, { color: '0000FF', nf: '0.0000%' }); put(w, 'F' + r, fm(`D${r}*E${r}`, v.amt), CA); put(w, 'G' + r, v.item || null); });
  put(w, 'E3', 'Total of rows shown', { b: 1, al: 'right' }); put(w, 'F3', fm(`SUBTOTAL(9,F5:F${c1})`, T.b), { b: 1, nf: N }); w.autoFilter = `A4:G${c1}`; w.views = [{ showGridLines: false, state: 'frozen', ySplit: 4 }]; widths(w, [11, 46, 52, 20, 13, 20, 8]);
  const C = k => `${q('Comparison Data')}$${k}$5:$${k}$${c1}`;

  /* Variance Details */
  w = W['Variance Details']; const it = res.live.slice().sort((a, b) => a.m - b.m || a.id - b.id), d1 = 5 + Math.max(1, it.length) - 1;
  title(w, 'Variance Details', `Amount = effect on the variance (${A} minus ${B}). Items come first; the amount per month with no support is below them.`);
  head(w, 4, ['Month', 'Voucher', 'Date', 'Description', 'Corresponding account', 'Amount', 'Cause', 'Status', 'Source row', 'Evidence or document needed', 'Item']);
  it.forEach((i, n) => { const r = 5 + n, o = { wrap: 1 }; put(w, 'A' + r, i.m, { nf: MF }); put(w, 'B' + r, i.vou); put(w, 'C' + r, dt(i.d), { nf: 'yyyy-mm-dd' }); put(w, 'D' + r, i.desc, o); put(w, 'E' + r, i.acc);
    put(w, 'F' + r, i.kind === 'gl' ? fm(`SUMIFS(${G('I')},${G('J')},K${r})`, i.amt) : i.kind === 'other' ? fm(`-SUMIFS(${C('F')},${C('G')},K${r})`, i.amt) : i.amt, i.kind === 'manual' ? IN : LK);
    put(w, 'G' + r, i.cause, o); put(w, 'H' + r, i.status); put(w, 'I' + r, i.kind === 'gl' ? `${set.glSheet}, rows ${ranges(i.rows)}` : i.src, o); put(w, 'J' + r, i.note, o); put(w, 'K' + r, i.id); });
  const V = k => `${q('Variance Details')}$${k}$5:$${k}$${d1}`, M = res.months, m1 = 5 + M.length - 1, mt = m1 + 1;
  let r = d1 + 2; put(w, 'A' + r, 'No support found (UNEXPLAINED), by month', { b: 1 }); const u0 = r + 1;
  M.forEach((p, n) => { const z = u0 + n; put(w, 'A' + z, p.m, { nf: MF }); put(w, 'D' + z, 'Variance not covered by any item above'); put(w, 'F' + z, fm(`${q('Monthly Rec')}K${5 + n}`, p.un), LK); put(w, 'H' + z, 'UNEXPLAINED'); }); const u1 = u0 + M.length - 1;
  w.autoFilter = `A4:K${d1}`; w.views = [{ showGridLines: false, state: 'frozen', ySplit: 4 }]; widths(w, [11, 16, 12, 52, 15, 20, 40, 15, 40, 40, 8]);

  /* Monthly Rec */
  w = W['Monthly Rec']; title(w, `Monthly Rec: ${A} against ${B}`, `${set.company || ''}${set.company ? '. ' : ''}Currency: ${set.currency || 'as in the files'}, not rounded. Unexplained includes POSSIBLE amounts.`);
  head(w, 4, ['Month', A, B, `Variance (${A} - ${B})`, 'Variance %', 'Explained', 'Unexplained', 'Main reason', 'GL reference', 'Of which POSSIBLE', 'Of which UNEXPLAINED']);
  M.forEach((p, n) => { const z = 5 + n; put(w, 'A' + z, p.m, { nf: MF, al: 'left' }); put(w, 'B' + z, fm(`SUMIFS(${G('I')},${G('B')},A${z})`, p.a), LK); put(w, 'C' + z, fm(`SUMIFS(${C('F')},${C('A')},A${z})`, p.b), LK); put(w, 'D' + z, fm(`B${z}-C${z}`, p.v), CA); put(w, 'E' + z, fm(`IF(C${z}=0,"n/a",D${z}/C${z})`, p.b ? p.v / p.b : 'n/a'), { nf: '0.0%;(0.0%);"-"', al: 'right' });
    put(w, 'F' + z, fm(`SUMIFS(${V('F')},${V('A')},A${z},${V('H')},"CONFIRMED")`, p.conf), LK); put(w, 'G' + z, fm(`D${z}-F${z}`, p.v - p.conf), CA); put(w, 'H' + z, p.reason || (Math.abs(p.v) < 1 ? 'No variance' : 'No cause assigned'), { wrap: 1 }); put(w, 'I' + z, p.refs.join(', ') + (p.nref > p.refs.length ? ` (largest of ${p.nref})` : ''), { wrap: 1 });
    put(w, 'J' + z, fm(`SUMIFS(${V('F')},${V('A')},A${z},${V('H')},"POSSIBLE")`, p.poss), LK); put(w, 'K' + z, fm(`G${z}-J${z}`, p.un), CA); w.getRow(z).height = 30; });
  put(w, 'A' + mt, 'Total'); [['B', T.a], ['C', T.b], ['D', T.v], ['F', T.conf], ['G', T.v - T.conf], ['J', T.poss], ['K', T.un]].forEach(([k, v]) => put(w, k + mt, fm(`SUM(${k}5:${k}${m1})`, v), CA)); put(w, 'E' + mt, fm(`IF(C${mt}=0,"n/a",D${mt}/C${mt})`, T.b ? T.v / T.b : 'n/a'), { nf: '0.0%;(0.0%);"-"', al: 'right' }); total(w, mt, 11);
  w.views = [{ showGridLines: false, state: 'frozen', ySplit: 4, xSplit: 1 }]; widths(w, [12, 20, 20, 22, 12, 20, 20, 44, 36, 20, 20]); const MR = q('Monthly Rec');

  /* Open Items */
  w = W['Open Items']; title(w, 'Open Items', 'POSSIBLE amounts need the document named here. UNEXPLAINED amounts have no support in the files.'); head(w, 4, ['No.', 'Item', 'Month', 'Amount', 'Status', 'Document required', 'Question for the client']);
  const po = new Map(); it.filter(i => i.status !== 'CONFIRMED').forEach(i => { const k = i.cause + '|' + i.note; const o = po.get(k) || { cause: i.cause, note: i.note, amt: 0, cells: [], m: new Set() }; o.amt += i.amt; o.cells.push('F' + (5 + it.indexOf(i))); o.m.add(i.m); po.set(k, o); });
  r = 5; const mon = m => m ? (m / 100 | 0) + '-' + String(m % 100).padStart(2, '0') : 'No month';
  for (const o of po.values()) { const many = o.cells.length > 200; put(w, 'A' + r, r - 4); put(w, 'B' + r, o.cause, { wrap: 1 }); put(w, 'C' + r, o.m.size > 1 ? `${o.m.size} months` : mon([...o.m][0])); put(w, 'D' + r, fm(many || o.note ? `SUMIFS(${V('F')},${V('G')},B${r},${V('H')},"POSSIBLE",${V('J')},${o.note ? 'F' + r : '""'})` : o.cells.map(c => q('Variance Details') + c).join('+'), o.amt), LK); put(w, 'E' + r, 'POSSIBLE'); put(w, 'F' + r, o.note, { wrap: 1 }); put(w, 'G' + r, o.note ? 'Please send the document named here, or confirm the cause.' : 'What supports this cause? Please send the document.', { wrap: 1 }); w.getRow(r).height = 30; r++; }
  M.forEach((p, n) => { if (Math.abs(p.un) < 1) return; put(w, 'A' + r, r - 4); put(w, 'B' + r, 'Variance with no support'); put(w, 'C' + r, mon(p.m)); put(w, 'D' + r, fm(`${MR}K${5 + n}`, p.un), LK); put(w, 'E' + r, 'UNEXPLAINED'); put(w, 'F' + r, 'Ledger detail and supporting documents for this month'); put(w, 'G' + r, `What makes ${A} ${p.un > 0 ? 'higher' : 'lower'} than ${B} in this month?`, { wrap: 1 }); r++; });
  const small = M.filter(p => Math.abs(p.un) < 1).reduce((t, p) => t + p.un, 0), op = res.total.v - res.total.conf - small; const o1 = Math.max(5, r - 1); put(w, 'B' + (o1 + 1), 'Total'); put(w, 'D' + (o1 + 1), fm(`SUM(D5:D${o1})`, op), CA); total(w, o1 + 1, 7); w.views = [{ showGridLines: false, state: 'frozen', ySplit: 4 }]; widths(w, [6, 44, 14, 20, 15, 48, 52]);

  /* Summary */
  w = W.Summary; title(w, `${set.company ? set.company + ': ' : ''}${A} against ${B}`, `Prepared with Nanh Kit, Ledger match. ${M.length} months. A person must review every status before this is used as audit evidence.`);
  put(w, 'A4', 'Conclusion', { b: 1 }); r = 5; for (const s of x.conclusion) { w.mergeCells(`A${r}:F${r}`); put(w, 'A' + r, s, { wrap: 1, fill: 'E3EEE8' }); w.getRow(r).height = 30; r++; }
  const res1 = (z, tol) => put(w, 'E' + z, fm(`IF(ABS(D${z})<${tol},"PASS","FAIL")`, Math.abs(w.getCell('D' + z).value.result || 0) < tol ? 'PASS' : 'FAIL'), { b: 1, al: 'center' });
  const ctl = [[A, set.ctlA, 'B', T.a], [B, set.ctlB, 'C', T.b], ['Variance', set.ctlA != null && set.ctlB != null ? set.ctlA - set.ctlB : null, 'D', T.v]].filter(c => c[1] != null);
  r++; put(w, 'A' + r++, 'Control total checks', { b: 1 }); head(w, r++, ['Item', 'Control total', 'Actual', 'Gap', 'Result', 'Comment']);
  if (!ctl.length) put(w, 'A' + r++, 'No control totals were entered.'); const c0 = r;
  ctl.forEach(([n, v, k, a], i) => { put(w, 'A' + r, n); put(w, 'B' + r, i === 2 ? fm(`B${c0}-B${c0 + 1}`, v) : v, i === 2 ? CA : IN); put(w, 'C' + r, fm(`${MR}${k}${mt}`, a), LK); put(w, 'D' + r, fm(`C${r}-B${r}`, a - v), CA); res1(r, 1); put(w, 'F' + r, x.control[i] || '', { wrap: 1 }); r++; });
  r++; put(w, 'A' + r++, 'Variance by cause', { b: 1 }); head(w, r++, ['Cause', 'Explained (CONFIRMED)', 'POSSIBLE', 'UNEXPLAINED', 'Total', '']); const s0 = r;
  for (const ca of [...new Set(it.map(i => i.cause))]) { const f = s => it.filter(i => i.cause === ca && i.status === s).reduce((t, i) => t + i.amt, 0); put(w, 'A' + r, ca, { wrap: 1 }); for (const [k, s] of [['B', 'CONFIRMED'], ['C', 'POSSIBLE']]) put(w, k + r, fm(`SUMIFS(${V('F')},${V('G')},$A${r},${V('H')},"${s}")`, f(s)), LK); put(w, 'E' + r, fm(`SUM(B${r}:D${r})`, f('CONFIRMED') + f('POSSIBLE')), CA); r++; }
  put(w, 'A' + r, 'No support found'); put(w, 'D' + r, fm(`${MR}K${mt}`, T.un), LK); put(w, 'E' + r, fm(`SUM(B${r}:D${r})`, T.un), CA); const s1 = r++; put(w, 'A' + r, 'Total variance'); [['B', T.conf], ['C', T.poss], ['D', T.un], ['E', T.v]].forEach(([k, v]) => put(w, k + r, fm(`SUM(${k}${s0}:${k}${s1})`, v), CA)); total(w, r, 6); const st = r++;
  r++; put(w, 'A' + r++, 'Final checks', { b: 1 }); head(w, r++, ['Check', 'Left side', 'Right side', 'Difference', 'Result', '']);
  const ck = [['Monthly GL = GL Extract', `${MR}B${mt}`, T.a, `SUM(${G('I')})`, T.a], [`Monthly ${B} = Comparison Data`, `${MR}C${mt}`, T.b, `SUM(${C('F')})`, T.b], ['Explained + unexplained = variance, every month', `SUMPRODUCT(ABS(${MR}F5:F${m1}+${MR}J5:J${m1}+${MR}K5:K${m1}-${MR}D5:D${m1}))`, 0, '0', 0], ['Variance Details = total variance', `SUM(${V('F')})+SUM(${q('Variance Details')}F${u0}:F${u1})`, T.v, `${MR}D${mt}`, T.v], ['Causes = total variance', `E${st}`, T.v, `${MR}D${mt}`, T.v], ['Open Items = Unexplained', `${q('Open Items')}D${o1 + 1}`, op, `${MR}G${mt}`, T.v - T.conf]];
  ck.forEach((c, i) => { put(w, 'A' + r, c[0], { wrap: 1 }); put(w, 'B' + r, fm(c[1], c[2]), { color: '008000', nf: Z }); put(w, 'C' + r, c[3] === '0' ? 0 : fm(c[3], c[4]), { color: '008000', nf: Z }); put(w, 'D' + r, fm(`B${r}-C${r}`, c[2] - c[4]), { nf: Z }); res1(r, i === 5 ? M.length + 1 : 1); r++; });
  r++; put(w, 'A' + r++, 'Tests on the data', { b: 1 }); head(w, r++, ['Test', 'Count', '', '', '', 'Finding']); for (const t of x.tests) { put(w, 'A' + r, t.name, { wrap: 1 }); put(w, 'B' + r, t.n, { nf: '#,##0', al: 'right' }); const tx = t.n ? t.text : 'None found'; put(w, 'F' + r, tx, { wrap: 1 }); w.getRow(r).height = Math.max(16, Math.ceil(tx.length / 62) * 14); r++; }
  w.addConditionalFormatting({ ref: `E${c0}:E${r}`, rules: [{ type: 'cellIs', operator: 'equal', formulae: ['"FAIL"'], priority: 1, style: { font: { color: { argb: 'FFB3261E' }, bold: true }, fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFBE3E1' } } } }] });
  widths(w, [48, 22, 22, 22, 20, 64]);
  return wb.xlsx.writeBuffer();
};
});
