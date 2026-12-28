// Private pre-app results are keyed by name. Bulk entry generates new player IDs.
// These summaries describe previous tournaments and never enter the Elo ledger.
function normalizePrior(rows){
 if(!Array.isArray(rows)||rows.length>10000)throw Error('群赛成绩列表无效。')
 const seen=new Set(),out=[]
 const stat=(v,lo=0)=>num(v,lo,10000000)
 const valid=t=>Array.isArray(t)&&t.length===3&&stat(t[0])&&stat(t[1])&&stat(t[2],-10000000)
 function result(r,grouped){
   if(r==null)return null
   if(!Array.isArray(r)||!(r.length===4||grouped&&r.length===5&&['A','B'].includes(r[4]))||
      !stat(r[0],1)||!valid(r.slice(1,4)))throw Error('群赛名次、组别或胜负无效。')
   return r.slice()
 }
 for(const row of rows){
   const name=typeof row?.name==='string'?row.name.trim():''
   if(!name||name.length>16||seen.has(name))throw Error('群赛成绩中姓名为空、过长或重复。')
   seen.add(name)
   const one=result(row.one,false),two=result(row.two,true)
   if(one||two)out.push({name,one,two})
   else if(row.totals!=null){
     if(!valid(row.totals))throw Error('以往群赛汇总格式有误。')
     out.push({name,totals:row.totals.slice()})
   }else if(!Object.hasOwn(row,'one')&&!Object.hasOwn(row,'two'))throw Error('缺少群赛成绩。')
 }
 return out
}
function mergePrior(previous=[],incoming=[]){
 const map=new Map(previous.map(p=>[p.name,p]))
 for(const p of incoming){
   const old=map.get(p.name)
   // Re-import replaces a matching result. Never add the same wins twice or
   // discard individual finishes when importing a legacy totals-only table.
   if(!old)map.set(p.name,p)
   else if(p.one||p.two)map.set(p.name,{name:p.name,one:p.one||old.one||null,two:p.two||old.two||null})
   else if(!old.one&&!old.two)map.set(p.name,p)
 }
 return [...map.values()]
}
function priorFor(p){
 const row=state.priorResults?.find(x=>x.name===p.name)||recordFor(p)
 if(!row||!(row.one||row.two||row.totals))return null
 const [wins,losses,diff]=row.totals||[1,2,3].map(i=>(row.one?.[i]||0)+(row.two?.[i]||0))
 return {...row,wins,losses,diff}
}
function priorColumns(p){
 const rec=priorFor(p)
 return [rec?.wins??'',rec?.losses??'',rec?.diff??'',
   ...[0,1,2,3].map(i=>rec?.one?.[i]??''),...[0,1,2,3,4].map(i=>rec?.two?.[i]??'')]
}
function previewPrior(rows){
 const data=normalizePrior(rows)
 if(!data.length)return error('文件里没有以往群赛成绩。')
 const names=new Set(state.players.map(p=>p.name))
 const count=data.filter(x=>names.has(x.name)).length
 const extra=data.length-count
 const next=mergePrior(state.priorResults,data)
 const msg='读取到 '+data.length+' 人的以往群赛成绩，当前名单匹配 '+count+' 人。'+
   (extra?extra+' 人暂未参赛，成绩会保留到同名球员加入时。':'')+
   '按姓名补入本机，同一场群赛的明细以导入值为准，不重复累加。名单、Elo、赛程和比分保持不变。'
 ask('只补充以往群赛',msg,()=>{
   const updated={...state,priorResults:next}
   // Keep any unsaved roster edits. A new render will find the same draft.
   if(!draft||JSON.stringify(draft)===JSON.stringify(state.players)){tab='strength';draft=null}
   commit(updated,'已保存 '+data.length+' 人的以往群赛成绩',true,true)
 },'补入战绩')
}
