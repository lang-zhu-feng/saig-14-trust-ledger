'use strict'
const path=require('node:path'),os=require('node:os')
const port=Number(process.env.TUNTUN_PORT||8614)
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('端口应为 1024 到 65535 的整数')
const dir=path.resolve(process.env.TUNTUN_DATA||path.join(process.env.LOCALAPPDATA||os.homedir(),'Tuntun14-new'))
module.exports={dir,port,host:'127.0.0.1',version:'tuntun14-r9'}
