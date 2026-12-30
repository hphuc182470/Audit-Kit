// Nanh Kit: local web app. Listens on this computer only.
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto'),{spawn}=require('child_process');
const E=require('./lib/engine'),{t}=require('./public/i18n'),claude=require('./lib/claude');
const PORT=+process.env.NANH_PORT||4177,TOKEN=crypto.randomBytes(18).toString('hex'),VERSION=require('../package.json').version,MAX=80e6;
const tools=fs.readdirSync(path.join(__dirname,'tools')).filter(f=>f.endsWith('.js')).sort().map(f=>require('./tools/'+f)),toolOf=j=>tools.find(x=>x.id===j.tool),jobs=new Map();
const KEEP=['id','tool','lang','state','files','paper','paperSet','sheet','sheetUsed','mode','editFormulas','target','messages','raw','facts','rejected','result','output','outHash','suffix','bookId','cost','tokens','error','created'];
const store=j=>{if(!j.files.length)return;const o={};for(const k of KEEP)o[k]=j[k];try{fs.writeFileSync(path.join(j.dir,'job.json'),JSON.stringify(o))}catch{}};
for(const id of fs.readdirSync(E.JOBS)){const dir=path.join(E.JOBS,id),f=path.join(dir,'job.json');try{const j=JSON.parse(fs.readFileSync(f,'utf8'));Object.assign(j,{dir,steps:[],procs:new Set()});if(j.state==='working'){j.state=j.result?'done':'ready';j.error=t(j.lang,'restart')}jobs.set(id,j)}catch{fs.rmSync(dir,{recursive:true,force:true})}}
const CSP="default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-src 'self'; object-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'";
const send=(r,c,b,type='application/json; charset=utf-8')=>{r.writeHead(c,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',...(type.startsWith('text/html')?{'Content-Security-Policy':CSP}:{})});r.end(typeof b==='string'||Buffer.isBuffer(b)?b:JSON.stringify(b))};
const body=(q,max,msg)=>new Promise((ok,no)=>{const a=[];let n=0;q.on('data',d=>{n+=d.length;if(n<=max)a.push(d)});q.on('end',()=>n>max?no(Error(msg)):ok(Buffer.concat(a)));q.on('error',no)});
const json=async q=>JSON.parse(await body(q,2e5,'Too large')||'{}');
const view=j=>{const f=j.files.find(f=>f.id===j.paper);return{id:j.id,tool:j.tool,state:j.state,steps:j.steps.slice(-9),messages:j.messages,result:j.result,error:j.error,cost:j.cost,tokens:j.tokens,files:j.files.map(({id,name,kind,from})=>({id,name,kind,from})),paper:j.paper,sheets:f?E.open(f).sheets.map(s=>({name:s.name,hidden:s.hidden})):j.tool==='translate'&&j.files.filter(f=>f.kind==='excel').length===1?E.open(j.files.find(f=>f.kind==='excel')).sheets.map(s=>({name:s.name,hidden:s.hidden})):[],sheet:j.sheet,sheetUsed:j.sheetUsed,mode:j.mode,target:j.target,editFormulas:j.editFormulas,started:j.started,now:Date.now()}};
const work=(j,fn)=>{Object.assign(j,{state:'working',error:null,cancelled:false,steps:[],started:Date.now()});store(j);fn().then(()=>j.state='done').catch(e=>{j.state=j.result?'done':'ready';j.error=e.message;for(const p of j.procs)p.kill();if(process.env.NANH_DEBUG)console.error(e)}).finally(()=>store(j))};
const drop=j=>{jobs.delete(j.id);for(const f of j.files)E.forget(f);fs.rmSync(j.dir,{recursive:true,force:true})};
const start=(f,a)=>spawn(f,a,{detached:true,stdio:'ignore'}).on('error',()=>{}).unref();
const PAGE={'/i18n.js':'text/javascript; charset=utf-8','/app.js':'text/javascript; charset=utf-8','/style.css':'text/css; charset=utf-8','/icon.svg':'image/svg+xml'};
const server=http.createServer(async(q,r)=>{
  const L=q.headers['x-lang']==='vi'?'vi':'en',no=(c,k,n)=>send(r,c,{error:t(L,k,n)});
  try{
    const u=new URL(q.url,'http://127.0.0.1:'+PORT);
    if(!['127.0.0.1:'+PORT,'localhost:'+PORT].includes(q.headers.host))return send(r,403,{error:'Not allowed'});
    if(u.pathname==='/')return send(r,200,fs.readFileSync(path.join(__dirname,'public/index.html'),'utf8').replace('__TOKEN__',TOKEN),'text/html; charset=utf-8');
    if(PAGE[u.pathname])return send(r,200,fs.readFileSync(path.join(__dirname,'public',u.pathname)),PAGE[u.pathname]);
    if(u.pathname==='/ping')return send(r,200,{app:'nanh-kit',version:VERSION});
    if((q.headers['x-nanh']||u.searchParams.get('t'))!==TOKEN)return no(403,'reload');
    const[,,what,id,act]=u.pathname.split('/'),post=q.method==='POST';
    if(what==='kit')return send(r,200,{version:VERSION,claude:claude.found(),office:!!E.LO,tools:tools.map(({id,mark,name,blurb,add,get,time,tips,needs,translate,editFormulas})=>({id,mark,name,blurb,add,get,time,tips,needs,translate:!!translate,editFormulas})),recent:[...jobs.values()].filter(j=>j.files.length).sort((a,b)=>b.created-a.created).slice(0,8).map(j=>({id:j.id,tool:j.tool,state:j.state,created:j.created,files:j.files.length,name:(j.files.find(f=>f.id===j.paper)||j.files[0]).name}))});
    if(what==='clear'&&post){if([...jobs.values()].some(j=>j.state==='working'))return no(409,'clearBusy');for(const j of[...jobs.values()])drop(j);for(const d of[E.JOBS,E.CACHE])for(const f of fs.readdirSync(d))fs.rmSync(path.join(d,f),{recursive:true,force:true});return send(r,200,{ok:1})}
    if(what==='jobs'&&!id&&post){const{tool}=await json(q),x=tools.find(x=>x.id===tool);if(!x)return no(400,'pickFirst');const k=crypto.randomBytes(8).toString('hex'),dir=path.join(E.JOBS,k);fs.mkdirSync(dir);const j={id:k,tool:x.id,lang:L,dir,state:'ready',steps:[],messages:[],files:[],procs:new Set(),cost:0,tokens:0,mode:'balanced',sheet:'',target:'vi',editFormulas:x.editFormulas,created:Date.now()};jobs.set(k,j);return send(r,200,view(j))}
    const j=jobs.get(id);if(!j)return no(404,'ended');
    if(!act)return send(r,200,view(j));
    const n=+u.searchParams.get('n')||0,out=j.result&&j.result.outputs[n];
    if(act==='preview'){const f=out&&out.preview&&path.join(j.dir,out.preview);return f&&fs.existsSync(f)?send(r,200,fs.readFileSync(f),'application/pdf'):no(404,'noPreview')}
    if(!post)return no(405,'reload');
    if(act==='stop'){j.cancelled=true;for(const p of j.procs)p.kill();return send(r,200,{ok:1})}
    if(act==='open'||act==='folder'){if(!out||!fs.existsSync(out.path))return no(404,'moved');act==='folder'?start('explorer.exe',['/select,',out.path]):E.LO?start(E.LO+'/soffice.exe',['--norestore',out.path]):start('explorer.exe',[out.path]);return send(r,200,{ok:1})}
    if(j.state==='working')return no(409,'busy');
    if(act==='delete'){drop(j);return send(r,200,{ok:1})}
    if(act==='file'){
      let name=path.basename(u.searchParams.get('name')||'file').replace(/[<>:"|?*\x00-\x1f]/g,'_');const b=await body(q,MAX,t(L,'tooBig',name)),kind=E.sniff(b,name);
      if(kind==='old')return no(400,/\.xls$/i.test(name)?'oldXls':'badType',name);if(!kind)return no(400,'badType',name);
      const hash=crypto.createHash('sha256').update(b).digest('hex');const from=String(u.searchParams.get('from')||'').split(/[\\/]/).filter(p=>p&&p!=='.'&&p!=='..').join('/').replace(/[<>:"|?*\x00-\x1f]/g,'_').slice(0,200),label=()=>(from?from+'/':'')+name,has=()=>j.files.some(f=>f.label===label());if(j.files.some(f=>f.hash===hash&&f.label===label()))return send(r,200,view(j));
      const e=path.extname(name),stem=e?name.slice(0,-e.length):name;for(let i=2;has();i++)name=stem+' ('+i+')'+e;
      const f={id:crypto.randomBytes(6).toString('hex'),name,from,label:label(),kind,hash};f.path=path.join(j.dir,'f'+f.id);fs.writeFileSync(f.path,b);
      if(kind==='excel')try{E.open(f)}catch{fs.rmSync(f.path);return no(400,'badType',name)}else E.prepare(f).catch(()=>{});
      j.files.push(f);return send(r,200,view(j));
    }
    if(act==='set'){ // small choices: working paper, removed files
      const m=await json(q);if(m.remove){const f=j.files.find(f=>f.id===m.remove);if(f){j.files=j.files.filter(x=>x!==f);E.forget(f);if(j.paper===f.id){j.paperSet=false;j.sheet=''}}}
      if(m.removeAll){for(const f of j.files)E.forget(f);Object.assign(j,{files:[],paper:null,paperSet:false,sheet:''})}
      if(m.paper&&j.files.some(f=>f.id===m.paper&&f.kind==='excel'))Object.assign(j,{paper:m.paper,paperSet:true,sheet:'',raw:null,output:null});
      const was=j.paper;E.sort(j,toolOf(j));if(was!==j.paper){j.sheet='';j.raw=null;j.output=null}store(j);return send(r,200,view(j));
    }
    if(act==='choose'){const m=await json(q);if(!j.raw||!Array.isArray(m.rejected))return no(400,'reload');j.lang=L;work(j,()=>E.choose(j,toolOf(j),m.rejected.map(String)));return send(r,200,view(j))}
    if(act==='run'){
      const m=await json(q),text=String(m.text||'').trim();
      const x=toolOf(j);if(!j.files.length)return no(400,x.needs.paper?'needPaper':'needFile');if(x.needs.paper&&!j.files.some(f=>f.kind==='excel'))return no(400,'needPaper');if(x.needs.evidence&&j.files.length<2)return no(400,'needEvidence');
      j.lang=L;if(typeof m.sheet==='string')j.sheet=m.sheet;if(['saver','balanced','best'].includes(m.mode))j.mode=m.mode;if(typeof m.editFormulas==='boolean')j.editFormulas=m.editFormulas;if(['vi','en'].includes(m.target))j.target=m.target;
      if(!j.result)j.messages=[];if(text||!j.result)j.messages.push({who:'you',text});work(j,()=>E.run(j,x,tools));return send(r,200,view(j));
    }
    no(404,'reload');
  }catch(e){if(process.env.NANH_DEBUG)console.error(e);if(!r.headersSent)send(r,400,{error:e.message})}
});
const show=()=>{if(!process.argv.includes('--no-open'))start('explorer.exe',['http://127.0.0.1:'+PORT])};
server.on('error',e=>{if(e.code==='EADDRINUSE'){console.log('Nanh Kit is already running: http://127.0.0.1:'+PORT);show();setTimeout(()=>process.exit(0),800)}else throw e}).listen(PORT,'127.0.0.1',()=>{console.log('Nanh Kit '+VERSION+' is ready: http://127.0.0.1:'+PORT+'\nKeep this window open while you use it.');show()});
