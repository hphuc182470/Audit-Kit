// Calls Claude straight from the browser with the visitor's own key. The key is never sent anywhere else.
const{default:Anthropic}=require('@anthropic-ai/sdk'),{t}=require('../app/public/i18n');
const NAME='nanh-key',box=k=>{try{return window[k]}catch{return null}},from=()=>{for(const k of['sessionStorage','localStorage']){const s=box(k),v=s&&s.getItem(NAME);if(v)return v}return''};
let key=from();
// US$ per million tokens: input, cache write, cache read, output
const MODEL={haiku:['claude-haiku-5-5',.1,.125,.01,.5],sonnet:['claude-sonnet-5-6',2,2.5,.1,10],opus:['claude-opus-5-6',4,5,.2,20]};
const client=k=>new Anthropic({apiKey:k,dangerouslyAllowBrowser:true,maxRetries:3});
const explain=(e,L)=>e instanceof Anthropic.AuthenticationError?t(L,'keyBad'):e instanceof Anthropic.PermissionDeniedError?t(L,'keyDenied',e.message.slice(0,200)):e instanceof Anthropic.RateLimitError?t(L,'keyLimit'):e instanceof Anthropic.APIConnectionError?t(L,'keyNet'):e.status===402||e.error?.error?.type==='billing_error'||/credit balance/i.test(e.message)?t(L,'keyCredit'):e instanceof Anthropic.APIError&&e.status>=500?t(L,'keyBusy'):t(L,'noFinish',String(e.message).slice(0,300));
exports.found=()=>true;exports.hasKey=()=>!!key;exports.kept=()=>!!box('localStorage')?.getItem(NAME);
exports.forget=()=>{key='';for(const k of['sessionStorage','localStorage'])box(k)?.removeItem(NAME)};
// Listing models is free, so it is used to test a new key
exports.connect=async(k,keep,L)=>{k=k.trim();if(!/^sk-ant-[\w-]{20,}$/.test(k))throw Error(t(L,'keyShape'));try{await client(k).models.list({limit:1})}catch(e){throw Error(explain(e,L))}exports.forget();key=k;try{box(keep?'localStorage':'sessionStorage')?.setItem(NAME,k)}catch{}};
exports.ask=async({model,system,content,schema,effort,job})=>{
  const L=job.lang,[id,cin,cw,cr,cout]=MODEL[model];if(!key)throw Error(t(L,'keyNeed'));
  for(let go=0;;go++){
    if(job.cancelled)throw Error(t(L,'stopped'));let m,p;
    const body={model:id,max_tokens:64000,system,messages:[{role:'user',content}],output_config:{effort,format:{type:'json_schema',schema}}};
    // if a safety filter stops a request by mistake, Claude picks another model by itself (not offered for Haiku)
    if(model!=='haiku')Object.assign(body,{betas:['server-side-fallback-2026-07-01'],fallbacks:'default'});
    try{const s=client(key).beta.messages.stream(body);p={kill:()=>s.abort()};job.procs.add(p);m=await s.finalMessage()}catch(e){throw Error(job.cancelled?t(L,'stopped'):explain(e,L))}finally{job.procs.delete(p)}
    const u=m.usage,big=model==='haiku'&&u.input_tokens+(u.cache_read_input_tokens||0)+(u.cache_creation_input_tokens||0)>1e5?5:1;
    job.cost+=big*(u.input_tokens*cin+(u.cache_creation_input_tokens||0)*cw+(u.cache_read_input_tokens||0)*cr+u.output_tokens*cout)/1e6;job.tokens+=u.input_tokens+(u.cache_creation_input_tokens||0)+(u.cache_read_input_tokens||0)+u.output_tokens;
    if(m.stop_reason==='end_turn')try{return JSON.parse(m.content.filter(b=>b.type==='text').at(-1).text)}catch{}
    if(m.stop_reason==='refusal'||m.stop_reason==='max_tokens'||go)throw Error(t(L,'noFinish',m.stop_reason));
  }
};
