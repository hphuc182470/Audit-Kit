// Fixed answers used by every test instead of the real Claude.
module.exports=(schema,sys,text)=>{let r;
  if(schema.facts)r={title:'Payslip',codes:['E-1002'],period:'2026-01',facts:[{label:'Basic',value:'2000',page:1}],checks:'agrees',unclear:[]};
  else if(schema.items)r={items:JSON.parse(text.split('\n').pop()).filter(x=>x[1]!=='Client: Example Co').map(([i,t])=>({i,t:'VI '+t}))};
  else if(schema.blocks)r={blocks:[{type:'heading',text:'Hợp đồng',cells:[],page:1},{type:'row',text:'',cells:['Lương','2000'],page:1}],unclear:[]};
  else{const w=(c,k,v)=>({sheet:(sys.match(/only for the sheet "([^"]+)"/)||[])[1]||'TOD payroll',cell:c,kind:k,value:v,why:'test',source:'p1',refs:[{file:(text.match(/### (.+)/)||[])[1]||'',page:9}]}),flux=/roll forward an expense/.test(sys),follow=text.includes('Your earlier answer');
    r={understood:'Filled one row.',summary:follow?'Follow-up done.':'Finished.',edits:flux?[]:follow?[w('D3','number','30')]:[w('C3','number','2000'),w('E3','number','1'),w('B9','text','x')],boxes:flux?[{id:'T1',text:'**{h} Travel**\nIn FY2026, travel increased by 140 (14%) compared to FY2025.',why:'rolled'}]:[],issues:[],questions:follow?[]:[{q:'Is the bonus right?',options:['Yes','No']}]}}
  return r;
};
