// Local retrieval (BM25). No embeddings, no network, no tokens spent.
const tok=s=>(s.toLowerCase().normalize('NFC').match(/[\p{L}\p{N}]+(?:[.\-/][\p{L}\p{N}]+)*/gu)||[]).filter(t=>t.length>1);
exports.pick=(chunks,query,budget)=>{
  const q=[...new Set(tok(query))],docs=chunks.map(c=>{const t=tok(c.text),m=new Map();for(const w of t)m.set(w,(m.get(w)||0)+1);return{c,m,n:t.length}});
  const avg=docs.reduce((a,d)=>a+d.n,0)/(docs.length||1)||1,df=w=>docs.reduce((a,d)=>a+(d.m.has(w)?1:0),0),idf=new Map(q.map(w=>{const n=df(w);return[w,Math.log(1+(docs.length-n+.5)/(n+.5))]}));
  const sc=docs.map(d=>({c:d.c,s:(d.c.boost||0)+q.reduce((a,w)=>{const f=d.m.get(w)||0;return f?a+idf.get(w)*f*2.2/(f+1.2*(.25+.75*d.n/avg)):a},0)})).filter(x=>x.s>0).sort((a,b)=>b.s-a.s);
  const out=[];let used=0;for(const x of sc){if(used+x.c.text.length>budget)continue;used+=x.c.text.length;out.push(x.c)}
  return out.sort((a,b)=>a.order-b.order);
};
