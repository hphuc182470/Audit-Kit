// LibreOffice on a laptop: recalculates and draws previews. The website uses web/office.js.
const fs=require('fs'),path=require('path'),os=require('os'),{execFile}=require('child_process');
const HOME=process.env.NANH_HOME||path.join(os.homedir(),'NanhKit');
const LO=process.env.NANH_OFFICE==='off'?null:['C:/Program Files/LibreOffice/program','C:/Program Files (x86)/LibreOffice/program'].find(p=>fs.existsSync(p+'/soffice.exe'));
let loQueue=Promise.resolve();
const office=(dir,cfg)=>loQueue=loQueue.catch(()=>{}).then(()=>new Promise((ok,no)=>{
  if(!LO)return no(Error('LibreOffice is not installed'));
  const f=path.join(dir,'office.json');Object.assign(cfg,{soffice:LO+'/soffice.exe',profile:path.join(HOME,'office-profile'),out:path.join(dir,'office-out.json')});
  fs.writeFileSync(f,JSON.stringify(cfg));fs.rmSync(cfg.out,{force:true});
  execFile(LO+'/python.exe',[path.join(__dirname,'office.py'),f],{windowsHide:true,timeout:240e3},(e,s,er)=>fs.existsSync(cfg.out)?ok(JSON.parse(fs.readFileSync(cfg.out,'utf8'))):no(Error((er||e&&e.message||'no result').trim().split('\n').pop())))}));
module.exports={LO,office};
