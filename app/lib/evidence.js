// Turns files into Claude input: text when possible, small page images when scanned.
// File types are recognised by content, so a missing or wrong extension does not matter.
const fs=require('fs'),path=require('path'),{execFile}=require('child_process');const{Book}=require('./xlsx'),zip=require('./zip');
const run=(f,a,o={})=>new Promise((ok,no)=>execFile(f,a,{windowsHide:true,maxBuffer:64e6,timeout:180e3,...o},(e,s)=>e?no(e):ok(s)));
const pdftotext=[process.env.ProgramFiles,process.env.LOCALAPPDATA&&process.env.LOCALAPPDATA+'/Programs'].filter(Boolean).map(p=>p+'/Git/mingw64/bin/pdftotext.exe').find(fs.existsSync)||'pdftotext';
exports.sniff=(b,name)=>{
  const h=b.subarray(0,1024).toString('latin1');
  if(h.startsWith('PK'))try{const z=zip.read(b);if(z.has('xl/workbook.xml'))return'excel';if(z.has('word/document.xml'))return'word';return null}catch{return null}
  if(h.includes('%PDF-'))return'pdf';if(b[0]===0xff&&b[1]===0xd8)return'jpg';if(h.startsWith('\x89PNG'))return'png';if(b[0]===0xd0&&b[1]===0xcf)return'old';
  return/\.(txt|csv|md|tsv)$/i.test(name)&&!b.subarray(0,4096).includes(0)?'text':null;
};
function scans(b,dir){
  const s=b.toString('latin1');let i=0,n=0;
  while((i=s.indexOf('DCTDecode',i))>=0){let a=s.indexOf('stream',i);if(a<0)break;a+=6;if(s[a]==='\r')a++;if(s[a]==='\n')a++;const e=s.indexOf('endstream',a);if(e<0)break;if(b[a]===0xff&&b[a+1]===0xd8&&e-a>15000)fs.writeFileSync(path.join(dir,'raw_'+String(++n).padStart(4,'0')+'.jpg'),b.subarray(a,e));i=e}
  return n;
}
const T=text=>({type:'text',text});
const lines=(l,n=15000)=>{const o=[];let c='';for(const x of l){if(c&&c.length+x.length>n){o.push(T(c));c=''}c+=x+'\n'}if(c.trim())o.push(T(c));return o};
const wordText=b=>zip.data(zip.read(b).get('word/document.xml')).toString('utf8').split(/<\/w:p>/).map(p=>p.replace(/<w:tab\/>/g,'\t').replace(/<w:br[^>]*>/g,'\n').replace(/<[^>]+>/g,'').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&amp;/g,'&'));
async function load(f,tmp){
  const b=fs.readFileSync(f.path);
  if(f.kind==='text')return lines(b.toString('utf8').replace(/^\ufeff/,'').split(/\r?\n/));
  if(f.kind==='word')return lines(wordText(b));
  if(f.kind==='excel'){const k=new Book(b);return k.sheets.flatMap(s=>lines(['## '+s.name,...k.rows(s,{blanks:false,clip:200}).map(r=>r[1])]))}
  fs.mkdirSync(tmp,{recursive:true});
  if(f.kind==='pdf'){
    let t='';try{t=await run(pdftotext,['-layout','-enc','UTF-8',f.path,'-'])}catch{}
    const pages=t.split('\f');if(!pages.at(-1).trim())pages.pop();
    if(t.replace(/\s/g,'').length>120*(pages.length||1))return pages.map((p,i)=>T('Page '+(i+1)+'\n'+p.replace(/ {3,}/g,'  ').replace(/\n{3,}/g,'\n\n')));
    if(!scans(b,tmp))return[{type:'document',source:{type:'base64',media_type:'application/pdf',data:b.toString('base64')}}];
  }else fs.copyFileSync(f.path,path.join(tmp,'raw_0001.'+f.kind));
  await run('powershell',['-NoProfile','-ExecutionPolicy','Bypass','-File',path.join(__dirname,'pages.ps1'),'-Dir',tmp]);
  const out=[];for(const p of fs.readdirSync(tmp).filter(p=>p.startsWith('page_')).sort())out.push(T('Page '+ +p.slice(5,9)),{type:'image',source:{type:'base64',media_type:'image/jpeg',data:fs.readFileSync(path.join(tmp,p)).toString('base64')}});
  if(!out.length)throw Error('blank');return out;
}
// Pages are prepared on this computer as soon as a file is dropped, three at a time. Nothing is sent until Run.
let active=0;const wait=[];const slot=async fn=>{if(active>=3)await new Promise(r=>wait.push(r));active++;try{return await fn()}finally{active--;const n=wait.shift();if(n)n()}};
const memo=new Map();
exports.load=f=>{if(!memo.has(f.path)){const p=slot(()=>load(f,f.path+'-pages'));p.catch(()=>{});memo.set(f.path,p)}return memo.get(f.path)};
exports.forget=f=>{memo.delete(f.path);fs.rmSync(f.path+'-pages',{recursive:true,force:true});fs.rmSync(f.path,{force:true})};
// Long files are split, never cut off
exports.split=(blocks,limit)=>{const w=b=>b.type==='image'?4000:b.type==='document'?limit:b.text.length,out=[];let c=[],n=0;for(let i=0;i<blocks.length;i++){const g=blocks[i+1]&&blocks[i+1].type==='image'&&blocks[i].type==='text'?[blocks[i],blocks[++i]]:[blocks[i]],k=g.reduce((a,b)=>a+w(b),0);if(c.length&&n+k>limit){out.push(c);c=[];n=0}c.push(...g);n+=k}if(c.length)out.push(c);return out};
