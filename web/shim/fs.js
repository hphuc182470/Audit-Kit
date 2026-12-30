// Files live only in this tab's memory. Nothing is written to the computer.
const files=new Map(),dirs=new Set(['/']);
const gone=p=>{const e=Error('ENOENT '+p);e.code='ENOENT';return e},under=(p,k)=>k.startsWith(p.replace(/\/$/,'')+'/');
exports.existsSync=p=>files.has(p)||dirs.has(p);
exports.mkdirSync=p=>{let c='';for(const s of p.split('/').filter(Boolean))dirs.add(c+='/'+s)};
exports.writeFileSync=(p,d)=>{files.set(p,typeof d==='string'?Buffer.from(d,'utf8'):d)};
exports.readFileSync=(p,enc)=>{const d=files.get(p);if(!d)throw gone(p);return enc?d.toString(enc):d};
exports.copyFileSync=(a,b)=>files.set(b,exports.readFileSync(a));
exports.rmSync=p=>{for(const m of[files,dirs])for(const k of[...m.keys()])if(k===p||under(p,k))m.delete(k)};
exports.readdirSync=p=>[...new Set([...files.keys(),...dirs].filter(k=>under(p,k)).map(k=>k.slice(p.replace(/\/$/,'').length+1).split('/')[0]))];
