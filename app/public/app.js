'use strict';
const $=i=>document.getElementById(i),el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e},on=(e,f)=>{e.onclick=f;return e};
const TOKEN=document.querySelector('meta[name=kit]').content,ls=(k,v)=>{try{return v===undefined?localStorage.getItem(k):localStorage.setItem(k,v)}catch{return null}};
let lang=ls('lang')||(navigator.language.startsWith('vi')?'vi':'en'),kit={tools:[],recent:[]},job=null,busy=0,timer,shown,tab='preview',pv=0,off=new Set(),target='vi',answers={},wasWorking=false,picked=[];
const t=(k,n)=>I18N.t(lang,k,n),tool=()=>kit.tools.find(x=>x.id===job.tool);
const WEB=window.KIT; // set only on the claude.ai page, where the tools run inside the browser
const api=async(p,o={})=>{if(WEB)return WEB.call(p,{post:o.method==='POST',body:o.body,lang});let r;try{r=await fetch('/api/'+p,{...o,headers:{'x-nanh':TOKEN,'x-lang':lang}})}catch{throw Error(t('offline'))}const j=await r.json();if(!r.ok)throw Error(j.error);return j};
const post=(p,b)=>api(p,{method:'POST',body:JSON.stringify(b||{})}),fail=m=>{$('err').hidden=!m;$('err').textContent=m||'';$('warn').hidden=!(m&&!job);if(m&&!job)$('warn').textContent=m};
const attempt=f=>async(...a)=>{try{fail();await f(...a)}catch(e){fail(e.message)}};
const rich=(c,x)=>{const s=el('span',c);x.split('**').forEach((p,i)=>s.append(i%2?el('strong','',p):p));return s};

// Small pictures of what goes in and what comes out
const ART={
'working-paper':'<path class="pg" d="M14 26h50l14 14v66H14z"/><path class="ln" d="M64 26v14h14M24 54h38M24 64h30M24 74h38M24 84h22"/><path class="pg" d="M96 14h110v92H96z"/><path class="hd" d="M96 14h110v18H96z"/><path class="ln" d="M96 50h110M96 68h110M96 87h110M132 14v92M169 14v92"/><path class="ln" d="M104 41h18M104 60h18M104 78h18M104 97h18M140 41h20M177 41h20M140 60h20"/><path class="red" d="M172 53h31v13h-31zM135 71h31v13h-31zM172 71h31v13h-31z"/><path class="tk" d="M178 95l5 6 11-13"/>',
'expense-fluctuation':'<path class="pg" d="M14 14h192v92H14z"/><path class="ln" d="M28 90h82"/><path class="b1" d="M36 58h12v32H36zM64 66h12v24H64zM92 50h12v40H92z"/><path class="b2" d="M48 46h12v44H48zM76 60h12v30H76zM104 30h12v60h-12z"/><path class="ln" d="M134 42h58M134 54h50M134 66h58M134 78h36"/><path class="red" d="M110 18c-12 0-18 7-17 15 1 9 9 13 19 12 11-1 17-8 15-16-2-8-9-12-20-10"/><path class="tk" d="M134 28h30"/>',
'ledger-match':'<path class="pg" d="M14 16h78v88H14zM128 16h78v88h-78z"/><path class="hd" d="M14 16h78v16H14zM128 16h78v16h-78z"/><path class="ln" d="M24 46h26M24 62h26M24 78h26M24 94h26M62 46h20M62 62h20M62 78h20M62 94h20M138 46h26M138 62h26M138 78h26M138 94h26M176 46h20M176 62h20M176 78h20M176 94h20"/><path class="tk" d="M99 46l6 6 14-13M99 62l6 6 14-13M99 94l6 6 14-13"/><path class="red" d="M57 71h30v14H57zM171 71h30v14h-30z"/>',
'translate':'<path class="pg" d="M16 18h68v84H16z"/><path class="ln" d="M26 56h46M26 67h38M26 78h46M26 89h28"/><text class="tx" x="26" y="43">EN</text><path class="pg" d="M136 18h68v84h-68z"/><path class="ln" d="M146 56h46M146 67h38M146 78h46M146 89h28"/><text class="tx v" x="146" y="43">VI</text><path class="tk" d="M94 60h30M114 49l12 11-12 11"/>'};
const picture=id=>{const s=el('span','art');s.innerHTML='<svg viewBox="0 0 220 120" aria-hidden="true">'+(ART[id]||ART['working-paper'])+'</svg>';return s};
function words(){document.documentElement.lang=lang;for(const e of document.querySelectorAll('[data-t]'))e.textContent=t(e.dataset.t);for(const b of document.querySelectorAll('[data-lang]'))b.setAttribute('aria-pressed',b.dataset.lang===lang);$('webNote').hidden=!WEB}
for(const b of document.querySelectorAll('[data-lang]'))b.onclick=()=>{lang=b.dataset.lang;ls('lang',lang);shown=null;words();home0();if(job)draw();if(lmOpen())window.LEDGER.show(lang)};

// A question inside the page, because some places block the browser's own
const sure=(q,yes)=>new Promise(r=>{const d=$('sureBox');$('sureText').textContent=q;$('sureYes').textContent=yes;d.returnValue='';d.onclose=()=>r(d.returnValue==='yes');$('sureYes').onclick=()=>d.close('yes');$('sureNo').onclick=()=>d.close('no');d.showModal()});
if(WEB)WEB.ready.then(ok=>{if(!ok){$('warn').hidden=false;$('warn').textContent=t('accNeed')}});
if(WEB)addEventListener('beforeunload',e=>{if(kit.recent.length||job&&job.files.length||window.LEDGER&&window.LEDGER.dirty())e.preventDefault()});

// Ledger match has its own steps, so it is a view of its own. Its files load when it is first opened
const LM='ledger-match',lmOpen=()=>!$('ledger').hidden;let lmReady;
const script=src=>new Promise((r,x)=>{const s=document.createElement('script');s.src=src;s.onload=r;s.onerror=()=>{s.remove();x(Error(t('ledgerLoad')))};document.body.append(s)});
const ledgerParts=()=>lmReady=lmReady||(async()=>{const v='?v='+(kit.version||'');for(const f of['xlsx.js','engine.js','app.js'])await script('ledger/'+f+v);script('ledger/exceljs.js'+v).then(()=>script('ledger/book.js'+v)).catch(()=>{})})().catch(e=>{lmReady=null;throw e});
async function openLedger(){closeSrc();clearTimeout(timer);await ledgerParts();job=null;$('kit').hidden=$('tool').hidden=true;$('ledger').hidden=false;$('warn').hidden=true;document.title=t('ledgerName')+' - Nanh Kit';if(location.hash!=='#'+LM)history.pushState(null,'','#'+LM);window.LEDGER.show(lang);scrollTo(0,0)}
const ledgerCard=()=>({id:LM,name:{[lang]:t('ledgerName')},blurb:{[lang]:t('ledgerBlurb')},add:{[lang]:t('ledgerAdd')},get:{[lang]:t('ledgerGet')},open:openLedger});
function home0(){
  $('tray').replaceChildren(...[...kit.tools,...(WEB?[ledgerCard()]:[])].map(x=>{const b=el('button','box'),d=el('span','io');for(const[k,v]of[['youAdd',x.add],['youGet',x.get]])d.append(el('span','k',t(k)),el('span','',v[lang]));b.append(picture(x.id),el('strong','nm',x.name[lang]),el('span','bl',x.blurb[lang]),d,el('span','go',t('begin')));return on(b,attempt(async()=>{if(x.open)return x.open();job=await post('jobs',{tool:x.id});enter()}))}));
  $('recentBox').hidden=!kit.recent.length;
  $('recent').replaceChildren(...kit.recent.map(r=>{const l=el('li'),b=el('button','openit'),x=kit.tools.find(q=>q.id===r.tool);b.append(el('b','',r.name),el('span','',x?x.name[lang]:''),el('span','',t(r.state)),el('span','',new Date(r.created).toLocaleString(lang,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})));
    on(b,attempt(async()=>{job=await api('jobs/'+r.id);enter()}));const d=on(el('button','link',t('del')),attempt(async()=>{await post(`jobs/${r.id}/delete`);await load()}));d.setAttribute('aria-label',t('del')+' '+r.name);l.append(b,d);return l}));
  const w=[!kit.claude&&t('setupClaude'),!kit.office&&t('setupOffice')].filter(Boolean);if(kit.version&&!job){$('warn').hidden=!w.length;$('warn').textContent=w.join(' ')}
}
const load=async()=>{kit=await api('kit');home0()};
function enter(){closeSrc();$('kit').hidden=$('ledger').hidden=true;$('tool').hidden=false;$('warn').hidden=true;info();$('text').value='';shown=null;tab='preview';pv=0;off=new Set();answers={};wasWorking=job.state==='working';if(location.hash!=='#'+job.id)history.pushState(null,'','#'+job.id);if(job.error)fail(job.error);else fail();draw();if(wasWorking)poll();scrollTo(0,0)}
function leave(){closeSrc();clearTimeout(timer);job=null;$('tool').hidden=$('ledger').hidden=true;$('kit').hidden=false;document.title='Nanh Kit';fail();load().catch(e=>fail(e.message))}
$('back').onclick=$('ledgerBack').onclick=$('home').onclick=()=>{if(job||lmOpen())history.pushState(null,'',location.pathname);leave()};
onpopstate=()=>go();const go=attempt(async()=>{const id=location.hash.slice(1);if(!id)return leave();if(WEB&&id===LM)return openLedger();try{job=await api('jobs/'+id);enter()}catch(e){history.replaceState(null,'',location.pathname);leave()}});
$('clear').onclick=attempt(async()=>{if(!await sure(t('clearAsk'),t('del')))return;await post('clear');if(window.LEDGER)window.LEDGER.clear();else try{localStorage.removeItem('lm.companies')}catch{}history.replaceState(null,'',location.pathname);leave()});

// Files and folders: buttons, drop anywhere, or paste. entry = {file, from: folder path}
const info=m=>{$('info').hidden=!m;$('info').textContent=m||''};
const junk=n=>/^(\.|~\$|Thumbs\.db|desktop\.ini)/i.test(n);
async function add(list,folder){
  if(lmOpen())return window.LEDGER.add(list.map(e=>e.file).filter(f=>!junk(f.name)));
  if(!job){$('warn').hidden=false;$('warn').textContent=t('pickFirst');return}if(job.state==='working'||busy)return;
  list=list.filter(e=>!junk(e.file.name)&&!e.from.split('/').some(p=>p&&junk(p)));if(!list.length)return info(folder?t('emptyFolder'):'');
  if(list.length>100&&!await sure(t('manyAsk',list.length),t('addFiles')))return;
  fail();info();busy++;draw();const id=job.id,bad=[],q=[...list];
  await Promise.all([1,2,3,4].map(async()=>{while(q.length){const{file,from}=q.shift();try{if(file.size>80e6)throw Error(t('tooBig',file.name));const v=await api(`jobs/${id}/file?name=${encodeURIComponent(file.name)}&from=${encodeURIComponent(from)}`,{method:'POST',body:file});if(job&&job.id===id&&v.files.length>=job.files.length){job=v;draw()}}catch(e){bad.push([file.name,e.message])}}}));
  busy--;if(!job||job.id!==id)return;try{job=await post(`jobs/${id}/set`)}catch(e){fail(e.message)}draw();
  if(bad.length===1)info(bad[0][1]);else if(bad.length)info(t('skipped',{n:bad.length,l:bad.slice(0,6).map(b=>b[0]).join(', ')+(bad.length>6?'…':'')}));
}
const up=p=>p.split('/').slice(0,-1).join('/');
$('addFiles').onclick=()=>$('pick').click();$('addFolder').onclick=()=>$('pickDir').click();
$('pick').onchange=()=>{const f=[...$('pick').files];$('pick').value='';add(f.map(file=>({file,from:''})))};
$('pickDir').onchange=()=>{const f=[...$('pickDir').files];$('pickDir').value='';add(f.map(file=>({file,from:up(file.webkitRelativePath||'')})),true)};
let depth=0;const isFiles=e=>e.dataTransfer&&[...e.dataTransfer.types].includes('Files'),veil=v=>$('veil').hidden=!(v&&(lmOpen()||job&&job.state!=='working'));
addEventListener('dragenter',e=>{if(isFiles(e)){e.preventDefault();depth++;veil(true)}});addEventListener('dragover',e=>{if(isFiles(e))e.preventDefault()});addEventListener('dragleave',()=>{if(--depth<=0){depth=0;veil(false)}});
addEventListener('drop',async e=>{if(!isFiles(e))return;e.preventDefault();depth=0;veil(false);const es=[...e.dataTransfer.items].map(i=>i.webkitGetAsEntry&&i.webkitGetAsEntry()).filter(Boolean),plain=[...e.dataTransfer.files],out=[];
  const walk=async(n,from)=>{if(n.isFile)out.push({file:await new Promise((r,x)=>n.file(r,x)),from});else{const rd=n.createReader(),at=(from?from+'/':'')+n.name;for(;;){const l=await new Promise((r,x)=>rd.readEntries(r,x));if(!l.length)break;for(const c of l)await walk(c,at)}}};
  try{for(const n of es)await walk(n,'')}catch(x){if(!out.length&&job)return fail(x.message)}add(es.length?out:plain.map(file=>({file,from:''})),es.some(n=>n.isDirectory))});
addEventListener('paste',e=>{const f=[...(e.clipboardData?.files||[])];if(f.length){e.preventDefault();add(f.map(file=>({file,from:''})))}});
$('removeAll').onclick=()=>set({removeAll:true})();

// Run and chat
for(const b of document.querySelectorAll('[data-to]'))b.onclick=()=>{target=b.dataset.to;draw()};
// Keep a phone's screen on while Claude works, where the browser allows it
let lock=null;const awake=async()=>{try{if(!lock)lock=await navigator.wakeLock.request('screen');lock.onrelease=()=>lock=null}catch{}},rest=()=>{try{lock&&lock.release()}catch{}lock=null};
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&job&&job.state==='working')awake()});
const run=attempt(async text=>{info();off=new Set();job=await post(`jobs/${job.id}/run`,{text,sheets:picked,mode:$('mode').value,editFormulas:$('formulas').checked,target,resume:!!job.again});$('text').value='';answers={};wasWorking=true;awake();draw();poll()});
$('go').onclick=()=>run($('text').value);$('text').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();if(!$('go').disabled)$('go').click()}};
$('stop').onclick=attempt(()=>post(`jobs/${job.id}/stop`));
$('qs').onsubmit=e=>{e.preventDefault();const s=job.result.questions.map((q,i)=>answers[i]&&answers[i].trim()?q.q+' '+answers[i].trim():'').filter(Boolean).join('\n');if(s)run(s)};
function poll(){clearTimeout(timer);const id=job.id;timer=setTimeout(async()=>{if(!job||job.id!==id)return;try{const v=await api('jobs/'+id);if(!job||job.id!==id)return;job=v;if(v.state!=='working'){rest();if(v.error)fail(v.error);document.title=v.error?'Nanh Kit':t('done')+' – Nanh Kit'}draw();if(v.state==='working')poll()}catch(e){fail(e.message);if(job)poll()}},900)}
const set=b=>attempt(async()=>{job=await post(`jobs/${job.id}/set`,b);shown=null;info();draw()});

// Any number of sheets can be ticked; ticking none leaves the choice to the tool
function sheetState(){
  const x=tool(),stay=job.state==='working'||busy>0,[none,...rows]=$('sheetList').children;if(!none)return;
  none.firstChild.checked=!picked.length;for(const r of rows)r.firstChild.checked=picked.includes(r.dataset.name);for(const i of $('sheetList').querySelectorAll('input'))i.disabled=stay;
  const names=picked.map(n=>n.trim());$('sheet').textContent=!names.length?t(x.translate?'allSheets':'auto'):names.length===1?names[0]:t('sheetsN',{n:names.length,l:names.slice(0,3).join(', ')+(names.length>3?'…':'')});
  $('sheetNote').hidden=names.length<2||x.translate;$('sheetNote').textContent=t('sheetsNote');
}
function draw(){
  if(!job||!kit.tools.length)return;const x=tool(),w=job.state==='working',done=!!job.result,stay=w||busy>0;
  $('name').textContent=x.name[lang];$('blurb').textContent=x.blurb[lang];
  $('desk').classList.toggle('wide',w||done);$('desk').classList.toggle('has',job.files.length>0);$('out').hidden=!(w||done);
  $('addFiles').textContent=t(busy?'adding':'addFiles');for(const i of['addFiles','addFolder','removeAll'])$(i).disabled=stay;
  const excels=job.files.filter(f=>f.kind==='excel').length,others=job.files.length-excels,need=x.needs.paper?[['haveExcel',excels>0,1],['haveDocs',others>0||excels>1,x.needs.evidence]]:[['haveAny',job.files.length>0,1]],missing=need.find(n=>n[2]&&!n[1]);
  $('needs').replaceChildren(...need.map(([k,ok,must])=>{const l=el('li',ok?'ok':'',t(k)+(must?'':' ('+t('optional')+')'));return l}));
  $('fhead').hidden=!job.files.length;$('count').textContent=job.files.length===1?t('count1'):t('count',job.files.length);
  $('files').replaceChildren(...[...job.files].sort((a,b)=>(b.id===job.paper)-(a.id===job.paper)||((a.from||'')+a.name).localeCompare((b.from||'')+b.name)).map(f=>{const l=el('li',f.id===job.paper?'paper':''),nm=el('span','nm',f.name);if(f.from)nm.append(el('small','',f.from));l.append(el('span','ic '+f.kind,{excel:'XLS',pdf:'PDF',word:'DOC',text:'TXT',jpg:'IMG',png:'IMG'}[f.kind]),nm);
    if(f.kind==='excel'&&!x.translate&&excels>1&&f.id!==job.paper){const u=on(el('button','link',t('usePaper')),set({paper:f.id}));u.disabled=stay;l.append(u)}else if(!x.translate)l.append(el('span','tag',t(f.id===job.paper?'isPaper':'evidence')));
    const r=on(el('button','x','×'),set({remove:f.id}));r.disabled=stay;r.title=t('remove');r.setAttribute('aria-label',t('remove')+' '+f.name);l.append(r);return l}));
  $('tips').hidden=done||w;$('tips').replaceChildren(el('span','note',t('examples')),...x.tips[lang].map(s=>on(el('button','',s),()=>{const v=$('text').value.trim();if(!v.includes(s))$('text').value=v?v+'\n'+s:s;$('text').focus()})));
  const key=lang+job.id+job.paper+job.sheets.map(q=>q.name).join('|')+job.tool;if($('sheet').dataset.k!==key){const same=$('sheet').dataset.j===job.id+job.paper;if(!same){picked=[...job.sheet];$('sheetMenu').open=false}$('sheet').dataset.k=key;$('sheet').dataset.j=job.id+job.paper;picked=picked.filter(n=>job.sheets.some(q=>q.name===n));
    const row=(name,on,f)=>{const l=el('label'),i=el('input');i.type='checkbox';i.checked=on;i.onchange=()=>f(i);l.append(i,el('span','',name));return l};
    $('sheetList').replaceChildren(row(t(x.translate?'allSheets':'auto'),!picked.length,()=>{picked=[];sheetState()}),...job.sheets.map(q=>{const l=row(q.name.trim()+(q.hidden?' ('+t('hiddenSheet')+')':''),picked.includes(q.name),i=>{picked=job.sheets.map(s=>s.name).filter(n=>n===q.name?i.checked:picked.includes(n));sheetState()});l.dataset.name=q.name;return l}))}
  sheetState();
  if($('mode').dataset.k!==job.id+job.tool){$('mode').dataset.k=job.id+job.tool;$('mode').value=job.mode;$('formulas').checked=job.editFormulas;target=job.target}
  $('sheetBox').hidden=!job.sheets.length;$('fBox').hidden=x.translate;$('targetBox').hidden=!x.translate;for(const i of['mode','formulas'])$(i).disabled=stay;for(const b of document.querySelectorAll('[data-to]')){b.disabled=stay;b.setAttribute('aria-pressed',b.dataset.to===target);b.setAttribute('aria-checked',b.dataset.to===target)}
  $('chat').replaceChildren(...job.messages.filter((m,i,l)=>m.text&&(done||w)&&!(done&&!w&&i===l.length-1&&m.who==='kit')).map(m=>el('div','msg '+m.who,m.text)));$('chat').lastChild?.scrollIntoView?.({block:'nearest'});
  $('tlabel').textContent=t(done?'chat':'note');$('text').placeholder=t(done?'chatHint':'noteHint');
  $('go').textContent=t(busy?'adding':w?'working':job.again?'again':done?'send':'run');$('go').disabled=stay||!!missing;$('why').textContent=stay?'':missing?t({haveExcel:'needPaper',haveDocs:'needEvidence',haveAny:'needFile'}[missing[0]]):done?'':x.time[lang];$('stop').hidden=!w;
  $('spend').textContent=job.tokens?t('spend',{k:Math.max(1,Math.round(job.tokens/1000)),c:job.cost.toFixed(2)}):'';
  const Q=done&&!w?job.result.questions:[],k=lang+job.id+(job.result?.version||'')+Q.length;$('qs').hidden=!Q.length;
  if($('qs').dataset.k!==k){$('qs').dataset.k=k;answers={};const send=el('button','second',t('sendAnswers'));$('qs').replaceChildren(el('h3','',t('questions')),...Q.map((q,i)=>{const d=el('div'),p=el('div','pick'),n=el('input');n.placeholder=t('answerHint');n.setAttribute('aria-label',q.q);n.oninput=()=>{answers[i]=n.value;for(const b of p.children)b.setAttribute('aria-pressed',b.textContent===n.value)};for(const o of q.options){const b=on(el('button','',o),()=>{n.value=n.value===o?'':o;n.oninput()});b.type='button';b.setAttribute('aria-pressed','false');p.append(b)}d.append(el('p','',q.q),p,n);return d}),send)}
  const o=$('out');if(w){closeSrc();shown=null;const l=el('ul','steps');l.append(...job.steps.map(q=>el('li','',q.text)));o.replaceChildren(el('h3','',t('working')),l,el('p','note',t('seconds',Math.max(0,Math.round((job.now-job.started)/1000)))),el('p','note',job.live?t('live',job.live.toLocaleString(lang)):t('thinking')))}
  else if(done&&shown!==job.result.version+lang){shown=job.result.version+lang;result()}
}
// The document page beside the number it proves
let src=null,zoom=1,opener=null;
const closeSrc=()=>{if(!src)return;src=null;$('src').hidden=true;document.body.classList.remove('reading');for(const e of document.querySelectorAll('.now'))e.classList.remove('now');if(opener&&opener.isConnected)opener.focus();opener=null};
const sizeIt=()=>{const i=$('srcPage').firstElementChild;if(i&&i.classList.contains('sheet'))i.style.width=zoom*100+'%';$('zOut').disabled=zoom<=1;$('zIn').disabled=zoom>=3};
async function openSrc(i,k=0,page){
  const C=job.result.changes,c=C[i];if(!c)return;if(!src){opener=document.activeElement;zoom=1}const me=src={i,k},r=c.refs[k],id=job.id;
  $('src').hidden=false;document.body.classList.add('reading');for(const e of document.querySelectorAll('[data-w]'))e.classList.toggle('now',e.dataset.w===c.where);document.querySelector('#out .now')?.scrollIntoView({block:'nearest',inline:'nearest'});
  $('srcCell').textContent=c.where+': '+(isFinite(c.after)&&c.after.trim()?(+c.after).toLocaleString('en-US',{maximumFractionDigits:10}):c.after||t('empty'));$('srcWhy').textContent=t('before')+': '+(c.before||t('empty'))+(c.why?'. '+c.why:'');
  $('srcDocs').replaceChildren(...c.refs.map((q,n)=>{const b=on(el('button','',q.name),()=>openSrc(i,n));b.setAttribute('aria-pressed',n===k);return b}));
  $('chNo').textContent=(i+1)+' / '+C.length;$('chPrev').disabled=i<1;$('chNext').disabled=i>=C.length-1;for(const b of['pgPrev','pgNext','zIn','zOut'])$(b).disabled=true;$('pgNo').textContent='';$('srcClose').setAttribute('aria-label',t('srcClose'));
  const P=$('srcPage'),say=(m,cls)=>{$('srcSeen').textContent=m;$('srcSeen').className=cls||''};
  if(!r){say(t('srcNone')+(c.source?' '+c.source:''));P.replaceChildren();return}
  if(!page||page===r.page)say(r.seen?t('srcSeen',r.quote):t('srcNot'),r.seen?'yes':'no');else say(t('srcOther',r.page));
  P.replaceChildren(el('p','note',t('srcLoading')));
  try{
    const d=await api(`jobs/${id}/page?file=${r.id}&p=${page||r.page}&find=${encodeURIComponent(c.after)}`);if(src!==me)return;
    if(d.image){const s=el('div','sheet'),im=el('img');im.alt=t('srcAlt',{f:d.name,p:d.page});im.onload=()=>{const m=s.querySelector('.mark');P.scrollTop=m?Math.max(0,m.offsetTop-P.clientHeight/3):0};im.src=d.image;s.append(im);for(const[x,y,w,h]of d.marks||[]){const m=el('i','mark');m.style.cssText=`left:${x*100}%;top:${y*100}%;width:${w*100}%;height:${h*100}%`;s.append(m)}P.replaceChildren(s);sizeIt()}
    else P.replaceChildren(el('pre','',d.text||t('noPreview')));
    $('pgNo').textContent=t('pageOf',{n:d.page,m:d.pages});$('pgPrev').disabled=d.page<=1;$('pgNext').disabled=d.page>=d.pages;$('pgPrev').onclick=()=>openSrc(i,k,d.page-1);$('pgNext').onclick=()=>openSrc(i,k,d.page+1);
  }catch(e){if(src===me)P.replaceChildren(el('p','err',e.message))}
}
for(const[b,k]of[['pgPrev','pagePrev'],['pgNext','pageNext'],['zIn','zoomIn'],['zOut','zoomOut']])$(b).onfocus=$(b).onpointerenter=()=>$(b).setAttribute('aria-label',$(b).title=t(k));
$('srcClose').onclick=closeSrc;$('chPrev').onclick=()=>openSrc(src.i-1);$('chNext').onclick=()=>openSrc(src.i+1);$('zIn').onclick=()=>{zoom=Math.min(3,zoom+.5);sizeIt()};$('zOut').onclick=()=>{zoom=Math.max(1,zoom-.5);sizeIt()};
addEventListener('keydown',e=>{if(e.key==='Escape'&&src&&!document.querySelector('dialog[open]'))closeSrc()});
function result(){
  closeSrc();
  const r=job.result,o=$('out'),x=tool(),tabs=el('div','tabs'),pane=el('div'),act=(n,a)=>attempt(()=>post(`jobs/${job.id}/${a}?n=${n}`)),LIMIT=400;if(pv>=r.outputs.length)pv=0;
  const files=r.outputs.map((f,n)=>{const d=el('div','file1');d.append(el('h3','',f.file),on(el('button','go',t(WEB?'download':'open')),act(n,'open')));if(!WEB)d.append(on(el('button','second',t('folder')),act(n,'folder')));if(!x.translate&&r.changes.length+r.boxes.length){const l=el('label','tickbox trail'),i=el('input'),s=el('span','',t('trail'));i.type='checkbox';i.id='trail';i.checked=!!r.trail;s.append(el('small','',t('trailNote')));i.onchange=attempt(async()=>{i.disabled=true;job=await post(`jobs/${job.id}/choose`,{rejected:[...off],trail:i.checked});draw();poll()});l.append(i,s);d.append(l)}return d});
  const head=[...files];if(r.understood){const u=el('p','und');u.append(el('strong','',t('understood')+': '),r.understood);head.push(u)}head.push(el('p','sum',r.summary));if(r.changes.length||r.boxes.length||!x.translate)head.push(el('p','note',t(r.untouched?'safe':'unsafe')));
  const count=r.changes.length+r.boxes.length,L=[['preview',t('preview')],['changes',`${t('changes')} (${count})`],['issues',`${t('check')} (${r.issues.length})`]].filter(q=>q[0]!=='changes'||!x.translate||count);
  const can=r.canChoose!==false;off=new Set([...r.changes,...r.boxes].filter(c=>c.kept===false).map(c=>c.id));const first=[...off].sort().join();
  const show=k=>{tab=k;[...tabs.children].forEach((b,i)=>b.setAttribute('aria-selected',L[i][0]===k));pane.replaceChildren();
    if(k==='preview'){const grids=r.grids||(r.grid?[{sheet:r.sheet,...r.grid}]:[]);for(const G of grids){const s=el('div','scroll grid'),T=el('table'),H=T.createTHead(),fmt=v=>typeof v==='number'?v.toLocaleString('en-US',{maximumFractionDigits:2}):v;const h0=H.insertRow();h0.append(el('th','',''),...G.cols.map(c=>el('th','',c)));const y=T.createTBody();
      for(const[list,cls]of[[G.heads,'hd'],[G.rows,'']])for(const w of list){const z=y.insertRow();z.className=cls;z.append(el('th','',w.n));for(const q of w.cells){const[v,was,f]=q;const d=z.insertCell();d.textContent=fmt(v);if(typeof v==='number')d.className='num';if(f)d.classList.add('fx');if(was){const k=r.changes.findIndex(c=>c.where===G.sheet+'!'+G.cols[w.cells.indexOf(q)]+w.n);d.classList.add('ch');d.title=t('before')+': '+(was.trim()||t('empty'));if(k>=0&&r.changes[k].refs){d.dataset.w=r.changes[k].where;d.tabIndex=0;d.setAttribute('role','button');d.setAttribute('aria-label',r.changes[k].where+' '+d.textContent+'. '+t('srcOpen'));d.onclick=()=>openSrc(k);d.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openSrc(k)}}}}}}
      s.append(T);pane.append(el('h4','',t('gridTitle')+(grids.length>1?': '+G.sheet:'')));if(G===grids[0])pane.append(el('p','note',t('gridNote')));pane.append(s);if(G.more)pane.append(el('p','note',t('more',G.more)));}if(grids.length&&!WEB)pane.append(el('h4','',t('fullSheet')));
      const f=r.outputs[pv];if(r.outputs.length>1){const s=el('select');s.setAttribute('aria-label',t('preview'));r.outputs.forEach((q,i)=>s.append(new Option(q.file,i)));s.value=pv;s.onchange=()=>{pv=+s.value;show('preview')};const b=el('div','rowbar');b.append(s);pane.append(b)}
      if(f.preview){const i=el('iframe');i.title=t('preview')+' '+f.file;i.src=`/api/jobs/${job.id}/preview?n=${pv}&t=${TOKEN}&v=${r.version}#navpanes=0&view=FitH`;pane.append(i)}else if(!WEB||!grids.length)pane.append(el('p','',t('noPreview')))}
    if(k==='changes'){if(!count)pane.append(el('p','',t('noChanges')));const bar=el('div','rowbar'),ap=el('button','second',t('apply'));ap.disabled=true;ap.onclick=attempt(async()=>{job=await post(`jobs/${job.id}/choose`,{rejected:[...off]});draw();poll()});if(count&&can){bar.append(el('span','note',t('unsaved')),ap);pane.append(bar)}
      const keep=(c,row)=>{const i=el('input');i.type='checkbox';i.checked=!off.has(c.id);i.disabled=!can;i.setAttribute('aria-label',t('keep')+' '+(c.where||c.id));row.classList.toggle('off',!i.checked);i.onchange=()=>{i.checked?off.delete(c.id):off.add(c.id);row.classList.toggle('off',!i.checked);ap.disabled=[...off].sort().join()===first};return i};
      for(const c of r.boxes){const d=el('div','tb'),a=el('div'),b=el('div');a.append(el('strong','',t('before')+(c.at?' ('+t('near',c.at)+')':'')+'\n'),rich('was',c.before));b.append(el('strong','',t('after')+'\n'),rich('',c.after));d.append(keep(c,d),a,b);pane.append(d)}
      if(r.changes.length){const s=el('div','scroll'),T=el('table'),h=T.createTHead().insertRow(),cols=['keep','cell','before','after',...(x.translate?[]:['why','source'])];for(const n of cols)h.append(el('th','',t(n)));const y=T.createTBody();for(const c of r.changes.slice(0,LIMIT)){const z=y.insertRow();z.insertCell().append(keep(c,z));for(const n of cols.slice(1)){const d=z.insertCell();d.textContent=n==='cell'?c.where:n==='before'||n==='after'?c[n]||t('empty'):c[n];d.className=n==='cell'?'c':n==='before'?'was':'';if(n==='cell')d.dataset.w=c.where;if(n==='source'&&c.refs&&c.refs.length)d.replaceChildren(...c.refs.map((q,m)=>on(el('button','link',t('srcBtn',{f:q.name,p:q.page})),()=>openSrc(r.changes.indexOf(c),m))))}}s.append(T);pane.append(s);if(r.changes.length>LIMIT)pane.append(el('p','note',t('more',r.changes.length-LIMIT)))}}
    if(k==='issues'){if(!r.issues.length)pane.append(el('p','',t('noIssues')));else{const rank={high:0,medium:1,low:2},I=[...r.issues].sort((a,b)=>rank[a.level]-rank[b.level]),b=el('div','rowbar'),c=el('button','second',t('copy'));c.onclick=()=>navigator.clipboard.writeText(I.map(i=>`${i.where}\n${i.problem}\n${t('suggested',i.fix)}`).join('\n\n')).then(()=>c.textContent=t('copied'));b.append(c);pane.append(b);
      for(const i of I){const d=el('div','issue '+i.level),p=el('p');p.append(el('strong','',i.where),el('span','lv',t(i.level)));d.append(p,el('p','',i.problem),el('p','note',t('suggested',i.fix)));pane.append(d)}}}};
  for(const[k,n]of L){const b=on(el('button','',n),()=>show(k));b.setAttribute('role','tab');tabs.append(b)}tabs.setAttribute('role','tablist');
  o.replaceChildren(...head,tabs,pane);show(L.some(q=>q[0]===tab)?tab:'preview');
}
words();load().then(()=>location.hash&&go()).catch(e=>fail(e.message));
