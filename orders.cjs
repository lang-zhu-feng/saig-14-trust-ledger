'use strict'
const crypto=require('node:crypto'),C=require('./engine.js')
const {get,all,run}=require('./storage.cjs')
const {check,clean,hash}=require('./common.cjs')
const now=()=>Date.now()/60000
function open(token){
 const auth=get('SELECT uid FROM sessions WHERE token=? AND expires>?',token,Date.now())
 if(!auth)return null
 const names={}
 for(const u of all('SELECT id,name FROM people'))names[u.id]=C.names[u.id]=u.name
 const decisions={}
 for(const d of all('SELECT * FROM decisions ORDER BY rowid'))decisions[d.id]=d
 const events={}
 for(const e of all('SELECT oid,body FROM review_events ORDER BY seq'))(events[e.oid]??=[]).push(JSON.parse(e.body))
 const reviewers=all('SELECT uid FROM reviewers').map(x=>x.uid)
 return {names,events,me:auth.uid,reviewers,admin:reviewers.includes(auth.uid),list:all('SELECT body FROM orders ORDER BY rowid').map(r=>JSON.parse(r.body)),decisions}
}
function inspect(s){
 for(const [i,n] of Object.entries(s.names))C.names[i]=n
 const closed=s.list.filter(o=>['done','fail'].includes(o.state))
 const flags=C.detect(closed)
 const held=new Map([...flags].filter(([id])=>s.decisions[id]?.status!=='放行'))
 return {closed,flags,held}
}
// Appeals and decisions share an ordered event stream. Only the author and
// the assigned reviewer see the text of an appeal.
function history(s,id){
 const events=s.events[id]||[],d=s.decisions[id]
 if(d&&!events.some(e=>e.kind==='decision'))return [{...d,kind:'decision'},...events]
 return events
}
function review(s,o,hits){
 const log=history(s,o.id),d=s.decisions[o.id]
 const split=log.findLastIndex(e=>e.kind==='decision')
 const appeals=log.slice(split+1).filter(e=>e.kind==='appeal')
 const reviewers=s.reviewers.filter(uid=>!C.member(o,uid))
 const allowed=reviewers.includes(s.me)
 const status=appeals.length?'待复核':d?.status||'待复核'
 const version=hash(JSON.stringify([hits,log])).slice(0,20)
 return {log,d,appeals,reviewers,allowed,status,version}
}
function record(s,id,event){
 ;(s.events[id]??=[]).push(event)
 run('INSERT INTO review_events(oid,body) VALUES(?,?)',id,JSON.stringify(event))
}
function message(s,uid,id,title,body,at,extra={}){
 if(uid==null)return
 const msg={id,title,body,at,...extra}
 run('INSERT INTO inbox(uid,body) VALUES(?,?)',uid,JSON.stringify(msg))
}
function personalScore(snapshot,uid){
 const {value,done,bad,n,sum}=C.score(snapshot.closed,uid,snapshot.held)
 return {value,done,bad,n,sum}
}
function notifyBoth(s,o,title,text,t,before,after){
 for(const uid of [o.a,o.b]){
   const receipt=before?{before:personalScore(before,uid),after:personalScore(after,uid)}:{}
   message(s,uid,o.id,title,text,t,receipt)
 }
}
function handleReview(s,p,o,t){
 const {me}=s,id=o.id,pre=inspect(s),hits=pre.flags.get(id)
 check(hits,'无复核权限')
 const r=review(s,o,hits)
 if(p.op==='decision')check(r.allowed,'无复核权限')
 if(p.op==='appeal')check(C.member(o,me),'只能为自己的订单提交说明')

 check(p.version===r.version,'订单有新进展，请先核对最新状态再提交。')
 const note=String(p.note??'').trim()

 if(p.op==='appeal'){
   check(r.status!=='放行'&&!r.appeals.some(a=>a.uid===me),'已放行或已提交说明，请查看最新进度')
   record(s,id,{kind:'appeal',uid:me,note,at:t})
   notifyBoth(s,o,'已申请复核','已收到补充说明。等待复核期间，履约和星级暂不计入。',t)
   for(const reviewer of r.reviewers)message(s,reviewer,id,'有新的复核申请','请核对参与者说明和关联订单。',t,{review:true})
   return
 }
 check(['放行','排除'].includes(p.status),'请选择复核结论')
 check(p.status!==r.status,'结论未变，无需重复提交')
 const decision={note,status:p.status,at:t,uid:me}
 // Persist the old-format decision in the history on its first revision.
 if(r.d&&!s.events[id]?.some(e=>e.kind==='decision'))record(s,id,{...r.d,kind:'decision'})
 record(s,id,{...decision,kind:'decision'})
 s.decisions[id]=decision
 run('INSERT INTO decisions VALUES(?,?,?,?,?)',id,me,p.status,note,t)
 notifyBoth(s,o,'复核已'+p.status,note,t,pre,inspect(s))
}
function view(s){
 const {me,admin,names}=s
 const {closed,flags,held}=inspect(s)
 const mine=s.list.filter(o=>C.member(o,me))
 const score=C.score(closed,me,held)
 const withOrder=(o,uid,include)=>{
   const mask=new Map(held)
   if(include)mask.delete(o.id)
   else mask.set(o.id,true)
   return personalScore({closed,held:mask},uid)
 }
 const list=mine.map(o=>{
   const shown=C.both(o),hits=flags.get(o.id)
   const impact=C.member(o,me)&&['done','fail'].includes(o.state)?{without:withOrder(o,me,false),included:!held.has(o.id),released:held.has(o.id)?withOrder(o,me,true):undefined}:undefined
   let reviewInfo
   if(hits&&C.member(o,me)){
     const r=review(s,o,hits)
     reviewInfo={
       version:r.version,waitingReviewer:!r.reviewers.length,
       submitted:r.appeals.some(a=>a.uid===me),pending:r.appeals.length,
       hits:hits.map(({k,observed})=>({k,observed})),
       log:r.log.filter(e=>e.kind==='decision'||(e.kind==='appeal'&&e.uid===me))
         .map(({kind,note,at,status})=>({kind,note,at,status}))
     }
   }
   return {...o,requestId:undefined,impact,reviewInfo,code:o.a===me&&o.state==='open'?o.code:undefined,reviews:shown?o.reviews:{},rated:!!o.reviews[me],held:held.has(o.id),result:hits?review(s,o,hits).status:''}
 })
 const cases=[]
 for(const [id,hits] of flags){
   const o=s.list.find(x=>x.id===id),r=review(s,o,hits)
   if(!r.allowed)continue
   cases.push({id,hits,decision:r.status==='待复核'?undefined:r.d,time:o.at,version:r.version,requests:r.appeals.length,
     log:r.log.filter(e=>e.kind!=='assign').map(e=>({kind:e.kind,note:e.note,status:e.status,at:e.at,role:e.uid===o.a?'求助人':'接单人'})),
     record:[...new Set(hits.flatMap(h=>h.ids))].map(k=>{
       const item=s.list.find(x=>x.id===k)
       return {id:k,title:item.title,a:names[item.a],b:names[item.b],x:item.reviews[item.a].stars,y:item.reviews[item.b].stars,tx:item.reviews[item.a].at,ty:item.reviews[item.b].at}
     })})
 }
 const visible=new Set([me,...list.flatMap(o=>[o.a,o.b])])
 const mail=all('SELECT mid,body,seen FROM inbox WHERE uid=? ORDER BY mid DESC',me).map(({body,mid,seen})=>({...JSON.parse(body),mid,seen})).filter(m=>!m.review||cases.some(c=>c.id===m.id))
 return {me,admin,canReview:admin||cases.length>0,list,cases,mail,names:Object.fromEntries([...visible].filter(k=>k!=null).map(k=>[k,names[k]])),score,rules:C.rules,labels:C.labels}
}
function action(s,p){
 const {me}=s,t=now()
 const id=clean(p.id,20)
 let o=s.list.find(r=>r.id===id)
 if(p.op==='read'){
   const mid=Number(p.mid)
   if(mid===0)run('UPDATE inbox SET seen=1 WHERE uid=?',me)
   else check(run('UPDATE inbox SET seen=1 WHERE uid=? AND mid=?',me,mid).changes,'消息不存在')
   return
 }
 const pre=['rate','confirm','withdraw'].includes(p.op)?structuredClone(inspect(s)):null
 if(p.op==='create'){
   const title=p.title.trim(),place=p.place.trim()
   const requestId=clean(p.requestId,64)
   if(requestId){
     const prior=s.list.find(item=>item.a===me&&item.requestId===requestId)
     if(prior){
       check(prior.title===title&&prior.place===place,'上次求助已发布，请先关闭窗口并刷新核对')
       return
     }
   }
   check(title&&place,'请填好互助事项和交接地点')
   check(s.list.filter(r=>r.a===me&&['open','accepted','delivered'].includes(r.state)).length<8,'已有 8 笔进行中的求助，请先完成或取消其中一笔，再重新发布')
   o={title,place,requestId,id:'H'+crypto.randomBytes(5).toString('hex').toUpperCase(),code:crypto.randomBytes(5).toString('hex').toUpperCase(),created:t,a:me,b:null,state:'open',reviews:{},fail:null}
   s.list.push(o)
 }else if(p.op==='accept'){
   o=s.list.find(r=>r.code===clean(p.code,20).toUpperCase()&&r.state==='open')
   check(o&&o.a!==me,'此码已失效或属于你的求助，请关闭后重新输入对方提供的新码')
   o.b=me;o.state='accepted';o.accepted=t
 }else{
   check(o,'找不到这笔互助')
   if(['appeal','decision'].includes(p.op))return handleReview(s,p,o,t)
   check(C.member(o,me),'只能操作自己的互助单')
   if(p.op==='cancel'){
     check(o.state==='open'&&o.a===me,'仅能取消自己尚未被接的求助')
     o.state='cancelled';o.cancelled=t
   }else if(p.op==='deliver'){
     check(o.state==='accepted'&&o.b===me,'只有接单者能标记送达')
     o.delivered=t;o.state='delivered'
   }else if(p.op==='confirm'){
     check(o.a===me&&o.state==='delivered','送达后由求助者确认收到')
     o.at=t;o.state='done'
   }else if(p.op==='withdraw'){
     check(['accepted','delivered'].includes(o.state),'订单状态已改变')
     o.at=t;o.state='fail';o.fail=me
   }else if(p.op==='rate'){
     check(o.state==='done',o.state==='fail'||o.state==='cancelled'?'互助已终止，无法评价。请返回订单记录。':'接单人须先标记送达，再由求助人确认收到，之后才能评价。')
     check(!o.reviews[me],'你已提交过本单评价，请关闭并查看最新进度。')
     C.evaluate([o],id,p.stars,typeof p.note==='string'?p.note.trim():'',{user:me,at:t})
   }else check(false,'此操作不可用，请刷新后重试')
 }
 if(p.op==='accept')message(s,o.a,o.id,'求助已被接下','等待对方送达，收到后再确认。',t)
 if(p.op==='deliver')message(s,o.a,o.id,'对方已送达','核实交接后，请确认收到并评价。',t)
 if(p.op==='confirm')notifyBoth(s,o,'已确认收到','计入履约。双方各评一次后揭晓星级。',t,pre,inspect(s))
 if(p.op==='withdraw')notifyBoth(s,o,'互助已终止','只记录主动终止一方未履约。',t,pre,inspect(s))
 if(p.op==='rate'&&C.both(o)){
   const post=inspect(s)
   if(!post.flags.has(o.id))notifyBoth(s,o,'互评已揭晓','双方评价已计入，可查看本单影响。',t,pre,post)
   // A newly closed group may also put earlier orders on hold.
   for(const [key,hits] of post.flags){
     if(pre.flags.has(key))continue
     const item=s.list.find(x=>x.id===key)
     const reason=hits.map(h=>C.labels[h.k]).join('、')
     notifyBoth(s,item,'待复核 · '+reason,'互评已揭晓。履约和星级暂不计入，可补充说明。',t,pre,post)
     for(const uid of s.reviewers)if(!C.member(item,uid))message(s,uid,key,'新增复核 · '+reason,'请查看关联订单并核实。',t,{review:true})
   }
 }
 run('INSERT INTO orders VALUES(?,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body',o.id,JSON.stringify(o))
}


module.exports={open,view,action}
