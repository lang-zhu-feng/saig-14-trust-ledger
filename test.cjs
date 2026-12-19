const assert=require('node:assert/strict')
const c={...require('./engine.js'),...require('./samples.cjs')}
const list=c.seed(),flags=c.detect(list)
let n=0
function check(title,fn){fn();console.log('PASS',++n,title)}
function o(a,b,t,x=5,y=4,fail=null){return {a,b,at:t-1,id:'S'+a+'_'+b+'_'+t,fail,reviews:{[a]:{at:t,stars:x},[b]:{at:t,stars:y}}}}
check('241 笔唯一虚拟订单，32 个身份',()=>{assert.equal(new Set(list.map(r=>r.id)).size,241);assert.equal(c.names.length,32)})
check('三类命中分别为 1、4、3 单',()=>assert.deepEqual(c.labels.map((_,i)=>[...flags.values()].filter(h=>h.some(x=>x.k===i)).length),[1,4,3]))
check('双向角色、7 天边界及超窗',()=>{const l=[o(0,1,0),o(1,0,20),o(0,1,40)];assert.equal(c.detect(l).size,0);assert.equal(c.detect([...l,o(1,0,10080)]).size,1);assert.equal(c.detect([...l,o(1,0,10081)]).size,0)})
check('集中满星须为四位不同对象，10 分钟含边界',()=>{const l=[o(0,1,0),o(0,2,1),o(0,3,4)];assert.equal(c.detect([...l,o(0,1,10)]).size,0);assert.equal(c.detect([...l,o(0,4,10)]).size,4);assert.equal(c.detect([...l,o(0,4,11)]).size,0)})
check('按顺序形成三人闭环，不标记开链和超时',()=>{const l=[o(1,2,0),o(2,3,20)];assert.equal(c.detect([...l,o(3,1,1440)]).size,3);assert.equal(c.detect([...l,o(3,4,80)]).size,0);assert.equal(c.detect([...l,o(3,1,1441)]).size,0)})
check('无单待积累，首次履约未互评暂按 3.5 星',()=>{assert.equal(c.score([],0).value,null);assert.equal(c.score([list.at(-1)],0).value,88)})
check('履约责任归属与星级方向正确',()=>{const l=[o(0,1,0,5,2),o(0,2,1,4,4,0),o(0,3,2,4,4,3)];assert.equal(c.score(l,0).value,46);assert.equal(c.score(l,1).value,100);assert.equal(c.score(l,0).excused,1)})
check('未履约、非参与者、越界星级不可评价',()=>{for(const [id,user,star] of [[list.find(r=>r.fail!==null).id,1,3],['T1241',2,3],['T1241',0,6],['T1241',0,2.5]])assert.throws(()=>c.evaluate(list,id,star,'',{user,at:1}))})
check('互评前不计入星级，重复提交被拒绝',()=>{c.evaluate(list,'T1241',2,'',{user:0,at:1});assert.equal(c.score(list,1).n,17);assert.throws(()=>c.evaluate(list,'T1241',3,'',{user:0,at:2}))})
check('互评揭晓后重算两人信用分',()=>{c.evaluate(list,'T1241',4,'',{user:1,at:2});assert.equal(c.score(list,0).value,96);assert.equal(c.score(list,1).value,92)})
check('复核放行恢复有效订单',()=>{const m=new Map(flags);m.delete('T1232');assert.equal(c.score(list,8,m).total,c.score(list,8,flags).total+1)})
check('逐一复算 32 人的分数',()=>{for(let i=0;i<32;i++){const l=list.filter(r=>[r.a,r.b].includes(i)&&!flags.has(r.id)),d=l.filter(r=>r.fail===null),f=l.filter(r=>r.fail===i),stars=d.filter(r=>Object.keys(r.reviews).length===2).map(r=>r.reviews[r.a+r.b-i].stars);assert.equal(c.score(list,i).value,Math.round(60*d.length/(d.length+f.length)+8*stars.reduce((a,b)=>a+b,0)/stars.length))}})
console.log(n,'项通过')
