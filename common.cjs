'use strict'
const crypto=require('node:crypto')
class UserError extends Error{
 constructor(text,fields={}){super(text);this.fields=fields}
}
const check=(ok,text,fields)=>{if(!ok)throw new UserError(text,fields)}
const clean=(s,max)=>String(s??'').trim().slice(0,max)
const hash=s=>crypto.createHash('sha256').update(s).digest('hex')
module.exports={UserError,check,clean,hash}
