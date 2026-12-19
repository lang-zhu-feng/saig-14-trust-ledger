'use strict'
const {execFileSync}=require('node:child_process')
for(const file of ['test.cjs','09-样本验算.cjs','09-兼容复验.cjs','09-独立复验.cjs']){
 execFileSync(process.execPath,[file],{cwd:__dirname,stdio:'inherit',windowsHide:true})
}
