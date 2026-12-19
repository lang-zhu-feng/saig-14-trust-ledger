'use strict'
const http=require('node:http'),crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path')
const C=require('./engine.js')
const {host,port,version}=require('./config.cjs')
const {db,get,run}=require('./storage.cjs')
const {open,view,action}=require('./orders.cjs')
const {check,clean,hash,UserError}=require('./common.cjs')
const validate=require('./validation.js')
const random=()=>crypto.randomBytes(32).toString('hex')
const password=(s,salt)=>crypto.scryptSync(s,salt,32)
const files={'/':'index.html','/validation.js':'validation.js','/app.js':'app.js','/style.css':'style.css','/dolphin.svg':'dolphin.svg'}
const types={html:'text/html',css:'text/css',js:'application/javascript',svg:'image/svg+xml'}
const hosts=['127.0.0.1:'+port,'localhost:'+port]
const cookie='tt14_'+port
const ttl=86400000*7

const failures=new Map()
function api(p,req,res){
 check(p&&typeof p.op==='string','请刷新页面重试')
 const fields=validate(p.op,p)
 if(p.op==='register'&&!fields.name&&get('SELECT id FROM people WHERE name=?',p.name.trim()))fields.name='这个昵称已注册，请换个昵称，或点「已有账号，登录」'
 check(!Object.keys(fields).length,'请修正标出的内容',fields)
 let tok=hash((req.headers.cookie||'').split('; ').find(s=>s.startsWith(cookie+'='))?.split('=')[1]||'')
 const login=uid=>{
   run('DELETE FROM sessions WHERE token=?',tok)
   const raw=random()
   tok=hash(raw)
   res.setHeader('Set-Cookie',cookie+'='+raw+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800')
   const ts=Date.now()
   run('DELETE FROM sessions WHERE expires<?',ts)
   run('INSERT INTO sessions VALUES(?,?,?)',tok,uid,ts+ttl)
 }
 if(p.op==='logout'){
   run('DELETE FROM sessions WHERE token=?',tok)
   res.setHeader('Set-Cookie',cookie+'=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0')
   return {}
 }
 check(!['trial','simulate','assign'].includes(p.op),'此功能不可用，请通过自己的互助账号操作')
 if(p.op==='register'||p.op==='login'){
   const name=p.name.trim(),pass=p.pass
   const key=name.toLowerCase(),recent=(failures.get(key)||[]).filter(t=>Date.now()-t<60000)
   check(recent.length<12,'此账号尝试次数过多，请等待一分钟后重试')
   const u=get('SELECT * FROM people WHERE name=?',name)
   if(p.op==='register'){
     const salt=random()
     login(run('INSERT INTO people(name,salt,hash) VALUES(?,?,?)',name,salt,password(pass,salt).toString('hex')).lastInsertRowid)
   }else{
     if(!u||!crypto.timingSafeEqual(password(pass,u.salt),Buffer.from(u.hash,'hex'))){failures.set(key,[...recent,Date.now()]);throw new UserError('登录失败',{pass:'昵称或密码不匹配，请核对昵称和密码大小写后重试'})}
     failures.delete(key);login(u.id)
   }
 }
 if(p.op==='rules')return {rules:C.rules,labels:C.labels}
 const s=open(tok)
 if(!s){check(p.op==='state','登录已过期，请刷新后重新进入');return {}}
 if(p.op==='preview'){
   const o=s.list.find(r=>r.code&&r.code===clean(p.code,20).toUpperCase()&&r.state==='open')
   check(o&&o.a!==s.me,'请核对接单码',{code:o?'不能接自己的求助，请使用对方的接单码':'接单码无效或已被使用，请向求助人核实新码'})
   return {title:o.title,place:o.place,owner:s.names[o.a]}
 }
 if(!['state','register','login'].includes(p.op)){
   action(s,p)
 }
 return view(s)
}
http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('X-Frame-Options','DENY')
 if(!hosts.includes(req.headers.host)){res.writeHead(403);return res.end()}
 if(req.method==='GET'&&Object.hasOwn(files,req.url)){
   const f=files[req.url]
   res.setHeader('Content-Type',types[f.split('.').pop()]+'; charset=utf-8')
   return res.end(fs.readFileSync(path.join(__dirname,f)))
 }
 if(req.method==='GET'&&req.url==='/version')return res.end(version)
 if(req.method==='GET'&&req.url==='/health')return res.end('tuntun14-ready')
 if(req.url!=='/api'||req.method!=='POST'||req.headers.origin!=='http://'+req.headers.host||req.headers['content-type']!=='application/json'){
   res.writeHead(403);return res.end()
 }
 res.setHeader('Content-Type','application/json; charset=utf-8')
 try{
   let body=''
   req.setEncoding('utf8')
   for await(const part of req){body+=part;check(body.length<4096,'请求太长')}
   const p=JSON.parse(body)
   if(p.op==='state')return res.end(JSON.stringify(api(p,req,res)))
   db.exec('BEGIN IMMEDIATE')
   try{
     const reply=api(p,req,res)
     db.exec('COMMIT')
     res.end(JSON.stringify(reply))
   }catch(e){db.exec('ROLLBACK');throw e}
 }catch(e){
   const known=e instanceof UserError
   res.removeHeader('Set-Cookie')
   res.writeHead(known?400:503)
   res.end(JSON.stringify(known?{error:e.message,fields:e.fields}:{error:'服务暂时不可用，请稍后重试。若仍失败，请检查本机服务。'}))
 }
}).listen(port,host,()=>console.log('http://'+host+':'+port))
