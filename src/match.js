// 온라인 방 하나의 규칙. 통신과 저장은 room.js가 맡는다.
import { create, advance, think } from '../public/src/game/rules.js'
import { canUndo } from '../public/src/game/undo.js'
export const GONE = 30000, // 연결이 끊긴 사람을 기다리는 시간
  IDLE = 180000, // 접속해 있지만 아무것도 하지 않는 사람을 기다리는 시간
  PACE = 1100
const LEVELS = ['easy', 'normal', 'hard'],
  BOTS = ['아틀라스', '셀레네', '오리온', '이리스']
const clean = (s) => (typeof s === 'string' ? s.normalize('NFC').replace(/[\p{C}<>]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 9) : '')
const blank = (a) => Array(a.length).fill(null)
export class Match {
  constructor(data = {}) {
    Object.assign(this, { code: '', seats: [], game: null, host: 0, seq: 0, act: null, at: 0 }, data)
    this.past = []
  }
  data() {
    const { code, seats, game, host, seq, act, at } = this
    return { code, seats, game, host, seq, act, at }
  }
  get people() {
    return this.seats.filter((s) => s.kind === 'human')
  }
  index(token) {
    return this.seats.findIndex((s) => s.kind === 'human' && s.token === token)
  }
  name(want) {
    const base = clean(want) || '여행자'
    let s = base
    for (let n = 2; this.seats.some((q) => q.name === s); n++) s = base.slice(0, 7) + ' ' + n
    return s
  }
  // 자리 번호를 돌려준다. 열쇠가 맞으면 원래 자리로 돌아간다.
  enter(token, name, now) {
    let i = this.index(token)
    if (i < 0) {
      if (this.game) throw Error('이미 시작한 방입니다. 새 방을 만들거나 다음 판을 기다려 주세요.')
      if (this.seats.length >= 4) throw Error('네 자리가 모두 찼습니다.')
      i = this.seats.push({ kind: 'human', token, name: this.name(name), level: null }) - 1
      if (this.people.length === 1) this.host = i
    }
    Object.assign(this.seats[i], { online: true, away: false, since: now })
    if (this.actor() === i) this.at = now
    return i
  }
  presence(token, online, now) {
    const s = this.seats[this.index(token)]
    if (!s || s.online === online) return false
    s.online = online
    s.since = now
    if (!online) this.passHost()
    return true
  }
  passHost() {
    const h = this.seats[this.host]
    if (h?.kind === 'human' && h.online) return
    const i = this.seats.findIndex((s) => s.kind === 'human' && s.online)
    if (i >= 0) this.host = i
  }
  remove(i) {
    if (this.game) {
      // 진행 중에 나가면 남은 판은 AI가 둔다
      const s = this.seats[i]
      Object.assign(s, { kind: 'ai', level: 'normal', token: null, online: false, away: false })
      this.game = { ...this.game, ps: this.game.ps.map((p) => (p.id === i ? { ...p, ai: true, level: 'normal' } : p)) }
      this.past = []
    } else {
      const host = this.seats[this.host]
      this.seats.splice(i, 1)
      this.host = Math.max(0, this.seats.indexOf(host))
    }
    this.passHost()
  }
  actor() {
    const g = this.game
    return !g || g.done ? -1 : g.queue[0]?.who ?? g.turn
  }
  apply(who, action, now) {
    const old = this.game,
      next = advance(old, who, action, old.revision)
    if (this.seats[who].kind === 'human' && !old.queue.length && canUndo(action, old, next)) this.past.push(old)
    else this.past = []
    this.game = next
    this.seq++
    this.at = now
    // 어느 카드를 버렸는지 같은 세부 내용은 보내지 않는다. 화면 효과에 필요한 것만 보낸다.
    this.act = { by: who, type: action.type ?? null, n: action.n ?? null, pass: !!action.pass }
  }
  command(token, m, now) {
    const i = this.index(token)
    if (i < 0) throw Error('방에 먼저 참가하세요.')
    const me = this.seats[i],
      host = i === this.host
    me.away = false
    if (this.actor() === i) this.at = now
    switch (m.kind) {
      case 'back':
        return
      case 'leave':
        return this.remove(i)
      case 'ai':
        if (!host || this.game) throw Error('방장만 바꿀 수 있습니다.')
        if (this.seats.length >= 4) throw Error('네 자리가 모두 찼습니다.')
        this.seats.push({ kind: 'ai', name: BOTS.find((n) => !this.seats.some((s) => s.name === n)), level: LEVELS.includes(m.level) ? m.level : 'normal' })
        return
      case 'level': {
        const s = this.seats[m.seat]
        if (!host || this.game || s?.kind !== 'ai' || !LEVELS.includes(m.level)) throw Error('바꿀 수 없습니다.')
        s.level = m.level
        return
      }
      case 'drop':
        if (!host || !this.seats[m.seat] || m.seat === i) throw Error('방장만 할 수 있습니다.')
        return this.remove(m.seat)
      case 'start':
        if (!host) throw Error('방장만 시작할 수 있습니다.')
        if (this.game) throw Error('이미 시작했습니다.')
        if (this.seats.length < 2) throw Error('두 명부터 시작할 수 있습니다. AI를 넣어도 됩니다.')
        this.game = create(this.seats.map((s) => ({ name: s.name, ai: s.kind === 'ai', level: s.level })))
        this.past = []
        this.act = null
        this.at = now
        this.seq++
        return
      case 'again':
        if (!host || !this.game?.done) throw Error('방장만 다시 시작할 수 있습니다.')
        this.game = this.act = null
        this.past = []
        this.seq++
        // 떠난 사람과 끊긴 사람의 자리는 비운다
        {
          const h = this.seats[this.host]
          this.seats = this.seats.filter((s) => s.kind === 'ai' || s.online)
          this.host = Math.max(0, this.seats.indexOf(h))
        }
        return
      case 'play':
        if (!this.game || this.game.done) throw Error('진행 중인 판이 없습니다.')
        if (this.actor() !== i || m.revision !== this.game.revision) throw Error('차례가 바뀌었습니다.')
        return this.apply(i, m.action, now)
      case 'undo': {
        if (this.actor() !== i || !this.past.length) throw Error('되돌릴 행동이 없습니다.')
        const old = this.past.pop()
        this.game = { ...old, revision: this.game.revision + 1 }
        this.act = { by: i, type: 'undo', n: null, pass: false }
        this.seq++
        return
      }
      default:
        throw Error('알 수 없는 요청입니다.')
    }
  }
  // 서버가 대신 둘 때까지 남은 시간. 볼 사람이 없으면 멈춘다.
  wait(now) {
    const i = this.actor()
    if (i < 0 || !this.people.some((s) => s.online)) return null
    const s = this.seats[i]
    if (s.kind === 'ai' || s.away) return Math.max(0, this.at + PACE - now)
    return Math.max(0, s.online ? this.at + IDLE - now : Math.max(this.at, s.since) + GONE - now)
  }
  tick(now) {
    const i = this.actor()
    if (i < 0 || this.wait(now) !== 0) return false
    const s = this.seats[i],
      g = this.game
    if (s.kind === 'human') s.away = true
    this.apply(i, think({ ...g, ps: g.ps.map((p) => (p.id === i ? { ...p, ai: true, level: p.level ?? 'normal' } : p)) }), now)
    this.past = []
    return true
  }
  // 상대의 손패와 개인 미션, 모든 더미의 순서는 가려서 보낸다
  packet(token) {
    const you = this.index(token)
    if (you < 0) return { closed: true }
    const g = this.game
    return {
      code: this.code,
      you,
      host: this.host,
      seq: this.seq,
      seats: this.seats.map(({ kind, name, level, online, away }) => ({ kind, name, level, online: !!online, away: !!away })),
      undo: this.actor() === you ? this.past.length : 0,
      act: this.act,
      game: g && {
        ...g,
        deck: blank(g.deck),
        dis: blank(g.dis),
        changes: blank(g.changes),
        used: blank(g.used),
        pool: [],
        branchBag: [],
        events: [],
        queue: g.queue.map((t) => (t.who === you ? t : { kind: t.kind, who: t.who, by: t.by, e: t.e, x: t.x })),
        ps: g.ps.map((p) => (p.id === you ? { ...p, ai: false } : { ...p, ai: true, level: null, hand: blank(p.hand), goal: g.done ? p.goal : null })),
      },
    }
  }
}
