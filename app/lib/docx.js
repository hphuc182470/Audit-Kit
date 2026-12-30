// Writes a small, clean Word file: headings, paragraphs and tables.
const zip=require('./zip');const esc=s=>String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const run=(t,pr='')=>'<w:r><w:rPr>'+pr+'</w:rPr>'+String(t).split('\n').map((l,i)=>(i?'<w:br/>':'')+'<w:t xml:space="preserve">'+esc(l)+'</w:t>').join('')+'</w:r>';
exports.make=(title,blocks)=>{
  let b='<w:p><w:pPr><w:spacing w:after="200"/></w:pPr>'+run(title,'<w:b/><w:sz w:val="32"/>')+'</w:p>',rows=[],page;
  const flush=()=>{if(!rows.length)return;const n=Math.max(...rows.map(r=>r.length)),w=Math.floor(9600/n);b+='<w:tbl><w:tblPr><w:tblW w:w="9600" w:type="dxa"/><w:tblBorders>'+['top','left','bottom','right','insideH','insideV'].map(s=>`<w:${s} w:val="single" w:sz="4" w:color="8A9A90"/>`).join('')+'</w:tblBorders></w:tblPr><w:tblGrid>'+('<w:gridCol w:w="'+w+'"/>').repeat(n)+'</w:tblGrid>'+rows.map(r=>'<w:tr>'+Array.from({length:n},(x,i)=>'<w:tc><w:tcPr><w:tcW w:w="'+w+'" w:type="dxa"/></w:tcPr><w:p>'+run(r[i]||'')+'</w:p></w:tc>').join('')+'</w:tr>').join('')+'</w:tbl><w:p/>';rows=[]};
  for(const x of blocks){
    if(x.page&&x.page!==page){flush();page=x.page;b+='<w:p>'+run('['+page+']','<w:color w:val="7A857E"/><w:sz w:val="18"/>')+'</w:p>'}
    if(x.type==='row'){rows.push(x.cells);continue}flush();
    b+=x.type==='heading'?'<w:p><w:pPr><w:keepNext/><w:spacing w:before="200" w:after="80"/></w:pPr>'+run(x.text,'<w:b/><w:sz w:val="26"/>')+'</w:p>':'<w:p><w:pPr><w:spacing w:after="100"/></w:pPr>'+run(x.text)+'</w:p>';
  }
  flush();const H='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',m=new Map();
  m.set('[Content_Types].xml',zip.entry(H+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>'));
  m.set('_rels/.rels',zip.entry(H+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'));
  m.set('word/_rels/document.xml.rels',zip.entry(H+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'));
  const W='xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  m.set('word/styles.xml',zip.entry(H+`<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial" w:eastAsia="Arial"/><w:sz w:val="21"/></w:rPr></w:rPrDefault></w:docDefaults></w:styles>`));
  m.set('word/document.xml',zip.entry(H+`<w:document ${W}><w:body>${b}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1100" w:right="1100" w:bottom="1100" w:left="1100" w:header="600" w:footer="600" w:gutter="0"/></w:sectPr></w:body></w:document>`));
  return zip.write(m);
};
