// Makes workbooks of companies that do not exist, with the right answer known in advance.
// The answer is added up while the entries are made, never by the tool being tested.
'use strict';
const rnd=seed=>()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const two=n=>String(n).padStart(2,'0'),last=(y,m)=>new Date(y,m,0).getDate(),serial=(y,m,d)=>Date.UTC(y,m-1,d)/864e5+25569;
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],FULL=['January','February','March','April','May','June','July','August','September','October','November','December'];
// How real accounting programs name and arrange their columns. h may be one row or two rows of headings
const SYSTEMS={
  misa:{lang:'vi',kind:'pair',h:['Ngày hạch toán','Ngày chứng từ','Số chứng từ','Diễn giải','TK Nợ','TK Có','Số tiền'],c:['date','date2','vou','desc','dr','cr','amt']},
  misaNkc:{lang:'vi',kind:'corrdc',h:['STT','Ngày hạch toán','Số chứng từ','Diễn giải','Tài khoản','TK đối ứng','Phát sinh Nợ','Phát sinh Có'],c:['no','date','vou','desc','acc','corr','debit','credit']},
  soCai:{lang:'vi',kind:'corrdc',oneAcc:true,h:[['Ngày tháng ghi sổ','Chứng từ','','Diễn giải','Số hiệu TK đối ứng','Số tiền',''],['','Số hiệu','Ngày tháng','','','Nợ','Có']],c:['date','vou','date2','desc','corr','debit','credit']},
  soChiTiet:{lang:'vi',kind:'corrdc',oneAcc:true,h:[['Ngày tháng ghi sổ','Chứng từ','','Diễn giải','TK đối ứng','Số phát sinh','','Số dư',''],['','Số hiệu','Ngày tháng','','','Nợ','Có','Nợ','Có']],c:['date','vou','date2','desc','corr','debit','credit','bal','zero']},
  fast:{lang:'vi',kind:'corrdc',h:['Ngày ct','Số ct','Mã khách','Diễn giải','Tk','Tk đ.ư','Ps nợ','Ps có'],c:['date','vou','who','desc','acc','corr','debit','credit']},
  bravo:{lang:'vi',kind:'pair',h:['Ngày CT','Số CT','Nội dung','Nợ','Có','Tiền VND'],c:['date','vou','desc','dr','cr','amt']},
  nkcLines:{lang:'vi',kind:'linedc',h:['Ngày ghi sổ','Số chứng từ','Ngày chứng từ','Diễn giải','Số hiệu TK','Nợ','Có'],c:['date','vou','date2','desc','acc','debit','credit']},
  nkcTwo:{lang:'vi',kind:'linedc',h:[['Ngày tháng ghi sổ','Chứng từ','','Diễn giải','Số hiệu TK','Số phát sinh',''],['','Số','Ngày','','','Nợ','Có']],c:['date','vou','date2','desc','acc','debit','credit']},
  sap:{lang:'en',kind:'linenet',h:['Company Code','Posting Date','Document Number','Document Date','G/L Account','Text','Amount in local currency','Local Currency'],c:['cc','date','vou','date2','acc','desc','net','cur']},
  sapOffset:{lang:'en',kind:'corrnet',h:['G/L Account','Offsetting acct no.','Document No','Posting Date','Text','Amount in LC'],c:['acc','corr','vou','date','desc','net']},
  d365:{lang:'en',kind:'linenet',h:['Date','Journal number','Voucher','Ledger account','Account name','Description','Currency','Amount in transaction currency','Amount'],c:['date','jn','vou','acc','accname','desc','cur','same','net']},
  oracle:{lang:'en',kind:'linedc',h:['GL Date','Journal Name','Doc Sequence Number','Account','Line Description','Accounted Dr','Accounted Cr'],c:['date','jn','vou','acc','desc','debit','credit']},
  odoo:{lang:'en',kind:'linedc',h:['Date','Journal Entry','Account','Partner','Label','Debit','Credit','Cumulated Balance'],c:['date','vou','acc','who','desc','debit','credit','bal']},
  xero:{lang:'en',kind:'linedc',h:['Date','Source','Journal No','Description','Reference','Account Code','Debit','Credit','Running Balance'],c:['date','src','vou','desc','ref','acc','debit','credit','bal']},
  netsuite:{lang:'en',kind:'linedc',h:['Period','Date','Document Number','Memo','Account','Amount (Debit)','Amount (Credit)'],c:['period','date','vou','desc','acc','debit','credit']},
  indicator:{lang:'en',kind:'lineind',h:['Posting Date','Voucher No.','Account No.','Description','D/C','Amount'],c:['date','vou','acc','desc','ind','abs']},
  plain:{lang:'en',kind:'pair',h:['Date','Ref','Particulars','Debit account','Credit account','Amount'],c:['date','vou','desc','dr','cr','amt']}
};
const CASES=[ // main account, corresponding account, which side counts, what the lines are called
  {main:'338',corr:'6',basis:'credit',m:['3383','3384','3386'],x:['6221','6271','6411','6421'],vi:['Trích BHXH tháng {m}','Trích BHYT, BHTN tháng {m} bộ phận {d}'],en:['SHUI accrual {m}','Social insurance {m} dept {d}'],b:['BHXH phải nộp','SHUI declared']},
  {main:'334',corr:'6',basis:'credit',m:['3341','3348'],x:['622','6271','6411','6421'],vi:['Chi phí lương {m}','Phụ cấp ca đêm {m} phòng {d}'],en:['Payroll cost {m}','Night shift allowance {m} team {d}'],b:['Tổng lương','Gross payroll']},
  {main:'511',corr:'131,111,112',basis:'credit',m:['5111','5112','5113'],x:['131','1111','1121'],vi:['Doanh thu bán hàng HĐ {n}','Xuất hóa đơn {n} cho khách {d}'],en:['Sales invoice {n}','Revenue from customer {d} inv {n}'],b:['Doanh thu kê khai','Sales per VAT return']},
  {main:'133',corr:'331,111,112',basis:'debit',m:['1331','1332'],x:['331','1111','1121'],vi:['Thuế GTGT được khấu trừ HĐ {n}'],en:['Input VAT inv {n}'],b:['Thuế GTGT đầu vào','Input VAT per return']},
  {main:'3331',corr:'131,111,112',basis:'credit',m:['33311','33312'],x:['131','1111','1121'],vi:['Thuế GTGT đầu ra HĐ {n}'],en:['Output VAT inv {n}'],b:['Thuế GTGT đầu ra','Output VAT per return']},
  {main:'214',corr:'6',basis:'credit',m:['2141','2143'],x:['6274','6414','6424'],vi:['Khấu hao TSCĐ tháng {m}'],en:['Depreciation {m}'],b:['Khấu hao theo bảng TSCĐ','Depreciation per register']},
  {main:'112',corr:'131',basis:'debit',m:['1121','1122'],x:['131'],vi:['Thu tiền khách hàng {d} ngày {n}'],en:['Receipt from customer {d} {n}'],b:['Thu theo sao kê','Receipts per bank']}
];
function make(seed){
  const r=rnd(seed*7919+13),pick=a=>a[Math.floor(r()*a.length)],yes=p=>r()<p,int=(a,b)=>a+Math.floor(r()*(b-a+1));
  const sysName=pick(Object.keys(SYSTEMS)),sys=SYSTEMS[sysName],C=pick(CASES),vi=sys.lang==='vi',year=int(2023,2027),from=int(1,7),count=int(3,13-from),months=Array.from({length:count},(_,i)=>from+i),scale=yes(.75)?1:.01;
  const dateAs=pick(vi?['serial','serial','dmy','dmy','iso','dmyShort']:['serial','serial','iso','dmy','mdy','dMonY']),numAs=pick(vi?['n','n','n','vi','en']:['n','n','n','en','paren']),suffix=pick(['','','','-000','-HM-01']),trail=sysName.startsWith('sap')&&yes(.3);
  const D=(y,m,d)=>dateAs==='serial'?serial(y,m,d):dateAs==='iso'?`${y}-${two(m)}-${two(d)}`:dateAs==='dmy'?`${two(d)}/${two(m)}/${y}`:dateAs==='dmyShort'?`${two(d)}/${two(m)}/${String(y).slice(2)}`:dateAs==='mdy'?`${m}/${d}/${y}`:`${two(d)}-${MON[m-1]}-${y}`;
  const V=v=>{if(v==null)return null;if(trail)return Math.abs(v).toLocaleString('en-US',{minimumFractionDigits:scale<1?2:0})+(v<0?'-':'');if(numAs==='n')return v;const a=Math.abs(v),e=a.toLocaleString('en-US',{minimumFractionDigits:scale<1?2:0,maximumFractionDigits:2}),s=numAs==='vi'?e.replace(/[.,]/g,x=>x===','?'.':','):e;return v<0?(numAs==='paren'?`(${s})`:'-'+s):s};
  // --- entries: each is one amount between two accounts
  const E=[],truth={},rate=int(1,4);let no=int(100,900);const cents=v=>Math.round(v*100)/100,mLabel=m=>vi?pick([`T${two(m)}/${year}`,`${two(m)}/${year}`]):pick([`${MON[m-1]} ${year}`,`${two(m)}/${year}`]);
  const text=(l,m)=>pick(l).replace('{m}',mLabel(m)).replace('{d}',pick(['A','B','C'])).replace('{n}',String(int(1000,99999)));
  const put=(m,d,dr,cr,v,t,vou)=>{E.push({m,d,dr,cr,v,t,vou});const M=C.main,isM=a=>a.startsWith(M),isX=a=>C.corr.split(',').some(p=>a.startsWith(p));let a=0;if(isM(cr)&&isX(dr))a=v;else if(isM(dr)&&isX(cr))a=-v;if(a)truth[m]=cents((truth[m]||0)+(C.basis==='credit'?a:-a))};
  for(const m of months){
    const ds=()=>int(1,last(year,m));
    for(let i=int(2,7);i--;){const a=pick(C.m),b=pick(C.x),v=cents(int(1e5,9e8)*scale),vou=`${pick(['PKT','GJV','BC','HD'])}${no++}`,t=text(vi?C.vi:C.en,m),d=ds();if(C.basis==='credit')put(m,d,b,a,v,t,vou);else put(m,d,a,b,v,t,vou);
      if(yes(.08))put(m,d,C.basis==='credit'?a:b,C.basis==='credit'?b:a,v,(vi?'Đảo bút toán: ':'Reversal: ')+t,`PKT${no++}`)}
    // noise that must not be counted: payments, other accounts
    for(let i=int(1,4);i--;)put(m,ds(),pick(['331','152','242']),pick(['1121','1111']).replace(/^112/,C.main==='112'?'341':'112'),cents(int(1e5,5e8)*scale),vi?'Thanh toán nhà cung cấp':'Supplier payment',`UNC${no++}`);
    if(C.main.startsWith('33'))put(m,ds(),pick(C.m),'1121',cents(int(1e5,5e8)*scale),vi?`Nộp tiền ${mLabel(m)}`:`Payment ${mLabel(m)}`,`UNC${no++}`);
  }
  // --- ledger sheet
  const rows=[],W=sys.c.length,co=pick(['Công ty TNHH Ánh Dương','Blue River Trading Co., Ltd','Công ty CP Minh Long','Northwind Foods JSC']),title=vi?[[co],[sys.oneAcc?`SỔ CÁI TÀI KHOẢN ${C.main}`:'NHẬT KÝ CHUNG'],[`Từ ngày 01/${two(from)}/${year} đến ngày ${last(year,from+count-1)}/${two(from+count-1)}/${year}`]]:[[co],['General ledger'],[`Period: ${MON[from-1]} ${year} to ${MON[from+count-2]} ${year}`]];
  if(yes(.7)){rows.push(...title.slice(0,int(1,3)));if(yes(.6))rows.push([])}
  const H=Array.isArray(sys.h[0])?sys.h:[sys.h];for(const h of H)rows.push(h.map(x=>x||null));if(vi&&yes(.15))rows.push(sys.c.map((_,i)=>pick([['A','B','C','D','E','1','2','3','4'][i],['A','B','C','D','E','1','2','3','4'][i]])));
  const J=sys.c.indexOf('desc'),note=(t,v)=>{const a=Array(W).fill(null);a[J]=t;for(const k of['debit','credit','net','amt','abs','bal']){const i=sys.c.indexOf(k);if(i>=0&&v)a[i]=V(v[k]??null)}return a};
  const mine=a=>a.startsWith(C.main);let bal=0;if(sys.oneAcc&&yes(.7))rows.push(note(vi?'Số dư đầu kỳ':'Opening balance',{bal:cents(int(1e6,9e8)*scale)}));
  const line=(e,acc,corr,net)=>{const o={no:rows.length,date:D(year,e.m,e.d),date2:D(year,e.m,e.d),vou:e.vou,jn:'TRJ-'+e.vou.replace(/\D/g,''),desc:e.t,acc:acc+suffix,corr:corr+suffix,dr:e.dr+suffix,cr:e.cr+suffix,amt:V(e.v),debit:net>0?V(net):null,credit:net<0?V(-net):null,net:V(net),same:V(net),abs:V(Math.abs(net)),ind:net>0?'D':'C',cur:'VND',cc:'1000',who:'KH01',src:'Manual',ref:'R'+e.vou,period:`${MON[e.m-1]} ${year}`,accname:'Account '+acc.slice(0,3),bal:V(cents(bal+=net)),zero:null};rows.push(sys.c.map(k=>o[k]??null))};
  E.sort((a,b)=>a.m-b.m||a.d-b.d);const sub=yes(.35);let allDr=0,allCr=0;
  months.forEach(m=>{let dr=0,cr=0;for(const e of E.filter(e=>e.m===m)){if(sys.kind==='pair')line(e,e.dr,e.cr,e.v);else if(sys.oneAcc){if(mine(e.dr)){line(e,e.dr,e.cr,e.v);dr+=e.v}else if(mine(e.cr)){line(e,e.cr,e.dr,-e.v);cr+=e.v}else continue;continue}else{line(e,e.dr,e.cr,e.v);line(e,e.cr,e.dr,-e.v)}dr+=e.v;cr+=e.v}allDr+=dr;allCr+=cr;
    if(sub)rows.push(note(vi?pick([`Cộng phát sinh tháng ${m}`,`Cộng tháng ${m}`]):`Total ${FULL[m-1]}`,{debit:cents(dr),credit:cents(cr),amt:cents(dr),net:0,abs:cents(dr+cr)}))});
  if(yes(.5))rows.push(note(vi?'Tổng cộng':'Grand total',{debit:cents(allDr),credit:cents(allCr),amt:cents(allDr),net:cents(allDr-allCr),abs:cents(allDr+allCr)}));
  if(vi&&yes(.3))rows.push([],['Người lập biểu',null,'Kế toán trưởng'],['(Ký, họ tên)']);
  // --- other source: each office has its own table or its own rows; some columns are only there to confuse
  const other={},offices=yes(.5)?[vi?'Văn phòng HCM':'Head office']:[vi?'Văn phòng HCM':'Head office',vi?'Chi nhánh Hà Nội':'Hanoi branch'],vals={};for(const m of months){const t=yes(.5)?truth[m]||0:cents((truth[m]||0)*(1+(r()-.5)*.2));let left=Math.abs(t)<1?cents(int(1e5,9e6)*scale):t;offices.forEach((o,i)=>{const v=i===offices.length-1?cents(left):cents(left*.6);left=cents(left-v);(vals[o]=vals[o]||{})[m]=v;other[m]=cents((other[m]||0)+v)})}
  const ml=pick(vi?['Tháng M','TM','MM/Y','TMM/Y','serial','n']:['Month','Mon','Mon-YY','MM/Y','serial','Month Y','n']),L=m=>({'Tháng M':`Tháng ${m}`,TM:`T${m}`,'MM/Y':`${two(m)}/${year}`,'TMM/Y':`T${two(m)}/${year}`,serial:serial(year,m,1),n:m,Month:FULL[m-1],Mon:MON[m-1],'Mon-YY':`${MON[m-1]}-${String(year).slice(2)}`,'Month Y':`${FULL[m-1]} ${year}`})[ml];
  const shape=pick(['down','down','across','list']),O=[],head=vi?C.b[0]:C.b[1],mh=vi?'Tháng':'Month',unit=V;if(yes(.6))O.push([vi?'BẢNG TỔNG HỢP KÊ KHAI':'DECLARATION SUMMARY'],[]);
  const quarter=shape!=='list'&&yes(.2),qs=m=>quarter&&m%3===0&&months.includes(m-2);
  if(shape==='down'){const side=offices.length>1&&yes(.4);if(side){O.push([mh,vi?'Số người':'Headcount',...offices.map(o=>`${head} ${o}`)]);for(const m of months){O.push([L(m),int(20,300),...offices.map(o=>unit(vals[o][m]))]);if(qs(m))O.push([`${vi?'Quý':'Quarter'} ${m/3}`,null,...offices.map(o=>unit(cents([0,1,2].reduce((s,k)=>s+vals[o][m-k],0))))])}O.push([vi?'Tổng cộng':'Total',null,...offices.map(o=>unit(cents(months.reduce((s,m)=>s+vals[o][m],0))))])}
    else for(const o of offices){O.push([o],[mh,vi?'Số người':'Headcount',vi?'Cơ sở tính':'Base',head]);for(const m of months){O.push([L(m),int(20,300),unit(cents(vals[o][m]*3.7)),unit(vals[o][m])]);if(qs(m))O.push([`${vi?'Quý':'Quarter'} ${m/3}`,null,null,unit(cents([0,1,2].reduce((s,k)=>s+vals[o][m-k],0)))])}O.push([vi?'Tổng cộng':'Total',null,null,unit(cents(months.reduce((s,m)=>s+vals[o][m],0)))],[])}}
  else if(shape==='across'){const cells=f=>months.flatMap(m=>qs(m)?[f(m),f(m,true)]:[f(m)]);O.push([vi?'Chỉ tiêu':'Item',...cells((m,q)=>q?`Q${m/3}`:L(m)),vi?'Tổng':'Total']);O.push([vi?'Số người':'Headcount',...cells((m,q)=>q?null:int(20,300)),null]);for(const o of offices)O.push([`${head} ${o}`,...cells((m,q)=>unit(q?cents([0,1,2].reduce((s,k)=>s+vals[o][m-k],0)):vals[o][m])),unit(cents(months.reduce((s,m)=>s+vals[o][m],0)))])}
  else{O.push([mh,vi?'Mã':'Code',vi?'Đơn vị':'Unit',head]);for(const m of months)for(const o of offices)O.push([L(m),'NV'+int(100,999),o,unit(vals[o][m])]);O.push([vi?'Tổng cộng':'Total',null,null,unit(cents(Object.values(other).reduce((a,b)=>a+b,0)))])}
  const sheets=[{name:pick(vi?['So cai','GL','Sổ cái 2024','NKC','Sheet1']:['GL','Ledger','Data','Sheet1','Export']),rows},{name:pick(vi?['Ke khai','Tờ khai','Sheet2','Tong hop']:['Declaration','Summary','Sheet2','Return']),rows:O}];
  if(yes(.4))sheets.splice(int(0,2),0,{name:vi?'Ghi chú':'Notes',rows:[[vi?'Ghi chú của kế toán':'Notes'],[vi?'Ngày lập':'Date prepared','15/03/'+year],[vi?'Người lập':'Prepared by','A'],[vi?'Danh sách tài khoản':'Accounts','334, 338']]});
  const S=Object.fromEntries(months.map(m=>[year*100+m,truth[m]||0]));
  return{seed,system:sysName,shape,dateAs,numAs,trail,ml,quarter,year,main:C.main,corr:C.corr,basis:C.basis,sheets,ledger:sheets.find(s=>s.rows===rows).name,truthA:S,truthB:Object.fromEntries(months.map(m=>[year*100+m,other[m]])),totalB:cents(Object.values(other).reduce((a,b)=>a+b,0))};
}
module.exports={make,SYSTEMS};
