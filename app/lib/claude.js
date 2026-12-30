// Calls the Claude Code already signed in on this computer: no API key needed.
// Tools, plugins, memory and the long default prompt are off, so each call costs very little.
const{spawn}=require('child_process'),fs=require('fs'),path=require('path'),os=require('os');const{t}=require('../public/i18n');
const bin=()=>[process.env.NANH_CLAUDE,path.join(process.env.APPDATA||'','npm/node_modules/@anthropic-ai/claude-code/bin/claude.exe'),path.join(os.homedir(),'.local/bin/claude.exe'),path.join(os.homedir(),'.local/bin/claude'),...(process.env.PATH||'').split(path.delimiter).flatMap(d=>[path.join(d,'claude.exe'),...(process.platform==='win32'?[]:[path.join(d,'claude')])])].find(p=>p&&fs.existsSync(p));
exports.found=()=>!!bin();
exports.ask=({model,system,content,schema,effort,cwd,job})=>new Promise((ok,no)=>{
  const L=job.lang,b=bin();if(job.cancelled)return no(Error(t(L,'stopped')));if(!b)return no(Error(t(L,'setupClaude')));
  const sys=path.join(cwd,'system-'+Math.random().toString(36).slice(2)+'.txt');fs.writeFileSync(sys,system);
  const a=['-p','--input-format','stream-json','--output-format','stream-json','--verbose','--model',model,'--tools','','--strict-mcp-config','--setting-sources','','--disable-slash-commands','--no-session-persistence','--system-prompt-file',sys,'--json-schema',JSON.stringify(schema)];
  if(effort)a.push('--effort',effort);
  const js=b.endsWith('.js'),p=spawn(js?process.execPath:b,js?[b,...a]:a,{cwd,windowsHide:true});let o='',e='';job.procs.add(p);p.stdout.setEncoding('utf8');p.stderr.setEncoding('utf8');
  const timer=setTimeout(()=>p.kill(),12*60e3),end=()=>{clearTimeout(timer);job.procs.delete(p);fs.rmSync(sys,{force:true})};
  p.stdout.on('data',d=>o+=d);p.stderr.on('data',d=>e+=d);p.stdin.on('error',()=>{});
  p.on('error',()=>{end();no(Error(t(L,'setupClaude')))});
  const bad=m=>/log ?in|logged|authenticat|\b401\b|api key/i.test(m)?t(L,'login'):/limit|\b429\b|quota/i.test(m)?t(L,'limit'):null;
  p.on('close',()=>{end();if(job.cancelled)return no(Error(t(L,'stopped')));
    const r=o.split('\n').map(l=>{try{return JSON.parse(l)}catch{}}).find(l=>l&&l.type==='result');
    if(!r)return no(Error(bad(e)||t(L,'noAnswer',e.trim().slice(0,300))));
    const u=r.usage||{};job.cost+=r.total_cost_usd||0;job.tokens+=(u.input_tokens||0)+(u.cache_creation_input_tokens||0)+(u.cache_read_input_tokens||0)+(u.output_tokens||0);
    let d=r.structured_output;if(!d&&!r.is_error)try{d=JSON.parse(r.result)}catch{}
    if(r.is_error||!d){const m=String(r.result||r.subtype||'');return no(Error((r.is_error&&bad(m))||t(L,'noFinish',m.slice(0,300))))}ok(d)});
  p.stdin.end(JSON.stringify({type:'user',message:{role:'user',content}})+'\n');
});
