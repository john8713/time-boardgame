import { advance, think, view, create, EDITION } from '../game/rules.js'
// The local authority can be swapped for a room on a Worker. Sessions only accept
// commands for the current seat and revision. Never trust client snapshots online.
export class LocalSession {
  constructor(game) {
    this.game = game
  }
  start(seats) {
    this.game = create(seats)
    return this.game
  }
  send({ seat, revision, action }) {
    this.game = advance(this.game, seat, action, revision)
    return this.game
  }
  bot() {
    return think(this.game)
  }
  read() {
    return view(this.game)
  }
  save(slot = 'auto') {
    try {
      localStorage.setItem('TP502.' + slot, JSON.stringify({ date: Date.now(), game: this.game }))
      return true
    } catch {
      return false
    }
  }
  static saved(slot = 'auto') {
    try {
      const data = JSON.parse(localStorage.getItem('TP502.' + slot))
      if (data?.game.edition !== EDITION) return null
      view(data.game)
      return data
    } catch {
      return null
    }
  }
}
export class RoomChannel extends EventTarget {
  constructor(url) {
    super()
    this.socket = new WebSocket(url)
    this.socket.onmessage = ({ data }) => {
      const msg = JSON.parse(data)
      this.dispatchEvent(new CustomEvent(msg.type, { detail: msg }))
    }
    this.socket.onclose = () => this.dispatchEvent(new Event('disconnect'))
  }
  send({ action, revision }) {
    this.socket.send(JSON.stringify({ type: 'play', action, revision }))
  }
  close() {
    this.socket.close()
  }
}
