const $=id=>document.getElementById(id), modal=$('modal')
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const btn=(act,name,id='',cls='primary')=>'<button type="button" data-action="'+act+'" data-id="'+id+'" class="'+cls+'">'+name+'</button>'
const stamp=t=>t?new Date(t*60000).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}):''
const tag=s=>'<span class="tag">'+s+'</span>'
let watching=null,s={},tab=0,register=true,working=false,revision=0,timer,stars,filter='',limit=15
const me=()=>s.me
const name=i=>esc(s.names[i])
const owner=o=>o.a===me()
const complete=o=>Object.keys(o.reviews).length===2
const statuses={open:'等人接单',accepted:'帮忙中',delivered:'待确认收到',cancelled:'已取消',fail:'未履约'}
const status=o=>o.state==='done'?(complete(o)?'已互评':o.rated?'等对方评价':'待我评价'):statuses[o.state]
const mine=()=>s.list.filter(o=>o.a===me()||o.b===me()).reverse()
const active=o=>['open','accepted','delivered'].includes(o.state)||o.state==='done'&&!complete(o)
function toast(t){
 clearTimeout(timer);$('toast').textContent=t;$('toast').style.display='block'
 timer=setTimeout(()=>$('toast').style.display='none',3000)
}
function pop(title,html){
 watching=null;modal.innerHTML='<div class="title"><h2 id="dialogTitle">'+title+'</h2>'+btn('close','×','','close').replace('<button','<button aria-label="关闭并返回"')+'</div>'+html+'<p role="alert" class="error"></p>'
 modal.querySelectorAll('form').forEach(f=>f.noValidate=true)
 if(!modal.open)modal.showModal()
 modal.querySelector('.close').focus({preventScroll:true});modal.scrollTop=0
}
async function request(op,data={}){
 const controller=new AbortController(),alarm=setTimeout(()=>controller.abort(),12000)
 try{
 const r=await fetch('/api',{signal:controller.signal,method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,...data})})
 const json=await r.json()
 if(json.error)throw Object.assign(Error(json.error),{fields:json.fields,public:true})
 return json
 }finally{clearTimeout(alarm)}
}
async function perform(op,data={},callback=null){
 if(working)return
 if(showFields(validate(op,data)))return
 working=true;revision++
 try{
  const res=await request(op,data)
  if(op==='preview'&&res.owner){callback(res);return}
  modal.close();s=res
  if(s.score&&!s.mail){$('app').innerHTML='<section class="panel retry"><h2>服务版本较早</h2><p>请保留数据库，重启本题服务后刷新页面。</p></section>';s={};return}
  render()
  if(s.score&&callback)callback(res)
 }catch(e){
  if(e.fields&&showFields(e.fields))return
  const el=document.querySelector('dialog[open] .error')||document.querySelector('main .error')
  const network=!e.public
  const msg=network?'未收到回复。请检查本机服务后重试，已填写的内容仍在。':e.message
  if(!s.score&&op==='state'){
   $('app').innerHTML='<section class="panel retry"><h1>暂时连不上本机服务</h1><p>请运行本题「启动.cmd」，再点重新连接。</p>'+btn('reconnect','重新连接')+'</section>'
   return
  }
  if(el){
    el.textContent=msg
    if(modal.open&&['appeal','decision'].includes(op)&&msg.includes('新进展')){
      el.insertAdjacentHTML('beforeend',btn('refreshReview','保留文字并核对',data.id,'secondary'))
    }
    el.tabIndex=-1;el.focus();el.scrollIntoView({block:'nearest'})
  }else toast(msg)
 }finally{working=false}
}
function showFields(fields){
 const box=modal.open?modal:$('app')
 box.querySelectorAll('.field-error').forEach(el=>el.remove())
 box.querySelectorAll('[aria-invalid]').forEach(el=>{el.removeAttribute('aria-invalid');el.removeAttribute('aria-errormessage')})
 const error=box.querySelector('.error')
 if(error)error.textContent=''
 let first=null
 for(const [key,text] of Object.entries(fields)){
   const node=box.querySelector(key==='stars'?'.stars button':'[name="'+key+'"]')
   if(!node)continue
   const el=document.createElement('small')
   el.id='issue-'+key;el.className='field-error';el.setAttribute('role','alert');el.textContent=text
   node.setAttribute('aria-invalid','true');node.setAttribute('aria-errormessage',el.id)
   const anchor=key==='stars'?$('starHint'):node
   anchor.after(el);first??=node
 }
 if(first){first.focus({preventScroll:true});first.scrollIntoView({block:'center'});return true}
 return false
}
function clearIssue(field){
 const el=$('issue-'+field)
 if(!el)return
 const node=document.querySelector('[aria-errormessage="'+el.id+'"]')
 node?.removeAttribute('aria-invalid');node?.removeAttribute('aria-errormessage');el.remove()
}
document.addEventListener('input',e=>{
 const node=e.target
 if(!node.name)return
 const op=node.form?.id==='auth'?(register?'register':'login'):node.form?.id==='join'?'preview':node.form?.id||($('reason')?'decision':'rate')
 const data=node.form?Object.fromEntries(new FormData(node.form)):{[node.name]:node.value}
 const err=validate(op,data)[node.name]
 const el=$('issue-'+node.name)
 if(el&&err)el.textContent=err
 else clearIssue(node.name)
 if(node.name==='name'&&!register&&!validate('login',data).pass)clearIssue('pass')
 const alert=(modal.open?modal:$('app')).querySelector('.error')
 if(alert&&!alert.querySelector('button'))alert.textContent=''
})
function enter(nickname=''){
 $('nav').innerHTML='';$('people').innerHTML=btn('rules','公开信用规则','','secondary');$('logout').hidden=true
 $('mode').textContent='仅供同学互助 · 不填写真实姓名、学号或联系方式'
 $('app').innerHTML=`<div class="welcome">
 <section class="panel access">
   <div class="title"><h1>${register?'创建互助账号':'登录豚豚互助'}</h1>${btn('toggle',register?'已有账号，登录':'注册新账号','','')}</div>
   <p class="sub">${register?'用昵称参与互助。请设置专用密码，妥善保管。':'登录后继续处理互助，查看自己的评价和复核进度。'}</p>
   <form id="auth" class="stack" novalidate>
     <label>昵称<input name="name" value="${esc(nickname)}" autocomplete="username" required placeholder="2–16 个字，如云杉_7"></label>
     <label>密码<input name="pass" type="password" required autocomplete="${register?'new-password':'current-password'}" placeholder="8–100 位"></label>
     <button class="primary">${register?'注册并进入':'登录'}</button>
     <p class="error" role="alert"></p>
   </form>
 </section>
 <section class="credit intro">
   <div><span class="light">校园互助　／　双向评价</span><h2>每一分，都能自己算清</h2></div>
   <ol><li><b>完成互助</b><p>发起求助或凭码接单，确认收到后开启互评。</p></li>
   <li><b>独立评价</b><p>每人评一次。双方提交后才揭晓星级和留言。</p></li>
   <li><b>核对个人信用</b><p>逐单查看履约和星级变化，遇到误判可申请复核。</p></li></ol>
   <div>${btn('rules','查看公开规则 →','','')}</div>
 </section></div>`
}
function eligibility(o){
 const reasons={
   open:'尚不能评价 · 等待接单、送达和确认收到。',
   accepted:'尚不能评价 · 接单人送达后，求助人还需确认收到。',
   delivered:'尚不能评价 · 等求助人确认收到后再评。',
   fail:'本单未履约，不能评价。',
   cancelled:'求助已取消，不能评价。'
 }
 if(o.state!=='done')return reasons[o.state]
 if(complete(o))return '已互评 · 每人限评一次，可查看双方评价。'
 return o.rated?'已提交 · 无需重评，等待对方独立评价。':'可以评价 · 求助人已确认收到。'
}
function next(o){
 if(o.state==='open')return '将一次性接单码交给指定同学，对方登录后点「凭码接单」。'
 if(o.state==='accepted')return owner(o)?name(o.b)+' 已接单。等对方在交接地点送达。':'请前往 '+esc(o.place)+'，交接后再标记送达。'
 if(o.state==='delivered')return owner(o)?name(o.b)+' 已标记送达。请核实物品，确认收到后才可互评。':'你已标记送达。等 '+name(o.a)+' 确认收到，双方就能互评。'
 if(o.state==='done')return name(o.b)+' 已送达，'+name(o.a)+' 已确认收到。'+(complete(o)?'双方已完成互评。':o.rated?'你的评价已保存，等对方提交后一起揭晓。':'现在可以评价这次互助了。')
 if(o.state==='fail')return name(o.fail)+' 主动终止了互助，仅记本人未履约。'
 return '已取消，双方都不计分。'
}
function controls(o){
 if(o.state==='open')return btn('copy','复制接单码',o.id)
 if(o.state==='accepted')return !owner(o)?btn('deliver','标记已送达',o.id):''
 if(o.state==='delivered'&&owner(o))return btn('confirm','确认收到',o.id)
 if(o.state==='done'&&!complete(o)&&!o.rated)return btn('rate','去评价',o.id)
 return ''
}
function track(o){
 if(!active(o)&&o.state!=='done')return ''
 const steps=['发起求助','接单','送达','确认收到','双方互评']
 const stage=complete(o)?5:['open','accepted','delivered','done'].indexOf(o.state)+1
 return '<div class="track">'+steps.map((t,i)=>'<div class="'+(i<stage?'past':i===stage?'current':'')+'"><b>'+(i<stage?'✓':i+1)+'</b><span>'+t+'</span></div>').join('')+'</div>'
}
function card(o){
 return '<section class="panel task"><div class="row"><h2>'+esc(o.title)+'</h2>'+tag(status(o))+'</div><p class="sub">'+esc(o.place)+'　·　'+(owner(o)?'我发起的':'我接的')+'　·　'+stamp(o.created)+'</p>'+track(o)+'<div class="eligibility">'+eligibility(o)+'</div>'+
 '<div class="prompt"><div>'+next(o)+(o.code?'<div class="code">'+o.code+'</div>':'')+'</div><div class="tools">'+controls(o)+'</div></div><div class="row"><small>'+o.id+'</small>'+btn('detail','查看过程 ›',o.id,'')+'</div></section>'
}
const categories=[
 {label:'好评',range:'4–5 星',color:'#00877a'},
 {label:'中评',range:'3 星',color:'#e2a332'},
 {label:'差评',range:'1–2 星',color:'#cf554e'}
]
function received(){
 const groups=categories.map(()=>[])
 for(const o of mine()){
  if(o.state!=='done'||!complete(o)||o.held)continue
  const u=owner(o)?o.b:o.a,r=o.reviews[u]
  groups[r.stars>=4?0:r.stars===3?1:2].push({o,u,r})
 }
 return groups
}
function percent(n,total){return !total?'—':Number((100*n/total).toFixed(1))+'%'}
function reviewChart(){
 const groups=received(),total=s.score.n
 let acc=0
 const arcs=categories.map(({color,label},i)=>{
  const n=groups[i].length
  if(!n)return ''
  const a=acc,angle=2*Math.PI*n/total;acc+=angle
  const point=(ang,r)=>[95+r*Math.sin(ang),95-r*Math.cos(ang)].join(' ')
  const gap=n===total?0:Math.min(0.016,angle/8),from=a+gap,to=acc-gap,big=to-from>Math.PI?1:0
  const d=n===total?'M95 10 A85 85 0 1 1 95 180 A85 85 0 1 1 95 10 M95 38 A57 57 0 1 0 95 152 A57 57 0 1 0 95 38':
    'M'+point(from,85)+' A85 85 0 '+big+' 1 '+point(to,85)+' L'+point(to,57)+' A57 57 0 '+big+' 0 '+point(from,57)+' Z'
  const desc=label+' '+n+' 条，'+percent(n,total)
  return '<path d="'+d+'" fill="'+color+'" data-action="reviews" data-id="'+i+'" role="button" tabindex="0" aria-label="'+desc+'"><title>'+desc+'</title></path>'
 }).join('')
 return '<section class="panel distribution"><div class="title"><h2>收到的评价</h2>'+tag('有效互评 '+total+' 条')+'</div><div class="distribution-body"><div class="pie"><svg viewBox="0 0 190 190" aria-label="评价分布">'+(arcs||'<circle cx="95" cy="95" r="71" fill="none" stroke="#e8efec" stroke-width="28"/>')+'</svg><div><strong>'+percent(groups[0].length,total)+'</strong><small>好评率</small></div></div><div class="legend">'+categories.map((c,i)=>'<button data-action="reviews" data-id="'+i+'"><i style="background:'+c.color+'"></i><span>'+c.label+'<small>'+c.range+'</small></span><b>'+groups[i].length+' 条</b><em>'+percent(groups[i].length,total)+'</em></button>').join('')+'</div></div><p class="sub">'+(total?'点击扇区或分类查看订单和留言。待复核或已排除的订单不计入。':'确认收到后双方各评一次，才会显示评价分布。')+'</p></section>'
}
function reviewList(i){
 const group=received()[i]
 pop(categories[i].label+' · '+group.length+' 条','<div class="stack">'+(group.map(({o,u,r})=>'<div class="review"><div class="row"><h3>'+esc(o.title)+'</h3>'+tag(r.stars+' 星')+'</div><small>'+name(u)+' · '+stamp(r.at)+'</small><p>'+esc(r.note||'未填写留言')+'</p>'+btn('detail','查看互助过程 ›',o.id,'')+'</div>').join('')||'<p class="empty">还没有收到这类评价</p>')+'</div>')
}
document.addEventListener('keydown',e=>{if(e.target.matches('path[data-action]')&&['Enter',' '].includes(e.key)){e.preventDefault();reviewList(+e.target.dataset.id)}})
function breakdown(x){
 if(!x.total)return '<p class="light">完成首单后开始计算。履约占 60 分，收到的星级占 40 分。</p>'
 const a=60*x.rate,b=8*x.avg
 const line=(text,n,cap)=>'<div class="barline"><div>'+text+'<b>'+Number(n.toFixed(2))+' / '+cap+'</b></div><progress value="'+n+'" max="'+cap+'"></progress></div>'
 return line('履约 '+x.done+' / '+x.total+' 单',a,60)+line(x.n?'收到 '+x.sum+' 星 ÷ '+x.n+' 条':'暂无互评，暂按 3.5 星',b,40)+'<small>两项用原值相加，最后四舍五入。</small>'
}
const valueOfScore=x=>x.value??'—'
function ratio(x){return percent(x.done,x.done+x.bad)}
function formula(x){
 const total=x.done+x.bad
 if(!total)return '暂无可计订单，信用分待积累'
 return '60 × '+x.done+'/'+total+' + 8 × '+(x.n?x.sum+'/'+x.n:'3.5')+' ≈ '+Number((60*x.done/total+8*(x.n?x.sum/x.n:3.5)).toFixed(3))+' → '+x.value+' 分'
}
function pair(a,b,left,right){
 const line=(t,x,y)=>'<div><span>'+t+'</span><b>'+x+'</b><b>'+y+'</b></div>'
 const done=x=>x.done+' / '+(x.done+x.bad),stars=x=>x.n?x.sum+' / '+x.n:'暂按 3.5 星'
 return '<div class="compare">'+line('个人计分',left,right)+line('完成 / 应履约',done(a),done(b))+line('履约率',ratio(a),ratio(b))+line('收到星数 / 条',stars(a),stars(b))+line('信用分',valueOfScore(a),valueOfScore(b))+'</div>'
}
function impact(o,full=false){
 if(!o.impact)return ''
 const {without:w,included,released}=o.impact,x=s.score
 const text=!included?'本单'+esc(o.result)+'，履约与星级都不计。':o.state==='fail'?(o.fail===me()?'本人违约加 1。':'对方违约，你的分数不受影响。'):complete(o)?'完成加 1，收到 '+o.reviews[owner(o)?o.b:o.a].stars+' 星。':'已计入完成 1 单，双方提交后再计星级。'
 const delta=x.value==null||w.value==null?'':x.value===w.value?'（取整后不变）':'（'+(x.value>w.value?'+':'')+(x.value-w.value)+' 分）'
 const line=released?'当前 '+valueOfScore(x)+' → 放行后 '+valueOfScore(released)+' 分':'不算此单 '+valueOfScore(w)+' → 当前 '+valueOfScore(x)+' '+delta
 const earned=o.state==='done'&&complete(o)?o.reviews[owner(o)?o.b:o.a].stars:null
 const baseline=w.n?w.sum/w.n:3.5
 const why=earned&&released?'放行将补计 1 单和 '+earned+' 星。'+(earned<baseline?'这次收到的星级低于原均值，平均星级会下降。':earned>baseline?'这次收到的星级会拉高均值。':'平均星级保持不变。'):''
 const body=full?(why?'<p class="explain">'+why+'</p>':'')+pair(w,released||x,released?'当前':'不算此单',released?'放行后':'当前')+
   '<div class="arithmetic"><b>当前</b> '+formula(x)+'<br><b>'+(released?'放行':'移除')+'</b> '+formula(released||w)+'</div><small>应履约为完成加本人违约。只改变本单，其他复核结论固定。两项按原值相加，最后四舍五入。</small>':''
 return '<div class="impact"><b>这一单对我的影响</b><p>'+text+'</p><strong>'+line+'</strong>'+body+'</div>'
}
function logRows(log){
 return log.slice().reverse().map(e=>'<div class="entry"><small>'+stamp(e.at)+' · '+(e.kind==='appeal'?(e.role||'我的')+'说明':'复核'+e.status)+'</small><p>'+esc(e.note)+'</p></div>').join('')
}
function reviewPanel(o){
 const r=o.reviewInfo
 if(!r)return ''
 const apply=o.held&&!r.submitted
 return '<section class="finding"><div class="row"><h3>'+r.hits.map(h=>s.labels[h.k]).join(' · ')+'</h3>'+tag(o.result)+'</div>'+
 r.hits.map(h=>'<p>'+esc(h.observed)+'</p><small>'+esc(s.rules[h.k])+'</small>').join('')+
 (r.pending?'<p>已收到 '+r.pending+' 份说明，等待复核员核实。</p>':'')+
 (r.waitingReviewer&&o.held?'<p>暂未分配独立复核员。可先提交说明，授权后进入待办。</p>':'')+
 (apply?'<div class="tools">'+btn('appeal',o.result==='排除'?'补充说明，申请再审':'申请复核',o.id)+'<small>结论将通知双方</small></div>':'')+
 logRows(r.log)+'</section>'
}
function reviewForm(o){
 pop('提交复核说明','<form class="stack" id="appeal" data-id="'+o.id+'"><div class="review"><b>'+esc(o.title)+'</b><br><small>'+o.id+' · '+o.result+'</small>'+logRows(o.reviewInfo.log.slice(-1))+'</div>'+
 '<label>这笔互助为什么应当计分？<textarea name="note" rows="4" required placeholder="例如，四次交接对应不同的互助任务"></textarea></label><small>限 100 字，仅本人和获授权的复核员可看说明。每轮每人可提交一次，放行前暂不计分。</small>'+
 '<button class="primary">提交申请</button></form>')
}
function inbox(){
 const mail=s.mail,unread=mail.filter(m=>!m.seen).length
 return '<div class="head"><div><h1>互助消息</h1><p>'+unread+' 条未读 · 仅本人可见。分数记录对应当次操作，打开订单查看最新结果。</p></div>'+(unread?btn('readAll','全部已读','','secondary'):'')+'</div><section class="panel inbox">'+
 (mail.map(m=>'<article class="notice '+(m.seen?'':'unread')+'"><div><small>'+(!m.seen?'● 未读　':'')+stamp(m.at)+'　'+m.id+'</small><h3>'+esc(m.title)+'</h3><p>'+esc(m.body)+'</p>'+
 (m.after?'<div class="receipt"><span>当时信用 '+valueOfScore(m.before)+' → '+valueOfScore(m.after)+'</span><span>履约率 '+ratio(m.before)+' → '+ratio(m.after)+'</span></div>':'')+
 '</div>'+btn('read',m.review?'核实证据':'查看订单',m.mid,'secondary')+'</article>').join('')||'<p class="empty">暂无消息。接单、送达、互评和复核进展将在这里通知你。</p>')+'</section>'
}
function attention(){
 const flagged=mine().filter(o=>o.held),pending=s.cases.filter(c=>!c.decision)
 const item=flagged.find(o=>!o.reviewInfo.submitted)||flagged[0]
 const latest=s.mail[0]
 const lines=[]
 if(item)lines.push('<div><b>'+flagged.length+' 单未计分</b> · '+item.reviewInfo.hits.map(h=>s.labels[h.k]).join('、')+'　'+item.result+btn('detail','看原因和影响 ›',item.id,'')+'</div>')
 if(pending.length)lines.push('<div><b>'+pending.length+' 单待核实</b>'+btn('nav','进入异常复核 ›',3,'')+'</div>')
 if(latest)lines.push('<div>最近进展　<b>'+esc(latest.title)+'</b>'+(latest.after?' · '+valueOfScore(latest.before)+' → '+valueOfScore(latest.after)+' 分':'')+btn('nav','查看消息 ›',4,'')+'</div>')
 return lines.length?'<aside class="attention">'+lines.join('')+'</aside>':''
}
function comparison(){
 return '<p>证据按求助人、接单人排列。放行后双方各计 1 单及收到的星级，排除则整单不计。</p>'
}
function home(){
 const x=s.score,todo=mine().filter(active)
 const work='<div id="pending"><div class="title"><h2>进行中的互助<span class="count">'+todo.length+'</span></h2>'+btn('nav','全部记录 ›',1,'')+'</div>'+todo.map(card).join('')+'</div>'
 return '<div class="head"><div><h1>'+name(me())+'，你好</h1><p>'+(mine().length?'收到后请本人确认，再由双方分别评价。':'还没有互助记录。发起第一笔求助，或用同学给的接单码加入。')+'</p></div><div class="tools">'+btn('join','凭码接单','','secondary')+btn('create','＋ 发起求助')+'</div></div>'+
 attention()+(todo.length?work:'') +'<div class="hero"><div class="credit"><div class="row"><div><div class="light">我的互助信用</div><span class="big">'+(x.value??'—')+'</span> / 100</div>'+btn('calc','查看计分明细 ↗','','')+'</div>'+breakdown(x)+'<p class="light">履约率 '+(x.total?(x.rate*100).toFixed(1)+'%':'—')+'　·　收到均分 '+(x.n?x.avg.toFixed(2)+' 星':'—')+'</p></div>'+
 reviewChart()+'</div>'+
 (todo.length?'':'<div class="title"><h2>最近记录</h2>'+btn('nav','全部记录 ›',1,'')+'</div>'+(mine().length?'<div class="panel">'+row(mine()[0])+impact(mine()[0])+'</div>':'<section class="panel start"><h2>怎样开始互评？</h2><p>发起求助 → 凭码接单 → 标记送达 → 确认收到 → 双方互评</p>'+btn('nav','了解计分与复核',2,'secondary')+'</section>'))
}
function row(o){
 return '<div class="row case"><div><h3>'+esc(o.title)+'　'+tag(status(o))+(o.result?' '+tag(o.result):'')+'</h3><p class="sub">'+o.id+'　'+name(o.a)+(o.b!=null?' → '+name(o.b):'')+'　'+stamp(o.created)+'</p></div>'+btn('detail','查看过程 ›',o.id,'secondary')+'</div>'
}
function historyPage(){
 const list=mine()
 const filtered=list.filter(o=>[o.id,o.title,o.place,s.names[o.a],s.names[o.b]].some(x=>String(x||'').toLowerCase().includes(filter.toLowerCase())))
 return '<div class="head"><div><h1>互助记录</h1><p>'+list.length+' 笔'+'个人订单'+' · 求助人确认收到后双方可评价</p></div></div><div class="panel"><form id="search" class="tools"><input name="query" placeholder="事项、编号或昵称" value="'+esc(filter)+'"><button class="secondary">搜索</button></form>'+filtered.slice(0,limit).map(row).join('')+(filtered.length>limit?btn('more','加载更多','',''):filtered.length?'':'<p class="empty">暂无匹配订单</p>')+'</div>'
}
function rulesPage(data=s,personal=true){
 return '<div class="head"><h1>公开信用规则</h1>'+(personal?btn('calc','核对我的分数'):'')+'</div><section class="panel rules"><h2>什么会影响我的分数？</h2><div class="math"><b>信用分 = 四舍五入（60 × 履约率 + 8 × 收到的平均星级）</b><p>例如完成 9 单，本人违约 1 单，收到均分 4.5 星，得分 90。</p></div><p>履约率 = 已确认完成数 ÷（已确认完成数 + 本人违约数）。对方违约、接单前取消和进行中的订单都不扣分。没有可计订单时显示横线。</p><p>双方各评一次，均提交才计入星级。没有互评时暂按 3.5 星。只计算对方给我的星级，使用原始数值，最后取整。主动放弃已接订单的一方记本人违约。</p><p>以下规则仅在双向互评后检测，时间窗口含首尾时刻。命中订单暂不计入双方履约和星级。复核后放行恢复计分，排除则持续不计。复核中的订单可由参与者提交说明，排除后可申请再审。结果和理由通过本机站内消息通知双方。信用分只在互助场景内使用。</p></section><div class="grid">'+data.rules.map((r,i)=>'<div class="panel"><h3>'+data.labels[i]+'</h3><p>'+r+'</p></div>').join('')+'</div>'
}
function risks(){
 const counts=s.labels.map((label,i)=>{
  const cases=s.cases.filter(c=>c.hits.some(h=>h.k===i))
  return '<section class="panel"><h3>'+label+' · '+cases.length+' 单</h3><p>'+s.rules[i]+'</p>'+(cases.length?btn('sample','看一笔证据 →',cases[0].id,''):'')+'</section>'
 }).join('')

 return '<div class="head"><div><h1>异常复核</h1><p>规则命中仅作提示。复核仅展示必要的订单和星级证据。</p></div>'+tag(s.cases.filter(c=>!c.decision).length+' 笔待处理')+'</div><div class="grid">'+counts+'</div><div class="panel">'+(s.cases.slice().sort((a,b)=>Number(!!a.decision)-Number(!!b.decision)||b.requests-a.requests).map(c=>'<div class="row case"><div><h3>'+tag(c.hits.map(h=>s.labels[h.k]).join(' / '))+' '+esc(c.hits[0].info)+'</h3><p class="sub">'+c.id+'　'+stamp(c.time)+'　'+(c.decision?.status||'待复核')+(c.requests?' · 收到 '+c.requests+' 份说明':'')+'</p>'+(c.decision?comparison(c):'')+'</div>'+btn('case','查看证据',c.id,'secondary')+'</div>').join('')||'暂无命中记录')+'</div>'
}
function render(){
 if(!s.score){filter='';tab=0;return enter()}
 if(!s.canReview&&tab===3)tab=0
 const unread=s.mail.filter(m=>!m.seen).length
 $('nav').innerHTML=['我的互助','订单记录','信用规则',s.canReview?'异常复核':'','消息'+(unread?'<span class="badge">'+unread+'</span>':'')].map((t,i)=>t?btn('nav',t,i,tab===i?'active':''):'').join('')
 $('people').innerHTML='<div class="person">'+tag(s.admin?'复核员':'已登录')+btn('logout','退出','','')+'</div>'
 $('mode').textContent='仅供校内互助 · 数据保存在本机服务 · 每 3 秒同步'
 $('app').innerHTML=[home,historyPage,rulesPage,risks,inbox][tab]()
}
function detail(o){
 let log=[[o.created,name(o.a)+' 发起求助'],[o.accepted,name(o.b)+' 接下了这单'],[o.delivered,name(o.b)+' 标记送达'],[o.cancelled,'求助已取消'],[o.at,o.state==='fail'?name(o.fail)+' 未履约':name(o.a)+' 确认收到，互评开启']]
 const extra=o.state==='open'&&owner(o)?btn('cancel','取消求助',o.id,'secondary'):['accepted','delivered'].includes(o.state)?btn('withdraw','我无法履约',o.id,'secondary'):''
 pop('互助过程','<div class="stack"><div class="review"><h3>'+esc(o.title)+'</h3><small>'+esc(o.place)+' · '+o.id+'</small></div>'+reviewPanel(o)+impact(o,true)+log.filter(([t])=>t).map(([t,l])=>'<div class="row"><b>'+l+'</b><small>'+stamp(t)+'</small></div>').join('')+'<div class="math"><b>'+eligibility(o)+'</b><p>'+next(o)+'</p></div>'+
 (complete(o)?[o.a,o.b].map(u=>'<div class="review"><div class="row"><b>'+name(u)+' 给 '+name(o.a===u?o.b:o.a)+'</b><strong>'+o.reviews[u].stars+' 星</strong></div><p>'+esc(o.reviews[u].note)+'</p><small>'+stamp(o.reviews[u].at)+'</small></div>').join(''):'')+'<div class="actions">'+extra+controls(o)+'</div></div>')
 watching=o.id
}
function showRate(o){
 stars=0
 pop('评价'+(owner(o)?'帮忙者':'求助者')+' · '+name(owner(o)?o.b:o.a),'<div class="stack"><div class="review"><h3>'+esc(o.title)+'</h3><small>'+esc(o.place)+' · '+stamp(o.at)+'</small><p>'+name(o.b)+' 已送达，'+name(o.a)+' 已确认收到。</p></div><div><b>'+(owner(o)?'对方按约送达、沟通顺利吗？':'对方交接及时、表达清楚吗？')+'</b><div class="stars">'+[1,2,3,4,5].map(i=>btn('star','★',i,'')).join('')+'</div><small aria-live="polite" id="starHint">请选择星级后提交</small></div><label>留言（选填，最多 80 字）<textarea name="note" id="note" rows="3" placeholder="只评价这次互助，不填写个人信息"></textarea></label><small>提交后不可修改。'+'对方提交前看不到你的星级和留言。你收到的星级才计入个人信用。'+'</small><button class="primary" data-action="send" data-id="'+o.id+'" id="send">提交评价</button></div>')
 document.querySelectorAll('.stars button').forEach((b,i)=>b.setAttribute('aria-label',(i+1)+' 星'))
}
function showCase(c){
 pop('核对关联订单','<div class="stack evidence"><div class="finding"><small>'+c.id+' · '+(c.decision?.status||'待复核')+'</small>'+c.hits.map(h=>'<h3>'+s.labels[h.k]+' · '+esc(h.info)+'</h3><p>'+s.rules[h.k]+'</p>').join('')+logRows(c.log)+'</div>'+comparison(c)+c.record.map(r=>'<div class="review proof '+(r.id===c.id?'focusOrder':'')+'"><b>'+esc(r.title)+' · '+r.id+'</b><div><span>'+esc(r.a)+' 给 '+r.x+' 星　'+stamp(r.tx)+'</span><span>'+esc(r.b)+' 给 '+r.y+' 星　'+stamp(r.ty)+'</span></div></div>').join('')+
 '<label>核实理由 · '+'限 100 字，随结论通知双方'+'<input id="reason" name="note" placeholder="请写明判断依据，不填个人资料"></label><div class="actions">'+btn('exclude','排除',c.id,'secondary')+btn('release','放行',c.id)+'</div></div>')
}
function go(t){tab=t;limit=15;filter='';render();window.scrollTo(0,0)}
function start(){go(0);toast(mine().length?'已登录，可以继续处理互助。':'已进入我的互助，请发起求助或凭码接单。')}
document.addEventListener('submit',e=>{
 e.preventDefault()
 const form=e.target, data=Object.fromEntries(new FormData(form))
 if(form.id==='appeal'){
   const id=form.dataset.id,version=s.list.find(o=>o.id===id).reviewInfo.version
   perform(form.id,{...data,id,version},()=>detail(s.list.find(o=>o.id===id)))
 }
 if(form.id==='auth')perform(register?'register':'login',data,start)
 if(form.id==='create'){
   form.dataset.requestId ||= crypto.randomUUID()
   perform('create',{...data,requestId:form.dataset.requestId},()=>go(0))
 }
 if(form.id==='join')perform('preview',data,r=>pop('确认接下这单？','<div class="stack"><h3>'+esc(r.title)+'</h3><p>'+esc(r.owner)+' · '+esc(r.place)+'</p>'+btn('accept','确认接单',esc(data.code))+'</div>'))
 if(form.id==='search'){filter=data.query;limit=15;render()}
})
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-action]')
 if(!b||working)return
 const {action:a,id}=b.dataset,o=s.list?.find(x=>x.id===id)
 switch(a){
 case 'reconnect':perform('state');break
 case 'appeal':reviewForm(o);break
 case 'refreshReview':{
   const input=modal.querySelector('[name=note]'),draft=input.value,reviewing=!!$('reason')
   working=true;revision++
   try{
     const data=await request('state')
     if(data.me!==me())throw Error('会话已变更')
     const current=reviewing?data.cases.find(c=>c.id===id):data.list.find(item=>item.id===id)
     if(!current){modal.querySelector('.error').textContent='当前账号无权处理，已保留填写内容，请核对授权。';break}
     s=data;render()
     if(reviewing)showCase(current)
     else if(current.held&&!current.reviewInfo.submitted)reviewForm(current)
     else{
       detail(current)
       if(draft)modal.querySelector('.review').insertAdjacentHTML('afterend','<div class="note">本轮已处理。未提交的说明仅在此显示。<p>'+esc(draft)+'</p></div>')
       break
     }
     modal.querySelector('[name=note]').value=draft
     modal.querySelector('.error').textContent='进度已更新，请核对后再提交。'
   }catch{toast('暂时无法读取进度，请稍后重试。')}
   finally{working=false}
   break
 }
 case 'readAll':perform('read',{mid:0});break
 case 'read':{
   const m=s.mail.find(msg=>msg.mid===Number(id))
   perform('read',{mid:m.mid},()=>{
     const record=(m.review?s.cases:s.list).find(c=>c.id===m.id)
     if(record)m.review?showCase(record):detail(record)
     else toast('当前账号没有访问此记录的权限，请刷新后核对。')
   })
   break
 }
 case 'toggle':register=!register;enter($('auth').elements.namedItem('name').value);break
 case 'logout':register=false;tab=0;filter='';perform('logout');break
 case 'close':modal.close();break
 case 'nav':go(+id);break
 case 'more':limit+=15;render();break
 case 'create':pop('发起求助','<form id="create" class="stack"><label>需要帮什么忙？<input name="title" required placeholder="例如，帮带一份热干面"></label><label>在哪里交接？<input name="place" required placeholder="例如，图书馆正门"></label><p class="sub">每项最多 40 字。请选择公共交接地点，不要填写手机号、寝室号或取件密码。发布后将生成一次性接单码。</p><button class="primary">发布求助</button></form>');break
 case 'join':pop('凭码接单','<form id="join" class="stack"><label>接单码<input name="code" required placeholder="输入 10 位接单码"></label><button class="primary">查看求助内容</button></form>');break
 case 'copy':navigator.clipboard.writeText(o.code).then(()=>toast('接单码已复制')).catch(()=>toast('请手动复制接单码'));break
 case 'accept':perform('accept',{code:id},()=>go(0));break
 case 'detail':detail(o);break
 case 'cancel':perform(a,{id});break
 case 'withdraw':case 'deliver':case 'confirm':{
 const [title,t]=({withdraw:['确认自己无法履约？','会记为你本人违约，对方不扣分。本单不会开启评价。'],deliver:['确认已送达？','请在完成交接后再标记送达。求助者确认收到前，双方都不能评价。'],confirm:['已经收到或完成交接了吗？','确认后这笔互助计入双方履约记录，并开启互评。如果还没收到，请先关闭。']})[a]
 const x=s.score,done=x.done+Number(a==='confirm'),total=x.total+1
 const preview=a==='deliver'?'':'<div class="impact">本次操作后 · 履约率 '+ratio(x)+' → '+percent(done,total)+'<br><strong>信用 '+valueOfScore(x)+' → '+Math.round(60*(done/total)+8*x.avg)+' 分</strong><p class="sub">按现有星级计算，未收到有效评价时暂按 3.5 星。</p></div>'
 pop(title,'<div class="stack"><div class="review"><h3>'+esc(o.title)+'</h3><p>'+esc(o.place)+'</p></div><p>'+t+'</p>'+preview+btn('do-'+a,a==='confirm'?'我已收到，去评价':a==='deliver'?'已交接，通知对方':'确认本人未履约',id)+'</div>');break}
 case 'do-deliver':case 'do-withdraw':case 'do-confirm':perform(a.slice(3),{id},()=>{if(a==='do-confirm')showRate(s.list.find(r=>r.id===id));else if(a==='do-withdraw')detail(s.list.find(r=>r.id===id))});break
 case 'rate':showRate(o);break
 case 'star':clearIssue('stars');stars=+id;document.querySelectorAll('.stars button').forEach((el,i)=>{el.classList.toggle('on',i<stars);el.setAttribute('aria-pressed',String(i+1===stars))});$('starHint').textContent='已选 '+stars+' 星';$('send').disabled=false;break
 case 'send':perform('rate',{id,stars,note:$('note').value},()=>{
   const order=s.list.find(r=>r.id===id)
   if(complete(order))detail(order)
   else {watching=null;pop('评价已提交','<div class="stack"><h3>'+esc(order.title)+'</h3><p>你已完成评价。等对方独立提交后，在「订单记录」里查看双方评价。</p>'+btn('close','返回我的互助')+'</div>');watching=id}
 });break
 case 'rules':request('rules').then(data=>{if(data.rules)pop('互助信用怎么算？',rulesPage(data,false));else toast('请重启更新后的本地服务')}).catch(()=>toast('暂时无法读取规则，请稍后重试'));break
 case 'sample':case 'case':showCase(s.cases.find(c=>c.id===id));break
 case 'exclude':case 'release':perform('decision',{id,version:s.cases.find(c=>c.id===id).version,status:a==='release'?'放行':'排除',note:$('reason').value},()=>{const item=s.cases.find(c=>c.id===id);const result=document.querySelector('[data-action=case][data-id="'+id+'"]')?.closest('.case');result?.scrollIntoView({block:'center'});result?.classList.add('resolved');toast(id+' 已'+item.decision.status+'，结论已写入双方收件箱。')});break
 case 'reviews':reviewList(+id);break
 case 'calc':{
 const x=s.score
 pop('我的计分明细','<div class="stack"><div class="math"><b>'+(x.total?x.value+' 分 ≈ 60 × '+x.done+'/'+x.total+' + 8 × '+(x.n?x.sum+'/'+x.n:'3.5'):'尚无可计的互助记录')+'</b></div>'+[['履约 / 本人违约',x.done+' / '+x.bad+' 单'],['对方违约，不影响我',x.excused+' 单'],['异常排除或复核中',x.held+' 单'],['收到的有效评价',x.n+' 条 · 共 '+x.sum+' 星']].map(([l,v])=>'<div class="row"><span>'+l+'</span><b>'+v+'</b></div>').join('')+'<small>星级和留言在双方提交后才计入。没有有效评价时按 3.5 星。</small></div>');break}
 }
})
if(location.protocol==='file:'){
 $('app').innerHTML='<section class="panel retry"><h1>请从本机互助服务进入</h1><p>先双击题目根目录的「启动.cmd」，再打开 <a href="http://127.0.0.1:8614/">豚豚互助</a>。</p></section>'
}else perform('state')
setInterval(async()=>{
 if(!s.score||(modal.open&&!watching)||working||document.hidden||document.activeElement.tagName==='INPUT'||(tab===1&&document.querySelector('#search input')?.value!==filter))return
 const version=revision
 try{const data=await request('state')
 if(!working&&version===revision&&(!modal.open||watching)&&JSON.stringify(data)!==JSON.stringify(s)){
   const id=modal.open&&watching,old=id&&s.list.find(o=>o.id===id)
   s=data;render()
   if(id){
     const item=s.list?.find(o=>o.id===id)
     if(!item)modal.close()
     else if(JSON.stringify(old)!==JSON.stringify(item))detail(item)
   }
 }}
 catch{toast('连接中断，稍后自动重试')}
},3000)
