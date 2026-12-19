'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const c=require('./engine.js'),sample=require('./模拟互助记录.json')
c.names.push(...require('./samples.cjs').names)
const hits=c.detect(sample)
const both=sample.filter(o=>o.state==='done'&&c.both(o))
assert.equal(sample.length,239)
assert.equal(new Set(sample.map(o=>o.id)).size,239)
assert.equal(both.length,222)
const cases=c.labels.map((label,k)=>({类别:label,订单:[...hits].filter(([,rules])=>rules.some(h=>h.k===k)).map(([id])=>id)}))
assert.deepEqual(cases.map(x=>x.订单),[['T1232'],['T1233','T1234','T1235','T1236'],['T1237','T1238','T1239']])
const members=new Set(sample.flatMap(o=>[o.a,o.b]))
assert.equal(members.size,32)
for(const id of members){
 const records=sample.filter(o=>!hits.has(o.id)&&[o.a,o.b].includes(id))
 const completed=records.filter(o=>o.state==='done')
 const total=completed.length+records.filter(o=>o.fail===id).length
 const stars=completed.filter(o=>Object.keys(o.reviews).length===2).map(o=>o.reviews[o.a===id?o.b:o.a].stars)
 const sum=stars.reduce((n,x)=>n+x,0),avg=stars.length?sum/stars.length:3.5
 const target=total?Math.round(60*completed.length/total+8*avg):null
 const actual=c.score(sample,id,hits)
 assert.deepEqual([actual.done,actual.total,actual.n,actual.sum,actual.value],[completed.length,total,stars.length,sum,target])
}
const outcome={样本来源:'独立生成的模拟互助记录.json，仅在此脚本读取，无账号、无数据库',订单:sample.length,完成互评:both.length,身份数:members.size,独立复算:'32 人一致',命中:cases,恢复:[]}
for(const [id,rules] of hits){
 const o=sample.find(o=>o.id===id),mask=new Map(hits)
 mask.delete(id)
 const impact=[o.a,o.b].map(user=>{
   const a=c.score(sample,user,hits),b=c.score(sample,user,mask)
   assert.equal(b.done,a.done+1);assert.equal(b.n,a.n+1)
   assert.equal(b.sum-a.sum,o.reviews[c.other(o,user)].stars)
   return {完成:[a.done,b.done],履约率:[a.rate,b.rate],信用分:[a.value,b.value]}
 })
 outcome.恢复.push({编号:id,依据:rules.map(r=>r.observed),影响:impact})
}
const dest=path.join(__dirname,'09-样本结果-'+Date.now()+'.json')
fs.writeFileSync(dest,JSON.stringify(outcome,null,2))
console.log('239 单、222 笔双向互评、32 人复算、3 类异常及 8 单放行对照通过',path.basename(dest))
