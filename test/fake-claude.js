// Stands in for Claude in tests: fixed answers, no network, no cost.
let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{
  const a=process.argv,schema=JSON.parse(a[a.indexOf('--json-schema')+1]).properties,sys=require('fs').readFileSync(a[a.indexOf('--system-prompt-file')+1],'utf8'),text=JSON.parse(s).message.content.map(c=>c.text||'').join('\n');let r;
  if(text.includes('FORCE-LIMIT'))return console.log(JSON.stringify({type:'result',is_error:true,result:'usage limit reached'}));
  r=require('./answers')(schema,sys,text);
  console.log(JSON.stringify({type:'result',is_error:false,structured_output:r,total_cost_usd:.01,usage:{input_tokens:10,output_tokens:5}}));
});
