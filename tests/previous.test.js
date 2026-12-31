import {test} from 'node:test'
import assert from 'node:assert/strict'
import {create,advance,view} from '../public/src/game/rules.js'
import {D} from '../public/src/game/data.js'
test('2.6 disputed 30-turn example, 2.7 shared tiles and three linked changes',()=>{
 const original=Math.random
 try{
 Math.random=()=>0.8
 let g=create(['민지','준호','유나'].map(name=>({name,ai:false})))
 const id=k=>D.find(c=>c.key===k).id
 const path=[1,3,5,6,7]
 g.pool=g.pool.concat(g.es.flatMap(e=>e.tiles.map(t=>t.id)))
 for(const e of g.es){
   e.inPlay=path.includes(e.id);e.early=e.id===1
   e.tiles=[1,5,7].includes(e.id)?g.pool.splice(0,6).map(id=>({id,owner:-1,v:0,guard:[]})):[]
 }
 g.turn=g.lead=0;g.common=id(143)
 const deck=D.filter(c=>c.key<=110).map(c=>c.id)
 const take=k=>deck.splice(deck.findIndex(c=>D[c].key===k),1)[0]
 for(const p of g.ps){
   p.money=15+p.id*2;p.goal=id([133,132,137][p.id])
   p.hand=[68,110,...(p.id===0?[45,29,2]:[6,7,8])].map(take)
 }
 const warps=[take(68),take(68)];deck.splice(deck.length-7,0,warps[1]);deck.splice(deck.length-2,0,warps[0])
 g.deck=deck
 g.forecast=[144,151].map(id);g.changes=[130,128,145,149,150,148,147].map(id).reverse()
 const go=a=>{if(!a)console.log(g.serial,g.ap,g.ps.map(p=>[p.name,p.e,p.x,p.money,p.dirt]),g.log.slice(0,4));assert.ok(a);g=advance(g,view(g).p.id,a,g.revision)}
 function settle(){
  while(view(g).t){
    const {t,options}=view(g)
    if(t.kind==='discard')go(options.find(a=>![68,110,29,45].includes(D[a.card].key)))
    else if(t.kind==='change')go(options.find(a=>a.e===7&&[144,130,145].includes(D[a.card].key)&&(D[a.card].key!==144||a.xs.join()==='2,3')))
    else if(t.kind==='bid'&&g.serial===13&&t.x===0)go(options.find(a=>a.burn&&D[a.card].key===45))
    else go(options.find(a=>a.pass))
  }
 }
 for(const turn of [
 '1 i2 +/2 i2 +/3 i2 +/w0 1 i2/w2 1 i2/4 i2 5',
 'i2 6 i2/2 i2 3/2 i2 3/i2 + +/i2 - -/i2 - -',
 '1 i3 2 i3 +/f 3 i2/w3 w4 4/3 i4 +/4 i2 +/i4 + +',
 '5 i3 +/5 i4 +/0 w3 1/6 i5 +/6 i6 +/i1 2 i1',
 '0 2 i4 3 i5/1 i6 2/3 i1 - - 4/+ 1 i2/+ 2 i2/i1 5 i1'
 ].join('/').split('/')){
  // 2.6판 기록에서 추가 행동력을 받았던 세 차례. 2.8판에서 없앤 규칙이므로 기록 재현에만 직접 더한다.
  if([13,25,27].includes(g.serial))g.ap+=2
  for(const token of turn.split(' ')){
   let {basic,cards}=view(g),n=+token.slice(1)
   if(token==='f')go(cards[id(29)][0])
   else if(token[0]==='w')go(basic.find(a=>a.to===path[n]))
   else if(token[0]==='i')go({...basic.find(a=>a.type==='bid'),n})
   else if(['+','-'].includes(token))go(basic.find(a=>a.type===(token==='+'?'money':'clean')))
   else go(basic.find(a=>a.type==='move'&&a.x===(+token?+token-1:6)))
   settle()
  }
  go({type:'end'});settle()
 }
 assert(g.done);assert.equal(g.serial,30)
 assert.deepEqual(view(g).scores.map(s=>[s.p.name,s.total]),[['준호',22],['민지',19],['유나',9]])
 }finally{Math.random=original}
})
