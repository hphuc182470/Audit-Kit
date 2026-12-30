// Common spreadsheet functions that the formula library does not have.
const{FormulaError}=require('fast-formula-parser');
const v=a=>a===undefined||a===null?null:a.value,grid=a=>Array.isArray(a.value)?a.value:[[a.value]],cells=a=>grid(a).flat();
const err=x=>{if(x instanceof FormulaError)throw x;return x},one=a=>{const x=v(a);if(Array.isArray(x))throw Error('array');return err(x)};
const nums=l=>l.flatMap(a=>a===null||a===undefined?[]:a.isRangeRef||a.isCellRef||a.isArray?cells(a).map(err).filter(x=>typeof x==='number'):[+err(a.value)]);
const num=a=>{const x=one(a);if(x===null)return 0;const n=typeof x==='string'&&!x.trim()?NaN:+x;if(isNaN(n))throw new FormulaError('#VALUE!');return n},str=a=>{const x=one(a);return x===null?'':String(x)};
const pattern=s=>new RegExp('^'+s.replace(/~([*?~])|([*?])|([.+^${}()|[\]\\])/g,(m,e,w,q)=>e?'\\'+e:w?(w==='*'?'[\\s\\S]*':'[\\s\\S]'):'\\'+q)+'$','i');
const test=c=>{ // ">=5", "<>x", "tra*"
  if(typeof c!=='string')return x=>c===null?x===0:x===c;
  const[,op,r]=/^(<=|>=|<>|=|<|>)?([\s\S]*)$/.exec(c),n=r.trim()===''?NaN:+r,isN=!isNaN(n);
  if(op&&op!=='='&&op!=='<>'){if(!isN)throw Error('text compare');return x=>typeof x==='number'&&(op==='<'?x<n:op==='>'?x>n:op==='<='?x<=n:x>=n)}
  const eq=r===''?x=>x===null||x==='':isN?x=>x===n||typeof x==='string'&&x.trim()!==''&&+x===n:(p=>x=>typeof x==='string'&&p.test(x))(pattern(r));return op==='<>'?x=>!eq(x):eq;
};
const pick=(l)=>{const T=[];for(let i=0;i<l.length;i+=2)T.push([cells(l[i]),test(one(l[i+1]))]);const n=T[0][0].length;if(T.some(t=>t[0].length!==n))throw new FormulaError('#VALUE!');return Array.from({length:n},(x,i)=>T.every(([c,f])=>f(c[i])))};
const chosen=(a,l)=>{const p=pick(l),c=cells(a);if(c.length!==p.length)throw new FormulaError('#VALUE!');return c.filter((x,i)=>p[i]).map(err).filter(x=>typeof x==='number')};
const sum=l=>l.reduce((a,b)=>a+b,0),avg=l=>{if(!l.length)throw new FormulaError('#DIV/0!');return sum(l)/l.length},big=l=>l.reduce((a,b)=>Math.max(a,b),l.length?-Infinity:0),small=l=>l.reduce((a,b)=>Math.min(a,b),l.length?Infinity:0),counta=l=>l.flatMap(cells).filter(x=>x!==null).length;
const nth=(l,k,s)=>{l=l.sort((a,b)=>s*(a-b));if(k<1||k>l.length)throw new FormulaError('#NUM!');return l[Math.ceil(k)-1]},sameKey=(a,b)=>typeof a==='string'&&typeof b==='string'?a.toLowerCase()===b.toLowerCase():a===b;
module.exports={
  MAX:(...l)=>big(nums(l)),MIN:(...l)=>small(nums(l)),COUNTA:(...l)=>counta(l),COUNTBLANK:a=>cells(a).filter(x=>x===null||x==='').length,
  SUMIFS:(a,...l)=>sum(chosen(a,l)),COUNTIFS:(...l)=>pick(l).filter(Boolean).length,AVERAGEIFS:(a,...l)=>avg(chosen(a,l)),MAXIFS:(a,...l)=>big(chosen(a,l)),MINIFS:(a,...l)=>small(chosen(a,l)),
  SUBTOTAL:(k,...l)=>{const f={1:()=>avg(nums(l)),2:()=>nums(l).length,3:()=>counta(l),4:()=>big(nums(l)),5:()=>small(nums(l)),9:()=>sum(nums(l))}[num(k)%100];if(!f)throw Error('kind');return f()},
  MEDIAN:(...l)=>{const n=nums(l).sort((a,b)=>a-b),h=n.length>>1;if(!n.length)throw new FormulaError('#NUM!');return n.length%2?n[h]:(n[h-1]+n[h])/2},
  LARGE:(a,k)=>nth(nums([a]),num(k),-1),SMALL:(a,k)=>nth(nums([a]),num(k),1),
  MATCH:(x,a,m)=>{const k=one(x),c=cells(a),t=m===undefined||m===null?1:num(m);let i=-1;if(t===0){const p=typeof k==='string'&&/[*?~]/.test(k)?pattern(k):null;i=c.findIndex(y=>p?typeof y==='string'&&p.test(y):sameKey(y,k))}else for(let j=0;j<c.length;j++)if(typeof c[j]===typeof k&&(t>0?c[j]<=k:c[j]>=k))i=j;if(i<0)throw new FormulaError('#N/A');return i+1},
  LEN:a=>str(a).length,UPPER:a=>str(a).toUpperCase(),VALUE:a=>num(a),SUBSTITUTE:(a,b,c,n)=>{if(n)throw Error('nth');const f=str(b);return f?str(a).split(f).join(str(c)):str(a)},
  TEXTJOIN:(d,skip,...l)=>{const s=one(skip);return l.flatMap(cells).map(err).map(x=>x===null?'':String(x)).filter(x=>!s||x!=='').join(str(d))},
  CHOOSE:(k,...l)=>one(l[num(k)-1])};
