'use strict';
/* Ledger match against made-up companies whose right answer is known. The generators work the answer out on their own, without the engine.
   Bigger runs: node test/ledger/score.js 0 5000   and   node test/ledger/score.js 0 5000 hard */
const test=require('node:test'),assert=require('node:assert/strict'),{run,score}=require('../test/ledger/score'),E=require('../app/public/ledger/engine');
const make={easy:require('../test/ledger/companies').make,hard:require('../test/ledger/hard').make};
for(const set of['easy','hard'])test(`reads 400 ${set} companies with no mistake and no false alarm`,()=>{const r=score(0,400,set);assert.deepEqual({right:r.all,silent:r.silent,alarm:r.alarm,unclear:r.unclearWarned},{right:r.n,silent:0,alarm:0,unclear:r.unclear},r.fails.map(x=>x.c.seed).slice(0,5).join())});
/* Changes that do not change the meaning must not change the answer */
const CHANGES={'sheets in another order':c=>{c.sheets.reverse()},'an empty column in front':c=>{for(const s of c.sheets)s.rows=s.rows.map(r=>[null,...r])},'empty rows on top':c=>{for(const s of c.sheets)s.rows=[[],[],...s.rows]},'an empty row after every tenth row':c=>{for(const s of c.sheets)if((c.ledgers||[c.ledger]).includes(s.name))s.rows=s.rows.flatMap((r,i)=>i>20&&i%10===0?[r,[]]:[r])},'an unrelated sheet':c=>{c.sheets.unshift({name:'Who did it',rows:[['Prepared by','Checked by'],['A','B'],['Headcount',120]]})}};
for(const[name,f]of Object.entries(CHANGES))test('same answer with '+name,()=>{const bad=[];for(const set of['easy','hard'])for(let i=0;i<120;i++){const c=make[set](i);if(c.unclear)continue;f(c);if(!run(c).all)bad.push(set+i)}assert.deepEqual(bad,[])});
/* Whatever causes are chosen, nothing is lost: every month still adds up, and only confirmed amounts count as explained */
test('the reconciliation always adds up, for 300 random sets of causes',()=>{
  let seed=7;const R=n=>(seed=(seed*1103515245+12345)%2147483648)/2147483648*n|0,near=(a,b,t)=>assert.ok(Math.abs(a-b)<.5,`${t}: ${a} and ${b}`);
  for(let k=0;k<300;k++){const lines=[],tables=[],groups={},manual=[],C=['','Cause A','Cause B'],A={},B={},conf={},poss={},add=(o,m,v)=>{o[m]=(o[m]||0)+v};
    for(let g=0;g<4;g++)groups['g'+g]={cause:C[R(3)],status:R(2)?'CONFIRMED':'POSSIBLE',note:''};
    for(let i=0;i<40;i++){const m=202601+R(6),amt=R(2e6)-3e5,key='g'+R(4),g=groups[key];lines.push({m,amt,key,row:i+2,desc:key,vou:'V'+i,acc:'3383',corr:'6421'});add(A,m,amt);if(g.cause)add(g.status==='CONFIRMED'?conf:poss,m,amt)}
    for(let t=0;t<2;t++){const cause=t?C[R(3)]:'',status=R(2)?'CONFIRMED':'POSSIBLE',values=[1,2,3,4,5,6].map(i=>({m:202600+i,v:R(5e6),ref:'B'+i}));tables.push({id:'t'+t,name:'T'+t,file:'f',sheet:'s',factor:.5,cause,status,values});for(const v of values){add(B,v.m,v.v*.5);if(cause)add(status==='CONFIRMED'?conf:poss,v.m,-v.v*.5)}}
    manual.push({m:202601+R(6),amt:12345,cause:'Cause A',status:'CONFIRMED',desc:'x',src:'doc'});add(conf,manual[0].m,12345);
    const r=E.reconcile({lines,tables,groups,manual});for(const p of r.months){near(p.a,A[p.m]||0,'ledger');near(p.b,B[p.m]||0,'other');near(p.v,p.a-p.b,'difference');near(p.conf,conf[p.m]||0,'confirmed');near(p.poss,poss[p.m]||0,'possible');near(p.conf+p.poss+p.un,p.v,'sum')}
    for(const q of['a','b','v','conf','poss','un'])near(r.total[q],r.months.reduce((s,p)=>s+p[q],0),'total '+q)}
});
