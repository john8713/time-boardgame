import { test } from 'node:test'
import assert from 'node:assert/strict'
import { create, advance, think, view } from '../public/src/game/rules.js'
import { D } from '../public/src/game/data.js'
import { createDice } from '../public/src/physics/dice.js'
const seats = (n, level = 'normal') =>
  Array.from({ length: n }, (_, i) => ({ name: 'P' + i, ai: true, level }))
const play = (g, a) => advance(g, view(g).p.id, a, g.revision)
const cid = (k) => D.find((d) => d.key === k).id
test('91 cards and initial setup', () => {
  assert.equal(D.length, 91)
  for (let n = 2; n <= 4; n++) {
    const g = create(seats(n)),
      v = view(g)
    assert.equal(v.eras.length, n + 2)
    assert.equal(v.eras.filter((e) => e.tiles.length).length, 3)
    for (let i = 0; i < n; i++) {
      const p = g.ps[(g.lead + i) % n]
      assert.equal(p.money, [15, 17, 19, 21][i])
      assert.equal(p.hand.length, 5)
      assert.deepEqual(
        p.hand.slice(0, 2).map((c) => D[c].key),
        [68, 110],
      )
    }
    assert.ok(!v.basic.some((a) => a.type === 'warp'))
    assert.equal(g.changes.length, 7)
    assert.equal(g.forecast.length,2)
  }
})
test('illegal move, stale action and seat mismatch', () => {
  const g = create(seats(2)),
    s = g.turn,
    a = { type: 'move', x: 4 }
  assert.throws(() => advance(g, s, a, 4))
  assert.throws(() => advance(g, 1 - s, a, 0))
  assert.throws(() => play(g, { type: 'bid', x: 6, n: 1 }))
  const next = play(g, a)
  assert.equal(g.ap, 3)
  assert.equal(next.ap, 2)
  assert.throws(() => play(next, { type: 'move', x: 2 }))
  assert.throws(() => play(next, { type: 'bid', x: 4, n: 99 }))
})
test('first special costs one action and pollution limits still apply', () => {
  let g = create(seats(2))
  g.serial = 4
  g.ps[g.turn].hand.push(cid(21))
  g.ps[g.turn].dirt = 4
  assert.ok(!view(g).basic.some((a) => a.type === 'warp'))
  g = play(g, view(g).cards[cid(21)][0])
  assert.equal(g.ap, 2)
  g.ps[g.turn].dirt = 7
  g.ps[g.turn].x = 1
  assert.ok(!view(g).basic.some((a) => a.type === 'bid'))
})
test('instant defense may be discarded for +3 without card pollution', () => {
  let g = create(seats(2)),
    p = g.ps[g.turn],
    q = g.ps[1 - g.turn]
  p.x = 1
  q.hand = [cid(48)]
  Object.assign(g.es[7].tiles[1], { v: 2, owner: q.id })
  g = play(g, { type: 'bid', x: 1, n: 5 })
  g = play(
    g,
    view(g).options.find((a) => a.burn),
  )
  assert.equal(g.ps[q.id].dirt, 0)
  assert.equal(g.es[7].tiles[1].v, 5)
  assert.equal(g.es[7].tiles[1].owner, q.id)
})
test('displaced player returns immediately without collecting legacy', () => {
  let g = create(seats(3))
  let [first, target] = view(g).eras.filter((e) => e.tiles.length)
  let q = g.ps[(g.turn + 1) % 3]
  q.e = target.id
  g.legacy = 6
  g.queue = [{ kind: 'change', who: g.turn, from: first.id, cards: [cid(151), cid(150)] }]
  g = play(
    g,
    view(g).options.find((a) => a.card === cid(151) && a.e === target.id),
  )
  assert.equal(g.legacy, 6)
  assert.equal(g.ps[q.id].e, 7)
  assert.equal(g.ps[q.id].lost, 0)
  assert.equal(g.es[target.id].destroyed, true)
})
test('manual scoring, including changed missions', () => {
  const g = create(seats(2)),
    p = g.ps[0]
  p.goal = cid(132)
  g.common = cid(141)
  g.first = 0
  p.changed=2
  for (const t of g.es[7].tiles) Object.assign(t, { v: 2, owner: 0 })
  g.es[7].king = 0
  g.done = true
  assert.equal(view(g).scores[0].total, 19)
})
test('Rapier dice settle with two readable faces', async () => {
  const world = await createDice()
  for (let k = 0; k < 5; k++) {
    let results
    world.roll()
    for (let i = 0; i < 800 && !results; i++)
      world.step(
        1 / 90,
        () => {},
        (r) => (results = r),
      )
    assert.equal(results.length, 2)
    assert.ok(results.every((x) => x >= 1 && x <= 6))
  }
})
for (let n = 2; n <= 4; n++)
  test(n + ' seats complete 5 rounds', () => {
    for (let i = 0; i < Number(process.env.GAMES || 3); i++) {
      let g = create(seats(n, ['easy', 'normal', 'hard'][i % 3]))
      while (!g.done && g.revision < 500) {
        const a = think(g)
        try {
          g = play(g, a)
        } catch (e) {
          console.log(g.queue, a, view(g).options)
          throw e
        }
        assert.ok(g.ps.every((p) => p.money >= 0 && p.dirt >= 0))
        const tiles = g.es.flatMap((e) => e.tiles)
        assert.equal(new Set([...tiles.map((t) => t.id), ...g.pool]).size, 60)
        const normal = [
          ...g.ps.flatMap((p) => p.hand),
          ...g.deck,
          ...g.dis,
          ...tiles.flatMap((t) => t.guard.map(cid)),
        ]
        assert.equal(normal.length, 70)
        assert.equal(new Set(normal).size, 70)
        assert.equal(g.changes.length + g.used.length + g.forecast.length, 9)
      }
      assert.equal(g.done, true)
      assert.equal(g.round, 5)
      assert.equal(g.serial, n * 10)
      assert.ok(view(g).scores.every((s) => Number.isInteger(s.total)))
    }
  })
test('manual save and automatic save restore independent snapshots', async () => {
  const { LocalSession } = await import('../public/src/net/session.js')
  const store = new Map()
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { setItem: (k, v) => store.set(k, v), getItem: (k) => store.get(k) },
  })
  try {
    const room = new LocalSession(create(seats(2)))
    assert.ok(room.save('manual'))
    room.send({ seat: room.game.turn, revision: 0, action: { type: 'money' } })
    room.save()
    assert.equal(LocalSession.saved('manual').game.revision, 0)
    assert.equal(LocalSession.saved().game.revision, 1)
    assert.deepEqual(LocalSession.saved().game.ps, room.game.ps)
  } finally {
    if (old) Object.defineProperty(globalThis, 'localStorage', old)
    else delete globalThis.localStorage
  }
})
test('unusable pair of future cards is replaced', () => {
  let g = create(seats(3))
  const es = view(g).eras.filter((e) => e.id !== 7 && e.tiles.length),
    last = es.at(-1)
  const player = g.ps[g.turn]
  player.e = last.id
  player.x = 2
  player.hand = []
  for (let j = 0; j < 2; j++) Object.assign(last.tiles[j], { owner: player.id, v: 2 })
  g.changes = [cid(128), cid(130)]
  g.forecast=[cid(144),cid(145)]
  for (const other of g.ps) {
    other.e = last.id
    other.hand = []
  }
  g = play(g, { type: 'bid', x: 2, n: 1 })
  assert.equal(view(g).t.kind, 'change')
  assert.ok(view(g).options.some((o) => o.card === cid(130)))
  assert.equal(g.ps[g.turn].dirt, 3)
})
test('every face and reverse exists for the game and print runs', async () => {
  const { existsSync } = await import('node:fs')
  assert.equal(D.filter((c) => c.type === '워프').length, 26)
  assert.equal(new Set(D.map((c) => c.key)).size, 59)
  const ok = (f) => assert.ok(existsSync(new URL('../public/print/' + f + '.webp', import.meta.url)), f)
  for (const a of D) ok('c' + a.key)
  for (let i = 0; i < 21; i++) ok('r' + i)
  for (let i = 0; i < 4; i++) ok('back' + i)
})
test('public pair, barrier override, discard, bottom return and refill',()=>{
 let g=create(seats(3)),p=g.ps[g.turn],e=view(g).eras.find(e=>e.id!==7&&e.tiles.length)
 for(const q of g.ps)q.hand=[]
 p.e=e.id;p.x=2
 for(let x=0;x<2;x++){
  Object.assign(e.tiles[x],{owner:p.id,v:1})
  Object.assign(g.es[7].tiles[x],{owner:(p.id+1)%3,v:4,guard:[56]})
 }
 const deck=[...g.changes,...g.forecast]
 g.forecast=[cid(144),cid(130)]
 g.changes=deck.filter(c=>!g.forecast.includes(c))
 const next=g.changes.slice(-2).reverse()
 g=play(g,{type:'bid',x:2,n:1})
 assert.deepEqual(view(g).t.cards,g.forecast)
 const a=view(g).options.find(a=>a.card===cid(144)&&a.e===7&&a.xs.length===2)
 assert.ok(a)
 assert.throws(()=>play(g,{...a,card:cid(151)}))
 g=play(g,a)
 assert.equal(g.changes[0],cid(130))
 assert.deepEqual(g.used,[cid(144)])
 assert.deepEqual(g.forecast,next)
 assert.equal(g.first,p.id)
 for(const tile of g.es[7].tiles.slice(0,2)){
  assert.equal(tile.owner,p.id);assert.deepEqual(tile.guard,[])
 }
})
for(const burn of [true,false])test('defend at high pollution, burn='+burn,()=>{
 let g=create(seats(2)),p=g.ps[g.turn],q=g.ps[1-g.turn]
 p.x=1;q.dirt=burn?7:9;q.hand=[cid(47)]
 Object.assign(g.es[7].tiles[1],{owner:q.id,v:2})
 g=play(g,{type:'bid',x:1,n:5})
 const opt=view(g).options.find(a=>!!a.burn===burn&&a.card===cid(47))
 assert.ok(opt)
 g=play(g,{...opt,n:burn?0:3})
 assert.equal(g.es[7].tiles[1].owner,q.id)
 assert.equal(g.es[7].tiles[1].v,5)
 assert.equal(g.ps[q.id].money,q.money-(burn?0:3))
})
for(const mode of ['distance','money','order'])test('fewest regions, shared help and tie by '+mode,()=>{
 let g=create(seats(3))
 g.step=5;g.lead=1;g.turn=0
 for(const p of g.ps){p.hand=[];p.money=10}
 for(const t of g.es[7].tiles.slice(0,2))Object.assign(t,{owner:0,v:1})
 if(mode==='distance'){g.ps[1].e=view(g).eras.find(e=>e.id!==7&&e.tiles.length).id;g.ps[1].money=1}
 if(mode==='money')g.ps[2].money=1
 g=play(g,{type:'end'})
 assert.equal(g.lead,mode==='order'?1:2)
 assert.equal(g.ap,5)
 assert.equal(g.ps[3-g.lead].help,2)
 assert.equal(g.ps[0].help,0)
})

import { influenceTokens } from '../public/src/game/influence.js'
test('printed influence tokens preserve the full amount', () => {
  assert.deepEqual(influenceTokens(0), [])
  assert.deepEqual(influenceTokens(7), [5, 2])
  assert.deepEqual(influenceTokens(10), [10])
  assert.deepEqual(influenceTokens(28), [10, 10, 5, 2, 1])
  for (let n = 0; n <= 1000; n++) {
    const tokens = influenceTokens(n)
    assert.ok(tokens.every(face => [1, 2, 5, 10].includes(face)))
    assert.equal(tokens.reduce((sum, face) => sum + face, 0), n)
  }
})

import { progress } from '../public/src/ui/hud.js'
for (const [name, key, earlyCount, nowCount, expected] of [
  ['earliest era ruled with only four total', 133, 3, 1, false],
  ['earliest era ruled with five across eras', 133, 3, 2, true],
  ['five in the earliest era alone', 133, 5, 0, true],
  ['five total without earliest control', 133, 2, 3, false],
  ['earliest era ruled and six total', 133, 4, 2, true],
  ['capital only, two regions', 138, 0, 2, true],
  ['one capital region plus several past regions', 138, 4, 1, false],
  ['more than two capital regions', 138, 0, 3, true],
]) test('mission progress and final score: '+name, () => {
  const g = create(seats(2))
  const past = view(g).eras.find(e => e.id !== 7 && e.tiles.length)
  for (const e of g.es) e.early = e.id === past.id
  g.ps[0].goal = cid(key)
  for (const [era, count] of [[g.es[past.id], earlyCount], [g.es[7], nowCount]]) {
    for (const tile of era.tiles.slice(0, count)) Object.assign(tile, {owner:0, v:1})
    era.king = count >= 3 ? 0 : -1
  }
  const hud = progress(g, view(g), cid(key), 0)
  assert.equal(hud.ok, expected)
  assert.equal(hud.parts.length, key === 133 ? 2 : 1)
  assert.equal(view(g).scores.find(s=>s.p.id===0).goal,false)
  g.done=true
  const s = view(g).scores.find(s=>s.p.id===0)
  assert.equal(s.goal,expected)
  assert.equal(s.total-s.r-s.domainPoints-s.changePoints-3*Number(s.mission),expected?5:0)
})

test('each 1 AP card costs one, even with a legacy save flag', () => {
  let g=create(seats(2))
  const cards=D.filter(c=>c.key===21).map(c=>c.id)
  g.ps[g.turn].hand=cards.slice()
  g.free=true
  for (const [i,c] of cards.entries()) {
    g=play(g,view(g).cards[c][0])
    assert.equal(g.ap,2-i)
  }
})
test('at zero AP only printed zero-cost plays are legal', () => {
  let g=create(seats(2))
  g.ps[g.turn].hand=[cid(21),cid(10)]
  const paid=view(g).cards[cid(21)][0]
  g.ap=0
  assert.deepEqual(view(g).cards[cid(21)],[])
  assert.throws(()=>play(g,paid))
  g=play(g,view(g).cards[cid(10)][0])
  assert.equal(g.ap,0)
  assert.equal(g.ps[g.turn].dirt,1)
})
test('time acceleration pays its printed cost before gaining two AP',()=>{
  let g=create(seats(2))
  g.ps[g.turn].hand=[cid(39)]
  g=play(g,view(g).cards[cid(39)][0])
  assert.equal(g.ap,4)
})
test('2.7 butterfly: owner selects each open future, resume mid-choice, reject wrong era, ignore barrier, one refill',()=>{
 let g=create(seats(4)),p=g.ps[g.turn], [source,later]=view(g).eras.filter(e=>e.id!==7&&e.tiles.length)
 for(const q of g.ps)q.hand=[]
 p.e=source.id;p.x=2
 for(let i=0;i<2;i++)Object.assign(source.tiles[i],{owner:p.id,v:2})
 Object.assign(later.tiles[4],{owner:(p.id+1)%4,v:2,guard:[56]})
 Object.assign(g.es[7].tiles[1],{owner:p.id,v:5})
 const deck=g.changes.concat(g.forecast)
 g.forecast=[cid(149),cid(130)];g.changes=deck.filter(c=>!g.forecast.includes(c))
 g=play(g,{type:'bid',x:2,n:1})
 g=play(g,view(g).options.find(a=>a.card===cid(149)))
 assert.equal(view(g).t.e,later.id)
 assert.throws(()=>play(g,{type:'target',e:7,x:4}))
 g=JSON.parse(JSON.stringify(play(g,view(g).options[4])))
 assert.equal(g.es[later.id].tiles[4].v,2)
 assert.equal(view(g).t.e,7)
 assert.equal(view(g).p.id,p.id)
 g=play(g,view(g).options[1])
 assert.equal(g.es[later.id].tiles[4].v,0)
 assert.equal(g.es[later.id].tiles[4].owner,-1)
 assert.deepEqual(g.es[later.id].tiles[4].guard,[])
 assert.equal(g.es[7].tiles[1].v,2)
 assert.equal(g.changes[0],cid(130));assert.deepEqual(g.used,[cid(149)])
 assert.equal(g.forecast.length,2);assert.equal(g.first,p.id)
})
test('2.7 co-location except for spatial blockade',()=>{
 let g=create(seats(2)),p=g.ps[g.turn],q=g.ps[1-p.id];q.x=2
 assert(view(g).basic.some(a=>a.type==='move'&&a.x===2))
 g.es[7].tiles[2].block=q.id
 assert(!view(g).basic.some(a=>a.type==='move'&&a.x===2))
 delete g.es[7].tiles[2].block
 g=play(g,{type:'move',x:2});assert.equal(g.ps[p.id].x,q.x)
})
test('2.7 special warps respect first lap and dirt',()=>{
 let g=create(seats(2)),p=g.ps[g.turn];p.e=view(g).eras.find(e=>e.id!==7&&e.tiles.length).id
 p.hand=[cid(28),cid(29)]
 for(const c of p.hand)assert.equal(view(g).cards[c].length,0)
 g.serial=3;p.dirt=4
 for(const c of p.hand)assert.equal(view(g).cards[c].length,0)
 p.dirt=3;assert(view(g).cards[cid(29)].length)
})
test('2.7 amplified bid vs seven defended by one at dirt seven',()=>{
 let g=create(seats(2)),p=g.ps[g.turn],q=g.ps[1-p.id];p.x=0;p.hand=[cid(36)];q.hand=[cid(47)];q.dirt=7
 Object.assign(g.es[7].tiles[0],{owner:q.id,v:7})
 const a=view(g).cards[cid(36)][0];assert.equal(a.min,4)
 assert.throws(()=>play(g,{...a,n:3}))
 g=play(g,{...a,n:4});assert.equal(view(g).t.v,8)
 g=play(g,{...view(g).options.find(a=>!a.burn&&a.card===cid(47)),n:1})
 assert.equal(g.es[7].tiles[0].owner,q.id);assert.equal(g.es[7].tiles[0].v,8)
})
test('2.7 century 22 first rule once, loss and return',()=>{
 let g=create(seats(2)),p=g.ps[g.turn];p.hand=[];p.x=2
 for(let i=0;i<2;i++)Object.assign(g.es[7].tiles[i],{owner:p.id,v:1})
 g=play(g,{type:'bid',x:2,n:1});assert.deepEqual(g.es[7].ruled,[false]);assert.equal(g.ps[p.id].dirt,3)
 g.es[7].tiles[2].owner=-1;g.es[7].tiles[2].v=0
 g=play(g,{type:'money'});assert.equal(g.es[7].king,-1)
 g=play(g,{type:'bid',x:2,n:1});assert.equal(g.ps[p.id].dirt,3);assert.equal(g.queue.length,0)
})
