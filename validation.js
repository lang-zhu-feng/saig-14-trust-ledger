'use strict'
// 浏览器和服务端共享同一组字段约束，服务器始终独立校验。
function validate(op,data){
 const fields={}
 const str=k=>typeof data[k]==='string'?data[k]:''
 const length=t=>Array.from(t).length
 const required=(k,label,max)=>{
   const val=str(k).trim()
   if(!val)fields[k]='请填写'+label+'，不能只填空格'
   else if(length(val)>max)fields[k]=label+'最多 '+max+' 字，请删减 '+(length(val)-max)+' 字'
 }
 if(['register','login'].includes(op)){
   const name=str('name').trim(),pass=str('pass')
   if(!/^[\p{L}\p{N}_-]{2,16}$/u.test(name))fields.name='昵称需 2–16 个字，只用汉字、字母、数字、短横线或下划线'
   if(pass.length<8||pass.length>100)fields.pass='密码需 8–100 位，请'+(pass.length<8?'至少再输入 '+(8-pass.length)+' 位':'缩短密码')
   else if(op==='register'&&!pass.trim())fields.pass='密码不能全为空格，请输入其他字符'
 }
 if(op==='create'){
   required('title','互助事项',40)
   required('place','公共交接地点',40)
 }
 if(['preview','accept'].includes(op)&&!/^[A-Fa-f0-9]{10}$/.test(str('code').trim()))fields.code='接单码应为 10 位数字或 A–F 字母，请复制完整接单码'
 if(op==='rate'){
   if(!Number.isInteger(data.stars)||data.stars<1||data.stars>5)fields.stars='请选择 1–5 星后再提交'
   if(length(str('note').trim())>80)fields.note='留言最多 80 字，请删减 '+(length(str('note').trim())-80)+' 字'
 }
 if(op==='appeal'||op==='decision')required('note',op==='appeal'?'复核说明':'核实理由',100)
 return fields
}
if(typeof module!=='undefined')module.exports=validate
