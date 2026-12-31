import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Match, GONE, IDLE, PACE } from '../src/match.js'
import { view, think } from '../public/src/game/rules.js'
const T = ['a', 'b', 'c', 'd']
const room = (n, ai = 0) => {
  const m = new Match({ code: 'ABCDE' })
  for (let i = 0; i < n; i++) m.enter(T[i], '손님', i)
  for (let i = 0; i < ai; i++) m.command('a', { kind: 'ai', level: 'easy' }, 9)
  m.command('a', { kind: 'start' }, 10)
  return m
}
test('names stay unique, four seats at most, only the host starts', () => {
  const m = new Match()
  for (const t of T) m.enter(t, '손님', 0)
  assert.equal(new Set(m.seats.map((s) => s.name)).size, 4)
  assert.throws(() => m.enter('e', 'x', 0))
  assert.throws(() => m.command('b', { kind: 'start' }, 0))
  m.command('a', { kind: 'start' }, 0)
  assert.throws(() => m.enter('e', 'x', 0))
  assert.equal(m.enter('c', '', 5), 2)
})
for (const n of [2, 3, 4])
  test(n + ' people finish a game using only what each of them was sent', () => {
    const m = room(n)
    let now = 100
    while (!m.game.done) {
      const i = m.actor()
      for (let k = 0; k < n; k++) {
        const p = JSON.parse(JSON.stringify(m.packet(T[k]))),
          g = p.game
        // 남의 비밀은 어디에도 없다
        g.ps.forEach((q, x) => {
          if (x === k) return assert.deepEqual(q.hand, m.game.ps[k].hand)
          assert.ok(q.hand.every((c) => c === null) && q.hand.length === m.game.ps[x].hand.length)
          assert.equal(q.goal, null)
        })
        for (const key of ['deck', 'dis', 'changes', 'used']) assert.ok(g[key].every((c) => c === null))
        assert.equal(g.pool.length + g.branchBag.length + g.events.length, 0)
        const v = view(g, k)
        if (k !== i) assert.ok(!v.basic.length && !v.options.length && !Object.keys(v.cards).length)
        else {
          const real = view(structuredClone(m.game), k)
          assert.deepEqual(v.basic, real.basic)
          assert.deepEqual(v.cards, real.cards)
          assert.deepEqual(v.options, real.options)
        }
      }
      const a = think({ ...m.game, ps: m.game.ps.map((p) => (p.id === i ? { ...p, ai: true, level: 'easy' } : p)) })
      m.command(T[i], { kind: 'play', action: a, revision: m.game.revision }, now++)
    }
    assert.ok(m.packet('a').game.ps.every((p) => p.goal != null))
    m.command('a', { kind: 'again' }, now)
    assert.equal(m.game, null)
  })
test('wrong seat, stale revision and made-up actions are refused', () => {
  const m = room(2),
    i = m.actor()
  assert.throws(() => m.command(T[1 - i], { kind: 'play', action: { type: 'money' }, revision: 0 }, 0))
  assert.throws(() => m.command(T[i], { kind: 'play', action: { type: 'money' }, revision: 7 }, 0))
  assert.throws(() => m.command(T[i], { kind: 'play', action: { type: 'bid', x: 0, n: 99 }, revision: 0 }, 0))
  assert.equal(m.game.revision, 0)
})
test('undo restores the board but never reuses a revision', () => {
  const m = room(2),
    i = m.actor(),
    cash = m.game.ps[i].money
  m.command(T[i], { kind: 'play', action: { type: 'money' }, revision: 0 }, 1)
  assert.equal(m.packet(T[i]).undo, 1)
  assert.equal(m.packet(T[1 - i]).undo, 0)
  m.command(T[i], { kind: 'undo' }, 2)
  assert.equal(m.game.ps[i].money, cash)
  assert.equal(m.game.revision, 2)
  assert.throws(() => m.command(T[i], { kind: 'undo' }, 3))
})
test('AI covers a lost or idle player and hands the seat back', () => {
  const m = room(2),
    i = m.actor(),
    o = 1 - i
  assert.equal(m.wait(m.at), IDLE)
  m.presence(T[i], false, 1000)
  assert.equal(m.wait(1000), GONE)
  assert.equal(m.tick(1000 + GONE - 1), false)
  assert.ok(m.tick(1000 + GONE))
  assert.ok(m.seats[i].away)
  if (m.actor() === i) assert.equal(m.wait(m.at), PACE)
  m.enter(T[i], '', 90000)
  assert.ok(!m.seats[i].away && m.seats[i].online)
  assert.equal(m.host, o)
  m.presence('a', false, 1)
  m.presence('b', false, 1)
  assert.equal(m.wait(1e9), null)
})
test('leaving mid-game gives the seat to an AI and passes the host', () => {
  const m = room(3)
  m.command('a', { kind: 'leave' }, 5)
  assert.equal(m.seats[0].kind, 'ai')
  assert.ok(m.game.ps[0].ai)
  assert.equal(m.host, 1)
  assert.deepEqual(m.packet('a'), { closed: true })
  assert.throws(() => m.enter('a', 'x', 9))
})
test('people and AI share a room to the end', () => {
  const m = room(1, 3)
  let now = 50
  while (!m.game.done) {
    if (m.actor() === 0) {
      const a = think({ ...m.game, ps: m.game.ps.map((p) => (p.id ? p : { ...p, ai: true, level: 'easy' })) })
      m.command('a', { kind: 'play', action: a, revision: m.game.revision }, ++now)
    } else assert.ok(m.tick((now += PACE)))
  }
  assert.equal(m.wait(now), null)
})
