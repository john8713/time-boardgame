// 방 하나를 맡는 Durable Object. 방장이 나가도 방은 남고, 바뀔 때마다 저장해 서버가 다시 켜져도 이어진다.
import { DurableObject } from 'cloudflare:workers'
import { Match } from './match.js'
const LOOK = 20000,
  QUIET = 45000,
  KEEP = 3 * 3600000
export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    this.match = null
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
    ctx.blockConcurrencyWhile(async () => {
      const s = await ctx.storage.get('room')
      if (s) this.match = new Match(s)
    })
  }
  // 새 방을 연다. 이미 쓰는 번호면 false.
  async open(code) {
    if (this.match) return false
    this.match = new Match({ code })
    await this.save()
    await this.ctx.storage.setAlarm(Date.now() + LOOK * 3)
    return true
  }
  async fetch() {
    if (this.ctx.getWebSockets().length >= 12) return Response.json({ error: '접속이 너무 많습니다.' }, { status: 429 })
    const [client, server] = Object.values(new WebSocketPair())
    this.ctx.acceptWebSocket(server)
    server.serializeAttachment({ at: Date.now() })
    return new Response(null, { status: 101, webSocket: client })
  }
  token(ws) {
    return ws.deserializeAttachment()?.token ?? null
  }
  live() {
    return this.ctx.getWebSockets().filter((w) => w.readyState === 1 && this.token(w))
  }
  send(ws, m) {
    try {
      ws.send(JSON.stringify(m))
    } catch {}
  }
  shut(ws, why = '') {
    try {
      ws.close(1000, why)
    } catch {}
  }
  async save() {
    if (this.match) await this.ctx.storage.put('room', this.match.data())
  }
  async wipe() {
    clearTimeout(this.timer)
    this.match = null
    await this.ctx.storage.deleteAlarm()
    await this.ctx.storage.deleteAll()
  }
  async share() {
    const m = this.match
    if (!m) return
    for (const w of this.live()) {
      const p = m.packet(this.token(w))
      this.send(w, p)
      if (p.closed) {
        w.serializeAttachment({ at: 0 })
        this.shut(w, 'closed')
      }
    }
    if (m.seats.length && !m.people.length) return this.wipe()
    await this.save()
    this.plan()
  }
  // AI의 차례나 자리를 비운 사람의 차례를 예약한다
  plan() {
    clearTimeout(this.timer)
    const ms = this.match?.wait(Date.now())
    if (ms == null) return
    this.timer = setTimeout(() => this.ctx.waitUntil(this.step()), Math.min(ms, LOOK))
  }
  async step() {
    if (!this.match) return
    try {
      if (this.match.tick(Date.now())) return await this.share()
    } catch (e) {
      console.error(e)
    }
    this.plan()
  }
  async webSocketMessage(ws, text) {
    if (typeof text !== 'string' || text.length > 4096) return this.shut(ws, 'size')
    let m
    try {
      m = JSON.parse(text)
    } catch {
      return
    }
    if (!m || typeof m !== 'object') return
    const now = Date.now(),
      token = this.token(ws)
    try {
      if (!this.match) return this.send(ws, { closed: true, error: '방을 찾을 수 없습니다. 방 번호를 확인하세요.' })
      if (m.kind === 'enter') {
        if (typeof m.token !== 'string' || !/^[a-f0-9]{32}$/.test(m.token)) throw Error('다시 접속해 주세요.')
        this.match.enter(m.token, m.name, now)
        // 같은 사람이 다른 창에서 들어오면 앞의 창을 닫는다
        for (const w of this.live())
          if (w !== ws && this.token(w) === m.token) {
            w.serializeAttachment({ at: 0 })
            this.send(w, { closed: true, error: '다른 창에서 이어서 하고 있습니다.' })
            this.shut(w, 'moved')
          }
        ws.serializeAttachment({ token: m.token, at: now })
        if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(now + LOOK)
      } else {
        if (!token) throw Error('방에 먼저 참가하세요.')
        this.match.command(token, m, now)
        if (m.kind === 'leave') {
          ws.serializeAttachment({ at: 0 })
          this.shut(ws, 'leave')
        }
      }
      await this.share()
    } catch (e) {
      this.send(ws, { error: e.message })
      if (token && this.match) this.send(ws, this.match.packet(token))
    }
  }
  async gone(ws) {
    const token = this.token(ws)
    if (!token || !this.match) return
    ws.serializeAttachment({ at: 0 })
    if (this.live().some((w) => w !== ws && this.token(w) === token)) return
    if (this.match.presence(token, false, Date.now())) await this.share()
  }
  async webSocketClose(ws) {
    await this.gone(ws)
    this.shut(ws)
  }
  async webSocketError(ws) {
    await this.gone(ws)
  }
  // 휴대폰이 꺼지면 연결이 끊긴 줄 모를 수 있어 가끔 확인하고, 아무도 없는 방은 지운다
  async alarm() {
    if (!this.match) return this.wipe()
    const now = Date.now()
    for (const w of this.ctx.getWebSockets()) {
      const last = Math.max(this.ctx.getWebSocketAutoResponseTimestamp(w)?.getTime() || 0, w.deserializeAttachment()?.at || 0)
      if (now - last > QUIET) {
        await this.gone(w)
        this.shut(w, 'quiet')
      }
    }
    if (!this.match) return
    if (this.live().length) {
      await this.ctx.storage.delete('empty')
      this.plan()
      return this.ctx.storage.setAlarm(now + LOOK)
    }
    const since = (await this.ctx.storage.get('empty')) ?? now,
      keep = this.match.game && !this.match.game.done ? KEEP : 600000
    if (now - since >= keep) return this.wipe()
    await this.ctx.storage.put('empty', since)
    await this.ctx.storage.setAlarm(since + keep + 1000)
  }
}
