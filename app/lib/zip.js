// Minimal ZIP reader/writer. Untouched entries are copied byte for byte.
const zlib=require('zlib');
exports.read=buf=>{
  let e=buf.length-22;while(e>=0&&buf.readUInt32LE(e)!==0x06054b50)e--;
  if(e<0)throw Error('This is not a valid Excel file.');
  let p=buf.readUInt32LE(e+16);const n=buf.readUInt16LE(e+10),out=new Map();
  for(let i=0;i<n;i++){
    const method=buf.readUInt16LE(p+10),time=buf.readUInt32LE(p+12),crc=buf.readUInt32LE(p+16),cs=buf.readUInt32LE(p+20),us=buf.readUInt32LE(p+24),nl=buf.readUInt16LE(p+28),xl=buf.readUInt16LE(p+30),cl=buf.readUInt16LE(p+32),off=buf.readUInt32LE(p+42);
    const name=buf.toString('utf8',p+46,p+46+nl),s=off+30+buf.readUInt16LE(off+26)+buf.readUInt16LE(off+28);
    if(us>400e6)throw Error('This workbook is too large.');
    out.set(name,{method,time,crc,us,raw:buf.subarray(s,s+cs)});p+=46+nl+xl+cl;
  }
  return out;
};
exports.data=e=>e.method===8?zlib.inflateRawSync(e.raw):e.raw;
exports.entry=data=>{const b=Buffer.from(data);return{method:8,time:0x00210000,crc:zlib.crc32(b),us:b.length,raw:zlib.deflateRawSync(b)}};
exports.write=map=>{
  const parts=[],cd=[];let off=0;
  for(const[name,e]of map){
    const nb=Buffer.from(name),h=Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50,0);h.writeUInt16LE(20,4);h.writeUInt16LE(0x0800,6);h.writeUInt16LE(e.method,8);h.writeUInt32LE(e.time,10);h.writeUInt32LE(e.crc,14);h.writeUInt32LE(e.raw.length,18);h.writeUInt32LE(e.us,22);h.writeUInt16LE(nb.length,26);
    const c=Buffer.alloc(46);c.writeUInt32LE(0x02014b50,0);c.writeUInt16LE(20,4);h.copy(c,6,4,28);c.writeUInt32LE(off,42);
    parts.push(h,nb,e.raw);cd.push(c,nb);off+=30+nb.length+e.raw.length;
  }
  const d=Buffer.concat(cd),z=Buffer.alloc(22);z.writeUInt32LE(0x06054b50,0);z.writeUInt16LE(map.size,8);z.writeUInt16LE(map.size,10);z.writeUInt32LE(d.length,12);z.writeUInt32LE(off,16);
  return Buffer.concat([...parts,d,z]);
};
