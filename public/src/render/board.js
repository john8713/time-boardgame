import { asset } from '../asset.js'
import { D } from '../game/data.js'
import { place, fields } from '../game/rules.js'
import { colors, figures } from './print.js'
// 가운데를 0, 0으로 둔 칸의 자리. 단위는 타일 너비다.
const H = 0.866
const spot = (i) => (i === 6 ? [0, 0] : [Math.sin((i * Math.PI) / 3) * H, -Math.cos((i * Math.PI) / 3) * H])
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const at = (el) => {
  const o = el?.closest?.('[data-hit]')
  if (!o) return
  const [kind, id] = o.dataset.hit.split(':')
  return id == null ? { kind } : { kind, id: +id }
}
export async function makeTable(root, callbacks) {
  root.innerHTML = `<div id="board"><i class="dial"></i>${Array.from({ length: 7 }, (_, i) => {
    const [x, y] = spot(i)
    return `<div class="tile" data-hit="tile:${i}" style="--x:${x.toFixed(4)};--y:${y.toFixed(4)}"></div>`
  }).join('')}<div class="pawns"></div></div>
  <button class="side left" data-hit="deck:1" aria-label="공개된 개변 카드 두 장"><b>다음 개변</b><span></span></button>
  <div class="side right"><button data-hit="deck:0" aria-label="일반 카드 더미"><img class="pack" draggable="false" src="${asset('./print/back0.webp')}" alt=""><b>카드 더미</b><small></small></button><button data-hit="bank" aria-label="은행 토큰"><img draggable="false" src="${asset('./art/p_coins.webp')}" alt=""><b>은행</b><small>끌어서 투자</small></button></div>`
  const $ = (s) => root.querySelector(s),
    board = $('#board'),
    tiles = [...root.querySelectorAll('.tile')],
    pawns = $('.pawns')
  await Promise.all(
    [...Array.from({ length: 20 }, (_, i) => 'print/r' + i), ...figures.map((i) => 'art/pawn' + i)].map((f) => {
      const im = new Image()
      im.src = asset('./' + f + '.webp')
      return im.decode().catch(() => {})
    }),
  )
  let era, side, W, drag, down, key
  const stamps = []
  function fit() {
    const a = callbacks.area(),
      now = [a.l, a.t, a.r, a.b].map(Math.round).join()
    if (now === key) return
    key = now
    const w = a.r - a.l,
      h = a.b - a.t
    W = Math.max(54, Math.min(h / 2.78, w / 2.68, 330))
    root.style.setProperty('--W', W.toFixed(1) + 'px')
    board.style.left = (a.l + a.r) / 2 + 'px'
    board.style.top = a.t + h / 2 + 'px'
    // 판 양옆에 남는 자리가 넉넉할 때만 카드 더미를 놓는다
    const room = (w - W * 2.68) / 2
    root.classList.toggle('sides', !a.tall && room > 92)
    root.style.setProperty('--room', room.toFixed(0) + 'px')
    $('.left').style.left = a.l + room / 2 + 'px'
    $('.right').style.left = a.r - room / 2 + 'px'
    for (const s of ['.left', '.right']) $(s).style.top = a.t + h / 2 + 'px'
  }
  function tileHTML(g, e, i) {
    const t = e.tiles[i]
    if (!t) {
      const king = e.king >= 0 ? g.ps[e.king] : null
      const line = e.frozen ? '역사의 정체' : king ? king.name + ' 지배' : ''
      return `<i class="halo"></i><i class="edge"></i><i class="face mid"><img draggable="false" src="${asset(`./art/mid${e.id}_${Number(!!e.alt)}.webp`)}" alt=""></i>
      <span class="era"><b>${esc(e.name)}</b><small>${esc(line)}</small></span>${e.id === 7 && g.legacy ? `<span class="gift">토큰 ${g.legacy}</span>` : ''}${e.frozen ? `<img class="mark" src="${asset('./art/p_ice.webp')}" alt="정체">` : ''}`
    }
    const print = (t.id % 5) * 4 + (Math.floor(t.id / 5) % 4)
    return `<i class="halo"></i><i class="edge"></i><i class="line"></i><i class="face"><img draggable="false" src="${asset('./print/r' + print + '.webp')}" alt=""></i>
    ${t.owner >= 0 ? `<b class="power">${t.v}</b>` : ''}${t.block != null ? `<img class="mark" src="${asset('./art/p_lock.webp')}" alt="봉쇄">` : t.guard.length ? `<img class="mark" src="${asset('./art/p_shield.webp')}" alt="방어 카드">` : ''}`
  }
  function refresh(g, v, show) {
    fit()
    const e = v.eras.find((o) => o.id === show) || v.eras.at(-1),
      turned = side !== undefined && side !== e.id + '_' + e.alt
    era = e.id
    side = e.id + '_' + e.alt
    tiles.forEach((el, i) => {
      const t = e.tiles[i],
        html = tileHTML(g, e, i)
      if (stamps[i] !== html) {
        stamps[i] = html
        el.innerHTML = html
      }
      const who = t ? t.owner : e.king
      el.classList.toggle('mine', who >= 0)
      el.style.setProperty('--c', who >= 0 ? colors[who] : '#33466b')
      el.setAttribute('aria-label', t ? `${place(t)} · ${fields[t.id % 5]}${t.owner >= 0 ? ` · ${g.ps[t.owner].name} 영향력 ${t.v}` : ' · 빈 지역'}` : e.name + ' 중앙')
    })
    board.classList.toggle('ruled', e.king >= 0)
    board.style.setProperty('--king', e.king >= 0 ? colors[e.king] : 'transparent')
    if (turned) {
      board.classList.remove('turn')
      void board.offsetWidth
      board.classList.add('turn')
    }
    // 말
    board.classList.toggle('busy', g.ps.some((p) => p.e === era && p.x === 6))
    g.ps.forEach((p, i) => {
      let el = pawns.children[i]
      if (!el) {
        el = document.createElement('div')
        el.className = 'pawn'
        el.dataset.hit = 'pawn:' + i
        el.style.setProperty('--c', colors[i])
        el.innerHTML = `<img draggable="false" src="${asset('./art/pawn' + figures[i] + '.webp')}" alt=""><b></b>`
        pawns.append(el)
      }
      el.lastChild.textContent = p.name.slice(0, 5)
      const here = p.e === era,
        was = !el.hidden && !turned
      el.hidden = !here
      el.classList.toggle('now', p.id === v.p.id && !g.done)
      if (!here) return
      const all = g.ps.filter((q) => q.e === era && q.x === p.x),
        k = all.indexOf(p),
        [x, y] = spot(p.x)
      // 지역에서는 오른쪽에 서고, 여럿이면 왼쪽으로 늘어선다. 중앙에서는 가운데에 모인다.
      const n = all.length,
        step = p.x === 6 ? 0.25 : n > 2 ? 0.2 : 0.27,
        dx = p.x === 6 ? (k - (n - 1) / 2) * step : 0.27 - (n - 1 - k) * step,
        dy = p.x === 6 ? 0.1 : 0.02
      el.style.transition = was ? '' : 'none'
      el.style.setProperty('--x', (x + dx).toFixed(4))
      el.style.setProperty('--y', (y + dy).toFixed(4))
      el.style.zIndex = 10 + k
    })
    while (pawns.children.length > g.ps.length) pawns.lastChild.remove()
    const next = g.forecast.map((c) => `<img draggable="false" src="${asset('./print/c' + D[c].key + '.webp')}" alt="${D[c].name}">`).join('')
    if ($('.left span').dataset.key !== g.forecast.join()) {
      $('.left span').dataset.key = g.forecast.join()
      $('.left span').innerHTML = next
    }
    $('.right small').textContent = g.deck.length + '장'
    mark(!v.p.ai && !v.t && !g.done && v.p.e === era ? v.basic.filter((a) => a.type === 'move').map((a) => a.x) : [])
  }
  function mark(xs = [], focus) {
    tiles.forEach((el, i) => {
      el.classList.toggle('can', xs.includes(i))
      el.classList.toggle('focus', focus === i && xs.includes(i))
    })
  }
  const pick = (x, y) => at(document.elementsFromPoint(x, y).find((o) => root.contains(o) && !o.closest('.lifted') && o.closest('[data-hit]')))
  // 끌기: 내 말은 이동, 은행은 투자
  function stop() {
    if (!drag) return
    drag.el.remove()
    drag.from?.classList.remove('away')
    drag = null
    callbacks.reset()
  }
  root.onpointerdown = (e) => {
    if (e.button || down) return
    const h = at(e.target)
    if (!h) return
    root.setPointerCapture(e.pointerId)
    down = { h, id: e.pointerId, x: e.x, y: e.y, el: e.target.closest('[data-hit]') }
  }
  root.onpointermove = (e) => {
    if (!down || e.pointerId !== down.id) return
    if (!drag) {
      if (Math.hypot(e.x - down.x, e.y - down.y) < 7) return
      down.moved = true
      if (!callbacks.canDrag(down.h)) return
      const el = document.createElement('div')
      el.className = 'lifted'
      el.innerHTML = `<img src="${down.h.kind === 'pawn' ? asset('./art/pawn' + figures[down.h.id] + '.webp') : asset('./art/p_coin.webp')}" alt="">`
      root.append(el)
      if (down.h.kind === 'pawn') down.el.classList.add('away')
      drag = { el, from: down.el }
    }
    drag.el.style.left = e.x + 'px'
    drag.el.style.top = e.y + 'px'
    callbacks.drag(down.h, pick(e.x, e.y))
  }
  root.onpointerup = (e) => {
    if (!down || e.pointerId !== down.id) return
    const d = down
    down = null
    if (drag) {
      const to = pick(e.x, e.y)
      stop()
      callbacks.drop(d.h, to)
    } else if (!d.moved) callbacks.tap(d.h)
  }
  root.onpointercancel = () => {
    down = null
    stop()
  }
  // 키보드로 누를 때
  root.onclick = (e) => {
    if (e.detail === 0) callbacks.tap(at(e.target))
  }
  addEventListener('resize', () => requestAnimationFrame(fit))
  fit()
  return {
    refresh,
    mark,
    pick,
    // 방금 바뀐 지역을 두 번 깜빡여 어디서 일이 있었는지 알린다.
    flash(ids, color = '#fff2b0') {
      for (const i of ids) {
        const o = document.createElement('i')
        o.className = 'flash'
        o.style.setProperty('--f', color)
        o.onanimationend = () => o.remove()
        tiles[i].append(o)
      }
    },
    shuffle() {
      const p = $('.pack')
      p.classList.remove('mix')
      void p.offsetWidth
      p.classList.add('mix')
    },
  }
}
