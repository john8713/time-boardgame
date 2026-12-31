import { advance, think, view, create, EDITION } from '../game/rules.js'
// 한 기기에서 하는 판. 온라인 판은 online.js와 서버의 src/match.js가 맡는다.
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
