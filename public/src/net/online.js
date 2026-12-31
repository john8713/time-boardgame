// 온라인 방과 이어지는 연결. 끊기면 스스로 다시 붙는다.
const store = {
  get(k) {
    try {
      return JSON.parse(localStorage.getItem(k))
    } catch {
      return null
    }
  },
  set(k, v) {
    try {
      v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v))
    } catch {}
  },
}
export const saved = {
  get name() {
    return store.get('TP2.name') || ''
  },
  set name(v) {
    store.set('TP2.name', v)
  },
  // 새로고침해도 같은 자리로 돌아가기 위한 열쇠
  get room() {
    return store.get('TP2.room')
  },
  set room(v) {
    store.set('TP2.room', v)
  },
}
const key = () => [...crypto.getRandomValues(new Uint8Array(16))].map((n) => n.toString(16).padStart(2, '0')).join('')
export const available = () => location.protocol.startsWith('http') && !globalThis.TP_ASSETS
export async function makeRoom() {
  let r
  try {
    r = await fetch('/api/room', { method: 'POST' })
  } catch {
    throw Error('서버에 연결하지 못했습니다. 인터넷을 확인하세요.')
  }
  const body = await r.json().catch(() => null)
  if (!body?.code) throw Error(body?.error || '이 주소에는 온라인 서버가 없습니다.')
  return body.code
}
export class Online {
  constructor(code, name, on) {
    const old = saved.room
    this.code = code
    this.name = name
    this.on = on
    this.token = old?.code === code ? old.token : key()
    this.room = null
    this.busy = false
    this.tries = 0
    this.over = false
    this.wake = () => document.visibilityState === 'visible' && this.check()
    document.addEventListener('visibilitychange', this.wake)
    addEventListener('online', this.wake)
    this.open()
  }
  open() {
    if (this.over) return
    clearTimeout(this.retry)
    const ws = (this.ws = new WebSocket(location.origin.replace(/^http/, 'ws') + '/api/room/' + this.code))
    ws.onopen = () => {
      this.raw({ kind: 'enter', token: this.token, name: this.name })
      this.beat = setInterval(() => this.check(), 15000)
    }
    ws.onmessage = ({ data }) => {
      this.heard = Date.now()
      if (data === 'pong') return
      const m = JSON.parse(data)
      if (m.closed) {
        this.end()
        return this.on.closed(m.error)
      }
      if (m.error) {
        this.busy = false
        return this.on.error(m.error, !this.room)
      }
      if (this.tries) this.on.link(true)
      this.tries = 0
      this.busy = false
      const old = this.room
      this.room = m
      if (!old) saved.room = { code: this.code, token: this.token }
      this.on.state(m, old)
    }
    ws.onclose = () => {
      clearInterval(this.beat)
      if (this.over || this.ws !== ws) return
      if (!this.tries++ && this.room) this.on.link(false)
      if (!this.room && this.tries > 3) {
        this.end()
        return this.on.closed('서버에 연결하지 못했습니다. 방 번호와 인터넷을 확인하세요.')
      }
      this.retry = setTimeout(() => this.open(), Math.min(8000, 500 * 2 ** this.tries))
    }
  }
  // 응답이 없으면 끊긴 것으로 보고 다시 붙는다
  check() {
    if (this.over) return
    if (this.ws.readyState !== 1) return this.ws.readyState > 1 && this.open()
    const sent = Date.now()
    this.ws.send('ping')
    setTimeout(() => {
      if (!this.over && this.ws.readyState === 1 && (this.heard || 0) < sent) {
        const dead = this.ws
        dead.close()
        dead.onclose?.()
      }
    }, 6000)
  }
  raw(m) {
    if (this.ws.readyState === 1) this.ws.send(JSON.stringify(m))
  }
  send(m) {
    if (this.ws.readyState !== 1) return this.on.error('다시 연결하는 중입니다.')
    this.raw(m)
  }
  end() {
    this.over = true
    clearTimeout(this.retry)
    clearInterval(this.beat)
    document.removeEventListener('visibilitychange', this.wake)
    removeEventListener('online', this.wake)
    saved.room = null
    this.ws.close()
  }
  leave() {
    this.raw({ kind: 'leave' })
    this.end()
  }
}
