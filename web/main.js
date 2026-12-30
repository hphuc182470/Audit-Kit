// The website: the same tools and rules as the laptop app, running inside the visitor's browser.
const Api=require('../app/lib/api'),fs=require('fs'),claude=require('./claude');
const save=(o,L)=>{const x=/\.docx$/i.test(o.file)?'wordprocessingml.document':'spreadsheetml.sheet',blob=new Blob([fs.readFileSync(o.path)],{type:'application/vnd.openxmlformats-officedocument.'+x});if(claude.save)return claude.save(o.file,blob,L);const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=o.file;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60e3)};
const api=Api({tools:require('nanh:tools'),version:VERSION,host:{office:true,open:save,folder:()=>{}}});
window.KIT={hasKey:claude.hasKey,kept:claude.kept,connect:claude.connect,forget:claude.forget,account:!!claude.account,ready:claude.ready,
  async call(p,{post,body,lang}){
    const u=new URL('http://kit/'+p),r=await api({parts:u.pathname.split('/').slice(1),post,q:u.searchParams,lang,body:async(max,msg)=>{const b=body instanceof Blob?Buffer.from(await body.arrayBuffer()):Buffer.from(body||'');if(b.length>max)throw Error(msg);return b}});
    const d=JSON.parse(JSON.stringify(r.data));if(r.code!==200)throw Error(d.error);return d;
  }};
