// Invented data only. Never put client files in this folder.
const os=require('os'),fs=require('fs'),path=require('path'),zip=require('../app/lib/zip');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'nanh-test-'));
process.env.NANH_HOME=path.join(tmp,'home');process.env.NANH_OUT=path.join(tmp,'out');process.env.NANH_CLAUDE=path.join(__dirname,'fake-claude.js');fs.mkdirSync(process.env.NANH_OUT);
const H='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',N='xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"',R='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
// sheets: [{name, cells:{A1:5,B1:'text',C1:{f:'A1*2',v:10}}, boxes:['**{h} Travel**\nold text'], merge:'A9:B9'}]
exports.book=sheets=>{
  const m=new Map(),set=(k,v)=>m.set(k,zip.entry(H+v)),rel=(id,t,to)=>`<Relationship Id="${id}" Type="${R}/${t}" Target="${to}"/>`,rels=x=>`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${x}</Relationships>`;
  const P='application/vnd.openxmlformats-officedocument.';let ct='';
  sheets.forEach((s,i)=>{const n=i+1,rows={};for(const[k,v]of Object.entries(s.cells)){const y=+k.match(/\d+/)[0];(rows[y]=rows[y]||[]).push(typeof v==='number'?`<c r="${k}" s="1"><v>${v}</v></c>`:v&&v.f?`<c r="${k}" s="1"><f>${esc(v.f)}</f><v>${v.v}</v></c>`:v===null?`<c r="${k}" s="1"/>`:`<c r="${k}" s="1" t="inlineStr"><is><t>${esc(v)}</t></is></c>`)}
    ct+=`<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="${P}spreadsheetml.worksheet+xml"/>`;
    set(`xl/worksheets/sheet${n}.xml`,`<worksheet ${N}><sheetData>${Object.keys(rows).sort((a,b)=>a-b).map(y=>`<row r="${y}">${rows[y].join('')}</row>`).join('')}</sheetData>${s.merge?`<mergeCells count="1"><mergeCell ref="${s.merge}"/></mergeCells>`:''}${s.boxes?'<drawing r:id="rId1"/>':''}</worksheet>`);
    if(s.boxes){ct+=`<Override PartName="/xl/drawings/drawing${n}.xml" ContentType="${P}drawing+xml"/>`;set(`xl/worksheets/_rels/sheet${n}.xml.rels`,rels(rel('rId1','drawing',`../drawings/drawing${n}.xml`)));
      set(`xl/drawings/drawing${n}.xml`,`<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">${s.boxes.map((b,q)=>`<xdr:twoCellAnchor><xdr:from><xdr:col>1</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${10+q*5}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>6</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${14+q*5}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to><xdr:sp macro="" textlink=""><xdr:nvSpPr><xdr:cNvPr id="${q+2}" name="Box ${q}"/><xdr:cNvSpPr txBox="1"/></xdr:nvSpPr><xdr:spPr><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr><xdr:txBody><a:bodyPr/><a:lstStyle/>${b.split('\n').map(l=>'<a:p>'+l.split('**').map((t,z)=>t?`<a:r><a:rPr lang="en-US" sz="1100"${z%2?' b="1"':''}/><a:t>${esc(t)}</a:t></a:r>`:'').join('')+'</a:p>').join('')}</xdr:txBody></xdr:sp><xdr:clientData/></xdr:twoCellAnchor>`).join('')}</xdr:wsDr>`)}
  });
  set('[Content_Types].xml',`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.ms-excel.sheet.macroEnabled.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${P}spreadsheetml.styles+xml"/>${ct}</Types>`);
  set('_rels/.rels',rels(rel('rId1','officeDocument','xl/workbook.xml')));
  set('xl/workbook.xml',`<workbook ${N}><sheets>${sheets.map((s,i)=>`<sheet name="${esc(s.name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`);
  set('xl/_rels/workbook.xml.rels',rels(sheets.map((s,i)=>rel('rId'+(i+1),'worksheet',`worksheets/sheet${i+1}.xml`)).join('')+rel('rId99','styles','styles.xml')));
  set('xl/styles.xml',`<styleSheet ${N}><fonts count="1"><font><sz val="11"/><name val="Arial"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf/><xf numFmtId="3" applyNumberFormat="1"/></cellXfs></styleSheet>`);
  return zip.write(m);
};
exports.payroll=()=>exports.book([{name:'Cover',cells:{A1:'Client: Example Co'}},{name:'TOD payroll',cells:{A1:'Code',B1:'Name',C1:'Basic',D1:'Bonus',E1:'Total',A2:'E-1001',B2:'Person One',C2:1000,D2:50,E2:{f:'C2+D2',v:1050},A3:'E-1002',B3:'Person Two',C3:null,D3:20,E3:{f:'C3+D3',v:20}},merge:'A9:B9'}]);
// three sheets with the same layout, and two analysis sheets whose text boxes have the same number
exports.months=()=>exports.book(['TOD Jan','TOD Feb','TOD Mar'].map((name,i)=>({name,cells:{A1:'Code',B1:'Name',C1:'Basic',D1:'Bonus',E1:'Total',A2:'E-1001',B2:'Person '+i,C2:1000,D2:50,E2:{f:'C2+D2',v:1050},A3:'E-1002',B3:'Person Two',C3:null,D3:20,E3:{f:'C3+D3',v:20}}})));
exports.flux2=()=>exports.book(['Flux A','Flux B'].map(name=>({name,cells:{A1:'Account',B1:'FY2025',C1:'FY2026',D1:'Variance',A2:'Travel {h}',B2:1000,C2:1140,D2:{f:'C2-B2',v:140}},boxes:['**{h} Travel**\nOld text of '+name]})));
exports.flux=()=>exports.book([{name:'Analysis',cells:{A1:'Account',B1:'FY2025',C1:'FY2026',D1:'Variance',A2:'Travel {h}',B2:1000,C2:1140,D2:{f:'C2-B2',v:140}},boxes:['**{h} Travel**\nIn FY2025, travel increased by 90 compared to FY2024.']}]);
exports.tmp=tmp;exports.done=()=>fs.rmSync(tmp,{recursive:true,force:true,maxRetries:5});
