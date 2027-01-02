// The claude.ai page: asks Claude with the account of the person who has the page open. No key.
const{t}=require('../app/public/i18n'),crypto=require('crypto');
const MODEL={haiku:['claude-haiku-5-5','quick'],sonnet:['claude-sonnet-5-6','default']},FULL=1.15e6;let max=6,seen=true,failed=false;
const use=n=>{try{return window.claude?window.claude.use(n):Promise.resolve(null)}catch{return Promise.resolve(null)}};
const sample=use('sample'),saver=use('downloads');
exports.ready=sample.then(async s=>{seen=!!s;if(s)try{max=(await s.limits()).images?.maxCount||0}catch{}return seen},()=>seen=false);
exports.found=()=>true;
exports.short=true; // long silent requests get cut off on the way, so the engine splits the work here
const halves=()=>max>=8;Object.defineProperty(exports,'pictures',{get:()=>Math.max(1,Math.min(failed?1:2,halves()?max>>1:max))}); // pages per question
// claude.ai shrinks big pictures, so a page is sent as two overlapping halves that stay sharp
async function cut(b64){
  const im=await createImageBitmap(new Blob([Buffer.from(b64,'base64')],{type:'image/jpeg'})),w=im.width,h=im.height,n=halves()&&w*h>FULL?2:1,out=[],part=n===1?h:Math.ceil(h*.53);
  for(let i=0;i<n;i++){const c=document.createElement('canvas');c.width=w;c.height=part;c.getContext('2d').drawImage(im,0,i?part-h:0);out.push(await new Promise(r=>c.toBlob(r,'image/jpeg',.85)))}im.close();return out;
}
// Makes sure the answer has the shape the kit expects; anything odd is dropped, never guessed
const BAD=Symbol();function fit(v,s){
  if(s.type==='array')return Array.isArray(v)?v.map(x=>fit(x,s.items)).filter(x=>x!==BAD):v==null?[]:BAD;
  if(s.type==='object'){if(!v||typeof v!=='object'||Array.isArray(v))return BAD;const o={};for(const k in s.properties){o[k]=fit(v[k],s.properties[k]);if(o[k]===BAD)return BAD}return o}
  if(s.type==='integer')return Number.isFinite(+v)&&v!==null&&v!==''?Math.round(+v):v==null?0:BAD;
  if(v!=null&&typeof v==='object')return BAD;const x=v==null?'':String(v);return s.enum&&!s.enum.includes(x)?BAD:x;
}
const explain=(e,L,about)=>({cancelled:t(L,'stopped'),not_granted:t(L,'accAllow'),session_expired:t(L,'accNeed'),sampling_disabled:t(L,'accNeed'),not_declared:t(L,'accNeed'),prompt_too_large:t(L,'accBig'),invalid_json:t(L,'cut'),empty_completion:t(L,'cut'),rate_limited:t(L,e.reason==='usage_limit'?'limit':'accBusy'),images_unavailable:t(L,'accPics'),upstream_error:t(L,'lost',about)})[e.code]||t(L,'noFinish',e.code||String(e.message||e).slice(0,200));
let live=0;const line=[],turn=async f=>{if(live>=2)await new Promise(r=>line.push(r));live++;try{return await f()}finally{live--;line.shift()?.()}};
const FINAL=/^(not_granted|session_expired|sampling_disabled|not_declared|capability_)/; // trying again cannot help
const done=new Map(); // answers already paid for, kept in memory so a second Run does not ask again
exports.ask=({model,system,content,schema,effort,job,short})=>turn(async()=>{
  const L=job.lang,stop=()=>{if(job.cancelled)throw Error(t(L,'stopped'))};stop();const S=await sample.catch(()=>null);if(!S)throw Error(t(L,'accNeed'));await exports.ready;
  const key=effort==='low'&&crypto.createHash().update(JSON.stringify([model,system,content,schema])).digest();if(key&&done.has(key))return done.get(key);
  const images=[];let text='',n=0;for(const c of content)if(c.type==='image'){const p=await cut(c.source.data);text+=p.map((x,i)=>`[picture ${++n}: ${p.length===1?'the whole page':i?'bottom half of this page':'top half of this page'}]`).join(' ')+'\n';images.push(...p)}else text+=c.text+'\n';
  if(images.length>max)throw Error(t(L,'accPics'));stop();
  const input=[{role:'user',content:system+(images.length>1?'\n- A page can come as a top and a bottom picture that overlap a little. Do not copy lines in the overlap twice.':'')+'\n\nReply with only one JSON value, no other text, that matches this JSON Schema:\n'+JSON.stringify(schema)},{role:'user',content:text.trimEnd()}];
  const ctl=new AbortController(),p={kill:()=>ctl.abort()};job.procs.add(p);let r;const from=Date.now(),kb=Math.round((new Blob(input.map(x=>x.content)).size+images.reduce((a,b)=>a+b.size,0))/1024);job.live=0;
  // after a failed request, the next try is smaller and lets claude.ai pick the model
  try{r=await S.json(input,{...(job.plain&&failed?{}:{model:MODEL[model][0]}),modelTier:MODEL[model][1],effort,cache:false,onText:({delta})=>{job.live+=delta.length},signal:ctl.signal,...(images.length?{images}:{})})}catch(e){if(e.code==='upstream_error')failed=true;const about=`${String(e.message||e.code).slice(0,120)}; ${effort==='low'?'reading':short?'one part':'whole sheet'}, ${Math.round((Date.now()-from)/1000)} s, ${kb} KB, ${images.length} pictures`;throw Object.assign(Error(job.cancelled?t(L,'stopped'):explain(e,L,about)),{final:FINAL.test(e.code||''),about})}finally{job.procs.delete(p)}
  const need=Object.keys(schema.properties).find(k=>schema.properties[k].type==='array');
  if(!r||typeof r!=='object'||!Array.isArray(r[need]))throw Error(t(L,'noFinish','format'));const v=fit(r,schema);if(v===BAD)throw Error(t(L,'noFinish','format'));
  if(key)done.set(key,v);return v;
});
exports.save=async(name,blob,L)=>{const d=await saver.catch(()=>null);if(!d)throw Error(t(L,'accSave'));try{await d.save({filename:name,data:blob})}catch(e){if(e.code!=='declined')throw Error(t(L,e.code==='rate_limited'?'accSaveBusy':'accSave'))}};
