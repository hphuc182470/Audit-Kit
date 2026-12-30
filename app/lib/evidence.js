// Turns files into Claude input: text when possible, small page images when scanned.
// File types are recognised by content, so a missing or wrong extension does not matter.
const fs=require('fs'),path=require('path'),{Book}=require('./xlsx'),zip=require('./zip'),pages=require('./pages');
exports.sniff=(b,name)=>{
  const h=b.subarray(0,1024).toString('latin1');
  if(h.startsWith('PK'))try{const z=zip.read(b);if(z.has('xl/workbook.xml'))return'excel';if(z.has('word/document.xml'))return'word';return null}catch{return null}
  if(h.includes('%PDF-'))return'pdf';if(b[0]===0xff&&b[1]===0xd8)return'jpg';if(h.startsWith('\x89PNG'))return'png';if(b[0]===0xd0&&b[1]===0xcf)return'old';
  return/\.(txt|csv|md|tsv)$/i.test(name)&&!b.subarray(0,4096).includes(0)?'text':null;
};
const T=text=>({type:'text',text});
const lines=(l,n=15000)=>{const o=[];let c='';for(const x of l){if(c&&c.length+x.length>n){o.push(T(c));c=''}c+=x+'\n'}if(c.trim())o.push(T(c));return o};
const wordText=b=>zip.data(zip.read(b).get('word/document.xml')).toString('utf8').split(/<\/w:p>/).map(p=>p.replace(/<w:tab\/>/g,'\t').replace(/<w:br[^>]*>/g,'\n').replace(/<[^>]+>/g,'').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&amp;/g,'&'));
async function load(f,tmp){
  const b=fs.readFileSync(f.path);
  if(f.kind==='text')return lines(b.toString('utf8').replace(/^\ufeff/,'').split(/\r?\n/));
  if(f.kind==='word')return lines(wordText(b));
  if(f.kind==='excel'){const k=new Book(b);return k.sheets.flatMap(s=>lines(['## '+s.name,...k.rows(s,{blanks:false,clip:200}).map(r=>r[1])]))}
  return pages(f,b,tmp,T);
}
// Pages are prepared on this computer as soon as a file is dropped, three at a time. Nothing is sent until Run.
let active=0;const wait=[];const slot=async fn=>{if(active>=3)await new Promise(r=>wait.push(r));active++;try{return await fn()}finally{active--;const n=wait.shift();if(n)n()}};
const memo=new Map();
exports.load=f=>{if(!memo.has(f.path)){const p=slot(()=>load(f,f.path+'-pages'));p.catch(()=>{});memo.set(f.path,p)}return memo.get(f.path)};
// One page to look at beside a number: {name, page, pages, image | text, marks}
exports.page=async(f,n,find)=>{
  const name=f.label||f.name;if(pages.page&&/^(pdf|jpg|png)$/.test(f.kind))return{name,...await pages.page(f,fs.readFileSync(f.path),n,find)};
  const bl=await exports.load(f),at=bl.map((b,i)=>[b.type==='text'&&+(/^Page (\d+)/.exec(b.text)||[])[1],i]).filter(x=>x[0]);
  if(!/^(pdf|jpg|png)$/.test(f.kind)||!at.length)return{name,page:1,pages:1,text:bl.filter(b=>b.type==='text').map(b=>b.text).join('\n').slice(0,60000)};
  const[p,i]=at.find(x=>x[0]===n)||at[0],im=bl[i+1]&&bl[i+1].type==='image'?bl[i+1].source:null;return{name,page:p,pages:at.at(-1)[0],...(im?{image:'data:'+im.media_type+';base64,'+im.data}:{text:bl[i].text.replace(/^Page \d+\n?/,'')})};
};
exports.forget=f=>{memo.delete(f.path);fs.rmSync(f.path+'-pages',{recursive:true,force:true});fs.rmSync(f.path,{force:true})};
// Long files are split, never cut off
exports.split=(blocks,limit)=>{const most=require('./claude').pictures||Infinity;let pics=0;const w=b=>b.type==='image'?4000:b.type==='document'?limit:b.text.length,out=[];let c=[],n=0;for(let i=0;i<blocks.length;i++){const g=blocks[i+1]&&blocks[i+1].type==='image'&&blocks[i].type==='text'?[blocks[i],blocks[++i]]:[blocks[i]],k=g.reduce((a,b)=>a+w(b),0);const pic=g.some(b=>b.type==='image')?1:0;if(c.length&&(n+k>limit||pics+pic>most)){out.push(c);c=[];n=0;pics=0}pics+=pic;c.push(...g);n+=k}if(c.length)out.push(c);return out};
