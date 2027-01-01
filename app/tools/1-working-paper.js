module.exports={
  id:'working-paper',mark:'a',split:true,needs:{paper:true,evidence:true},editFormulas:false,
  name:{en:'Fill a working paper',vi:'Điền giấy tờ làm việc'},
  blurb:{en:'Fills your Excel sheet from payslips, contracts, invoices or statements, and rechecks the formulas.',vi:'Điền sheet Excel từ phiếu lương, hợp đồng, hóa đơn, sao kê và kiểm tra lại công thức.'},
  add:{en:'The Excel file and the PDFs',vi:'File Excel và các file PDF'},get:{en:'The same Excel file, filled in and checked',vi:'File Excel đó, đã điền và kiểm tra'},time:{en:'About 2 to 4 minutes for 10 PDFs',vi:'Khoảng 2 đến 4 phút cho 10 file PDF'},
  tips:{en:['Only fill the empty cells','Only recheck the formulas'],vi:['Chỉ điền các ô còn trống','Chỉ kiểm tra lại công thức']},
  sheetWords:/\btod\b|test of detail|kiểm tra chi tiết|\bocc\b|sample|chọn mẫu/i,
  request:'Complete the working paper sheet from the documents, matched by code (employee, invoice, contract). Do not fill in cells that contain formulas; only recheck that the formulas are right. Keep the format and structure.',
  extract:'Focus on identity (code, name, department, position), dates, every amount line with its exact label, standard and actual working days, totals, deductions, net pay, and dependants. For contracts give the start date, position, department and the salary now in force (an annex replaces the original contract). For invoices and statements give number, date, parties, lines, tax and total.',
  prompt:`Task type: complete a working paper from source documents.
- Match documents to rows by code and period, never by row order. Learn how to fill a row from rows that are already complete.
- Fill empty input cells. Also compare pre-filled inputs with the documents: correct the ones the documents contradict and say why.
- Put each amount in the column whose meaning matches the document label. Classic traps: employee union fee versus employer contribution; overtime split into taxable and non-taxable must add up to the document total once (keep the workbook's split between them when the documents do not show one: move only the difference, and ask how it splits); PIT refunds, union gifts, holiday bonuses and wedding allowances are different things; advance (1st) payment versus final (2nd) payment.
- The total of the inputs must reproduce the document's gross and net. If not, find out why before answering, and report what remains as an issue with the amount and cause.
- Recheck formulas: ranges, double counting, numbers typed into formulas, outdated tax brackets or deductions for the period, and rows whose formula differs from its neighbours. Report these as issues with the effect in money and a suggested fix. When a law or rate is involved, tell the user to confirm it.
- Department and position come from the contract. Follow the style of the rows the user already finished in the same table, even if there is only one, and copy that style cell by cell. Never rewrite a finished text only to change its style. For the start date, compare the contract with other sheets that list the employee: if one holds an earlier first working date, use it and say so, because the contract may be a renewal. If the contract has no department or position but the document or salary data shows one, use it and name the source.
- A standard number of days that is not printed may be derived from salary, days and pay. Say that it was derived.`
};
