// What the page can ask for. Used by the app on a laptop (server.js) and by the website (web/main.js).
const fs=require('fs'),path=require('path'),crypto=require('crypto'),E=require('./engine'),{t}=require('../public/i18n'),claude=require('./claude');
const MAX=80e6;
module.exports=({tools,version:VERSION,host})=>{
const toolOf=j=>tools.find(x=>x.id===j.tool),jobs=new Map();
const KEEP=['id','tool','lang','state','files','paper','paperSet','sheet','sheetUsed','sheetsUsed','rawBy','mode','editFormulas','trail','target','messages','raw','facts','rejected','left','result','output','outHash','suffix','bookId','cost','tokens','error','created'];
const store=j=>{if(!j.files.length)return;const o={};for(const k of KEEP)o[k]=j[k];try{fs.writeFileSync(path.join(j.dir,'job.json'),JSON.stringify(o))}catch{}};
for(const id of fs.readdirSync(E.JOBS)){const dir=path.join(E.JOBS,id),f=path.join(dir,'job.json');try{const j=JSON.parse(fs.readFileSync(f,'utf8'));Object.assign(j,{dir,steps:[],procs:new Set()});if(j.state==='working'){j.state=j.result?'done':'ready';j.error=t(j.lang,'restart')}jobs.set(id,j)}catch{fs.rmSync(dir,{recursive:true,force:true})}}
const view=j=>{const f=j.files.find(f=>f.id===j.paper);return{id:j.id,tool:j.tool,state:j.state,steps:j.steps.slice(-9),messages:j.messages,result:j.result,error:j.error,cost:j.cost,tokens:j.tokens,again:!!j.again,live:j.live||0,files:j.files.map(({id,name,kind,from})=>({id,name,kind,from})),paper:j.paper,sheets:f?E.open(f).sheets.map(s=>({name:s.name,hidden:s.hidden})):j.tool==='translate'&&j.files.filter(f=>f.kind==='excel').length===1?E.open(j.files.find(f=>f.kind==='excel')).sheets.map(s=>({name:s.name,hidden:s.hidden})):[],sheet:[].concat(j.sheet||[]).filter(Boolean),sheetUsed:j.sheetUsed,mode:j.mode,target:j.target,editFormulas:j.editFormulas,started:j.started,now:Date.now()}};
const work=(j,fn)=>{Object.assign(j,{state:'working',error:null,again:false,live:0,cancelled:false,steps:[],started:Date.now()});store(j);fn().then(()=>{j.state='done';if(j.left){j.error=j.left;j.again=true}}).catch(e=>{j.state=j.result?'done':'ready';j.error=e.message;j.again=!j.cancelled&&!e.final&&!!(j.asked||j.left);for(const p of j.procs)p.kill();if(process.env.NANH_DEBUG)console.error(e)}).finally(()=>store(j))};
const drop=j=>{jobs.delete(j.id);for(const f of j.files)E.forget(f);fs.rmSync(j.dir,{recursive:true,force:true})};

// body(max, message) gives the raw bytes that were sent
return async({parts:[what,id,act],post,q,lang:L,body})=>{
  const reply=(code,data,type)=>({code,data,type}),no=(c,k,n)=>reply(c,{error:t(L,k,n)}),json=async()=>JSON.parse((await body(2e5,'Too large')).toString()||'{}');
  try{
    if(what==='kit')return reply(200,{version:VERSION,claude:claude.found(),office:host.office,tools:tools.map(({id,mark,name,blurb,add,get,time,tips,needs,translate,editFormulas})=>({id,mark,name,blurb,add,get,time,tips,needs,translate:!!translate,editFormulas})),recent:[...jobs.values()].filter(j=>j.files.length).sort((a,b)=>b.created-a.created).slice(0,8).map(j=>({id:j.id,tool:j.tool,state:j.state,created:j.created,files:j.files.length,name:(j.files.find(f=>f.id===j.paper)||j.files[0]).name}))});
    if(what==='clear'&&post){if([...jobs.values()].some(j=>j.state==='working'))return no(409,'clearBusy');for(const j of[...jobs.values()])drop(j);for(const d of[E.JOBS,E.CACHE])for(const f of fs.readdirSync(d))fs.rmSync(path.join(d,f),{recursive:true,force:true});return reply(200,{ok:1})}
    if(what==='jobs'&&!id&&post){const{tool}=await json(),x=tools.find(x=>x.id===tool);if(!x)return no(400,'pickFirst');const k=crypto.randomBytes(8).toString('hex'),dir=path.join(E.JOBS,k);fs.mkdirSync(dir);const j={id:k,tool:x.id,lang:L,dir,state:'ready',steps:[],messages:[],files:[],procs:new Set(),cost:0,tokens:0,mode:'balanced',sheet:[],target:'vi',editFormulas:x.editFormulas,created:Date.now()};jobs.set(k,j);return reply(200,view(j))}
    const j=jobs.get(id);if(!j)return no(404,'ended');
    if(!act)return reply(200,view(j));
    const n=+q.get('n')||0,out=j.result&&j.result.outputs[n];
    if(act==='preview'){const f=out&&out.preview&&path.join(j.dir,out.preview);return f&&fs.existsSync(f)?reply(200,fs.readFileSync(f),'application/pdf'):no(404,'noPreview')}
    if(act==='page'){const f=j.files.find(f=>f.id===q.get('file'));if(!f||!fs.existsSync(f.path))return no(404,'srcGone');return reply(200,await E.page(f,+q.get('p')||1,q.get('find')||''))}
    if(!post)return no(405,'reload');
    if(act==='stop'){j.cancelled=true;for(const p of j.procs)p.kill();return reply(200,{ok:1})}
    if(act==='open'||act==='folder'){if(!out||!fs.existsSync(out.path))return no(404,'moved');await host[act](out,L);return reply(200,{ok:1})}
    if(j.state==='working')return no(409,'busy');
    if(act==='delete'){drop(j);return reply(200,{ok:1})}
    if(act==='file'){
      let name=path.basename(q.get('name')||'file').replace(/[<>:"|?*\x00-\x1f]/g,'_');const b=await body(MAX,t(L,'tooBig',name)),kind=E.sniff(b,name);
      if(kind==='old')return no(400,/\.xls$/i.test(name)?'oldXls':'badType',name);if(!kind)return no(400,'badType',name);
      const hash=crypto.createHash('sha256').update(b).digest('hex');const from=String(q.get('from')||'').split(/[\\/]/).filter(p=>p&&p!=='.'&&p!=='..').join('/').replace(/[<>:"|?*\x00-\x1f]/g,'_').slice(0,200),label=()=>(from?from+'/':'')+name,has=()=>j.files.some(f=>f.label===label());if(j.files.some(f=>f.hash===hash&&f.label===label()))return reply(200,view(j));
      const e=path.extname(name),stem=e?name.slice(0,-e.length):name;for(let i=2;has();i++)name=stem+' ('+i+')'+e;
      const f={id:crypto.randomBytes(6).toString('hex'),name,from,label:label(),kind,hash};f.path=path.join(j.dir,'f'+f.id);fs.writeFileSync(f.path,b);
      if(kind==='excel')try{E.open(f)}catch{fs.rmSync(f.path);return no(400,'badType',name)}else E.prepare(f).catch(()=>{});
      j.files.push(f);return reply(200,view(j));
    }
    if(act==='set'){ // small choices: working paper, removed files
      const m=await json();if(m.remove){const f=j.files.find(f=>f.id===m.remove);if(f){j.files=j.files.filter(x=>x!==f);E.forget(f);if(j.paper===f.id){j.paperSet=false;j.sheet=[]}}}
      if(m.removeAll){for(const f of j.files)E.forget(f);Object.assign(j,{files:[],paper:null,paperSet:false,sheet:[]})}
      if(m.paper&&j.files.some(f=>f.id===m.paper&&f.kind==='excel'))Object.assign(j,{paper:m.paper,paperSet:true,sheet:[],raw:null,output:null});
      const was=j.paper;E.sort(j,toolOf(j));if(was!==j.paper){j.sheet=[];j.raw=null;j.output=null}store(j);return reply(200,view(j));
    }
    if(act==='choose'){const m=await json();if(!j.raw||!Array.isArray(m.rejected))return no(400,'reload');j.lang=L;if(typeof m.trail==='boolean')j.trail=m.trail;j.asked=false;work(j,()=>E.choose(j,toolOf(j),m.rejected.map(String)));return reply(200,view(j))}
    if(act==='run'){
      const m=await json(),text=String(m.text||'').trim();
      const x=toolOf(j);if(!j.files.length)return no(400,x.needs.paper?'needPaper':'needFile');if(x.needs.paper&&!j.files.some(f=>f.kind==='excel'))return no(400,'needPaper');if(x.needs.evidence&&j.files.length<2)return no(400,'needEvidence');
      j.lang=L;if(Array.isArray(m.sheets))j.sheet=[...new Set(m.sheets.map(String))].slice(0,200);if(['saver','balanced','best'].includes(m.mode))j.mode=m.mode;if(typeof m.editFormulas==='boolean')j.editFormulas=m.editFormulas;if(['vi','en'].includes(m.target))j.target=m.target;
      j.plain=!!m.resume;j.asked=true;if(!j.result&&!m.resume)j.messages=[];if(text||!j.result&&!m.resume)j.messages.push({who:'you',text});work(j,()=>E.run(j,x,tools));return reply(200,view(j));
    }
    return no(404,'reload');
  }catch(e){if(process.env.NANH_DEBUG)console.error(e);return reply(400,{error:e.message})}
};
};
