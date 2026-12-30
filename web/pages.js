// PDF and picture pages in the browser: text when the PDF has it, small page images when scanned.
let lib;const pdfjs=()=>lib=lib||import('./pdf.js').then(m=>{m.GlobalWorkerOptions.workerSrc=new URL('pdf.worker.js',document.baseURI).href;return m});
// on claude.ai the reader's fonts and tables come from one file instead of 200
let pack;class Packed{async fetch({kind,filename}){pack=pack||fetch('pdf-data.json').then(r=>{if(!r.ok)throw Error('pdf-data '+r.status);return r.json()});const d=(await pack)[filename];if(!d)throw Error('missing '+filename);return new Uint8Array(Buffer.from(d,'base64'))}}
const at=d=>new URL(d+'/',document.baseURI).href,MAX=1500;
const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d',{willReadFrequently:true});g.fillStyle='#fff';g.fillRect(0,0,w,h);return[c,g]};
const blank=(g,w,h)=>{const d=g.getImageData(0,0,w,h).data;let n=0;for(let y=8;y<h-8;y+=4)for(let x=8;x<w-8;x+=4){const i=(y*w+x)*4;if((Math.max(d[i],d[i+1],d[i+2])+Math.min(d[i],d[i+1],d[i+2]))/510<.55&&++n>25)return false}return true};
const jpg=c=>({type:'image',source:{type:'base64',media_type:'image/jpeg',data:c.toDataURL('image/jpeg',.72).split(',')[1]}});
// words on one line are joined in reading order, with wide gaps kept so columns stay apart
function lines(items){
  const L=[];for(const i of items){if(!i.str||!i.str.trim())continue;const x=i.transform[4],y=i.transform[5],h=Math.abs(i.transform[3])||i.height||8;let l=L.find(l=>Math.abs(l.y-y)<Math.max(2,h*.4));if(!l)L.push(l={y,p:[]});l.p.push({x,w:i.width,s:i.str,h})}
  return L.sort((a,b)=>b.y-a.y).map(l=>{let o='',end=null;for(const p of l.p.sort((a,b)=>a.x-b.x)){const gap=end===null?0:p.x-end;o+=(gap>p.h*1.2?'  ':gap>p.h*.12&&!o.endsWith(' ')?' ':'')+p.s;end=p.x+p.w}return o}).join('\n');
}
const openPdf=async b=>(await pdfjs()).getDocument({data:new Uint8Array(b),cMapUrl:at('cmaps'),cMapPacked:true,standardFontDataUrl:at('standard_fonts'),wasmUrl:at('wasm'),BinaryDataFactory:Packed,useWorkerFetch:false,useSystemFonts:false,isEvalSupported:false,enableXfa:false});
module.exports=async(f,b,tmp,T)=>{
  const out=[];
  if(f.kind!=='pdf'){
    const im=await createImageBitmap(new Blob([b],{type:f.kind==='png'?'image/png':'image/jpeg'})),k=Math.min(1,MAX/Math.max(im.width,im.height)),w=Math.round(im.width*k),h=Math.round(im.height*k),[c,g]=canvas(w,h);g.imageSmoothingQuality='high';g.drawImage(im,0,0,w,h);im.close();
    if(blank(g,w,h))throw Error('blank');return[T('Page 1'),jpg(c)];
  }
  const task=await openPdf(b),d=await task.promise;
  try{
    const text=[];for(let i=1;i<=d.numPages;i++)text.push(lines((await(await d.getPage(i)).getTextContent()).items));
    const has=s=>s.replace(/\s/g,'').length;
    for(let i=1;i<=d.numPages;i++){
      if(has(text[i-1])>120){out.push(T('Page '+i+'\n'+text[i-1]));continue}
      const pg=await d.getPage(i),v=pg.getViewport({scale:1}),vp=pg.getViewport({scale:MAX/Math.max(v.width,v.height)}),w=Math.round(vp.width),h=Math.round(vp.height),[c,g]=canvas(w,h);
      await pg.render({canvas:c,viewport:vp}).promise;if(!blank(g,w,h))out.push(T('Page '+i),jpg(c));pg.cleanup();c.width=0;
    }
  }finally{task.destroy()}
  if(!out.length)throw Error('blank');return out;
};

// One page, larger, for the person to read. marks: where the figure stands, when the PDF holds real text
const num=s=>+(/^\d{1,3}([.,]\d{3})+$/.test(s)?s.replace(/[.,]/g,''):/,\d{3}/.test(s)?s.replace(/,/g,''):s.replace(',','.'));
module.exports.page=async(f,b,n,find)=>{
  const BIG=2000,url=c=>c.toDataURL('image/jpeg',.82);
  if(f.kind!=='pdf'){const im=await createImageBitmap(new Blob([b],{type:f.kind==='png'?'image/png':'image/jpeg'})),k=Math.min(1,BIG/Math.max(im.width,im.height)),w=Math.round(im.width*k),h=Math.round(im.height*k),[c,g]=canvas(w,h);g.imageSmoothingQuality='high';g.drawImage(im,0,0,w,h);im.close();return{page:1,pages:1,image:url(c),marks:[]}}
  const task=await openPdf(b),d=await task.promise;
  try{
    const p=Math.min(Math.max(1,n),d.numPages),pg=await d.getPage(p),v=pg.getViewport({scale:1}),vp=pg.getViewport({scale:BIG/Math.max(v.width,v.height)}),[c]=canvas(Math.round(vp.width),Math.round(vp.height)),marks=[],want=/^-?\d+(\.\d+)?$/.test(find)&&Math.abs(+find)>=10?Math.abs(+find):null;
    await pg.render({canvas:c,viewport:vp}).promise;
    if(want!==null)for(const i of(await pg.getTextContent()).items)if(marks.length<8&&i.str&&(i.str.match(/\d[\d.,]*\d|\d/g)||[]).some(s=>num(s)===want)){const[x,y]=vp.convertToViewportPoint(i.transform[4],i.transform[5]),h=(Math.abs(i.transform[3])||8)*vp.scale;marks.push([x/c.width,(y-h)/c.height,i.width*vp.scale/c.width,h*1.25/c.height])}
    return{page:p,pages:d.numPages,image:url(c),marks};
  }finally{task.destroy()}
};
