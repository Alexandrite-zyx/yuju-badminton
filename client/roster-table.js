// Read pasted Excel cells or the exported Elo table. Keep empty history columns
// in place so a missing first event cannot shift the second event into it.
function parseRosterTable(text){
 const full=['排名','姓名','性别','开赛elo','已赛','胜','负','变化','最新elo','以往群赛胜场','以往群赛负场','以往群赛胜分合计',
   '首次名次','首次胜','首次负','首次胜分','第二次名次','第二次胜','第二次负','第二次胜分','第二次组别','评分模式','更新比例','当晚表现分']
 const short=['姓名','性别','最新elo',...full.slice(9,12)]
 const rows=[],names=new Set()
 let order
 for(const [i,line] of text.replace(/^\uFEFF/,'').split(/\r\n?|\n/).entries()){
   if(!line.trim())continue
   const fail=msg=>{throw Error('第 '+(i+1)+' 行'+msg)}
   const sep=line.includes('\t')?'\t':line.includes(',')?',':null
   let cells=[]
   if(sep){
     const field=sep==='\t'?/ *(?:"((?:[^"]|"")*)" *|([^\t"]*))(\t|$)/y:/ *(?:"((?:[^"]|"")*)" *|([^,"]*))(,|$)/y
     for(;;){
       const part=field.exec(line)
       if(!part)fail('引号格式有误。请复制完整的一行。')
       cells.push((part[2]??part[1].replace(/""/g,'"')).trim().replace(/^'(?=[=+@-])/,''))
       if(!part[3])break
     }
   }else cells=line.trim().replace(/(最新|开赛)\s+elo/ig,'$1Elo').split(/[\s，、]+/)
   const n=cells.length
   if(![1,2,3,6,12,21,24].includes(n))fail('列数不正确。请粘贴姓名、性别、Elo 或完整的 Elo 明细表。')
   if(!order&&!rows.length&&cells.includes('姓名')){
     const keys=cells.map(x=>x.replace(/\s/g,'').toLowerCase())
     if(n<=6){
       const aliases={'elo':'最新elo','胜':'以往群赛胜场','胜场':'以往群赛胜场','负':'以往群赛负场','负场':'以往群赛负场','净胜分':'以往群赛胜分合计','胜分':'以往群赛胜分合计'}
       keys.forEach((key,j)=>{if(Object.hasOwn(aliases,key))keys[j]=aliases[key]})
     }
     order=(n<=6?short:full).slice(0,n).map(k=>keys.indexOf(k))
     if(order.includes(-1))fail('表头不匹配。请保留导出的完整列名。')
     continue
   }
   if(order){
     if(order.length!==n)fail('列数与表头不一致。')
     cells=order.map(j=>cells[j])
   }
   const number=(v,label,min=0,max=10000000)=>{
     if(!/^[+-]?\d+$/.test(v)||+v<min||+v>max)fail('的'+label+'无效，请检查整数和列顺序。')
     return +v
   }
   if(n>=12){
     number(cells[0],'排名',1)
     number(cells[3],'开赛 Elo',-50000,50000)
     for(const j of [4,5,6,7])number(cells[j],full[j],j===7?-1000000:0)
     // Import the settled Elo and history only. Never blend the performance twice.
     cells=[cells[1],cells[2],...cells.slice(8,21)]
   }
   const [name,sex,value]=cells
   if(!name||name.length>16||/[\u0000-\u001f]/.test(name))fail('姓名无效，请填写 1 至 16 个字符。')
   if(names.has(name))fail('姓名重复，请使用昵称区分。')
   names.add(name)
   const row={name}
   if(sex){
     if(!['男','女','M','F'].includes(sex.toUpperCase()))fail('性别须为男或女。')
     row.sex=sex
   }
   if(value)row.value=number(value,'Elo',-50000,50000)
   if(n>=6&&(!sex||!value))fail('缺少性别或 Elo。')
   const summary=v=>[number(v[0],'胜场'),number(v[1],'负场'),number(v[2],'胜分',-10000000)]
   const detail=v=>v.some(Boolean)?[number(v[0],'名次',1),...summary(v.slice(1))]:null
   const total=cells.slice(3,6),totals=total.some(Boolean)?summary(total):null
   const one=detail(cells.slice(6,10)),two=detail(cells.slice(10,14)),group=cells[14]?.toUpperCase()
   if(group){
     if(!two||!['A','B'].includes(group))fail('第二次成绩或组别不正确。')
     two.push(group)
   }
   if(one||two){
     if(totals?.some((v,j)=>v!==(one?.[j+1]??0)+(two?.[j+1]??0)))fail('历史合计与两次群赛成绩不符。')
     row.prior={name,one,two}
   }else if(totals)row.prior={name,totals}
   rows.push(row)
 }
 if(!rows.length)throw Error('请先粘贴球员名单。')
 return rows
}
