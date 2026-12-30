// Reads and edits a workbook by touching only the XML that must change,
// so styles, charts, pictures, comments, links and hidden sheets survive.
const zip=require('./zip');
const un=s=>s.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&#x([0-9a-f]+);/gi,(m,h)=>String.fromCodePoint(parseInt(h,16))).replace(/&#(\d+);/g,(m,d)=>String.fromCodePoint(+d)).replace(/&amp;/g,'&');
const esc=s=>String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const at=(a,k)=>(a.match(new RegExp('(?:^|\\s)'+k+'="([^"]*)"'))||[])[1];
const colN=c=>[...c].reduce((a,b)=>a*26+b.charCodeAt()-64,0);
const colL=i=>{let s='';while(i>0){const r=(i-1)%26;s=String.fromCharCode(65+r)+s;i=(i-1-r)/26}return s};
const split=r=>{const m=/^([A-Z]{1,3})(\d+)$/.exec(r);return m&&[colN(m[1]),+m[2]]};
const texts=x=>[...x.replace(/<rPh[\s\S]*?<\/rPh>/g,'').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m=>un(m[1])).join('');
// move relative references, leaving quoted text, sheet names and $ parts alone
const shift=(f,dr,dc)=>f.split(/("(?:[^"]|"")*"|'(?:[^']|'')*')/).map((p,i)=>i%2?p:p.replace(/(?<![A-Za-z0-9_.])(\$?)([A-Z]{1,3})(\$?)(\d+)(?![\d(A-Za-z_])/g,(m,a,c,b,r)=>a+(a?c:colL(colN(c)+dc))+b+(b?r:+r+dr))).join('');
const resolve=(base,t)=>{if(t[0]==='/')return t.slice(1);const p=base.split('/').slice(0,-1);for(const s of t.split('/'))s==='..'?p.pop():s!=='.'&&p.push(s);return p.join('/')};

class Book{
  constructor(buf){
    this.z=zip.read(buf);if(!this.z.has('xl/workbook.xml'))throw Error('This is not an .xlsx or .xlsm workbook.');
    const wb=this.text('xl/workbook.xml'),rel=this.rels('xl/workbook.xml');
    this.date1904=/date1904="(1|true)"/.test(wb);
    this.sheets=[...wb.matchAll(/<sheet\s([^>]*?)\/?>/g)].map(m=>({name:un(at(m[1],'name')),path:rel[at(m[1],'r:id')],hidden:!!at(m[1],'state')&&at(m[1],'state')!=='visible'})).filter(s=>s.path&&/worksheets\//.test(s.path));
    this.sst=this.z.has('xl/sharedStrings.xml')?[...this.text('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>|<si\/>/g)].map(m=>texts(m[1]||'')):[];
    const st=this.z.has('xl/styles.xml')?this.text('xl/styles.xml'):'';const cf={};
    for(const m of st.matchAll(/<numFmt\s([^>]*?)\/?>/g))cf[at(m[1],'numFmtId')]=un(at(m[1],'formatCode')||'');
    this.dateStyle=[...((st.match(/<cellXfs[\s\S]*?<\/cellXfs>/)||[''])[0]).matchAll(/<xf\s([^>]*?)\/?>/g)].map(m=>{const id=+at(m[1],'numFmtId');return(id>=14&&id<=17)||id===22||(cf[id]&&/[dy]/i.test(cf[id].replace(/\[[^\]]*\]|"[^"]*"|\\./g,'')))});
    this.cache={};
  }
  text(n){return zip.data(this.z.get(n)).toString('utf8')}
  set(n,t){this.z.set(n,zip.entry(t))}
  rels(part){const i=part.lastIndexOf('/'),r=part.slice(0,i)+'/_rels'+part.slice(i)+'.rels',o={};if(this.z.has(r))for(const m of this.text(r).matchAll(/<Relationship\s([^>]*?)\/?>/g))if(at(m[1],'TargetMode')!=='External')o[at(m[1],'Id')]=resolve(part,un(at(m[1],'Target')));return o}
  sheet(n){const k=s=>s.trim().toLowerCase();return this.sheets.find(s=>s.name===n)||this.sheets.find(s=>k(s.name)===k(n||''))}
  get hasMacros(){return this.z.has('xl/vbaProject.bin')}
  cells(s){
    if(this.cache[s.path])return this.cache[s.path];
    const o=new Map(),sh={};
    for(const m of this.text(s.path).matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)){
      const ref=at(m[1],'r'),t=at(m[1],'t'),st=+(at(m[1],'s')||0),b=m[2]||'';if(!ref)continue;
      const c={ref,s:st,t};const f=b.match(/<f\b([^>]*?)(?:\/>|>([\s\S]*?)<\/f>)/);
      if(f){const ft=at(f[1],'t'),si=at(f[1],'si');c.f=un(f[2]||'');if(ft==='shared'){c.si=si;const[x,y]=split(ref);if(f[2])sh[si]=[c.f,x,y];else if(sh[si])c.f=shift(sh[si][0],y-sh[si][2],x-sh[si][1])}else if(ft)c.special=ft}
      const v=b.match(/<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/);
      if(t==='s')c.v=v&&this.sst[+v[1]];else if(t==='inlineStr')c.v=texts(b);else if(t==='str'||t==='e')c.v=v?un(v[1]):'';else if(v)c.v=+v[1];
      if(c.v===''&&!c.f)delete c.v;
      o.set(ref,c);
    }
    return this.cache[s.path]=o;
  }
  iso(n){const d=new Date(Math.round((n-(this.date1904?24107:25569))*864e5));return isNaN(d)?String(n):d.toISOString().slice(0,10)}
  show(c){
    if(c.v===undefined)return'';if(typeof c.v==='number')return this.dateStyle[c.s]&&c.v>0&&c.v<1e5?this.iso(c.v):String(Math.abs(c.v)>=1000?Math.round(c.v*100)/100:+c.v.toPrecision(8));
    return String(c.v).replace(/\s*\r?\n\s*/g,' ⏎ ');
  }
  // compact text rows: repeated formulas are shown as "=^" (same pattern as the cell above)
  rows(s,{blanks=true,clip=600,labels=null}={}){
    const by=new Map(),cs=this.cells(s);
    for(const c of cs.values()){const[x,y]=split(c.ref);if(!by.has(y))by.set(y,[]);by.get(y).push([x,c])}
    const out=[];
    for(const[y,r]of[...by].sort((a,b)=>a[0]-b[0])){
      r.sort((a,b)=>a[0]-b[0]);const full=r.filter(([,c])=>c.v!==undefined||c.f!==undefined);if(!full.length)continue;
      const bits=full.map(([x,c])=>{const L=colL(x);let v=this.show(c);if(v.length>clip)v=v.slice(0,clip)+'…';const tag=labels&&typeof c.v==='number'&&labels[L]?L+'['+labels[L]+']':L;if(c.f===undefined)return tag+':'+v;const up=cs.get(L+(y-1));return tag+':'+(up&&up.f!==undefined&&shift(up.f,1,0)===c.f?'=^':'='+c.f)+' → '+v});
      if(blanks){const lo=full[0][0],hi=full.at(-1)[0],e=r.filter(([x,c])=>x>lo&&x<=hi+1&&c.v===undefined&&c.f===undefined).map(([x])=>colL(x));if(e.length&&e.length<=40&&full.length>3)bits.push('(empty: '+e.join(',')+')')}
      out.push([y,y+'| '+bits.join(' | ')]);
    }
    return out;
  }
  // swap whole cells; fn(ref, old attributes, old body) returns new XML or null to keep
  patch(s,map){
    const todo=new Map(map);let x=this.text(s.path);const rowsNeeded={};
    x=x.replace(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g,(m,a,b)=>{const r=at(a,'r');if(!todo.has(r))return m;const f=todo.get(r);todo.delete(r);return f(at(a,'s'),b||'',m)});
    for(const[r,f]of todo){const y=split(r)[1];(rowsNeeded[y]=rowsNeeded[y]||[]).push([r,f(undefined,'','')])}
    for(const y in rowsNeeded){
      const add=rowsNeeded[y],re=new RegExp('<row\\b([^>]*?\\br="'+y+'"[^>]*?)(?:/>|>([\\s\\S]*?)</row>)');
      const join=body=>{const l=[...body.matchAll(/<c\b([^>]*?)(?:\/>|>[\s\S]*?<\/c>)/g)].map(m=>[at(m[1],'r'),m[0]]);return[...l,...add].sort((a,b)=>split(a[0])[0]-split(b[0])[0]).map(a=>a[1]).join('')};
      if(re.test(x))x=x.replace(re,(m,a,b)=>'<row'+a+'>'+join(b||'')+'</row>');
      else{const row='<row r="'+y+'">'+join('')+'</row>';let done=false;x=x.replace(/<sheetData\/>/,'<sheetData></sheetData>');for(const m of x.matchAll(/<row\b([^>]*?)>/g))if(+at(m[1],'r')>+y){x=x.slice(0,m.index)+row+x.slice(m.index);done=true;break}if(!done)x=x.replace('</sheetData>',()=>row+'</sheetData>')}
    }
    this.set(s.path,x);delete this.cache[s.path];
  }
  // edits: Map ref -> {kind:number|text|formula|clear, value}
  write(s,edits){
    const cs=this.cells(s),map=new Map(),groups=new Set();let touchedFormula=false;
    for(const[r,e]of edits){const c=cs.get(r);if(c&&c.f!==undefined||e.kind==='formula')touchedFormula=true;if(c&&c.si!==undefined)groups.add(c.si)}
    const xml=(r,e,st)=>{const h='<c r="'+r+'"'+(st?' s="'+st+'"':'');if(e.kind==='clear')return h+'/>';if(e.kind==='number')return h+'><v>'+e.value+'</v></c>';if(e.kind==='formula')return h+'><f>'+esc(e.value)+'</f></c>';return h+' t="inlineStr"><is><t xml:space="preserve">'+esc(e.value)+'</t></is></c>'};
    // editing one member of a shared formula: write the group out in full first
    if(groups.size)for(const c of cs.values())if(groups.has(c.si)&&!edits.has(c.ref))map.set(c.ref,(st,b,m)=>m.replace(/<f\b[^>]*?(?:\/>|>[\s\S]*?<\/f>)/,()=>'<f>'+esc(c.f)+'</f>'));
    for(const[r,e]of edits)map.set(r,st=>xml(r,e,st));
    this.patch(s,map);if(touchedFormula)this.dropCalcChain();
  }
  dropCalcChain(){if(!this.z.has('xl/calcChain.xml'))return;this.z.delete('xl/calcChain.xml');this.set('[Content_Types].xml',this.text('[Content_Types].xml').replace(/<Override[^>]*calcChain[^>]*\/>/,''));const r='xl/_rels/workbook.xml.rels';this.set(r,this.text(r).replace(/<Relationship\s[^>]*calcChain[^>]*\/>/,''))}
  setCached(s,vals){this.patch(s,new Map(Object.entries(vals).map(([r,v])=>[r,(st,b,m)=>{const f=(b.match(/<f\b[^>]*?(?:\/>|>[\s\S]*?<\/f>)/)||[''])[0];if(!f)return m;return'<c r="'+r+'"'+(st?' s="'+st+'"':'')+(typeof v==='string'?' t="str"':'')+'>'+f+(v===null?'':'<v>'+esc(v)+'</v>')+'</c>'}])))}
  forceRecalc(){let x=this.text('xl/workbook.xml');x=/<calcPr/.test(x)?x.replace(/<calcPr\b([^>]*?)(\/?)>/,(m,a,e)=>'<calcPr'+a.replace(/\sfullCalcOnLoad="[^"]*"/,'')+' fullCalcOnLoad="1"'+e+'>'):x.replace('</workbook>','<calcPr fullCalcOnLoad="1"/></workbook>');this.set('xl/workbook.xml',x)}
  drawing(s){return Object.values(this.rels(s.path)).find(p=>/drawings\/drawing/.test(p)&&this.z.has(p))}
  boxes(s){
    const d=this.drawing(s);if(!d)return[];const x=this.text(d),out=[];let i=0;
    for(const a of x.matchAll(/<xdr:(?:twoCell|oneCell|absolute)Anchor[\s\S]*?<\/xdr:(?:twoCell|oneCell|absolute)Anchor>/g)){
      const c=(a[0].match(/<xdr:col>(\d+)/)||[])[1],r=(a[0].match(/<xdr:row>(\d+)/)||[])[1];
      for(const m of a[0].matchAll(/<xdr:sp\b([^>]*)>[\s\S]*?<\/xdr:sp>/g)){
        const id='T'+(++i),body=(m[0].match(/<xdr:txBody>([\s\S]*?)<\/xdr:txBody>/)||[])[1];if(!body)continue;
        const text=[...body.matchAll(/<a:p>([\s\S]*?)<\/a:p>|<a:p\/>/g)].map(p=>[...(p[1]||'').matchAll(/<a:(r|fld)\b[^>]*>([\s\S]*?)<\/a:\1>|<a:br\b[^>]*?\/?>/g)].map(q=>{if(!q[1])return'\n';const t=un((q[2].match(/<a:t>([\s\S]*?)<\/a:t>/)||[,''])[1]);return/<a:rPr[^>]*\sb="1"/.test(q[2])&&t.trim()?'**'+t+'**':t}).join('').replace(/\*\*\*\*/g,'')).join('\n');
        if(text.trim())out.push({id,at:c!==undefined?colL(+c+1)+(+r+1):'',link:un(at(m[1],'textlink')||''),text,xml:m[0]});
      }
    }
    return out;
  }
  setBoxes(s,map){
    const d=this.drawing(s);let x=this.text(d);
    for(const b of this.boxes(s)){
      if(!(b.id in map))continue;
      const tp=[...b.xml.match(/<xdr:txBody>([\s\S]*?)<\/xdr:txBody>/)[1].matchAll(/<a:p>([\s\S]*?)<\/a:p>/g)].map(p=>p[1]);
      const style=p=>{const pr=[...p.matchAll(/<a:rPr\b[^>]*?(?:\/>|>[\s\S]*?<\/a:rPr>)/g)].map(q=>q[0]);return{ppr:(p.match(/<a:pPr\b[^>]*?(?:\/>|>[\s\S]*?<\/a:pPr>)/)||[''])[0],n:pr.find(q=>!/\sb="1"/.test(q)),b:pr.find(q=>/\sb="1"/.test(q))}};
      const st=tp.map(style),any={n:(st.find(q=>q.n)||{}).n,b:(st.find(q=>q.b)||{}).b};
      const setB=(r,on)=>(r||'<a:rPr lang="en-US"/>').replace(/\sb="[01]"/,'').replace(/^<a:rPr/,'<a:rPr b="'+(on?1:0)+'"');
      const ps=map[b.id].split('\n').map((line,i)=>{const q=st[Math.min(i,st.length-1)]||{ppr:''};return'<a:p>'+q.ppr+line.split(/\*\*/).map((t,k)=>t?'<a:r>'+(k%2?setB(q.b||any.b||q.n||any.n,true):setB(q.n||any.n||q.b||any.b,false))+'<a:t>'+esc(t)+'</a:t></a:r>':'').join('')+'</a:p>'}).join('');
      const nx=b.xml.replace(/(<xdr:txBody>[\s\S]*?)(<a:p>|<a:p\/>)[\s\S]*<\/xdr:txBody>/,(m,h)=>h+ps+'</xdr:txBody>');
      x=x.replace(b.xml,()=>nx);
    }
    this.set(d,x);
  }
  charts(s){
    const d=this.drawing(s);if(!d)return[];
    return Object.values(this.rels(d)).filter(p=>/charts\/chart[^/]*\.xml$/.test(p)&&this.z.has(p)).map(p=>{const x=this.text(p);const title=[...((x.match(/<c:title>[\s\S]*?<\/c:title>/)||[''])[0]).matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)].map(m=>un(m[1])).join('');
      const ser=[...x.matchAll(/<c:ser>[\s\S]*?<\/c:ser>/g)].map(m=>{const g=k=>un(((m[0].match(new RegExp('<c:'+k+'>[\\s\\S]*?<c:f>([\\s\\S]*?)</c:f>'))||[])[1])||'');return'name '+g('tx')+' categories '+g('cat')+' values '+g('val')});return(title||'Untitled chart')+': '+ser.join('; ')});
  }
  toBuffer(){
    if(!this.hasMacros){const t=this.text('[Content_Types].xml'),n=t.replace('application/vnd.ms-excel.sheet.macroEnabled.main+xml','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml');if(n!==t)this.set('[Content_Types].xml',n)}
    return zip.write(this.z);
  }
}
module.exports={Book,split,colL,colN};
