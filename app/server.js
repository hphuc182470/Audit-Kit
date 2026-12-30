// Nanh Kit: local web app. Listens on this computer only.
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto'),{spawn}=require('child_process');
const E=require('./lib/engine'),{t}=require('./public/i18n');
const PORT=+process.env.NANH_PORT||4177,TOKEN=crypto.randomBytes(18).toString('hex'),VERSION=require('../package.json').version;
const start=(f,a)=>spawn(f,a,{detached:true,stdio:'ignore'}).on('error',()=>{}).unref();
const api=require('./lib/api')({version:VERSION,tools:fs.readdirSync(path.join(__dirname,'tools')).filter(f=>f.endsWith('.js')).sort().map(f=>require('./tools/'+f)),
  host:{office:!!E.LO,open:o=>E.LO?start(E.LO+'/soffice.exe',['--norestore',o.path]):start('explorer.exe',[o.path]),folder:o=>start('explorer.exe',['/select,',o.path])}});
const CSP="default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-src 'self'; object-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'";
const send=(r,c,b,type='application/json; charset=utf-8')=>{r.writeHead(c,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',...(type.startsWith('text/html')?{'Content-Security-Policy':CSP}:{})});r.end(typeof b==='string'||Buffer.isBuffer(b)?b:JSON.stringify(b))};
const body=(q,max,msg)=>new Promise((ok,no)=>{const a=[];let n=0;q.on('data',d=>{n+=d.length;if(n<=max)a.push(d)});q.on('end',()=>n>max?no(Error(msg)):ok(Buffer.concat(a)));q.on('error',no)});
const PAGE={'/i18n.js':'text/javascript; charset=utf-8','/app.js':'text/javascript; charset=utf-8','/style.css':'text/css; charset=utf-8','/icon.svg':'image/svg+xml'};
const server=http.createServer(async(q,r)=>{
  const L=q.headers['x-lang']==='vi'?'vi':'en',no=(c,k,n)=>send(r,c,{error:t(L,k,n)});
  try{
    const u=new URL(q.url,'http://127.0.0.1:'+PORT);
    if(!['127.0.0.1:'+PORT,'localhost:'+PORT].includes(q.headers.host))return send(r,403,{error:'Not allowed'});
    if(u.pathname==='/')return send(r,200,fs.readFileSync(path.join(__dirname,'public/index.html'),'utf8').replace('__TOKEN__',TOKEN),'text/html; charset=utf-8');
    if(PAGE[u.pathname])return send(r,200,fs.readFileSync(path.join(__dirname,'public',u.pathname)),PAGE[u.pathname]);
    if(u.pathname==='/ping')return send(r,200,{app:'nanh-kit',version:VERSION});
    if((q.headers['x-nanh']||u.searchParams.get('t'))!==TOKEN)return no(403,'reload');
    const[,,...parts]=u.pathname.split('/'),a=await api({parts,post:q.method==='POST',q:u.searchParams,lang:L,body:(max,msg)=>body(q,max,msg)});return send(r,a.code,a.data,a.type);
  }catch(e){if(process.env.NANH_DEBUG)console.error(e);if(!r.headersSent)send(r,400,{error:e.message})}
});
const show=()=>{if(!process.argv.includes('--no-open'))start('explorer.exe',['http://127.0.0.1:'+PORT])};
server.on('error',e=>{if(e.code==='EADDRINUSE'){console.log('Nanh Kit is already running: http://127.0.0.1:'+PORT);show();setTimeout(()=>process.exit(0),800)}else throw e}).listen(PORT,'127.0.0.1',()=>{console.log('Nanh Kit '+VERSION+' is ready: http://127.0.0.1:'+PORT+'\nKeep this window open while you use it.');show()});
