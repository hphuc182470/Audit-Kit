const norm=p=>{const o=[];for(const s of p.split('/'))if(s==='..')o.pop();else if(s&&s!=='.')o.push(s);return(p[0]==='/'?'/':'')+o.join('/')};
exports.join=(...a)=>norm(a.filter(Boolean).join('/'));
exports.basename=p=>p.split(/[\\/]/).pop();
exports.dirname=p=>p.split('/').slice(0,-1).join('/')||'/';
exports.extname=p=>{const b=exports.basename(p),i=b.lastIndexOf('.');return i>0?b.slice(i):''};
