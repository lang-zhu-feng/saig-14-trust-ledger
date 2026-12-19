'use strict'
const {spawn,execFileSync}=require('node:child_process'),{DatabaseSync}=require('node:sqlite')
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
const {chromium}=require('playwright')
const port=Number(process.env.SAIG14_TEST_PORT||28114),url='http://127.0.0.1:'+port
const start=Date.now(),out=path.join(__dirname,'09-实测-'+start)
const dir=fs.mkdtempSync(path.join(__dirname,'.09-db-'))
const report={开始:new Date().toISOString(),端口:port,环境:process.version,隔离:'新建本题临时 SQLite，每人独立浏览器上下文',画面:[],同源请求:0,跨源:0,WebSocket:0,页面错误:[],检查:[]}
const log=m=>{report.检查.push(m);console.log(m)}
const work=path.join(dir,'互助实用版')
fs.mkdirSync(work)
const files=['index.html','app.js','style.css','validation.js','engine.js','orders.cjs','config.cjs','common.cjs','storage.cjs','reviewer.cjs','server.cjs','dolphin.svg']
for(const file of files)fs.copyFileSync(path.join(__dirname,file),path.join(work,file))
report.独立运行文件=files
const authorize=(op,name)=>execFileSync(process.execPath,['reviewer.cjs',op,name],{cwd:work,windowsHide:true,env:{...process.env,TUNTUN_DATA:dir}})
let proc,db,browser
async function launch(){
 proc=spawn(process.execPath,['server.cjs'],{cwd:work,env:{...process.env,TUNTUN_PORT:String(port),TUNTUN_DATA:dir},windowsHide:true,stdio:['ignore','pipe','inherit']})
 await new Promise((r,j)=>{proc.once('error',j);proc.once('exit',()=>j(Error('未能启动隔离实例')));proc.stdout.once('data',r)})
 assert.equal(await (await fetch(url+'/version')).text(),'tuntun14-r9')
 db=new DatabaseSync(path.join(dir,'orders.sqlite'),{readOnly:true})
}
async function stop(){
 db?.close();db=null
 if(proc&&proc.exitCode===null&&proc.signalCode===null){
   const done=new Promise(r=>proc.once('exit',r));proc.kill();await done
 }
}
const action=(p,key,id)=>p.locator('[data-action="'+key+'"]'+(id==null?'':'[data-id="'+id+'"]')+':visible').first().click()
const nav=(p,i)=>p.locator('nav [data-id="'+i+'"]').click()
const api=(p,op='state',fields={})=>p.evaluate(async data=>(await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})).json(),{op,...fields})
const ok=async(...args)=>{const result=await api(...args);assert(!result.error,result.error);return result}
const deny=async(...args)=>assert((await api(...args)).error)
const shot=async(p,title)=>{
 await p.mouse.move(0,0)
 const fits=await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('dialog[open],.compare,.finding,nav')].every(e=>!e.clientWidth||e.scrollWidth<=e.clientWidth+1))
 assert(fits,title+' 横向溢出')
 await p.screenshot({path:path.join(out,title+'.png')})
 report.画面.push(title)
}
async function page(width=1280,height=950){
 const ctx=await browser.newContext({viewport:{width,height},serviceWorkers:'block'})
 ctx.on('weberror',e=>report.页面错误.push(e.error().message))
 await ctx.route('**/*',r=>{
   if(new URL(r.request().url()).origin!==url){report.跨源++;return r.abort()}
   report.同源请求++;return r.continue()
 })
 await ctx.routeWebSocket(/.*/,ws=>{report.WebSocket++;return ws.close()})
 const p=await ctx.newPage();p.setDefaultTimeout(9500)
 await p.goto(url);await p.waitForSelector('#auth')
 return p
}
async function account(n,width){
 const p=await page(width)
 await p.fill('[name=name]',n)
 await p.fill('[name=pass]',require('node:crypto').randomUUID())
 await p.locator('#auth button').click()
 await p.waitForSelector('.head')
 return p
}
async function order(a,b,title,fail=false,x=4,y=4){
 const row=(await ok(a,'create',{title,place:'图书馆门厅'})).list.at(-1)
 const {code,id}=row
 await ok(b,'accept',{code})
 if(fail){await ok(a,'withdraw',{id});return id}
 await ok(b,'deliver',{id});await ok(a,'confirm',{id})
 await ok(a,'rate',{id,stars:x});await ok(b,'rate',{id,stars:y})
 return id
}
const latest=p=>p.locator('.notice').first()
const reload=async p=>{await p.reload();await p.waitForSelector('.head')}
async function matrix(){
 const results=[]
 for(const width of [320,390,1280]){
   const p=await page(width,width===1280?800:840),helper=await page()
   for(const theme of ['light','dark']){
     const label=width+'-'+theme
     await p.emulateMedia({colorScheme:theme})
     if(theme==='dark'){await action(p,'logout');await p.waitForSelector('#auth');await action(p,'toggle');await ok(helper,'logout')}
     await shot(p,label+'-注册')
     await action(p,'rules');await p.waitForSelector('#modal .rules');await shot(p,label+'-规则');await action(p,'close')
     await p.fill('[name=name]','春风'+label);await p.fill('[name=pass]',require('node:crypto').randomUUID())
     await p.locator('#auth button').press('Enter');await p.waitForSelector('.head')
     await ok(helper,'register',{name:'细雨'+label,pass:require('node:crypto').randomUUID()})
     await action(p,'create')
     await p.fill('[name=title]','送还图书');await p.fill('[name=place]','图书馆前台')
     await p.locator('#create button').press('Enter');await p.waitForSelector('.code')
     const {id,code}=(await ok(p)).list[0]
     await ok(helper,'accept',{code});await ok(helper,'deliver',{id})
     await reload(p)
     assert.match(await p.innerText('.eligibility'),/尚不能评价/)
     await shot(p,label+'-送达')
     await action(p,'confirm');await action(p,'do-confirm');await p.waitForSelector('.stars')
     await ok(helper,'rate',{id,stars:4})
     await p.fill('#note','交接顺利')
     await action(p,'send');await p.waitForSelector('#issue-stars')
     assert.equal(await p.inputValue('#note'),'交接顺利')
     await p.locator('.stars button').last().press('Enter')
     await p.locator('#send').press('Enter');await p.waitForSelector('.compare')
     await shot(p,label+'-计分')
     await p.keyboard.press('Escape');await p.waitForSelector('#modal',{state:'hidden'})
     assert.equal(await p.innerText('.big'),'92')
     await p.locator('.pie path').first().press('Enter');await p.waitForSelector('dialog .review')
     await p.keyboard.press('Escape');await reload(p)
     await shot(p,label+'-首页')
     assert.equal((await ok(p)).score.value,92);assert.equal((await ok(helper)).score.value,100)
     results.push(label)
   }
   await p.context().close();await helper.context().close()
 }
 report.主题矩阵=results
 log('浅深色 × 320、390、1280，六次从注册至互评和重载，键盘提交星级与图表、弹窗、页面宽度检查通过')
}
async function test(){
 fs.mkdirSync(out);console.log(out)
 await launch()
 browser=await chromium.launch({channel:'msedge'});report.Edge=browser.version()
 const t=await page(320,800)
 await t.emulateMedia({colorScheme:'dark'})
 const pass=require('node:crypto').randomUUID()
 await shot(t,'01-首次进入深色320')
 await t.locator('#auth button').press('Enter')
 assert.equal(await t.locator('.field-error').count(),2)
 assert.equal(await t.evaluate(()=>document.activeElement.name),'name')
 await shot(t,'02-逐项纠错')
 const invalid=(await api(t,'register',{name:'字',pass:''})).fields
 assert.deepEqual(Object.keys(invalid),['name','pass'])
 await t.fill('[name=name]','复核青禾')
 assert.equal(await t.locator('.field-error').count(),1)
 await t.fill('[name=pass]',pass)
 await t.locator('#auth button').click();await t.waitForSelector('.head')
 assert.equal((await ok(t)).admin,false)
 await deny(t,'trial');await deny(t,'grant')
 await shot(t,'03-空账本')
 await reload(t);assert.equal((await ok(t)).score.value,null)
 await action(t,'logout');await t.waitForSelector('#auth')
 await action(t,'toggle')
 await t.fill('[name=name]','复核青禾');await t.fill('[name=pass]',pass)
 await t.locator('#auth button').click();await t.waitForSelector('#issue-name')
 await action(t,'toggle')
 assert.equal(await t.inputValue('[name=name]'),'复核青禾')
 await t.fill('[name=pass]',pass+'x')
 await t.locator('#auth button').click();await t.waitForSelector('#issue-pass')
 await t.fill('[name=pass]',pass)
 await t.locator('#auth button').press('Enter');await t.waitForSelector('.head')
 assert.equal((await ok(t)).me,1)
 await t.setViewportSize({width:1280,height:950})
 const r=t,a=await account('林小满'),b=await account('许知夏',390),other=await account('同学甲',320)
 await b.emulateMedia({colorScheme:'dark'})
 assert.equal((await ok(r)).canReview,false)
 authorize('grant','复核青禾')
 await reload(r)
 assert.equal((await ok(r)).canReview,true)
 log('320 深色首次注册多错、即时清除、重名切换、错误密码后重登、空账本、首号默认无权和本机授权均通过')
 await action(a,'create');await a.locator('#create button').click()
 assert.equal(await a.locator('#modal .field-error').count(),2);await action(a,'close')
 await deny(a,'create',{title:' ',place:''})
 await deny(a,'simulate')
 await order(a,b,'取消交接',true)
 for(const title of ['还书','归还雨伞','搬运物料'])await order(a,b,title)
 await reload(a);await reload(b)
 assert.equal((await ok(a)).score.value,77)
 await action(a,'create');await a.fill('[name=title]','帮取打印资料');await a.fill('[name=place]','图书馆门厅')
 let lost=false
 await a.route('**/api',async route=>{
   if(!lost&&route.request().postDataJSON().op==='create'){
     lost=true
     const res=await route.fetch();assert.equal(res.status(),200)
     return route.abort()
   }
   return route.fallback()
 })
 await a.locator('#create button').click()
 await a.locator('#modal .error').getByText(/未收到回复/).waitFor()
 await a.locator('#create button').click()
 await a.waitForSelector('.code')
 await a.unroute('**/api')
 assert.equal((await ok(a)).list.length,5)
 log('发布已入库但丢失响应，直接重试仍只生成一单')
 const code=await a.innerText('.code'),id=(await ok(a)).list.at(-1).id
 report.订单=id
 await action(b,'join');await b.fill('[name=code]','INVALID');await b.locator('#join button').click()
 await b.waitForSelector('#issue-code')
 await b.fill('[name=code]',code);await b.locator('#join button').click();await action(b,'accept')
 await deny(other,'accept',{code});await deny(a,'rate',{id,stars:5})
 await action(b,'deliver');await action(b,'do-deliver')
 await a.waitForSelector('[data-action=confirm]')
 await shot(a,'04-对端送达与下一步')
 await action(a,'confirm');await action(a,'do-confirm')
 await a.fill('#note','准时交接，资料齐全')
 await action(a,'send');await a.waitForSelector('#issue-stars')
 assert.equal(await a.inputValue('#note'),'准时交接，资料齐全')
 await a.locator('.stars button').last().press('Enter')
 await a.route('**/api',route=>route.abort(),{times:1})
 await action(a,'send');await a.locator('#modal .error').getByText(/未收到回复/).waitFor()
 assert.equal(await a.inputValue('#note'),'准时交接，资料齐全')
 assert.equal(await a.locator('.stars .on').count(),5)
 log('首次评价漏选星级、请求中断后，留言和所选星级保留，可原位重试')
 await action(a,'send');await a.getByText('评价已提交',{exact:true}).waitFor()
 const hidden=await ok(b)
 assert.deepEqual(hidden.list.at(-1).reviews,{});assert(!JSON.stringify(hidden).includes('准时交接'))
 await deny(a,'rate',{id,stars:2})
 await action(b,'rate');await b.locator('.stars button').last().click()
 await action(b,'send');await b.waitForSelector('#modal .finding')
 await a.waitForSelector('#modal .finding')
 await shot(a,'05-高频命中与放行预估')
 await shot(b,'06-接单人窄屏复算')
 const before=await ok(a),claim=before.list.at(-1)
 assert.deepEqual([before.score.value,claim.impact.released.value],[77,82])
 assert.equal(before.mail[0].before.value,80);assert.equal(before.mail[0].after.value,77)
 assert.equal((await ok(other)).mail.length,0)
 await deny(other,'read',{mid:before.mail[0].mid})
 await deny(other,'appeal',{id,note:'未参与',version:claim.reviewInfo.version})
 await deny(a,'decision',{id,status:'放行',note:'自行放行',version:claim.reviewInfo.version})
 log('接单码错误后重试、首评保密、重复评价及越权拦截通过。对方互评后，已开的等待窗自动更新')
 await reload(r)
 await nav(r,3);await action(r,'case',id)
 await r.fill('#reason','保留中的核实意见')
 const old=(await ok(r)).cases[0]
 assert.equal(old.comparison,undefined)
 await action(a,'appeal');await a.fill('#appeal textarea','   ');await a.locator('#appeal button').click()
 await a.locator('#issue-note').waitFor()
 const reason='四次任务各有独立交接记录，本次为打印资料'
 await a.fill('#appeal textarea',reason)
 await a.locator('#appeal button').click()
 await a.getByText(reason).waitFor()
 assert(!JSON.stringify(await ok(b)).includes(reason))
 await deny(a,'appeal',{id,note:'重复提交',version:(await ok(a)).list.at(-1).reviewInfo.version})
 await deny(r,'decision',{id,version:old.version,status:'放行',note:'过期结果'})
 await action(r,'release')
 await action(r,'refreshReview')
 await r.getByText(reason).waitFor()
 assert.equal(await r.inputValue('#reason'),'保留中的核实意见')
 log('复核员填写期间参与者提交新说明，过期结论被阻止，核对后草稿保留')
 await action(r,'close');await nav(r,0)
 await r.locator('.attention').getByText(/有新的复核申请/).waitFor()
 await nav(r,3);await action(r,'case',id)
 await r.getByText(reason).waitFor()
 await r.fill('#reason','已有记录不足，请补充交接地点')
 await shot(r,'07-复核员核对关联证据')
 await action(r,'exclude');await r.getByText('0 笔待处理').waitFor()
 await b.locator('#modal .entry').getByText('复核排除',{exact:false}).waitFor()
 await b.setViewportSize({width:320,height:840})
 await shot(b,'08-排除后补充说明')
 await action(b,'appeal');await b.fill('#appeal textarea','已在图书馆门厅交接，可核对任务时间')
 await b.locator('#appeal button').click();await b.getByText('等待复核员核实。',{exact:false}).waitFor()
 await r.getByText('1 笔待处理').waitFor()
 await action(r,'case',id)
 await r.getByText('已在图书馆门厅交接，可核对任务时间').waitFor()
 await action(r,'release');await r.locator('#issue-note').waitFor()
 const conclusion='核对四笔不同任务和交接时间，恢复本单计分'
 await r.fill('#reason',conclusion);await action(r,'release')
 await r.getByText('0 笔待处理').waitFor()
 for(const [p,v,oldScore] of [[a,82,77],[b,94,92]]){
   await p.locator('#modal .entry').getByText(conclusion).waitFor()
   assert.equal(await p.innerText('.big'),String(v))
   await action(p,'close');await nav(p,4)
   await latest(p).getByText(conclusion).waitFor()
   const mail=(await ok(p)).mail
   assert.deepEqual([mail[0].before.value,mail[0].after.value,mail[0].seen],[oldScore,v,0])
   await shot(p,p===a?'09-求助人收到放行消息':'10-接单人收到放行消息')
   if(p===a){
     await latest(p).locator('button').click();await p.waitForSelector('#modal .compare')
     assert.match(await p.innerText('#modal .compare'),/80%/)
     await shot(p,'11-放行后的个人复算')
     await action(p,'close')
   }
 }
 const rows=db.prepare("SELECT uid,seen,body FROM inbox WHERE json_extract(body,'$.id')=? AND json_extract(body,'$.title')='复核已放行' ORDER BY uid").all(id)
 assert.deepEqual(rows.map(m=>[m.uid,m.seen]),[[2,1],[3,0]])
 report.收件凭据=rows.map(m=>({账户:m.uid,已读:m.seen,...JSON.parse(m.body)}))
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM decisions WHERE id=?').get(id).n,2)
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM review_events WHERE oid=?').get(id).n,4)
 log('复核申请说明隔离，拒绝过期版本、空理由、重复申请。排除、再审、放行后，双方自动收信，独立已读。SQLite 核对 2 次申请、2 次裁决和双方各 1 条放行消息')
 await stop();await launch()
 await reload(a);await reload(b)
 assert.equal((await ok(a)).mail[0].seen,1);assert.equal((await ok(b)).mail[0].seen,0)
 assert.equal(await a.innerText('.big'),'82');assert.equal(await b.innerText('.big'),'94')
 await a.locator('.attention').getByText('复核已放行').waitFor()
 await shot(a,'12-重启读回首页')
 assert.equal((await ok(other)).list.length,0)
 log('重启复查信用分 77 → 82、92 → 94，履约率 75% → 80%、100% → 100%，已读状态保持')
 let conflict
 for(let i=1;i<=4;i++)conflict=await order(r,b,'活动记录 '+i)
 const conflictState=await ok(r),version=conflictState.list.at(-1).reviewInfo.version
 assert(!conflictState.cases.some(c=>c.id===conflict))
 await deny(r,'decision',{id:conflict,status:'放行',note:'本人',version})
 await deny(r,'assign',{id:conflict,name:'许知夏',version})
 assert.equal(conflictState.list.at(-1).reviewInfo.waitingReviewer,true)
 authorize('grant','同学甲');await reload(other)
 await nav(other,3);await action(other,'case',conflict)
 await other.fill('#reason','已核实任务记录')
 authorize('revoke','同学甲');await action(other,'release')
 await other.locator('#modal .error').getByText('无复核权限').waitFor()
 assert.equal(await other.inputValue('#reason'),'已核实任务记录')
 assert.equal((await ok(other)).cases.length,0)
 authorize('grant','同学甲');await action(other,'release')
 await other.getByText('0 笔待处理').waitFor()
 authorize('revoke','同学甲')
 log('本人回避，撤权后服务端拒绝裁决并保留理由，重新授权后成功处理')
 // A burst also holds orders that were already included, including for earlier recipients.
 const fifth=await account('同学乙'),sixth=await account('同学丙')
 const linked=[]
 for(const receiver of [a,b,fifth,sixth])linked.push(await order(other,receiver,'集中满星对照',false,5,3))
 const prior=await ok(a)
 assert.equal(prior.mail[0].id,linked[0]);assert.equal(prior.list.at(-1).held,true)
 assert(!JSON.stringify(prior).includes('同学丙'))
 assert.equal(prior.mail[0].title,'待复核 · 集中满星')
 assert.equal((await ok(r)).cases.filter(c=>linked.includes(c.id)).length,4)
 log('集中满星触发后，较早的已计分订单也暂缓并通知当事人，普通响应未包含关联的第三人昵称')
 const triad=[]
 const ring=[]
 for(const nickname of ['杨柳','翠竹','枫叶'])triad.push(await account(nickname))
 for(let i=0;i<3;i++)ring.push(await order(triad[i],triad[(i+1)%3],'循环互助'+i,false,5,3))
 assert.equal((await ok(r)).cases.filter(item=>ring.includes(item.id)&&item.hits.some(h=>h.k===2)).length,3)
 for(const p of triad)assert.equal((await ok(p)).score.held,2)
 log('三人独立账号形成满星闭环，三单均暂缓，每人冻结两单')
 await matrix()
 assert.equal(report.跨源,0);assert.equal(report.WebSocket,0);assert.deepEqual(report.页面错误,[])
 report.结果='通过'
}
test().catch(e=>{console.error(e);process.exitCode=1;report.结果='失败';report.异常='请在终端核对失败步骤'}).finally(async()=>{
 await browser?.close();await stop();report.耗时毫秒=Date.now()-start
 fs.writeFileSync(path.join(out,'验证结果.json'),JSON.stringify(report,null,2))
 if(path.dirname(dir)===__dirname&&path.basename(dir).startsWith('.09-db-'))fs.rmSync(dir,{recursive:true,force:true,maxRetries:4})
})
