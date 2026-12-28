import { asset } from '../asset.js'
import { D } from '../game/data.js'
import { colors, inks } from '../render/print.js'
import { place } from '../game/rules.js'
const paths = {
  home: 'M4 11.5 12 5l8 6.5M6.5 10v9h11v-9',
  look: 'M12 3v4M12 17v4M3 12h4M17 12h4M17.5 12a5.5 5.5 0 1 1-11 0 5.5 5.5 0 1 1 11 0',
  logo: 'M4 2h16M4 22h16M6 2c0 6 2 7 6 10-4 3-6 4-6 10M18 2c0 6-2 7-6 10 4 3 6 4 6 10M9 7h6l-3 2zM9 19l3-3 3 3z',
  book: 'M12 6Q8 3 2 5v15q6-2 10 1 4-3 10-1V5q-6-2-10 1v15',
  log: 'M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v6l4 2',
  menu: 'M3 6h18M3 12h18M3 18h18',
  cam: 'M2 8h5l2-3h6l2 3h5v12H2zM16 13.5a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  plus: 'M4 12h16M12 4v16',
  minus: 'M4 12h16',
  right: 'M4 12h16m-7-7 7 7-7 7',
  undo: 'M8 5 3 10l5 5M3 10h11a6 6 0 0 1 0 12h-3',
  coin: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7l4 5-4 5-4-5z',
  card: 'M8 5h12v16H8zM5 18H3V2h12M14 9l3 4-3 4-3-4z',
  clean: 'M12 2C9 7 5 11 5 15a7 7 0 0 0 14 0c0-4-4-8-7-13M9 15q0 3 3 3',
  bid: 'M4 19h16M4 15h16M6 12V8m6 4V8m6 4V8M2 6l10-4 10 4z',
  warp: 'M21 8a10 10 0 1 0 0 8M21 3v6h-6M8 12h10m-4-4 4 4-4 4',
  star: 'M12 2l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z',
  close: 'M5 5l14 14M5 19 19 5',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4M12 15v3',
  check: 'M4 13l5 5L20 6',
  board: 'M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10',
}
export const icon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[k]}"/></svg>`
export const $ = (s) => document.querySelector(s)
export const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
export const button = (k, text, ic = k, extra = '') =>
  `<button data-cmd="${k}" title="${text}" aria-label="${text}" ${extra}>${icon(ic)}</button>`
export const cardImage = (c) => asset('./print/c' + D[c].key + '.webp')

// 미션 진행도. 최종 판정은 규칙 엔진이 하고, 여기서는 지금 판을 기준으로 얼마나 왔는지만 센다.
export function progress(g, v, c, id) {
  const p = g.ps[id],
    mine = v.eras.flatMap((e) => e.tiles.filter((t) => t.owner === id).map((t) => ({ t, e }))),
    n = (e) => mine.filter((o) => o.e === e).length,
    kings = v.eras.filter((e) => e.king === id),
    color = [0, 1, 2, 3, 4].map((k) => mine.filter((o) => o.t.id % 5 === k).length),
    past = v.eras.filter((e) => e.id !== 7),
    now = v.eras.find((e) => e.id === 7),
    early = v.eras.find((e) => e.early)
  const least = (label, have, need) => ({ text: `${label} ${Math.min(have, need)}/${need}`, ok: have >= need })
  const clean = (max) => ({ text: `오염 ${p.dirt} (${max} 이하)`, ok: p.dirt <= max })
  const parts = {
    132: () => [least('지배', kings.length, 1), least('지역', mine.length, 6)],
    133: () => [
      { text: `${early?.name ?? '가장 이른 시대'} 지배`, ok: early?.king === id },
      ...(early && early.king !== id ? [{ text: `지역 ${n(early)}/3`, ok: false }] : []),
    ],
    134: () => [least('색', color.filter(Boolean).length, 4)],
    135: () => [least('과거 시대', past.filter(n).length, 2)],
    137: () => [least('지배', kings.length, 1), clean(2)],
    138: () => [
      least('22세기', now ? n(now) : 0, 2),
      least('과거', mine.filter((o) => o.e !== now).length, 1),
    ],
    139: () => [least('같은 색', Math.max(...color), 3)],
    140: () => [least('2곳씩 가진 시대', v.eras.filter((e) => n(e) >= 2).length, 2)],
    141: () => [least('지역', mine.length, 4), clean(2)],
    143: () => [least('과거 지배', kings.filter((e) => e.id !== 7).length, 1)],
    153: () => [least('지역', mine.length, 3), least('토큰', p.money, 10)],
    155: () => [least('영향력 5 이상', mine.filter((o) => o.t.v >= 5).length, 3)],
  }[D[c].key]?.() ?? []
  return { parts, ok: parts.length > 0 && parts.every((x) => x.ok) }
}
// 미션 조건을 양탄자의 문양 칸처럼 작은 칸으로 보여 준다
const quest = (g, v, c, id, kind, points) => {
  const { parts, ok } = progress(g, v, c, id)
  return `<div class="quest ${ok ? 'ok' : ''}"><p><b>${D[c].name}</b><em>${ok ? '달성' : kind + ' ' + points + '점'}</em></p>${parts
    .map((x) => {
      const m = x.text.match(/^(.*) (\d+)\/(\d+)$/)
      return `<small class="${x.ok ? 'ok' : ''}">${m ? `<span>${m[1]}</span><i class="pips">${Array.from({ length: +m[3] }, (_, i) => `<u class="${i < +m[2] ? 'on' : ''}"></u>`).join('')}</i>` : `<span>${x.text}</span>`}</small>`
    })
    .join('')}</div>`
}
function timeline(g, v, era, go) {
  return v.eras
    .map((e, i) => {
      const open = e.tiles.length > 0,
        here = g.ps.filter((p) => p.e === e.id),
        king = e.king >= 0 ? g.ps[e.king] : null
      const cells = open
        ? e.tiles
            .map((t) => `<i style="${t.owner >= 0 ? `background:${colors[t.owner]}` : ''}"></i>`)
            .join('')
        : ''
      const state = !open ? '닫힘' : e.frozen ? '정체 중' : king ? esc(king.name) + ' 지배' : '지배자 없음'
      return `<button data-era="${e.id}" class="${open ? '' : 'locked'} ${e.id === era ? 'on' : ''} ${v.p.e === e.id && !g.done ? 'now' : ''} ${go.includes(e.id) ? 'go' : ''}" style="--king:${king ? colors[king.id] : 'transparent'}" aria-label="${e.name} · ${state}">
 <img src="${asset('./art/mid' + e.id + '_' + Number(!!e.alt) + '.webp')}" alt=""><span><b>${e.name}</b><small>${state}</small>${e.seen.includes(e.alt)?'<mark title="이 면에서 개변 완료">✓</mark>':''}<u>${cells || icon('lock')}</u></span>
 <s>${here.map((p) => `<i style="background:${colors[p.id]}" title="${esc(p.name)}"></i>`).join('')}</s></button>`
    })
    .join('')
}
export const TOOLS = [
  ['home', '내 말 보기', 'home'],
  ['missions', '미션', 'star'],
  ['future', '공개 개변', 'logo'],
  ['book', '규칙서', 'book'],
  ['log', '게임 기록', 'log'],
  ['menu', '메뉴', 'menu'],
]
export function tools() {
  $('#tools').innerHTML = TOOLS.map(([k, t, ic]) => `<button data-cmd="${k}" aria-label="${t}">${icon(ic)}<span>${t}</span></button>`).join('')
}
export function hud(g, v, viewer, era, ui = {}) {
  const { p, t } = v,
    n = g.ps.length,
    me = g.ps[viewer],
    mine = !p.ai && !t && !g.done && viewer === p.id
  document.documentElement.style.setProperty('--people', n)
  const pr = $('#prompt')
  pr.style.setProperty('--c', g.done ? '#dc9a2c' : colors[p.id])
  pr.innerHTML = `<b>${ui.hint.t}</b><span>${ui.hint.s || ''}</span>`
  $('#round').innerHTML = `<span><b>${g.round}</b> / 5 라운드</span><small>${g.done ? '끝' : g.step < n ? '첫 바퀴' : '둘째 바퀴'}</small>`
  $('#eras').innerHTML = timeline(g, v, era, ui.go || [])
  $('#eras').style.setProperty('--n', v.eras.length)
  $('#forecast').innerHTML='<b>다음 개변</b>'+g.forecast.map(c=>`<span><img src="${cardImage(c)}" alt="">${D[c].name}</span>`).join('')
  $('#players').innerHTML = g.ps
    .map((q, i) => {
      const s = v.scores.find((z) => z.p.id === i),
        line = ui.last?.[i]
      return `<button class="person ${p.id === i && !g.done ? 'active' : ''}" style="--c:${colors[i]}" data-cmd="player-${i}" aria-label="${esc(q.name)}, ${s.total}점, 토큰 ${q.money}, 오염 ${q.dirt}, 지역 ${s.r}">
 <strong><span>${esc(q.name)}</span>${i === g.lead ? '<small>선공</small>' : ''}${g.turn===i&&!g.done?`<small class="leftAP">AP ${g.ap}</small>`:''}<em>${s.total}점</em></strong>
 <span class="stats"><i>토큰 <b>${q.money}</b></i><i class="${q.dirt >= 7 ? 'bad' : q.dirt >= 4 ? 'warn' : ''}">오염 <b>${q.dirt}</b></i><i>지역 <b>${s.r}</b></i></span>${line ? `<q>${esc(line)}</q>` : ''}</button>`
    })
    .join('')
  $('#missions').innerHTML =
    viewer != null
      ? `<button data-cmd="missions" aria-label="미션 자세히 보기">${quest(g, v, g.ps[viewer].goal, viewer, '개인', 5)}${quest(g, v, g.common, viewer, '공통', 3)}</button>`
      : ''
  // 지금 할 수 있는 일만 아래에 놓는다
  const can = (k) => v.basic.some((a) => a.type === k)
  const btn = (k, label, cl = '', extra = '') => `<button class="btn ${cl}" data-cmd="${k}" ${extra}>${label}</button>`
  let acts = ''
  if (g.done) acts = btn('scores', '결과 보기', 'main')
  else if (ui.aiming) acts = btn('cancel', '고르기 취소')
  else if (t && !p.ai) acts = btn('prompt', '선택하기', 'main')
  else if (mine)
    acts =
      `<div class="ap" aria-label="남은 행동력 ${g.ap}"><span>행동력</span><output>${g.ap}</output></div>` +
      [
        ['bid', '투자'],
        ['money', '토큰 +3'],
        ['draw', '카드 +2'],
        ['clean', '정화 −2'],
        ['warp', '워프'],
      ]
        .map(([k, l]) => btn(k, l, (can(k) ? '' : 'off ') + (ui.tip === k ? 'tip' : ''), `aria-disabled="${!can(k)}"`))
        .join('') +
      btn('undo', '되돌리기', 'undo', ui.undo ? '' : 'disabled') +
      btn('end', '차례 종료', 'main end ' + (ui.auto ? 'auto' : ''))
  $('#acts').innerHTML = acts
  const root = $('#hand')
  const list = me?.hand || [],
    hash = viewer + '_' + list.join()
  if (root.dataset.hash !== hash || ui.deal) {
    root.dataset.hash = hash
    const old = new Set([...root.children].map((o) => +o.dataset.card))
    root.innerHTML = list
      .map((c, i) => {
        const x = i - (list.length - 1) / 2
        return `<button class="card ${ui.deal || !old.has(c) ? 'deal' : ''}" data-card="${c}" style="--i:${x};--delay:${i * 66}ms;--count:${list.length}" aria-label="${D[c].name}">
 <img draggable="false" src="${cardImage(c)}" alt="${D[c].name}"><em>무료</em></button>`
      })
      .join('')
  }
  for (const el of root.children) {
    const c = +el.dataset.card,
      ok = mine && !!v.cards[c]?.length
    el.classList.toggle('usable', ok)
    el.classList.toggle('dim', mine && !ok)
    el.classList.toggle('free', ok && v.free.includes(c))
    el.classList.toggle('aiming', ui.aim === c)
  }
}
export { place, inks }
