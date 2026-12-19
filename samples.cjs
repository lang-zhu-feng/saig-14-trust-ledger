'use strict'
// 仅供独立规则验算使用。
  const names = '林小满 许知夏 陈一舟 余可 苏念 江明 乔安 叶青 贺星 周乐 田橙 简宁 章小鱼 高原 程南 陆晓 齐杨 何一 沈禾 陶子 方舟 宋雨 袁野 付言 温晴 安然 秦朗 江月 林竹 白露 叶桥 周扬'.split(' ')
  const titles = ['帮带一份热干面','代取图书馆预约书','帮忙取快递','借用一把雨伞','帮带两杯豆浆','帮取一份打印资料','帮忙搬活动物料','送还运动器材']
  const places = ['南苑食堂 · 二号门','图书馆 · 一楼','东区驿站','北门服务台','西苑食堂','文印中心','大学生活动中心','体育馆前台']
  function seed(){
    let s=20161218
    const rnd = n => {s=(Math.imul(s,1664525)+1013904223)>>>0;return Math.floor(s/4294967296*n)}
    const list=[]
    function add(a,b,start,type,fail=null,x=5,y=4){
      const reviews={}
      if(fail===null&&x)reviews[a]={stars:x,at:start+1}
      if(fail===null&&y)reviews[b]={stars:y,at:start+2}
      list.push({id:'T'+(1001+list.length),a,b,at:start,type,fail,reviews})
    }
    for(let i=0;i<228;i++){
      let a=rnd(32),b=(a+1+rnd(31))%32
      add(a,b,-228*180-2400+i*180,rnd(8),i%14===2?(rnd(2)?a:b):null,[3,4,4,5,5,5][rnd(6)],[4,4,5,5,5][rnd(5)])
    }
    for(let i=0;i<4;i++)add(i%2?9:8,i%2?8:9,-1440+i*192,i)
    for(let i=0;i<4;i++)add(10,11+i,-400+i*2,2)
    add(15,16,-210,6);add(16,17,-180,5);add(17,15,-150,7)
    add(2,0,-78,1,null,0,0);add(0,1,-12,0,null,0,0)
    return list
  }

module.exports={names,titles,places,seed}
