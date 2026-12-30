// PDF and picture pages on a laptop: text when the PDF has it, small page images when scanned. The website uses web/pages.js.
const fs=require('fs'),path=require('path'),{execFile}=require('child_process');
const run=(f,a,o={})=>new Promise((ok,no)=>execFile(f,a,{windowsHide:true,maxBuffer:64e6,timeout:180e3,...o},(e,s)=>e?no(e):ok(s)));
const pdftotext=[process.env.ProgramFiles,process.env.LOCALAPPDATA&&process.env.LOCALAPPDATA+'/Programs'].filter(Boolean).map(p=>p+'/Git/mingw64/bin/pdftotext.exe').find(fs.existsSync)||'pdftotext';
function scans(b,dir){
  const s=b.toString('latin1');let i=0,n=0;
  while((i=s.indexOf('DCTDecode',i))>=0){let a=s.indexOf('stream',i);if(a<0)break;a+=6;if(s[a]==='\r')a++;if(s[a]==='\n')a++;const e=s.indexOf('endstream',a);if(e<0)break;if(b[a]===0xff&&b[a+1]===0xd8&&e-a>15000)fs.writeFileSync(path.join(dir,'raw_'+String(++n).padStart(4,'0')+'.jpg'),b.subarray(a,e));i=e}
  return n;
}
module.exports=async(f,b,tmp,T)=>{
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
};
