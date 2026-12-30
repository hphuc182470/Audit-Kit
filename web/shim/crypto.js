const{sha256}=require('@noble/hashes/sha2.js');
exports.createHash=()=>{const h=sha256.create(),o={update:b=>{h.update(typeof b==='string'?Buffer.from(b):b);return o},digest:()=>Buffer.from(h.digest()).toString('hex')};return o};
exports.randomBytes=n=>Buffer.from(crypto.getRandomValues(new Uint8Array(n)));
