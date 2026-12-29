import {test} from 'node:test'
import assert from 'node:assert/strict'
import {create,advance,view} from '../public/src/game/rules.js'
import {bindAmount} from '../public/src/ui/amount.js'
import {effectFor} from '../public/src/audio/effects.js'
test('bid preview, slider, bounds and confirmed cost agree',()=>{
 const s=create([{name:'A'},{name:'B'}])
 const g=advance(s,s.turn,{type:'move',x:0},s.revision)
 const slider={value:'1'}, out={}, summary={}, buttons=[{},{}], ticks=[]
 const dialog={querySelector:k=>({'input[type=range]':slider,'.step output':out,'.range':summary}[k]),querySelectorAll:()=>buttons}
 const a=view(g).basic.find(a=>a.type==='bid')
 const {read,change}=bindAmount(dialog,a,15,n=>ticks.push(n))
 assert.equal(buttons[0].disabled,true)
 change(-1)
 change(1)
 assert.equal(out.value,'2')
 assert.deepEqual(ticks,[2])
 change(20)
 assert.equal(buttons[1].disabled,true)
 assert.equal(read(),15)
 slider.value='5'
 slider.oninput()
 change(-1)
 assert.equal(out.value,'4')
 assert.match(summary.textContent,/투자 4개.*영향력 \+4.*잔액 11개/)
 const next=advance(g,g.turn,{...a,n:read()},g.revision)
 assert.equal(next.ps[g.turn].money,11)
 assert.equal(next.es[7].tiles[0].v,4)
 assert.equal(next.ap,1)
 assert.equal(effectFor(g,next,a),'bid')
 bindAmount(dialog,{...a,mult:2},15,()=>{})
 assert.match(summary.textContent,/영향력 \+8/)
})
test('sound priorities for linked actions',()=>{
 const g={queue:[{kind:'butterfly'}],round:2}
 assert.equal(effectFor(g,g,{}),'tick')
 assert.equal(effectFor(g,{...g,queue:[]},{}),'change')
 assert.equal(effectFor(g,{round:3},{}),'round')
 assert.equal(effectFor(g,{done:true},{}),'finish')
})
