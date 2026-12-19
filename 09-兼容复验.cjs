'use strict'
const {DatabaseSync}=require('node:sqlite'),crypto=require('node:crypto'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process')
const tmp=fs.mkdtempSync(path.join(__dirname,'.09-legacy-'))
const port=28116,url='http://127.0.0.1:'+port
const pass=crypto.randomUUID(),salt=crypto.randomUUID()
const old=new DatabaseSync(path.join(tmp,'orders.sqlite'))
old.exec('CREATE TABLE people(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT UNIQUE COLLATE NOCASE,salt TEXT,hash TEXT);CREATE TABLE orders(id TEXT PRIMARY KEY,body TEXT);CREATE TABLE trials(token TEXT PRIMARY KEY,data TEXT,expires INTEGER);')
old.prepare('INSERT INTO people(name,salt,hash) VALUES(?,?,?)').run('青竹',salt,crypto.scryptSync(pass,salt,32).toString('hex'))
old.prepare('INSERT INTO orders VALUES(?,?)').run('H001',JSON.stringify({id:'H001',a:1,b:2,state:'done',fail:null,created:1,at:5,title:'归还借书',place:'图书馆',reviews:{1:{stars:5,at:6},2:{stars:4,at:7}}}))
old.prepare('INSERT INTO trials VALUES(?,?,?)').run('expired','{}',0)
old.close()
const proc=spawn(process.execPath,['server.cjs'],{cwd:__dirname,env:{...process.env,TUNTUN_DATA:tmp,TUNTUN_PORT:String(port)},windowsHide:true,stdio:['ignore','pipe','inherit']})
async function run(){
 await new Promise((r,j)=>{proc.stdout.once('data',r);proc.once('exit',()=>j(Error('隔离服务启动失败')))})
 const reply=await fetch(url+'/api',{method:'POST',headers:{'content-type':'application/json',origin:url},body:JSON.stringify({op:'login',name:'青竹',pass})})
 const data=await reply.json()
 assert.equal(data.me,1);assert.equal(data.admin,false);assert.equal(data.list[0].id,'H001')
 assert.equal(data.score.value,92);assert.equal(data.mail.length,0)
 const check=new DatabaseSync(path.join(tmp,'orders.sqlite'),{readOnly:true})
 assert.equal(check.prepare('SELECT count(*) AS n FROM trials').get().n,1);check.close()
 console.log('合成旧表升级通过，原账号可登录，历史订单 H001 复算 92，旧体验表保留且不可进入，首号无默认权限')
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{
 if(proc.exitCode===null){const stopped=new Promise(r=>proc.once('exit',r));proc.kill();await stopped}
 if(path.dirname(tmp)===__dirname&&path.basename(tmp).startsWith('.09-legacy-'))fs.rmSync(tmp,{recursive:true,force:true,maxRetries:5})
})
