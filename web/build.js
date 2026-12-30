// Builds the website (dist) and the claude.ai page (dist-account)
const fs=require('fs'),path=require('path'),esbuild=require('esbuild');const R=p=>path.join(__dirname,p),VERSION=require('../package.json').version;
for(const account of[false,true]){const D=R(account?'dist-account':'dist');
fs.rmSync(D,{recursive:true,force:true});fs.mkdirSync(D);
const swap={name:'browser parts',setup(b){
  b.onResolve({filter:/^(node:)?(fs|path|os|crypto|zlib)$/},a=>a.importer.includes('node_modules')?undefined:{path:R('shim/'+a.path.replace('node:','')+'.js')});
  if(account)b.onResolve({filter:/^\.\/claude$/},()=>({path:R('account.js')}));
  b.onResolve({filter:/^\.\/(claude|office|pages)$/},a=>/app[\\/]lib$/.test(a.resolveDir)?{path:R(a.path.slice(2)+'.js')}:undefined);
  b.onResolve({filter:/^nanh:tools$/},()=>({path:'tools',namespace:'nanh'}));
  b.onLoad({filter:/.*/,namespace:'nanh'},()=>({resolveDir:R('../app/tools'),contents:'module.exports=['+fs.readdirSync(R('../app/tools')).filter(f=>f.endsWith('.js')).sort().map(f=>`require('./${f}')`)+']'}))}};
esbuild.build({entryPoints:[R('main.js')],outfile:D+'/kit.js',bundle:true,minify:true,format:'iife',platform:'browser',target:'es2022',external:['./pdf.js'],inject:[R('shim/globals.js')],define:{ACCOUNT:String(account),VERSION:JSON.stringify(VERSION),global:'globalThis'},alias:{buffer:R('node_modules/buffer/index.js')},plugins:[swap],nodePaths:[R('node_modules')],legalComments:'external',logLevel:'info'}).then(()=>{
  const pub=R('../app/public/'),pdf=R('node_modules/pdfjs-dist/'),v='?v='+VERSION;
  // The browser refuses to connect to any address except this site and Claude
  const CSP="default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self' https://api.anthropic.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; base-uri 'none'; form-action 'none'";
  for(const f of['app.js','i18n.js','style.css','icon.svg'])fs.copyFileSync(pub+f,D+'/'+f);
  let h=fs.readFileSync(pub+'index.html','utf8').replace('<meta charset="utf-8">',m=>m+(account?'':`<meta http-equiv="Content-Security-Policy" content="${CSP}"><meta name="referrer" content="no-referrer">`)).replace('__TOKEN__','').replace(/(href|src)="\/(style\.css|i18n\.js|app\.js)"/g,`$1="$2${v}"`).replace(/(href|src)="\/icon\.svg"/g,'$1="icon.svg"').replace('<script src="app.js',`<script src="kit.js${v}"></script>$&`);
  if(account)h=h.replace('<title>Nanh Kit</title>',m=>m+'<meta name="claude:search" content="Audit tools in one page: fill an Excel working paper from PDFs and scans, explain expense changes between years, and translate Excel, PDF and Word into Vietnamese or English. Pick a tool, add files or folders, press Run and download the result. Green page with three illustrated cards.">');
  if(/(href|src)="\//.test(h)||!h.includes('kit.js'))throw Error('The page still has a laptop address');fs.writeFileSync(D+'/index.html',h);
  for(const[a,b]of[['legacy/build/pdf.min.mjs','pdf.js'],['legacy/build/pdf.worker.min.mjs','pdf.worker.js'],['LICENSE','pdf.LICENSE.txt']])fs.copyFileSync(pdf+a,D+'/'+b);
  if(account){const o={};for(const d of['cmaps','standard_fonts','wasm'])for(const f of fs.readdirSync(pdf+d))if(/\.(bcmap|pfb|ttf|wasm)$/.test(f)&&!f.startsWith('quickjs'))o[f]=fs.readFileSync(pdf+d+'/'+f,'base64');fs.writeFileSync(D+'/pdf-data.json','{'+Object.entries(o).map(([k,v])=>JSON.stringify(k)+':'+JSON.stringify(v)).join(',\n')+'}');fs.mkdirSync(D+'/wasm');for(const f of['jbig2','openjpeg'])fs.copyFileSync(pdf+`wasm/${f}_nowasm_fallback.js`,D+`/wasm/${f}_nowasm_fallback.js`)}
  else for(const d of['cmaps','standard_fonts','wasm','iccs'])fs.cpSync(pdf+d,D+'/'+d,{recursive:true});
}).catch(e=>{console.error(e);process.exit(1)});
}
