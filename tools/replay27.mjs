import {create,view,think,advance} from '../public/src/game/rules.js'
import {D} from '../public/src/game/data.js'
import assert from 'node:assert/strict'
const n=+process.argv[2], num=+(process.argv[3]||300)
let seed=n*27149
Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const max=[0,0,0,0],wins=Array(n).fill(0)
let butterfly=0,picks=0,changes=0,ties=0,steps=0,score=0,short=0
for(let m=0;m<num;m++){
 const level=['easy','normal','hard'][m%3]
 let g=create(Array.from({length:n},(_,i)=>({name:'P'+i,ai:true,level}))),start=g.lead,before=butterfly
 while(!g.done){
  const v=view(g),a=think(g)
  if(v.t?.kind==='change'){changes++;if(D[a.card]?.key===149)butterfly++}
  if(v.t?.kind==='butterfly'){picks++;assert.equal(v.options.length,6)}
  g=advance(g,v.p.id,a,g.revision)
  steps++
  const tiles=g.es.flatMap(e=>e.tiles)
  assert(g.revision<500&&tiles.every(r=>r.v>=0&&(r.v===0)===(r.owner<0)))
  assert.equal(new Set([...tiles.map(r=>r.id),...g.pool]).size,60)
  assert.equal(new Set([...g.changes,...g.used,...g.forecast]).size,9)
  assert.equal(new Set([...g.deck,...g.dis,...g.ps.flatMap(p=>p.hand),...tiles.flatMap(t=>t.guard.map(k=>D.find(d=>d.key===k).id))]).size,70)
  for(const p of g.ps){
   assert(p.money>=0&&p.dirt>=0)
   let left=[1,2,5,10].map(()=>0)
   for(const r of tiles)if(r.owner===p.id){
    let x=r.v
    for(let i=3;i>=0;i--){let d=[1,2,5,10][i];left[i]+=Math.floor(x/d);x%=d}
   }
   left.forEach((x,i)=>max[i]=Math.max(max[i],x))
   if(left.some((x,i)=>x>[36,18,11,7][i]))short++
  }
 }
 assert(g.serial===n*10&&g.round===5)
 let [first,second]=view(g).scores
 score+=first.total
 if(first.total===second.total&&first.d===second.d&&first.r===second.r)ties++
 else wins[(first.p.id-start+n)%n]++
}
console.log(JSON.stringify({n,num,steps,changes,butterfly,picks,max,short,mean:score/num,wins,ties}))
