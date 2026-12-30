// Stands in for Claude in tests: fixed answers, no network, no cost.
let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{
  const a=process.argv,schema=JSON.parse(a[a.indexOf('--json-schema')+1]).properties,sys=require('fs').readFileSync(a[a.indexOf('--system-prompt-file')+1],'utf8'),text=JSON.parse(s).message.content.map(c=>c.text||'').join('\n');let r;
  if(text.includes('FORCE-LIMIT'))return console.log(JSON.stringify({type:'result',is_error:true,result:'usage limit reached'}));
  if(schema.facts)r={title:'Payslip',codes:['E-1002'],period:'2026-01',facts:[{label:'Basic',value:'2000',page:1}],checks:'agrees',unclear:[]};
  else if(schema.items)r={items:JSON.parse(text.split('\n').pop()).filter(x=>x[1]!=='Client: Example Co').map(([i,t])=>({i,t:'VI '+t}))};
  else if(schema.blocks)r={blocks:[{type:'heading',text:'Hợp đồng',cells:[],page:1},{type:'row',text:'',cells:['Lương','2000'],page:1}],unclear:[]};
  else{const w=(c,k,v)=>({sheet:'TOD payroll',cell:c,kind:k,value:v,why:'test',source:'p1'}),flux=/roll forward an expense/.test(sys),follow=text.includes('Your earlier answer');
    r={understood:'Filled one row.',summary:follow?'Follow-up done.':'Finished.',edits:flux?[]:follow?[w('D3','number','30')]:[w('C3','number','2000'),w('E3','number','1'),w('B9','text','x')],boxes:flux?[{id:'T1',text:'**{h} Travel**\nIn FY2026, travel increased by 140 (14%) compared to FY2025.',why:'rolled'}]:[],issues:[],questions:follow?[]:[{q:'Is the bonus right?',options:['Yes','No']}]}}
  console.log(JSON.stringify({type:'result',is_error:false,structured_output:r,total_cost_usd:.01,usage:{input_tokens:10,output_tokens:5}}));
});
