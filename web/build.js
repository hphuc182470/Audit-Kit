// Builds the claude.ai page into web/dist
const fs=require('fs'),path=require('path'),esbuild=require('esbuild');const R=p=>path.join(__dirname,p),D=R('dist'),VERSION=require('../package.json').version;
fs.rmSync(D,{recursive:true,force:true});fs.mkdirSync(D);
const swap={name:'browser parts',setup(b){
  b.onResolve({filter:/^(node:)?(fs|path|os|crypto|zlib)$/},a=>a.importer.includes('node_modules')?undefined:{path:R('shim/'+a.path.replace('node:','')+'.js')});
  b.onResolve({filter:/^\.\/(claude|office|pages)$/},a=>/app[\\/]lib$/.test(a.resolveDir)?{path:R(a.path.slice(2)+'.js')}:undefined);
  b.onResolve({filter:/^nanh:tools$/},()=>({path:'tools',namespace:'nanh'}));
  b.onLoad({filter:/.*/,namespace:'nanh'},()=>({resolveDir:R('../app/tools'),contents:'module.exports=['+fs.readdirSync(R('../app/tools')).filter(f=>f.endsWith('.js')).sort().map(f=>`require('./${f}')`)+']'}))}};
esbuild.build({entryPoints:[R('main.js')],outfile:D+'/kit.js',bundle:true,minify:true,format:'iife',platform:'browser',target:'es2022',external:['./pdf.js'],inject:[R('shim/globals.js')],define:{VERSION:JSON.stringify(VERSION),global:'globalThis'},alias:{buffer:R('node_modules/buffer/index.js')},plugins:[swap],nodePaths:[R('node_modules')],legalComments:'external',logLevel:'info'}).then(()=>{
  const pub=R('../app/public/'),pdf=R('node_modules/pdfjs-dist/'),v='?v='+VERSION;
  for(const f of['app.js','i18n.js','style.css','icon.svg'])fs.copyFileSync(pub+f,D+'/'+f);
  fs.mkdirSync(D+'/ledger');for(const f of fs.readdirSync(pub+'ledger'))fs.copyFileSync(pub+'ledger/'+f,D+'/ledger/'+f);
  for(const[a,b]of[['xlsx/LICENSE','xlsx.LICENSE.txt'],['exceljs/LICENSE','exceljs.LICENSE.txt']])fs.copyFileSync(R('node_modules/'+a),D+'/ledger/'+b);
  // claude.ai refuses a script that holds raw control characters, so they are written as escapes
  const CTRL=/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g;
  for(const[a,b]of[['xlsx/dist/xlsx.full.min.js','xlsx.js'],['exceljs/dist/exceljs.min.js','exceljs.js']]){const c=esbuild.transformSync(fs.readFileSync(R('node_modules/'+a),'utf8'),{charset:'ascii',minifyWhitespace:true,legalComments:'inline'}).code.replace(CTRL,x=>'\\x'+x.charCodeAt(0).toString(16).padStart(2,'0'));fs.writeFileSync(D+'/ledger/'+b,c)}
  let h=fs.readFileSync(pub+'index.html','utf8').replace('__TOKEN__','').replace(/(href|src)="\/(style\.css|i18n\.js|app\.js)"/g,`$1="$2${v}"`).replace(/(href|src)="\/icon\.svg"/g,'$1="icon.svg"').replace('<script src="app.js',`<script src="kit.js${v}"></script>$&`);
  h=h.replace('</head>',`<link rel="stylesheet" href="ledger/ledger.css${v}"></head>`);
  h=h.replace('<title>Nanh Kit</title>',m=>m+'<meta name="claude:search" content="Audit tools in one page: fill an Excel working paper from PDFs and scans, explain expense changes between years, translate Excel, PDF and Word into Vietnamese or English, and reconcile a ledger with another monthly source. Pick a tool, add files or folders, press Run and download the result. Green page with four illustrated cards.">');
  if(/(href|src)="\//.test(h)||!h.includes('kit.js'))throw Error('The page still has a laptop address');fs.writeFileSync(D+'/index.html',h);
  for(const[a,b]of[['legacy/build/pdf.min.mjs','pdf.js'],['legacy/build/pdf.worker.min.mjs','pdf.worker.js'],['LICENSE','pdf.LICENSE.txt']])fs.copyFileSync(pdf+a,D+'/'+b);
  const o={};for(const d of['cmaps','standard_fonts','wasm'])for(const f of fs.readdirSync(pdf+d))if(/\.(bcmap|pfb|ttf|wasm)$/.test(f)&&!f.startsWith('quickjs'))o[f]=fs.readFileSync(pdf+d+'/'+f,'base64');fs.writeFileSync(D+'/pdf-data.json','{'+Object.entries(o).map(([k,v])=>JSON.stringify(k)+':'+JSON.stringify(v)).join(',\n')+'}');fs.mkdirSync(D+'/wasm');for(const f of['jbig2','openjpeg'])fs.copyFileSync(pdf+`wasm/${f}_nowasm_fallback.js`,D+`/wasm/${f}_nowasm_fallback.js`);
}).catch(e=>{console.error(e);process.exit(1)});
