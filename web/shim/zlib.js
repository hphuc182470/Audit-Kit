const{inflateSync,deflateSync}=require('fflate');
const buf=u=>Buffer.from(u.buffer,u.byteOffset,u.byteLength),T=new Uint32Array(256).map((x,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^n>>>1:n>>>1;return n});
exports.inflateRawSync=b=>buf(inflateSync(b));
exports.deflateRawSync=b=>buf(deflateSync(b));
exports.crc32=b=>{let c=-1;for(let i=0;i<b.length;i++)c=T[(c^b[i])&255]^c>>>8;return(c^-1)>>>0};
