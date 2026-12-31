import { makeEffects, effectFor } from './audio/effects.js'
import { bindAmount } from './ui/amount.js'
import { influenceTokens } from './game/influence.js'
import { asset } from './asset.js'
import { LocalSession } from './net/session.js'
import { Online, makeRoom, available, saved } from './net/online.js'
import { canUndo } from './game/undo.js'
import { place, fields, direction, view } from './game/rules.js'
import { D } from './game/data.js'
import { makeTable } from './render/board.js'
import { colors } from './render/print.js'
import { $, esc, hud, tools, cardImage, progress } from './ui/hud.js'
import { openBook, bookOpen } from './ui/book.js'
const session = new LocalSession(),
  modal = $('#modal')
let g,
  v,
  era,
  viewer,
  table,
  aiTimer,
  timer,
  locked = false,
  events = [],
  aim = null,
  tip = '',
  net = null, // 온라인 방에 있을 때의 연결
  history = [],
  last = [],
  mark = null
// 화면 설정은 저장된 판과 따로 둔다
const set = { speed: 'normal', follow: true, volume: 45 }
try {
  Object.assign(set, JSON.parse(localStorage.getItem('TP5.set')))
} catch {}
const keep = () => {
  try {
    localStorage.setItem('TP5.set', JSON.stringify(set))
  } catch {}
}
const sounds = makeEffects(()=>set.volume)
for (const event of ['pointerdown','keydown','touchend','click'])
  document.addEventListener(event,sounds.unlock,{ capture:true, passive:true })
const pace = { slow: 1900, normal: 1050, fast: 380 }
const initial = [
  { name: '나', ai: false },
  { name: '아틀라스', ai: true },
  { name: '셀레네', ai: true },
  { name: '오리온', ai: true },
]
const quick = () => {
  do {
    session.start(initial)
  } while (session.game.turn !== 0)
  return session.game
}
const active = () => !g.done && !v.t && !v.p.ai && !locked && !net?.busy
const backs = () => (net ? (net.room?.undo ?? 0) : history.length)
const basics = (k) => v.basic.filter((a) => a.type === k)
const current = () => v.eras.find((z) => z.id === era)
const shown = () => era === v.p.e
function toast(text, ms = 2600) {
  const n = $('#notice')
  n.textContent = text
  // 창이 열려 있어도 알림이 맨 위에 보이게 한다
  try {
    if (n.matches(':popover-open')) n.hidePopover()
    n.showPopover()
  } catch {}
  n.classList.add('show')
  clearTimeout(timer)
  timer = setTimeout(() => n.classList.remove('show'), ms)
}
function item(text, fn, cl = '') {
  events.push(fn)
  return `<button class="btn ${cl.replace('primary', 'main')}" data-option="${events.length - 1}">${text}</button>`
}
function panel(title, content, sticky = false) {
  clearTimeout(aiTimer)
  events = []
  modal.innerHTML = (sticky ? '' : '<button class="x" data-cmd="close">닫기</button>') + `<h2>${title}</h2>` + content()
  modal.dataset.sticky = sticky ? '1' : ''
  if (!modal.open) modal.showModal()
  modal.scrollTop = 0
}
function close() {
  if (modal.open) modal.close()
  if (net && !net.room?.game) return lobby()
  if (!$('#title').hidden) return showTitle()
  schedule()
}
modal.oncancel = (e) => {
  e.preventDefault()
  if (!locked) close()
}
modal.onclick = (e) => {
  if (e.target === modal && !locked) {
    const b = modal.getBoundingClientRect()
    if (e.x < b.x || e.x > b.right || e.y < b.y || e.y > b.bottom) close()
  }
}
const idle = () => !v.t && !g.ap && !Object.values(v.cards).some((a) => a.length)
function schedule() {
  clearTimeout(aiTimer)
  if (!g || g.done || modal.open || bookOpen() || locked || !$('#title').hidden) return
  if (net?.busy) return
  if (v.p.ai) {
    if (!net) aiTimer = setTimeout(() => play(session.bot()), pace[set.speed])
  }
  // 할 일이 없으면 저절로 넘어간다. 되돌릴 수 있는 행동이 있으면 조금 더 기다린다.
  else if (idle()) aiTimer = setTimeout(() => play({ type: 'end' }), backs() ? 2600 : 1300)
}
// 받침에 맞춰 조사를 고른다: j('농장', '을/를')
const j = (w, pair) => {
  const [a, b] = pair.split('/'),
    c = w.charCodeAt(w.length - 1) - 0xac00
  return w + (c >= 0 && c < 11172 ? (c % 28 ? a : b) : /[13678]$/.test(w) ? a : b)
}
// 왼쪽 위 안내 띠: 지금 할 일(t)과 도움말(s)
function hint() {
  if (g.done) return { t: '게임이 끝났습니다', s: '결과를 확인하세요' }
  if (locked) return { t: '화면을 넘겨 주세요', s: esc(v.p.name) + ' 님의 차례입니다' }
  if (aim) return { t: D[aim.c]?.name ?? '워프', s: aim.warp ? '위에서 빛나는 시대를 고르세요' : '빛나는 지역을 고르세요' }
  if (v.p.ai) {
    const s = net?.room.seats[v.p.id]
    return { t: esc(v.p.name) + (v.t ? '의 대응' : '의 차례'), s: s?.kind === 'human' && !s.online ? (s.away ? '연결이 끊겨 AI가 대신합니다' : '연결이 끊겼습니다. 30초 뒤 AI가 대신합니다') : s?.away ? '자리를 비워 AI가 대신합니다' : esc(last[v.p.id] || '생각하고 있습니다') }
  }
  if (net?.room.seats[v.p.id].away) return { t: 'AI가 대신하고 있습니다', s: '화면을 누르면 직접 이어서 합니다' }
  if (v.t) return { t: '골라야 할 것이 있습니다', s: '아래의 선택하기를 누르세요' }
  if (era !== v.p.e) return { t: j(current().name, '을/를') + ' 보는 중', s: '내 말은 ' + v.eras.find((e) => e.id === v.p.e).name + '에 있습니다. 오른쪽 집 단추로 돌아갑니다' }
  if (!g.ap) return idle() ? { t: '차례를 마칩니다', s: '행동력을 다 썼습니다' } : { t: '카드를 더 쓸 수 있습니다', s: '금색 테두리 카드를 쓰거나 차례를 마치세요' }
  const t = current().tiles[v.p.x],
    bid = basics('bid')[0]
  if (v.p.dirt >= 7) return { t: '정화하세요', s: '시간오염이 7 이상이라 투자할 수 없습니다' }
  if (!t) return { t: '지역으로 이동하세요', s: '말을 끌거나 빛나는 지역을 누르세요' }
  const name = place(t)
  if (t.owner === v.p.id) return { t: name + ' · 내 지역', s: '더 투자하거나 옆 지역으로 이동하세요' }
  if (t.owner < 0) return bid ? { t: j(name, '을/를') + ' 차지하세요', s: '투자를 누르거나 토큰을 끌어다 놓으세요' } : { t: '토큰이 없습니다', s: '토큰 +3을 누르세요' }
  return bid
    ? { t: j(name, '을/를') + ' 빼앗을 수 있습니다', s: `토큰 ${bid.min}개부터 투자하세요` }
    : { t: esc(g.ps[t.owner].name) + '의 ' + name, s: `빼앗으려면 토큰 ${t.v + 1}개가 필요합니다` }
}
// 지금 가장 먼저 할 만한 버튼 하나만 은은하게 띄운다
function suggest() {
  if (!active() || !g.ap || !shown() || aim) return ''
  const t = current().tiles[v.p.x]
  if (v.p.dirt >= 7) return 'clean'
  if (t && t.owner !== v.p.id && basics('bid').length) return 'bid'
  if (v.p.money < 2 && basics('money').length) return 'money'
  return ''
}
function display(deal = false) {
  tip = suggest()
  hud(g, v, locked ? null : viewer, era, {
    deal,
    last,
    tip,
    hint: hint(),
    undo: active() && backs() > 0,
    auto: active() && idle() && backs() > 0,
    tags: net?.room.seats.map((s) => (s.kind === 'ai' ? 'AI' : s.away ? 'AI 대신' : s.online ? '' : '끊김')),
    aim: aim?.c,
    aiming: !!aim,
    go: aim?.warp ? aim.actions.map((a) => a.to) : [],
  })
  table.refresh(g, v, era)
  if ($('#log').classList.contains('on')) logs()
  if (aim && !aim.warp) table.mark(aim.actions.flatMap((a) => a.xs ?? [a.x]))
}
function banner(title, text = '') {
  const n = $('#banner')
  n.innerHTML = `<b>${title}</b>${text ? `<span>${text}</span>` : ''}`
  n.classList.remove('on', 'long')
  void n.offsetWidth
  n.classList.add(text ? 'long' : 'on')
}
// 오른쪽에서 밀려 나오는 기록. 라운드별로 묶고 사람마다 색 줄을 단다
function logs() {
  const by = new Map()
  for (const [r, s] of g.log) by.set(r, [...(by.get(r) || []), s])
  $('#log').innerHTML =
    '<h2>게임 기록<button data-cmd="log">닫기</button></h2>' +
    [...by]
      .map(
        ([r, l]) =>
          `<h3>${r}라운드</h3>` +
          l
            .filter((s) => !/차례 · /.test(s))
            .map((s) => {
              const q = g.ps.find((o) => s.startsWith(o.name + ' · '))
              return `<p style="--c:${q ? colors[q.id] : '#c8b58f'}">${q ? `<b>${esc(q.name)}</b> ` : ''}${esc(q ? plain(s, q.name) : s)}</p>`
            })
            .join(''),
      )
      .join('')
}
function toggleLog(v = !$('#log').classList.contains('on')) {
  if (v) logs()
  $('#log').classList.toggle('on', v)
  $('#log').inert = !v
}
// 내 차례가 끝난 뒤 내 지역에 생긴 변화를 모아 둔다
const holdings = (id) =>
  g.es.flatMap((e) => e.tiles.map((t, x) => ({ e: e.id, alt: e.alt, x, id: t.id, v: t.v, owner: t.owner }))).filter((o) => o.owner === id)
function changes(id) {
  if (!mark || mark.id !== id) return ''
  const out = []
  for (const o of mark.list) {
    const e = g.es[o.e],
      t = e.tiles[o.x],
      name = mark.names[o.e]
    if (e.alt !== o.alt || e.destroyed) {
      if (!out.some((s) => s.startsWith(name + ' 시대'))) out.push(name + ' 시대가 사라졌습니다')
    } else if (!t || t.id !== o.id) out.push(name + ' ' + place(o) + ' 사라짐')
    else if (t.owner !== id) out.push(name + ' ' + place(o) + (t.owner < 0 ? ' 잃음' : ' · ' + esc(g.ps[t.owner].name) + '에게 빼앗김'))
    else if (t.v < o.v) out.push(name + ' ' + place(o) + ' 영향력 −' + (o.v - t.v))
  }
  return out.slice(0, 4).join('<br>')
}
function sync(game, reset = false) {
  clearTimeout(aiTimer)
  const before = viewer
  g = session.game = game
  v = net ? view(game, net.room.you) : session.read()
  const humans = g.ps.filter((p) => !p.ai)
  if (reset) {
    history = []
    last = []
    mark = null
  }
  if (reset) viewer = humans.length === 1 ? humans[0].id : null
  if (!v.p.ai && !g.done) viewer = v.p.id
  if (v.p.ai && humans.length > 1) viewer = null
  locked = !v.p.ai && !g.done && humans.length > 1 && (reset || viewer !== before)
  aim = null
  if (reset || !v.p.ai || set.follow || era == null) era = v.t?.e ?? v.p.e
  if (!v.eras.some((e) => e.id === era && e.tiles.length)) era = v.p.e
  if (!net && !session.save()) toast('브라우저 저장 공간을 확인해 주세요.')
  if (reset) {
    table.shuffle()
  }
  display(reset)
  if (g.done) return scores()
  if (locked)
    return panel(
      '다음 여행자',
      () =>
        `<p>${esc(v.p.name)} 님에게 화면을 넘겨 주세요. 손패와 개인 미션이 가려져 있습니다.</p>` +
        item(
          '내 손패 확인',
          () => {
            locked = false
            display(true)
            close()
            if (v.t) promptAction()
          },
          'primary',
        ),
      true,
    )
  if (v.t && !v.p.ai) return promptAction()
  schedule()
}
const plain = (s, name) => (s.startsWith(name + ' · ') ? s.slice(name.length + 3) : s)
function undo() {
  if (net && active() && backs()) return net.send({ kind: 'undo' })
  if (net || !active() || !history.length) return toast('되돌릴 행동이 없습니다. 카드와 빼앗기는 되돌릴 수 없습니다.')
  const rest = history.slice(0, -1)
  sync(history.at(-1))
  history = rest
  display()
  schedule()
  toast('되돌렸습니다')
}
function play(action) {
  if (locked || g.done) return
  if (net) {
    if (net.busy) return
    clearTimeout(aiTimer)
    modal.close()
    net.send({ kind: 'play', action, revision: g.revision })
    net.busy = net.ws.readyState === 1
    return
  }
  try {
    arrive(session.send({ action, seat: v.p.id, revision: g.revision }), action)
  } catch (err) {
    console.error(err)
    toast(err.message)
    schedule()
  }
}
// 방금 둔 행동의 결과를 화면에 옮긴다
function arrive(next, action) {
    const old = g,
      was = v.p
    const cue=effectFor(old,next,action)
    if(cue)sounds.play(cue,action.n,was.ai)
    // 온라인에서는 읽고 있던 창을 상대의 행동 때문에 닫지 않는다
    if (!net || !was.ai) modal.close()
    const top = old.log[0],
      count = next.log.findIndex((l) => l[0] === top[0] && l[1] === top[1])
    const lines = next.log.slice(0, Math.max(0, count)).map((l) => l[1]).reverse(),
      own = lines.filter((l) => !/차례 · /.test(l))
    const did = own.find((l) => l.startsWith(was.name + ' · '))
    if (did) last[was.id] = plain(did, was.name)
    if (!net && !was.ai && !v.t && canUndo(action, old, next)) history.push(old)
    else history = []
    const seen = era
    if (!was.ai && next.serial !== old.serial)
      mark = { id: was.id, list: holdings(was.id), names: Object.fromEntries(v.eras.map((e) => [e.id, e.name])) }
    sync(next)
    if (next.round !== old.round || next.dis.length < old.dis.length) table.shuffle()
    // 바뀐 칸을 깜빡인다
    const a = old.es[era].tiles,
      b = next.es[era].tiles
    if (old.es[era].alt === next.es[era].alt && a.length)
      table.flash(
        b.flatMap((t, i) => (t.owner !== a[i].owner || t.v !== a[i].v || t.id !== a[i].id ? [i] : [])),
        colors[was.id],
      )
    if (g.done) return
    const mine = !v.p.ai && !locked && next.serial !== old.serial
    if (mine)
      banner(
        (g.ps.filter((p) => !p.ai).length > 1 ? esc(v.p.name) + '의 차례' : '내 차례') + ' · ' + g.round + '라운드',
        changes(v.p.id),
      )
    else if (next.round !== old.round) banner(next.round + '라운드', '')
    const important = own.find((l) => /지배|탈취|개변|교체|파괴|시간미아|영향력 −/.test(l)) || own[0]
    if (important && (/지배|탈취|개변|교체|파괴|시간미아/.test(important) || (!was.ai && !/이동$|토큰 \+3|정화|행사$/.test(important)))) toast(important, was.ai ? Math.max(1500, pace[set.speed] * 1.6) : 2600)
}
function choose(a) {
  if (a.min != null && a.max > a.min) {
    const label = a.type === 'bid' ? '투자할 토큰' : D[a.card].name
    let amount
    panel(
      label,
      () =>
        `<p>${esc(a.label)}</p><div class="step">${item('−', () => amount.change(-1))}<output aria-live="polite">${a.n}</output>${item('+', () => amount.change(1))}</div><input type="range" aria-label="${esc(label)}" min="${a.min}" max="${a.max}" value="${a.n}"><p class="range"></p>` +
        item('확정', () => play({ ...a, n: amount.read() }), 'primary'),
    )
    amount=bindAmount(modal,a,v.p.money,n=>sounds.play('tick',n))
  } else play(a)
}
const rule = (key, text) => `<button class="link" data-page="${key}">${text}</button>`
const choices = (arr) => arr.map((a) => item(esc(a.label), () => choose(a))).join('')
function info(c) {
  const d = D[c]
  const index = d.type === '미래 개변' ? 1 : d.type === '개인 미션' ? 2 : d.type === '공통 미션' ? 3 : 0
  return `<button class="printCard" title="카드 뒤집기" aria-label="${d.name} · ${d.desc} · 뒤집기"><span><img src="${cardImage(c)}" alt="${d.name}"><img src="${asset('./print/back' + index + '.webp')}" alt="뒷면"></span></button>`
}
function promptAction() {
  const t = v.t
  if (!t || v.p.ai) return
  const titles = {
    butterfly: '나비효과 · 지역 선택',
    change: '미래 개변',
    discard: '손패 정리',
    hit: '방해 카드 대응',
    bid: '지역 방어',
    taint: '첫 지배 · 오염 +3',
  }
  panel(titles[t.kind] || '카드 선택', () => {
    if (t.kind==='butterfly') {
      const era = v.eras.find(e=>e.id===t.e)
      return `<p><b>${t.targets.length+1} / ${t.ids.length}　${esc(era.name)}</b></p><p>한 곳을 고르세요. 마지막 선택 후 각 지역의 영향력이 3씩 줄어듭니다. 빈 지역을 고르면 그 시대에는 변화가 없습니다.</p>`+choices(v.options)
    }
    if (t.kind === 'change')
      return '<div class="revealed">' + t.cards
        .map(
          (c) =>
            '<div>' + info(c) +
            (v.options.some((a) => a.card === c)
              ? item(
                  '대상 선택',
                  () =>
                    panel(
                      D[c].name,
                      () =>
                        choices(v.options.filter((a) => a.card === c)) +
                        item('다른 카드 보기', promptAction),
                    ),
                  'primary',
                )
              : '<small>가능한 대상 없음</small>') + '</div>',
        )
        .join('') + '</div>' + rule('change', '개변 규칙 보기')
    if (t.kind === 'discard')
      return (
        '<p>손패가 8장이 될 때까지 버릴 카드를 고르세요.</p>' +
        v.options
          .map((a) => item(`<img src="${cardImage(a.card)}">${esc(a.label)} 버리기`, () => play(a)))
          .join('')
      )
    const msg =
      t.kind === 'bid'
        ? esc(g.ps[t.by].name) + '의 투자 ' + t.v + ' · 내 영향력 ' + g.es[t.e].tiles[t.x].v
        : t.kind === 'hit'
          ? esc(g.ps[t.by].name) + ' · ' + D.find((d) => d.key === t.k).name
          : '처음 지배한 시대에서 시간오염이 3 오릅니다.'
    return '<p>' + msg + '</p>' + choices(v.options) + rule('guard', '방어 규칙 보기')
  })
}
function card(c, actions) {
  const d = D[c],
    a = actions || v.cards[c] || []
  panel(
    d.name,
    () =>
      info(c) +
      `<p class="effect">${d.desc}</p>` +
      (a.length && active()
        ? aimable(a)
          ? item('판에서 고르기', () => takeAim(c, a), 'primary') + (a.length <= 6 ? choices(a) : '')
          : choices(a)
        : '<p>' +
          (!active()
            ? '지금은 내 행동 차례가 아닙니다.'
            : d.type.includes('즉시')
              ? '방어할 때 자동으로 선택창이 열립니다.'
              : d.key >= 68
                ? warpReason()
                : '조건을 충족하는 대상이나 행동력이 없습니다.') +
          '</p>'),
  )
}
const aimable = (a) =>
  a.length > 1 && (a.every((z) => z.type === 'warp') || a.every((z) => z.to == null && (z.xs ? z.xs.length === 1 : z.x != null)))
function takeAim(c, actions) {
  aim = { c, actions, warp: actions[0].type === 'warp' }
  era = v.p.e
  modal.close()
  display()
}
function cancel() {
  aim = null
  display()
  schedule()
}
function reason(k) {
  if (g.done) return '게임이 끝났습니다.'
  if (v.p.ai || viewer !== v.p.id) return '지금은 ' + v.p.name + '의 차례입니다.'
  if (v.t) return '먼저 선택 창을 처리하세요.'
  if (!g.ap) return '행동력을 다 썼습니다.'
  const p = v.p,
    t = g.es[p.e].tiles[p.x]
  if (k === 'bid')
    return !t
      ? '중앙에는 투자할 수 없습니다. 지역으로 먼저 이동하세요.'
      : p.dirt >= 7
        ? '시간오염이 7 이상이면 투자할 수 없습니다. 정화하세요.'
        : v.eras.find((e) => e.id === p.e).frozen
          ? '역사의 정체로 이 시대에는 투자할 수 없습니다.'
          : t.guard.includes(56) && t.owner !== p.id
            ? '절대 방벽이 지키는 지역입니다.'
            : t.owner >= 0 && t.owner !== p.id
              ? '빼앗으려면 토큰 ' + (t.v + 1) + '개가 필요합니다.'
              : '투자할 토큰이 없습니다.'
  if (k === 'clean') return '시간오염이 이미 0입니다.'
  if (k === 'draw') return '남은 카드가 없습니다.'
  if (k === 'warp') return warpReason()
  return '지금은 할 수 없습니다.'
}
function warpReason() {
  return g.serial <= g.ps.length
    ? '첫 바퀴에는 워프할 수 없습니다.'
    : v.p.dirt >= 4
      ? '시간오염을 3 이하로 낮추세요.'
      : !v.p.hand.some((c) => D[c].key === 68)
        ? '타임워프 카드가 없습니다. 카드를 뽑아 보세요.'
        : '갈 수 있는 시대가 없습니다. 먼 시대는 자유 좌표가, 과거는 토큰이 필요합니다.'
}
function missions() {
  panel(
    '미션',
    () =>
      '<h3>공통 미션 · 3점</h3>' +
      info(g.common) + (viewer != null ? status(g.common) : '') +
      (viewer != null ? '<h3>개인 미션 · 5점</h3>' + info(g.ps[viewer].goal) + status(g.ps[viewer].goal) : ''),
  )
}
function status(c) {
  const { parts, ok } = progress(g, v, c, viewer)
  return `<p class="check">${parts.map((x) => `<i class="${x.ok ? 'ok' : ''}">${x.text}</i>`).join('')}</p><p>${ok ? '지금 게임이 끝나면 달성합니다.' : '게임이 끝날 때 조건을 채우면 됩니다.'}</p>`
}
function player(i) {
  const q = g.ps[i],
    s = v.scores.find((o) => o.p.id === i)
  panel(
    esc(q.name),
    () =>
      ['행동력','시간오염'].map((title,k)=>{
        const val=k?q.dirt:g.turn===i&&!g.done?g.ap:0
        return `<div class="track"><b>${title} ${val}</b>${Array.from({length:8},(_,j)=>`<i class="${Math.min(val,7)===j?'at':''}">${j===7?'7+':j}</i>`).join('')}</div>`
      }).join('')+
      `<table><tr><th>토큰</th><th>오염</th><th>손패</th><th>지역</th><th>지배</th><th>개변</th></tr><tr class="n">${[q.money, q.dirt, q.hand.length, s.r, s.d, q.changed||0].map((x) => `<td>${x}</td>`).join('')}</tr></table>` +
      `<p>지배 ${s.domainPoints}점 · 최초 개변 ${s.changePoints}점 · 내 색 토큰 1 · 2 · 5 · 10</p>`+
      (q.next.includes(13)?'<p>시간 강탈 · 다음 차례 행동력 −1</p>':'')+
      v.eras.flatMap(e=>e.tiles.map((r,x)=>r.block===i?'<p>공간 봉쇄 · '+esc(e.name)+' '+direction[x]+' · 다음 차례 시작까지</p>':'')).join('')+
      v.eras
        .filter((e) => q.e === e.id || e.tiles.some((t) => t.owner === i))
        .map((e) =>
          item(
            e.name +
              (q.e === e.id ? ' · 내 위치' : '') +
              '　' +
              e.tiles
                .filter((t) => t.owner === i)
                .map((t) => place(t) + ' ' + t.v + (influenceTokens(t.v).length > 1 ? ' (' + influenceTokens(t.v).join('+') + ')' : ''))
                .join(' / '),
            () => showEra(e.id),
          ),
        )
        .join('') +
      (i === viewer || g.done ? info(q.goal) : '<p>비공개 미션</p>') +
      (net && !g.done && net.room.host === net.room.you && i !== viewer && net.room.seats[i].kind === 'human'
        ? item('AI에게 맡기기', () => {
            net.send({ kind: 'drop', seat: i })
            close()
          })
        : ''),
  )
}
function scores() {
  const top = v.scores[0],
    won = (s) => s.total === top.total && s.d === top.d && s.r === top.r
  const names = v.scores.filter(won).map((s) => esc(s.p.name))
  panel(
    names.length > 1 ? '함께 이겼습니다' : top.p.id === viewer || names[0] === '나' ? '역사를 다시 썼습니다' : j(names[0], '이/가') + ' 역사를 다시 썼습니다',
    () =>
      `<p>${names.join(', ')} 승리. 가장 높은 점수는 ${top.total}점입니다.</p><table class="final"><tr><th></th><th>지역</th><th>지배</th><th>개변</th><th>개인</th><th>공통</th><th>합계</th></tr>` +
      v.scores
        .map(
          (s) =>
            `<tr class="${won(s) ? 'win' : ''}"><td><i style="--c:${colors[s.p.id]}"></i>${esc(s.p.name)}<small>${D[s.p.goal].name}</small></td><td>${s.r}</td><td>${s.domainPoints}</td><td>${s.changePoints}</td><td>${s.goal ? 5 : 0}</td><td>${s.mission ? 3 : 0}</td><td class="n">${s.total}</td></tr>`,
        )
        .join('') +
      `</table>${net && net.room.host !== net.room.you ? '<p class="fine">방장이 다음 판을 열 수 있습니다.</p>' : ''}<div class="pairs">${net ? (net.room.host === net.room.you ? item('한 판 더', () => net.send({ kind: 'again' }), 'main') : item('방 나가기', leave)) : item('한 판 더', setup, 'main')}${item('판 살펴보기', close)}</div>`,
  )
}
function setup() {
  panel(
    '새 게임',
    () =>
      `<p class="fine">한 기기에서 2~4명이 함께합니다. 선공은 무작위로 정합니다.</p>` +
      initial
        .map(
          (p, i) =>
            `<div class="seat" style="--c:${colors[i]}"><i></i><input aria-label="이름 ${i + 1}" maxlength="9" value="${i ? p.name : '플레이어 1'}"><select aria-label="참가자 ${i + 1}"><option value="human">사람</option>${i ? '<option value="easy">AI 쉬움</option><option selected value="normal">AI 보통</option><option value="hard">AI 어려움</option>' : ''}${i > 1 ? '<option value="off">비우기</option>' : ''}</select></div>`,
        )
        .join('') +
      '<p class="fine">시작하면 이어 하던 판은 지워집니다.</p>' +
      item(
        '상자 열기',
        () => {
          const seats = [...document.querySelectorAll('.seat')]
            .map((row, i) => {
              const level = row.querySelector('select').value
              return {
                name: row.querySelector('input').value.trim() || '플레이어 ' + (i + 1),
                level,
                ai: level !== 'human',
              }
            })
            .filter((s) => s.level !== 'off')
          modal.close()
          begin(session.start(seats))
        },
        'primary',
      ),
  )
}
const seg = (name, list, now, pick) =>
  `<div class="opt"><span>${name}</span><div class="seg">${list.map(([k, n]) => item(n, () => pick(k), now === k ? 'on' : '')).join('')}</div></div>`
function menu() {
  if (!$('#title').hidden) return
  panel(
    '메뉴',
    () =>
      (net
        ? `<p>방 번호 <b>${net.code}</b></p>`
        : item('저장하기', () => {
            const ok = session.save('manual')
            close()
            toast(ok ? '저장했습니다' : '이 브라우저에서는 저장할 수 없습니다')
          })) +
      item('설정', settings) +
      item('조작법', how) +
      item('카드와 지역 도감', gallery) +
      (net
        ? item('방 나가기', leave, 'main')
        : item(
            '처음 화면으로',
            () => {
              modal.close()
              showTitle()
            },
            'main',
          ) + '<p class="fine">행동할 때마다 자동으로 저장합니다.</p>'),
  )
}
function settings() {
  const put = (k) => (x) => ((set[k] = x), keep(), settings())
  panel(
    '설정',
    () =>
      seg('효과음', [[0,'끄기'],[22,'작게'],[45,'보통'],[80,'크게']], set.volume, x=>{
        put('volume')(x)
        sounds.update()
      }) +
      seg('AI 진행 속도', [['slow', '느리게'], ['normal', '보통'], ['fast', '빠르게']], set.speed, put('speed')) +
      seg('AI 차례에 화면', [[true, '따라가기'], [false, '그대로']], set.follow, put('follow')),
  )
}
function how() {
  panel(
    '조작법',
    () =>
      `<dl>${[
        ['이동', '내 말을 빛나는 지역으로 끌거나 지역을 누릅니다.'],
        ['투자', '말이 선 지역에서 투자를 누릅니다. 토큰 더미를 끌어다 놓아도 됩니다.'],
        ['카드', '금색 테두리 카드를 누르거나 대상으로 끌어 놓습니다. 카드에 표시된 행동력을 냅니다.'],
        ['다른 시대 보기', '위쪽 시간선에서 시대를 누릅니다. 집 단추로 돌아옵니다.'],
        ['작은 지도', '시간선의 육각 칸은 그 시대의 여섯 지역입니다. 색은 주인, 숫자는 영향력입니다.'],
        ['되돌리기', '이동, 토큰 받기, 정화, 빈 지역과 내 지역 투자를 취소합니다.'],
        ['안 눌리는 단추', '흐린 단추를 누르면 이유를 알려 줍니다.'],
      ]
        .map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`)
        .join('')}</dl>`,
  )
}
function gallery() {
  panel(
    '카드와 지역 타일',
    () =>
      '<p>도안을 누르면 확대됩니다. 큰 카드는 눌러 뒷면을 볼 수 있습니다.</p>' +
      ['워프', '특수', '방해', '즉시 방어', '사전 방어', '미래 개변', '개인 미션', '공통 미션']
        .map((type) => {
          const list = D.filter((a) => a.type === type)
          return (
            '<h3>' +
            type +
            ' · ' +
            list.length +
            '장</h3><div class="gallery">' +
            [...new Set(list.map((a) => a.key))]
              .map((k) => {
                const a = list.find((d) => d.key === k)
                return item('<img alt="' + a.name + '" src="' + cardImage(a.id) + '">', () =>
                  panel(a.name, () => info(a.id) + item('도감으로', gallery)),
                )
              })
              .join('') +
            '</div>'
          )
        })
        .join('') +
      '<h3>지역 · 20종 각 3개</h3><div class="gallery">' +
      Array.from({ length: 20 }, (_, i) => {
        const img = '<img class="region" src="' + asset('./print/r' + i + '.webp') + '">'
        return item(img, () => panel('지역 타일', () => img + item('도감으로', gallery)))
      }).join('') +
      '</div>',
  )
}
// 규칙서를 펴 둔 동안 게임은 멈춘다
function book(key) {
  clearTimeout(aiTimer)
  openBook(typeof key === 'string' ? key : '', () => schedule())
}
function showEra(id) {
  if (!g.es[id].tiles.length) return toast('아직 열리지 않은 시대입니다.')
  era = id
  close()
  display()
}
function tap(h) {
  if (!h) return
  if (aim) {
    const c = aim
    const ok = c.warp
      ? h.kind === 'era' && c.actions.some((a) => a.to === h.id)
      : h.kind === 'tile' && c.actions.some((a) => a.x === h.id || a.xs?.includes(h.id))
    if (ok) return drop({ kind: 'card', id: c.c }, h)
    return toast(c.warp ? '위에서 빛나는 시대를 고르세요' : '빛나는 지역을 고르세요')
  }
  if (h.kind === 'era') return showEra(h.id)
  if (h.kind === 'pawn') return player(h.id)
  if(h.kind==='deck' && h.id)return future()
  if (h.kind === 'bank' || h.kind === 'deck') {
    const a = basics(h.kind === 'bank' ? 'money' : 'draw')[0]
    if (a && active()) return play(a)
    return toast('지금은 받을 수 없습니다.')
  }
  if (h.kind !== 'tile') return
  const tile = current().tiles[h.id],
    move = basics('move').find((a) => a.x === h.id)
  const bid = basics('bid')[0]
  if (active() && shown() && move) return play(move)
  if (active() && shown() && bid?.x === h.id) return choose(bid)
  panel(
    tile ? place(tile) : current().name,
    () =>
      `${tile ? '<img class=region src="' + asset('./print/r' + ((tile.id % 5) * 4 + (Math.floor(tile.id / 5) % 4)) + '.webp') + '">' : ''}<p>${tile ? fields[tile.id % 5] + ' · ' + direction[h.id] + ' · ' + (tile.owner < 0 ? '빈 지역' : esc(g.ps[tile.owner].name) + '의 지역 · 영향력 ' + tile.v) : '중앙 · 인접한 모든 지역으로 이동할 수 있습니다.'}</p>` +
      (tile && tile.owner >= 0 ? '<div class="influence-chips" style="--owner:' + colors[tile.owner] + '">' +
        influenceTokens(tile.v).map(n => '<span>' + n + '</span>').join(' + ') + '</div>' : '') +
      (current().frozen?'<p>역사의 정체 · '+Math.min(5,current().until)+'라운드 종료까지</p>':'')+
      (tile?.guard || []).map((k) => '<p>' + D.find((d) => d.key === k).name + '</p>').join('') +
      (tile?.block != null ? '<p>공간 봉쇄 · '+esc(g.ps[tile.block].name)+'의 다음 차례 시작까지</p>' : '') +
      (active() && shown() && g.ap && h.id !== v.p.x ? '<p>한 번에 맞닿은 칸으로만 이동할 수 있습니다.</p>' : '') +
      (shown() ? '' : item('내 시대로 돌아가기', () => showEra(v.p.e))),
  )
}
function canDrag(h) {
  return (
    active() &&
    shown() &&
    ((h.kind === 'pawn' && h.id === v.p.id) || (h.kind === 'bank' && basics('bid').length))
  )
}
function targetActions(h) {
  return h.kind === 'card' ? v.cards[h.id] || [] : basics(h.kind === 'bank' ? 'bid' : 'move')
}
function drag(h, d) {
  const arr = targetActions(h)
  table.mark(
    arr.flatMap((a) => a.xs ?? (a.x != null ? [a.x] : [])),
    d?.kind === 'tile' ? d.id : -1,
  )
  for (const el of $('#eras').children) el.classList.toggle('go', arr.some((a) => a.to === +el.dataset.era))
}
const pick = (x, y) => {
  const el = document.elementFromPoint(x, y)?.closest('[data-era]')
  return el ? { kind: 'era', id: +el.dataset.era } : table.pick(x, y)
}
function drop(h, d) {
  if (!active() || !d) return
  const arr = targetActions(h)
  aim = null
  const valid = arr.filter((a) =>
    d.kind === 'era'
      ? a.to === d.id
      : (d.kind === 'tile' &&
          shown() &&
          (a.x === d.id ||
            a.xs?.includes(d.id) ||
            (a.x == null && !a.xs && a.to == null && a.q == null))) ||
        (d.kind === 'pawn' && a.q === d.id),
  )
  if (valid.length === 1) return choose(valid[0])
  if (h.kind === 'card') return card(h.id, valid.length ? valid : undefined)
  display()
  toast('표시된 칸에 놓아 주세요.')
}
function future(){
 if(['butterfly','change'].includes(v.t?.kind)&&!v.p.ai)return promptAction()
 panel('다음 미래 개변',()=>'<p>과거 시대를 처음 지배하면 아래 두 장 중 하나를 사용합니다.</p><div class="revealed">'+g.forecast.map(c=>'<div>'+info(c)+'<b>'+D[c].name+'</b><p>'+D[c].desc+'</p></div>').join('')+'</div><p>덱 '+g.changes.length+'장 · 폐기 '+g.used.length+'장</p>'+rule('change','개변 규칙 보기'))
}
const commands = {
  future,
  undo,
  cancel,
  menu,
  book: () => book(),
  missions,
  close,
  setup,
  scores,
  prompt: promptAction,
  home: () => showEra(v.p.e),
  log: () => toggleLog(),
  end: () => {
    if (g.ap)
      panel(
        '차례 종료',
        () =>
          '<p>남은 행동력 ' +
          g.ap +
          '을 포기하고 다음 차례로 넘길까요?</p>' +
          item('차례 종료', () => play({ type: 'end' }), 'primary'),
      )
    else play({ type: 'end' })
  },
  warp: () => {
    const a = basics('warp')
    if (!a.length || !active()) return toast(reason('warp'))
    panel('워프할 시대', () => choices(a))
  },
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button')
  if (!b || b.disabled) return
  if (b.dataset.page) return book(b.dataset.page)
  if (b.dataset.era != null) {
    const id = +b.dataset.era
    if (aim?.warp) return tap({ kind: 'era', id })
    if (aim) aim = null
    return showEra(id)
  }
  if (b.dataset.option != null) return events[+b.dataset.option]?.()
  if (b.classList.contains('printCard')) {
    sounds.play('card')
    b.classList.toggle('reverse')
    return
  }
  const k = b.dataset.cmd
  if (!k) {
    if (b.dataset.card != null && e.detail === 0) card(+b.dataset.card)
    return
  }
  if (k.startsWith('player-')) return player(+k.split('-')[1])
  if (commands[k]) return commands[k]()
  const a = basics(k)[0]
  if (a && active()) {
    aim = null
    if (!shown()) era = v.p.e
    return choose(a)
  }
  if (['bid', 'money', 'draw', 'clean'].includes(k)) toast(reason(k))
})
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !modal.open && !bookOpen()) aim ? cancel() : toggleLog(false)
  if (e.key === 'z' && (e.ctrlKey || e.metaKey) && !modal.open) undo()
})
$('#hand').onpointerdown = (e) => {
  const el = e.target.closest('.card')
  if (!el) return
  const h = { kind: 'card', id: +el.dataset.card }
  let clone = null
  el.setPointerCapture(e.pointerId)
  el.onpointermove = (z) => {
    if (!active() || (Math.hypot(z.x - e.x, z.y - e.y) < 7 && !clone)) return
    if (!clone) {
      clone = el.cloneNode(true)
      clone.className = 'card floating'
      document.body.append(clone)
      el.style.opacity = 0.25
    }
    clone.style.left = z.x + 'px'
    clone.style.top = z.y + 'px'
    drag(h, pick(z.x, z.y))
  }
  const release = () => {
    clone?.remove()
    el.style.opacity = ''
    el.onpointermove = el.onpointerup = el.onpointercancel = null
    display()
  }
  el.onpointerup = (z) => {
    release()
    if (clone) drop(h, pick(z.x, z.y))
    else card(h.id)
  }
  el.onpointercancel = release
}
// 첫 화면
function scenery() {
  const tall = innerWidth / innerHeight < 0.8
  $('#title').style.setProperty('--art', `url(${asset(tall ? './art/title_tall.webp' : './art/title.webp')})`)
}
addEventListener('resize', scenery)
function showTitle() {
  clearTimeout(aiTimer)
  const data = LocalSession.saved(),
    live = data && !data.game.done
  events = []
  const old = LocalSession.saved('manual')
  toggleLog(false)
  $('#title').innerHTML = `<section><h1>타임 패러독스</h1><p>과거를 차지해 남의 미래를 지우는 시간여행 보드게임입니다.</p>
 ${live ? item(`이어 하기<small>${data.game.round}라운드</small>`, () => begin(data.game), 'main') : ''}
 ${item('바로 시작<small>나와 AI 셋</small>', () => begin(quick()), live ? '' : 'main')}
 ${item('온라인 대전<small>방 번호로 모이기</small>', () => online())}
 ${item('한 기기에서 함께하기', setup)}
 <div class="pairs">${item('규칙서', () => book())}${item('불러오기', () => (old ? begin(old.game) : toast('저장된 게임이 없습니다')), old ? '' : 'off')}${item('조작법', how)}${item('설정', settings)}</div>
 <p class="fine">2~4인, 5라운드. 게임 디자인 최홍준</p></section>`
  $('#title').hidden = false
}
// ── 온라인 ──
const LEVEL = { easy: '쉬움', normal: '보통', hard: '어려움' }
const link = () => location.origin + location.pathname + '?room=' + net.code
const address = (code) => window.history.replaceState(null, '', code ? '?room=' + code : location.pathname)
function online(code = '') {
  if (!available())
    return panel('온라인 대전', () => '<p>온라인 대전은 인터넷에 올린 게임 주소에서만 할 수 있습니다. 내려받은 파일로 열면 서버와 이어지지 않습니다.</p>')
  panel(
    '온라인 대전',
    () =>
      `<label class="field">이름<input id="nick" maxlength="9" autocomplete="off" value="${esc(saved.name)}" placeholder="여행자"></label>` +
      item('방 만들기', () => enter(''), code ? '' : 'main') +
      `<label class="field">방 번호<input id="code" maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(code)}" placeholder="다섯 글자"></label>` +
      item('참가하기', () => enter($('#code').value), code ? 'main' : '') +
      '<p class="fine">2~4명이 함께합니다. 빈자리에는 AI를 넣을 수 있습니다.</p>',
  )
}
async function enter(code, quiet) {
  if (!quiet) saved.name = $('#nick').value.trim()
  const want = code.toUpperCase().replace(/\s/g, '')
  try {
    if (code && !/^[A-Z2-9]{5}$/.test(want)) throw Error('방 번호 다섯 글자를 확인하세요')
    if (net) return
    connect(want || (await makeRoom()))
  } catch (err) {
    toast(err.message)
  }
}
function connect(code) {
  if (net) return
  let live = false
  const me = new Online(code, saved.name, {
    state(m, old) {
      if (net !== me) return
      address(code)
      if (!m.game) {
        live = false
        g = null
        clearTimeout(aiTimer)
        toggleLog(false)
        if (bookOpen()) $('#book').close()
        if (old && !old.game && m.seats.length > old.seats.length) sounds.play('move')
        return lobby()
      }
      if (!live || !old?.game) {
        // 새 판이 시작되었거나 다시 들어왔다
        live = true
        modal.close()
        $('#title').hidden = true
        const start = m.game.serial === 1 && !m.act
        sync(m.game, true)
        if (start) sounds.play('shuffle')
        if (!g.done && !v.t) banner(v.p.ai ? esc(v.p.name) + '의 차례' : '내 차례 · ' + g.round + '라운드', '')
        return
      }
      if (m.seq === old.seq + 1 && m.act && m.act.type !== 'undo') return arrive(m.game, m.act)
      if (m.seq !== old.seq) {
        sync(m.game)
        if (m.act?.type === 'undo' && m.act.by === m.you) toast('되돌렸습니다')
        return
      }
      // 접속 상태만 바뀌었다
      m.seats.forEach((s, i) => {
        const o = old.seats[i]
        if (i === m.you || !o) return
        if (o.kind === 'human' && s.kind === 'ai') toast(s.name + ' 자리를 AI가 이어받습니다')
        else if (s.kind === 'human' && o.online !== s.online) toast(s.name + (s.online ? ' 님이 돌아왔습니다' : ' 님의 연결이 끊겼습니다'))
      })
      g = session.game = m.game
      v = view(g, m.you)
      display()
      schedule()
    },
    error(text, first) {
      toast(text)
      if (first) {
        me.end()
        quit()
      }
    },
    closed(text) {
      quit()
      if (text) toast(text, 4500)
    },
    link(ok) {
      toast(ok ? '다시 연결되었습니다' : '연결이 끊겼습니다. 다시 연결하는 중입니다', ok ? 1800 : 60000)
    },
  })
  net = me
  panel('온라인 대전', () => '<p>방에 들어가는 중입니다.</p>' + item('취소', () => (me.leave(), quit())), true)
}
function quit() {
  net = null
  g = null
  address('')
  clearTimeout(aiTimer)
  if (modal.open) modal.close()
  showTitle()
}
function leave() {
  const go = () => {
    net.leave()
    quit()
  }
  if (!net.room?.game || net.room.game.done) return go()
  panel('방 나가기', () => '<p>지금 나가면 남은 판은 AI가 대신 둡니다. 다시 들어올 수 없습니다.</p>' + item('나가기', go, 'main') + item('계속하기', close))
}
function lobby() {
  const m = net.room
  if (!m) return
  $('#title').hidden = false
  const host = m.host === m.you
  const send = (o) => () => net.send(o)
  panel(
    '방 번호 ' + net.code,
    () =>
      `<div class="pairs">${item('초대 링크 복사', async () => {
        try {
          await navigator.clipboard.writeText(link())
          toast('링크를 복사했습니다')
        } catch {
          toast(link(), 6000)
        }
      })}${item('방 나가기', leave)}</div>` +
      [0, 1, 2, 3]
        .map((i) => {
          const s = m.seats[i]
          if (!s) return `<div class="seat empty" style="--c:#cfc4ad"><i></i><span>빈자리</span></div>`
          const tag = i === m.you ? '나' : i === m.host ? '방장' : s.kind === 'human' && !s.online ? '끊김' : ''
          return `<div class="seat" style="--c:${colors[i]}"><i></i><span><b>${esc(s.name)}</b>${tag ? ' <small>' + tag + '</small>' : ''}</span>${
            s.kind === 'ai' ? (host ? item('AI ' + LEVEL[s.level], send({ kind: 'level', seat: i, level: { easy: 'normal', normal: 'hard', hard: 'easy' }[s.level] })) : '<small>AI ' + LEVEL[s.level] + '</small>') : ''
          }${host && i !== m.you ? item('빼기', send({ kind: 'drop', seat: i })) : ''}</div>`
        })
        .join('') +
      (host
        ? (m.seats.length < 4 ? item('빈자리에 AI 넣기', send({ kind: 'ai' })) : '') + item('게임 시작', send({ kind: 'start' }), m.seats.length < 2 ? 'off' : 'main')
        : '<p>방장이 시작하면 바로 게임이 열립니다.</p>') +
      '<p class="fine">친구에게 방 번호나 링크를 알려 주세요. 선공은 무작위로 정합니다.</p>',
    true,
  )
}
// 자리를 비운 사이 AI가 두고 있었다면, 화면을 누르는 순간 돌아온다
document.addEventListener('pointerdown', () => net?.room?.seats[net.room.you]?.away && net.send({ kind: 'back' }), true)
function begin(game) {
  $('#title').hidden = true
  sync(game, true)
  sounds.play('shuffle')
  if (!g.done && !locked && !v.p.ai) banner('내 차례 · ' + g.round + '라운드', '')
}
scenery()
try {
  await Promise.all(['700 16px Body', '500 16px Body', '700 16px Title'].map((f) => document.fonts.load(f, '가1')))
  tools()
  table = await makeTable($('#table'), {
    tap,
    drag,
    drop,
    canDrag,
    area: () => {
      const box = (s) => $(s).getBoundingClientRect(),
        tall = innerWidth / innerHeight < 0.9
      if(tall)$('#forecast').style.top=(box('#players').bottom+4)+'px'
      if (tall) return { tall, l: 4, r: innerWidth - 4, t: Math.max(box('#forecast').bottom, box('#players').bottom) + 6, b: box('#tools').top - (innerHeight > 760 ? 70 : 6) }
      const low = innerHeight < 560
      // 판과 행동 단추가 한 줄에 서도록 좌우 여백을 같게 둔다
      const side = box('#players').right + 4
      return { tall, l: side, r: innerWidth - side, t: box('#eras').bottom + (low ? 5 : 10), b: box('#acts').top - (low ? 4 : 10) }
    },
    reset: () => display(),
  })
  showTitle()
  $('#loading').remove()
  // 초대 링크로 들어왔거나, 하던 온라인 판에서 새로고침했다
  const invited = new URLSearchParams(location.search).get('room')?.toUpperCase()
  if (invited && available()) saved.room?.code === invited ? connect(invited) : online(invited)
} catch (err) {
  console.error(err)
  $('#loading').textContent = '게임을 열 수 없습니다. ' + err.message
}
