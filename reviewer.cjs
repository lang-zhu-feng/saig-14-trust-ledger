'use strict'
// 本机数据保管者在核对账号后授予或撤销。HTTP 不暴露此操作。
const {db,get,run}=require('./storage.cjs')
const [op,name]=process.argv.slice(2)
try{
 if(!['grant','revoke','status'].includes(op)||!name)throw Error('用法：node reviewer.cjs grant|revoke|status 已注册昵称')
 const person=get('SELECT id FROM people WHERE name=?',name.trim())
 if(!person)throw Error('当前数据目录没有此账号，请先注册并核对昵称')
 if(op==='grant')run('INSERT OR IGNORE INTO reviewers VALUES(?,?)',person.id,Date.now())
 if(op==='revoke')run('DELETE FROM reviewers WHERE uid=?',person.id)
 console.log(get('SELECT uid FROM reviewers WHERE uid=?',person.id)?'复核权限已授权':'普通成员，未授权复核')
}catch(e){
 console.error(e.message.startsWith('用法')||e.message.startsWith('当前数据')?e.message:'操作失败，请核对数据目录和写入权限')
 process.exitCode=1
}finally{db.close()}
