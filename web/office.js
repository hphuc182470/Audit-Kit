// Recalculates in the browser. Only formulas that depend on a changed cell are touched.
// A result is trusted when the same formula, on the original numbers, gives the result stored in the original file.
// Anything else is left empty (null), so Excel or LibreOffice works it out on opening.
const fs=require('fs'),P=require('fast-formula-parser'),functions=require('./functions'),{Book,split,colL,colN}=require('../app/lib/xlsx');
const SAFE=new Set('SUM IF ABS MIN MAX AVERAGE ROUND ROUNDUP ROUNDDOWN AND OR NOT COUNT COUNTA IFERROR'.split(' ')),HARD=/\b(INDIRECT|OFFSET|CELL|INFO)\s*\(/i;
const bare=f=>f.replace(/"(?:[^"]|"")*"/g,'""'),same=(a,b)=>typeof a==='number'&&typeof b==='number'?Math.abs(a-b)<=1e-6*Math.max(1,Math.abs(b)):String(a??'')===String(b??'');
const REF=/(?:(?:'((?:[^']|'')+)'|([\p{L}_][\p{L}\w.]*))!)?(?:\$?([A-Z]{1,3})\$?(\d+)(?::\$?([A-Z]{1,3})\$?(\d+))?|\$?([A-Z]{1,3}):\$?([A-Z]{1,3})|\$?(\d+):\$?(\d+))(?![\w(.])/gu;
function names(b){const o={};for(const m of b.text('xl/workbook.xml').matchAll(/<definedName\s([^>]*)>([^<]*)<\/definedName>/g)){const n=(m[1].match(/name="([^"]*)"/)||[])[1];if(n&&!n.startsWith('_xlnm'))o[n.toUpperCase()]=m[2].replace(/&apos;/g,"'").replace(/&amp;/g,'&')}return o}
function refs(f,sheet,N,deep=0){
  const x=bare(f),out=[];
  for(const m of x.matchAll(REF)){const s=(m[1]||m[2]||sheet).replace(/''/g,"'");if(m[3]){const a=[colN(m[3]),+m[4]],b=m[5]?[colN(m[5]),+m[6]]:a;out.push([s,Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[0],b[0]),Math.max(a[1],b[1])])}else if(m[7])out.push([s,colN(m[7]),1,colN(m[8]),1048576]);else out.push([s,1,+m[9],16384,+m[10]])}
  if(deep<3)for(const m of x.matchAll(/[\p{L}_][\p{L}\w.]*/gu)){const d=N[m[0].toUpperCase()];if(d&&x[m.index+m[0].length]!=='!')out.push(...refs(d,sheet,N,deep+1))}
  return out;
}
class Calc{
  constructor(book,live){
    this.b=book;this.live=live;this.memo=new Map();this.busy=new Set();this.N=names(book);this.last=Math.max(1,...book.sheets.map(s=>{let m=1;for(const c of book.cells(s).values())m=Math.max(m,split(c.ref)[1]);return m}));
    const num=(s,r)=>{const v=this.get(s,r);if(v===null)throw Error('unknown');return v===undefined?null:typeof v==='string'&&/^#(REF!|NAME\?|VALUE!|DIV\/0!|N\/A|NUM!|NULL!)$/.test(v)?new P.FormulaError(v):v};
    this.p=new P({functions,onCell:({sheet,row,col})=>num(sheet,colL(col)+row),onRange:({sheet,from,to})=>{const o=[],end=Math.min(to.row,Math.max(this.last,from.row)),wide=Math.min(to.col,from.col+400);for(let y=from.row;y<=end;y++){const l=[];for(let x=from.col;x<=wide;x++)l.push(num(sheet,colL(x)+y));o.push(l)}return o},
      onVariable:n=>{const d=this.N[n.toUpperCase()],m=d&&/^(?:'((?:[^']|'')+)'|([^!']+))!\$?([A-Z]{1,3})\$?(\d+)(?::\$?([A-Z]{1,3})\$?(\d+))?$/.exec(d);if(!m)throw Error('unknown name');const sheet=(m[1]||m[2]).replace(/''/g,"'"),from={row:+m[4],col:colN(m[3])};return m[5]?{sheet,from,to:{row:+m[6],col:colN(m[5])}}:{sheet,...from}}});
  }
  run(sheet,ref,f){try{const[col,row]=split(ref),v=this.p.parse(f,{sheet,row,col});if(v instanceof P.FormulaError)return/^#(DIV\/0!|N\/A|VALUE!|NUM!|REF!)$/.test(v.name)?v.name:null;return v===undefined||typeof v==='object'?null:typeof v==='boolean'?+v:v}catch{return null}}
  get(sheet,ref){const s=this.b.sheet(sheet);if(!s)return null;const c=this.b.cells(s).get(ref);if(!c)return undefined;if(!this.live||c.f===undefined)return c.v;const k=s.name+'!'+ref;return this.live.has(k)?this.live.get(k)(this):c.v}
}
function recalc(old,book){
  const A=new Calc(old),names_=names(book),live=new Map(),B=new Calc(book,live),forms=[],queue=[],dirty=new Set(),out={};
  for(const s of book.sheets){const o=old.sheet(s.name),was=o?old.cells(o):new Map(),now=book.cells(s);
    for(const c of now.values()){const p=was.get(c.ref),k=s.name+'!'+c.ref;if(c.f!==undefined){const x=bare(c.f);forms.push({k,s:s.name,c,hard:HARD.test(x)||/(^|[^'\]\d])\[(?!\d+\])/.test(x),refs:refs(c.f,s.name,names_)})}if(!p||p.f!==c.f||c.f===undefined&&p.v!==c.v){dirty.add(k);queue.push([s.name,...split(c.ref)])}}
    for(const c of was.values())if(!now.has(c.ref))queue.push([s.name,...split(c.ref)])}
  if(!queue.length)return out;
  for(const f of forms)if(f.hard&&!dirty.has(f.k)){dirty.add(f.k);queue.push([f.s,...split(f.c.ref)])}
  const by=new Map();for(const f of forms)for(const r of f.refs){const k=r[0].trim().toLowerCase();if(!by.has(k))by.set(k,[]);by.get(k).push([r,f])}
  while(queue.length){const[s,x,y]=queue.pop();for(const[r,f]of by.get(s.trim().toLowerCase())||[])if(x>=r[1]&&x<=r[3]&&y>=r[2]&&y<=r[4]&&!dirty.has(f.k)){dirty.add(f.k);queue.push([f.s,...split(f.c.ref)])}}
  const todo=forms.filter(f=>dirty.has(f.k)),memo=new Map(),busy=new Set();
  for(const f of todo)live.set(f.k,()=>{
    if(memo.has(f.k))return memo.get(f.k);if(busy.has(f.k))return null;busy.add(f.k);let v=null;
    if(!f.hard&&!f.c.special){const os=old.sheet(f.s),p=os&&old.cells(os).get(f.c.ref),simple=[...bare(f.c.f).matchAll(/([\p{L}_][\p{L}\w.]*)\s*\(/gu)].every(m=>SAFE.has(m[1].toUpperCase()));
      const ok=p&&p.f===f.c.f&&p.v!==undefined?same(A.run(f.s,f.c.ref,f.c.f),p.v):simple;if(ok)v=B.run(f.s,f.c.ref,f.c.f)}
    busy.delete(f.k);memo.set(f.k,v);return v});
  for(const f of todo)(out[f.s]=out[f.s]||{})[f.c.ref]=live.get(f.k)();
  return out;
}
exports.recalc=recalc;exports.LO=null;
exports.office=async(dir,cfg)=>{if(cfg.convert||!cfg.old)return{};await new Promise(r=>setTimeout(r));return recalc(new Book(fs.readFileSync(cfg.old)),new Book(fs.readFileSync(cfg.new)))};
