module.exports={
  id:'expense-fluctuation',mark:'h',needs:{paper:true},editFormulas:true,
  name:{en:'Explain expense changes',vi:'Phân tích biến động chi phí'},
  blurb:{en:'Rolls last year\'s analysis forward to this year, using the table, charts and tickmarks.',vi:'Cập nhật phần phân tích năm trước sang năm nay theo bảng số, biểu đồ và tickmark.'},
  add:{en:'The Excel file with last year\'s analysis',vi:'File Excel có phần phân tích năm trước'},get:{en:'The same Excel file, with this year\'s analysis',vi:'File Excel đó, với phân tích năm nay'},time:{en:'About 1 minute',vi:'Khoảng 1 phút'},
  tips:{en:['Keep each explanation to one sentence','Write the analysis in Vietnamese'],vi:['Mỗi giải thích chỉ một câu','Viết phần phân tích bằng tiếng Việt']},
  sheetWords:/analysis|fluctuation|flux|biến động|phân tích/i,
  request:'Update the expense fluctuation analysis from the table data and charts. The existing text covers the earlier pair of years; roll it forward by one year. Follow the reference formulas and cross-reference the tickmarks. If this year holds only some months, use the annualised figure. Keep it concise and logical.',
  extract:'Focus on anything that explains why an expense went up or down: amounts, periods, prices, volumes, headcount, contracts, one-off events.',
  prompt:`Task type: roll forward an expense fluctuation analysis.
- First work out from the workbook which two years the old text compares, which new pair the table holds, how many months the current year covers, and the annualisation factor in the formulas or headings (10 months means 12/10). Put this in "understood". Do not ask the user for it unless the workbook contradicts itself.
- The new analysis goes where the old one is: text boxes (ids T1, T2...) or cells. Return the complete new text of each box you update. Keep its tickmark, order, structure, tone, language and rough length. Keep ** around words that are bold now.
- Map each tickmark, such as {h}, to its account and row first. Every box must talk about the account its tickmark points to. If a tickmark has no row, or a material row has no analysis, raise an issue.
- Compare the new year (annualised) with the prior year. Take variances and percentages from the table; never estimate them. Check the sign, the direction words, the unit, and that variance = new minus old and % = variance / old.
- Check the annualisation: the months, the factor, and whether the total agrees to any total the user states. One-off or seasonal items (bonus, 13th month, audit fee) are distorted by a straight factor; mention this where it matters.
- Reasons: use only causes supported by the table, sub-accounts, monthly data, charts, notes, evidence or the user's messages. Last year's reason is not proof for this year. Where the data shows what moved but not why, write what the data shows, and put the missing explanation in "questions". Never invent a business reason.
- Update year labels and periods in headings and text you roll forward. If cells hold reference formulas (for example ="..."&TEXT(cell,...) or =Sheet!A1), keep the formula approach and only repoint it to the right cells; do not replace a formula with typed text.
- Use figures that stand in the workbook. Avoid figures you calculate yourself; if one is really needed, give the calculation in "why".
- Do not overwrite table data. Text style: one to three short sentences per account, biggest driver first.`
};
