// 信用计算和异常识别。时间单位为分钟。
const Credit = (() => {
  const names=[]
  const labels = ['高频互评','集中满星','循环好评']
  const rules = ['同一对同学在 7 天内完成双向评价，第 4 个订单起标记，双方角色互换也计数。','同一评价人 10 分钟内给至少 4 位不同同学打满星，标记窗口内相关订单。','24 小时内，三位不同的求助者依次给下一位帮忙者打满星，形成闭环，标记环内三单。']
  const now = 0
  const stamp = t => new Date(Date.UTC(2026,11,18,10,30)+t*60000).toISOString().slice(5,16).replace('T',' ')
  const other = (o,id) => o.a===id?o.b:o.a
  const member = (o,id) => o.a===id||o.b===id
  const both = o => !!(o.reviews[o.a]&&o.reviews[o.b])
  function evaluate(list,id,stars,note='',t=now){
    const o=list.find(r=>r.id===id)
    if(!o||o.fail!==null||!member(o,t.user)||o.reviews[t.user]||!Number.isInteger(stars)||stars<1||stars>5||!Number.isFinite(t.at)||t.at<o.at)throw Error('该评价无效或已提交')
    o.reviews[t.user]={stars,at:t.at,note:Array.from(String(note).trim()).slice(0,80).join('')}
  }
  function detect(list){
    const found=new Map(),pairs=new Map(),bursts=new Map(),edges=[]
    const elapsed=group=>{
      const ms=Math.round((group.at(-1).t-group[0].t)*60000)
      if(ms<1000)return '不足 1 秒'
      return Math.floor(ms/60000)+' 分 '+Math.floor(ms/1000)%60+' 秒'
    }
    const mark=(o,k,info,group,observed)=>{
      if(!found.has(o.id))found.set(o.id,[])
      const hits=found.get(o.id)
      if(!hits.some(h=>h.k===k))hits.push({k,info,observed:observed+'。首末间隔 '+elapsed(group),ids:group.map(e=>e.o.id)})
    }
    const put=(m,key,x)=>{if(!m.has(key))m.set(key,[]);m.get(key).push(x)}
    const sorted=a=>a.sort((x,y)=>x.t-y.t||x.o.id.localeCompare(y.o.id))
    for(const o of list){
      if(o.fail!==null||!both(o))continue
      const a=o.reviews[o.a],b=o.reviews[o.b]
      put(pairs,[o.a,o.b].sort().join('-'),{o,t:Math.max(a.at,b.at)})
      for(const u of [o.a,o.b])if(o.reviews[u].stars===5)put(bursts,u,{o,t:o.reviews[u].at,to:other(o,u)})
      if(a.stars===5)edges.push({o,t:a.at})
    }
    for(const arr of pairs.values())sorted(arr).forEach((x,i)=>{
      const window=arr.slice(0,i+1).filter(y=>x.t-y.t<=7*1440)
      if(window.length>=4)mark(x.o,0,names[x.o.a]+' 与 '+names[x.o.b]+' 在 7 天内互评 '+window.length+' 次',window,'7 天内同一对同学已互评 '+window.length+' 单，含角色互换')
    })
    for(const [u,arr] of bursts)sorted(arr).forEach((x,i)=>{
      const w=arr.slice(0,i+1).filter(y=>x.t-y.t<=10)
      const n=new Set(w.map(e=>e.to)).size
      if(n>=4)for(const e of w)mark(e.o,1,names[u]+' 在 10 分钟内给 '+n+' 人打满星',w,'10 分钟内同一人给 '+n+' 位不同同学打满星，共 '+w.length+' 单')
    })
    const out=new Map()
    for(const x of sorted(edges))put(out,x.o.a,x)
    for(const x of edges)for(const y of out.get(x.o.b)||[]){
      if(y.o.b===x.o.a||y.t<x.t||y.t-x.t>1440)continue
      for(const z of out.get(y.o.b)||[]){
        if(z.o.b!==x.o.a||z.t<y.t||z.t-x.t>1440)continue
        const ring=[x,y,z], info=[x.o.a,y.o.a,z.o.a,x.o.a].map(n=>names[n]).join(' → ')
        for(const e of ring)mark(e.o,2,info,ring,'24 小时内三人依次给出满星，甲 → 乙 → 丙 → 甲')
      }
    }
    return found
  }
  function score(list,id,hits=detect(list)){
    const mine=list.filter(o=>member(o,id)),valid=mine.filter(o=>!hits.has(o.id))
    const done=valid.filter(o=>o.fail===null),bad=valid.filter(o=>o.fail===id).length
    const stars=done.filter(both).map(o=>o.reviews[other(o,id)].stars)
    const sum=stars.reduce((a,b)=>a+b,0),n=stars.length,avg=n?sum/n:3.5
    const total=done.length+bad,rate=total?done.length/total:0
    return {done:done.length,bad,total,n,sum,avg,rate,value:total?Math.round(60*rate+8*avg):null,held:mine.length-valid.length,excused:valid.length-total}
  }
  return {score,detect,evaluate,both,other,member,stamp,names,labels,rules}
})()
if(typeof module!=='undefined')module.exports=Credit
