import { influenceTokens } from '../game/influence.js'
import { asset } from '../asset.js'
import * as T from '../../vendor/three.js'
import {
  group,
  mesh,
  box,
  drum,
  top,
  sheet,
  shadow,
  pawn,
  coin,
  landmark,
  hex,
  paint,
  gold,
  rim,
  blue,
  model,
} from './pieces.js'
import { D } from '../game/data.js'
import { colors, face, dial, dieFace } from './print.js'
const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z),
  clamp = T.MathUtils.clamp
const pos = (i) =>
  vec(
    i === 6 ? 0 : Math.sin((i * Math.PI) / 3) * 2.63,
    0.29,
    i === 6 ? 0 : -Math.cos((i * Math.PI) / 3) * 2.63,
  )
const hit = (o, kind, id) => {
  o.userData.hit = { kind, id }
  return o
}
const label = (o, kind, id) => {
  o.userData.lift = true
  return hit(o, kind, id)
}
const ease = (t) => t * t * (3 - 2 * t)
export async function makeTable(canvas, callbacks) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  })
  renderer.setClearColor(0, 0)
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(31, 1, 0.2, 100)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.toneMapping = T.NeutralToneMapping
  renderer.toneMappingExposure = 0.91
  const studio = new T.RoomEnvironment(),
    pmrem = new T.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(studio, 0.04).texture
  scene.environmentIntensity = 0.42
  studio.dispose()
  pmrem.dispose()
  const sun = new T.DirectionalLight(0xffedcf, 2.75)
  sun.position.set(-8, 9, -5)
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(innerWidth < 680 ? 1024 : 2048)
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 0.2, far: 32 })
  sun.shadow.normalBias = 0.016
  sun.shadow.bias = -0.00022
  sun.shadow.radius = 3
  scene.add(sun, new T.HemisphereLight(0xfff7e9, 0xdebb97, 0.45))
  const fill = new T.DirectionalLight(0xcceaff, 0.59)
  fill.position.set(6, 6, 4)
  scene.add(fill)
  // 배경 그림은 캔버스 뒤에 있고, 이 판은 그림자만 받는다.
  const floor = sheet(scene, 75, 75, 0, new T.ShadowMaterial({ color: 0x040a12, opacity: 0.42 }))
  floor.receiveShadow = true
  const board = group(scene)
  shadow(board, 12.6, 12.6, 0.008, 0.95)
  drum(board, 4.98, 4.88, 0.115, rim, 0.062, 128)
  drum(board, 4.98, 4.98, 0.13, blue, 0.18, 128)
  drum(board, 4.91, 4.98, 0.072, gold, 0.263, 128)
  top(board, 4.91, 0.301, dial(), 128)
  // 보고 있는 시대를 지배한 사람의 색으로 판 둘레가 빛난다.
  const crown = mesh(board, new T.TorusGeometry(5.02, 0.075, 12, 160).rotateX(Math.PI / 2), new T.MeshBasicMaterial({ color: 0xffffff }), 0, 0.24, 0)
  crown.castShadow = false
  crown.visible = false
  const tray = (parent, radius) => {
    drum(parent, radius, radius - 0.06, 0.09, rim, 0.04, 64)
    drum(parent, radius - 0.07, radius - 0.07, 0.03, blue, 0.1, 64)
    shadow(parent, radius * 2.5, radius * 2.5, 0.006, 0.8)
  }
  const paper = {}
  await Promise.all(
    [...Array.from({ length: 21 }, (_, i) => 'r' + i), 'back0', 'back1',...D.filter(d=>d.type==='미래 개변').map(d=>'c'+d.key)].map(async (name) => {
      const tex = await new T.TextureLoader().loadAsync(asset('./print/' + name + '.webp'))
      tex.colorSpace = T.SRGBColorSpace
      tex.anisotropy = 8
      paper[name] = paint(tex, 0.01, 0.53)
    }),
  )
  const decks = []
  for (let i = 0; i < 2; i++) {
    const p = label(group(scene, -6.38, 0.006, i ? 1.29 : -1.65), 'deck', i)
    p.rotation.y = i ? -0.13 : 0.1
    tray(p, 1.66)
    const stack = group(p, 0, 0.11, 0)
    const h = i ? 0.31 : 0.85
    box(stack, 1.72, h, 2.42, '#ddc7a5', 0, h / 2, 0, 0.05)
    for (let j = 0.035; j < h - 0.02; j += 0.058) box(stack, 1.726, 0.014, 2.425, '#90785a', 0, j, 0, 0.006)
    const cover = group(stack, 0, h, 0)
    box(cover, 1.741, 0.045, 2.45, blue)
    sheet(cover, 1.71, 2.39, 0.023, paper['back' + i])
    decks.push(cover)
    for (let j = 1; j < 4; j++) {
      const leaf = group(stack, 0, h - j * 0.022, 0)
      sheet(leaf, 1.71, 2.39, 0.019, paper['back' + i])
      decks.push(leaf)
    }
  }
  const forecast=label(group(scene,-6.43,.02,1.55),'deck',1)
  box(forecast,2.98,.115,2.28,rim,0,.06,0,.07)
  box(forecast,2.91,.08,2.21,blue,0,.11,0,.04)
  const fronts=[-.715,.715].map(x=>{
    const slot=group(forecast,x,.176,0)
    box(slot,1.35,.048,1.91,'#eddcbe')
    return sheet(slot,1.33,1.865,.026,paper.back1)
  })
  const bank = label(group(scene, 6.1, 0, -1.79), 'bank')
  tray(bank, 1.62)
  const pile = group(bank, 0, 0.11, 0)
  const token = coin(scene, 1, 0, 0, 0)
  token.visible = false
  for (let [x, z, n, v] of [
    [-0.55, -0.38, 6, 5],
    [0.29, -0.51, 8, 10],
    [-0.62, 0.43, 3, 1],
    [0.2, 0.31, 4, 5],
    [0.81, 0.68, 1, 1],
    [0.98, -0.14, 2, 5],
    [-0.16, 1, 1, 1],
  ]) {
    for (let i = 0; i < n; i++)
      coin(pile, v, x + 0.024 * Math.sin(i), 0.125 * i, z + 0.024 * Math.cos(i)).rotation.y =
        Math.sin(i + v) * 0.3
  }
  const diceMat = [1, 6, 2, 5, 3, 4].map((i) => paint(dieFace(i), 0.03, 0.29))
  const diceGroup = group(scene)
  const dice = [0, 1].map((i) => {
    const d = label(
      box(diceGroup, 0.71, 0.71, 0.71, diceMat, 5.78 + i * 0.95, 0.355, 1.36 + i * 0.52, 0.08),
      'dice',
      i,
    )
    d.rotation.set((i * Math.PI) / 2, 0.2 - i * 0.64, 0)
    return d
  })
  // 주사위는 규칙에 쓰지 않으므로 메뉴에서 굴릴 때만 꺼내고, 물리 엔진도 그때 불러온다.
  diceGroup.visible = false
  let sim = null
  const actors = Array.from({ length: 4 }, (_, i) => {
    const a = label(group(scene), 'pawn', i)
    const m = pawn(a, i)
    shadow(a, 0.94, 0.94, 0.009)
    return { a, m }
  })
  const land = group(scene),
    rings = group(scene)
  const tiles = [],
    highlights = []
  let state,
    view,
    era,
    stamp,
    hover,
    drag,
    frame = 0,
    previous = performance.now(),
    animations = [],
    models = false,
    dirty = 2
  function animate(ms, run) {
    animations.push({ start: performance.now(), ms, run })
  }
  function discard(g) {
    const disposable = new Set()
    g.traverse((o) => {
      if (o.material?.map?.isCanvasTexture && !o.material.transparent && !o.userData.keep)
        disposable.add(o.material)
    })
    disposable.forEach((m) => {
      m.map.dispose()
      m.dispose()
    })
    g.clear()
  }
  function mark(xs = [], focus) {
    dirty = 3
    for (const o of highlights) o.visible = xs.includes(o.userData.x)
    for (const o of highlights) o.material = focus === o.userData.x ? bright : subtle
  }
  const border = new T.RingGeometry(1.29, 1.455, 6).rotateX(-Math.PI / 2),
    inner = new T.RingGeometry(1.245, 1.29, 6).rotateX(-Math.PI / 2),
    white = new T.MeshBasicMaterial({ color: 0xfffaea }),
    owned = colors.map((c) => new T.MeshStandardMaterial({ color: c, roughness: 0.4, emissive: c, emissiveIntensity: 0.28 }))
  const bright = new T.MeshBasicMaterial({ color: 0xffec9a }),
    subtle = new T.MeshBasicMaterial({ color: 0xffde89, transparent: true, opacity: 0.73 })
  function refresh(g, v, show) {
    dirty = 3
    frame_()
    g.forecast.forEach((id,i)=>{
      const face=fronts[i], next=paper['c'+D[id].key]
      if(face.material===next)return
      face.material=next
      animate(440+i*120,u=>{face.parent.position.y=.176+Math.sin(u*Math.PI)*.45;face.parent.rotation.x=-(1-ease(u))*1.48})
    })
    state = g
    view = v
    const e = v.eras.find((o) => o.id === show) || v.eras.at(-1)
    const switched = era !== e.id || (tiles.length > 0 && land.userData.side !== e.alt)
    land.userData.side = e.alt
    era = e.id
    const next = JSON.stringify([e, g.legacy, models, e.king >= 0 && g.ps[e.king].name])
    if (next !== stamp) {
      stamp = next
      discard(land)
      tiles.length = 0
      for (let i = 0; i < 7; i++) {
        const t = e.tiles[i],
          a = hit(group(land), 'tile', i)
        a.position.copy(pos(i))
        a.position.y = 0.303
        const tex = t
          ? paper['r' + ((t.id % 5) * 4 + (Math.floor(t.id / 5) % 4))]
          : face(
              e.name,
              e.frozen
                ? '정체'
                : e.id === 7 && g.legacy
                  ? '+' + g.legacy
                  : (e.ruled??e.seen).includes(e.alt) ? '최초 지배 완료' : e.king >= 0
                    ? g.ps[e.king].name.slice(0, 6) + ' 지배'
                    : '',
            )
        hex(a, 1.475, tex, !t, paper.r20)
        if (t) {
          if (models) {
            const l = landmark(a, t.id)
            l.position.y = 0.13
            l.scale.multiplyScalar(t.owner >= 0 ? 0.71 : 0.84)
          }
          if (t.owner >= 0) {
            const chips = influenceTokens(t.v)
            // Spread the first five chips along the free edge. Stack only equal faces.
            const rows = Math.min(chips.length, 5)
            const size = [0, 1.34, 1.08, .86, .76, .66][rows]
            const extra = chips.length - rows
            chips.forEach((face, j) => {
              const z = (Math.max(0, j - extra) - (rows - 1) / 2) * size * .65
              const level = Math.min(j, extra)
              const c = coin(a, face, -.9 + Math.abs(z) * .44, .132 + level * .144, z, colors[t.owner])
              c.scale.set(size, 1.15, size)
              c.traverse((o) => (o.userData.keep = true))
            })
            const edge = mesh(a, border, owned[t.owner], 0, 0.134, 0)
            edge.castShadow = false
            edge.userData.keep = true
            const line = mesh(a, inner, white, 0, 0.135, 0)
            line.castShadow = false
            line.userData.keep = true
          }
          if (t.guard.length || t.block != null)
            drum(a, 0.134, 0.16, 0.31, t.block != null ? '#b63528' : gold, 0.29, 12, 0.7, -0.51)
        }
        if (switched && frame)
          animate(490 + i * 23, (u) => {
            a.rotation.x = (1 - ease(u)) * -Math.PI
            a.position.y = 0.303 + Math.sin(u * Math.PI) * 1.42
          })
        tiles.push(a)
      }
    }
    if (!highlights.length)
      for (let i = 0; i < 7; i++) {
        const o = mesh(rings, new T.RingGeometry(1.394, 1.48, 6).rotateX(-Math.PI / 2), subtle)
        o.position.copy(pos(i))
        o.position.y = 0.435
        o.userData.x = i
        o.castShadow = false
        highlights.push(o)
      }
    crown.visible = e.king >= 0
    if (e.king >= 0) crown.material.color.set(colors[e.king])
    actors.forEach(({ a }, i) => {
      const p = g.ps[i],
        was = a.visible && !!a.userData.placed
      a.visible = p?.e === era
      if (!a.visible) return
      a.position.y -= a.userData.up || 0
      a.userData.up = 0
      const all = g.ps.filter((q) => q.e === era && q.x === p.x),
        idx = all.indexOf(p)
      const target = pos(p.x)
      target.y = 0.44
      if (p.x !== 6) {
        target.x += 0.8
        target.z += 0.04
      }
      if (all.length > 1) {
        const theta = (idx * Math.PI * 2) / all.length - 0.65
        if (p.x === 6) {
          target.x += Math.cos(theta) * 0.57
          target.z += Math.sin(theta) * 0.45
        } else {
          target.x = 0.74 - (idx % 2) * 1.37
          target.z = -0.45 + Math.floor(idx / 2) * 0.92
        }
      }
      const start = a.position.clone()
      a.userData.placed = true
      a.userData.target = target
      if (was && !switched && start.distanceTo(target) > 0.01) {
        animate(435, (u) => {
          if (a.userData.target !== target || drag?.o === a) return
          a.position.lerpVectors(start, target, ease(u))
          a.position.y += Math.sin(u * Math.PI) * 0.83
        })
      } else a.position.copy(target)
    })
    mark(!v.p.ai && v.p.e === era ? v.basic.filter((a) => a.type === 'move').map((a) => a.x) : [])
  }
  const dest = { yaw: 0, pitch: 52, zoom: 1, x: 0, z: 0 },
    cur = { ...dest }
  const home = () => Object.assign(dest, { yaw: 0, pitch: 52, zoom: 1, x: 0, z: 0 })
  // 화면 글자에 가리지 않는 자리(area) 안에 판이 꼭 들어가게 거리와 중심을 맞춘다
  const fit = { r: 22, key: '' }
  function frame_() {
    const W = innerWidth,
      H = innerHeight,
      a = callbacks.area(),
      key = [W, H, a.l, a.t, a.r, a.b].map(Math.round).join()
    if (key === fit.key) return
    fit.key = key
    const unit = Math.max(8, Math.min((a.b - a.t) / 8.5, (a.r - a.l) / (a.tall ? 10.5 : 16.2)))
    fit.r = H / (2 * Math.tan((cam.fov * Math.PI) / 360) * unit)
    cam.setViewOffset(W, H, W / 2 - (a.l + a.r) / 2, H / 2 - (a.t + a.b) / 2 + 0.3 * unit, W, H)
    dirty = 5
  }
  function camera() {
    for (const k in cur) cur[k] += (dest[k] - cur[k]) * 0.16
    const phi = (cur.pitch * Math.PI) / 180,
      theta = cur.yaw
    const r = fit.r / cur.zoom
    const origin = vec(cur.x, 0, cur.z)
    cam.position
      .set(Math.sin(theta) * Math.cos(phi) * r, Math.sin(phi) * r, Math.cos(theta) * Math.cos(phi) * r)
      .add(origin)
    cam.lookAt(origin)
    callbacks.view?.(cur)
  }
  function resize() {
    renderer.setPixelRatio(Math.min(devicePixelRatio, innerWidth < 700 ? 1.7 : 1.65))
    renderer.setSize(innerWidth, innerHeight, false)
    cam.aspect = innerWidth / innerHeight
    cam.updateProjectionMatrix()
    dirty = 5
    frame_()
    const tall = callbacks.area().tall
    const decks2 = [decks[0].parent.parent, decks[4].parent.parent]
    decks2.forEach((o, i) => {
      o.position.set(tall ? -3.3 + 2.95 * i : -6.45, 0.006, tall ? 6.35 : i ? 1.55 : -1.55)
      o.scale.setScalar(tall ? 0.78 : 0.82)
    })
    for (const o of [...decks2, bank]) o.visible = !tall
    decks2[1].visible=false
    forecast.visible=!tall
    bank.position.set(tall ? 2.75 : 6.45, 0, tall ? 6.35 : -0.6)
    bank.scale.setScalar(tall ? 0.78 : 0.84)
    diceGroup.position.set(tall ? -6.1 : 0.4, 0, tall ? 3.4 : 0.9)
  }
  resize()
  window.addEventListener('resize', resize)
  const ray = new T.Raycaster(),
    plane = new T.Plane(vec(0, 1, 0), -0.58)
  function pick(x, y, skip) {
    ray.setFromCamera({ x: (x / innerWidth) * 2 - 1, y: 1 - (y / innerHeight) * 2 }, cam)
    for (const { object } of ray.intersectObjects(scene.children)) {
      let o = object,
        h
      while (o) {
        if (o === skip || !o.visible) {
          h = null
          break
        }
        if (o.userData.hit) h = o
        o = o.parent
      }
      if (h) return h
    }
  }
  const pointers = new Map()
  let down, pinch
  function gesture() {
    const [a, b] = [...pointers.values()]
    return {
      r: Math.hypot(a.x - b.x, a.y - b.y),
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      a: Math.atan2(a.y - b.y, a.x - b.x),
    }
  }
  function pan(dx, dy) {
    const c = Math.cos(dest.yaw),
      s = Math.sin(dest.yaw),
      k = 13 / (innerHeight * dest.zoom)
    dest.x = clamp(dest.x - (c * dx + s * dy) * k, -7, 7)
    dest.z = clamp(dest.z + (s * dx - c * dy) * k, -6, 6)
  }
  function zoom(f) {
    dest.zoom = clamp(dest.zoom * f, 0.69, 2.62)
  }
  function restore() {
    if (drag) {
      drag.o.position.copy(drag.start)
      token.visible = false
      drag = null
      callbacks.reset()
    }
  }
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, e)
    if (pointers.size >= 2) {
      restore()
      pinch = gesture()
      down = null
      return
    }
    const o = pick(e.x, e.y)
    down = { o, x: e.x, y: e.y, last: e, moved: false, pan: e.button !== 0 || e.shiftKey }
  }
  canvas.onpointermove = (e) => {
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, e)
    if (pointers.size >= 2) {
      const g = gesture()
      zoom(g.r / pinch.r)
      pan(g.x - pinch.x, g.y - pinch.y)
      dest.yaw -= g.a - pinch.a
      pinch = g
      return
    }
    if (!down) {
      dirty = 6
      hover = pick(e.x, e.y)
      canvas.style.cursor = hover ? 'pointer' : 'grab'
      return
    }
    const d = down
    if (!d.moved && Math.hypot(e.x - d.x, e.y - d.y) < 6) return
    if (!d.moved && !d.pan && d.o && callbacks.canDrag(d.o.userData.hit)) {
      const o = d.o === bank ? token : d.o
      if (o === token) token.visible = true
      drag = { o, start: o.position.clone(), source: d.o }
      hover = null
    }
    d.moved = true
    if (drag) {
      const h = pick(e.x, e.y, drag.o)?.userData.hit
      const point = ray.ray.intersectPlane(plane, vec())
      if (point) {
        const snap = h?.kind === 'tile' && highlights[h.id]?.visible
        drag.o.position.copy(snap ? pos(h.id) : point)
        drag.o.position.y += snap ? 0.63 : 0.77
      }
      callbacks.drag(d.o.userData.hit, h)
    } else if (d.pan) pan(e.x - d.last.x, e.y - d.last.y)
    else {
      dest.yaw -= (e.x - d.last.x) * 0.006
      dest.pitch = clamp(dest.pitch + (e.y - d.last.y) * 0.22, 32, 82)
    }
    d.last = e
  }
  canvas.onpointerup = (e) => {
    pointers.delete(e.pointerId)
    if (drag) {
      const h = pick(e.x, e.y, drag.o)?.userData.hit,
        origin = drag.source.userData.hit
      restore()
      callbacks.drop(origin, h)
    } else if (down && !down.moved && !down.pan) callbacks.tap(down.o?.userData.hit)
    down = null
  }
  canvas.onpointercancel = (e) => {
    pointers.delete(e.pointerId)
    restore()
    down = null
  }
  canvas.onpointerleave = () => {
    hover = null
    dirty = 45
  }
  canvas.oncontextmenu = (e) => e.preventDefault()
  canvas.onwheel = (e) => {
    e.preventDefault()
    zoom(Math.exp(-e.deltaY * 0.0012))
  }
  function loop(time) {
    const dt = (time - previous) / 1000
    previous = time
    if (
      dirty <= 0 &&
      !animations.length &&
      !drag &&
      !sim?.active &&
      !Object.keys(dest).some((k) => Math.abs(cur[k] - dest[k]) > 0.0001)
    ) {
      requestAnimationFrame(loop)
      return
    }
    dirty = Math.max(0, dirty - 1)
    camera()
    animations = animations.filter((a) => {
      const u = clamp((time - a.start) / a.ms, 0, 1)
      a.run(u)
      return u < 1
    })
    for (const o of [bank, ...actors.map((z) => z.a)]) {
      if (drag?.o === o) continue
      const prev = o.userData.up || 0,
        next = prev + ((o === hover ? 0.125 : 0) - prev) * 0.2
      o.userData.up = next
      o.position.y += next - prev
      if (Math.abs(next - prev) > 0.0001) dirty = 2
    }
    sim?.step(
      dt,
      (i, t, q) => {
        dice[i].position.copy(t)
        dice[i].quaternion.copy(q)
      },
      (results) => callbacks.rolled(results),
    )
    renderer.render(scene, cam)
    frame++
    requestAnimationFrame(loop)
  }
  requestAnimationFrame(loop)
  return {
    refresh,
    mark,
    pick: (x, y) => pick(x, y)?.userData.hit,
    home,
    zoom,
    async roll() {
      sim ??= await (await import('../physics/dice.js')).createDice()
      diceGroup.visible = true
      sim.roll()
    },
    // 방금 바뀐 지역을 두 번 깜빡여 어디서 일이 있었는지 알린다.
    flash(ids, color = '#fff2b0') {
      for (const i of ids) {
        const m = new T.MeshBasicMaterial({ color, transparent: true, depthWrite: false })
        const o = mesh(rings, new T.RingGeometry(1.05, 1.56, 6).rotateX(-Math.PI / 2), m)
        o.position.copy(pos(i))
        o.position.y = 0.47
        o.castShadow = o.receiveShadow = false
        animate(1500, (u) => {
          m.opacity = Math.abs(Math.sin(u * Math.PI * 2)) * 0.9
          o.scale.setScalar(1 + u * 0.05)
          if (u >= 1) {
            o.removeFromParent()
            o.geometry.dispose()
            m.dispose()
          }
        })
      }
    },
    models(on) {
      models = on
      if (state) refresh(state, view, era)
    },
    shuffle() {
      decks.forEach((a, i) => {
        const j = i % 4,
          base = (a.userData.base ??= a.position.y)
        animate(860, (u) => {
          const f = Math.sin(u * Math.PI)
          a.position.x = (j % 2 ? 1 : -1) * f * 0.59 * Math.sin(u * 3 * Math.PI)
          a.position.y = base + f * (0.21 + (4 - j) * 0.078)
          a.rotation.y = (j - 1.5) * 0.24 * f
          a.rotation.z = 0.17 * Math.sin(u * Math.PI * 4) * f
        })
      })
    },
    focus(i) {
      const p = pos(i)
      Object.assign(dest, { x: p.x * 0.42, z: p.z * 0.42, zoom: 1.21 })
    },
    async loadPawn(i, url) {
      const a = actors[i],
        replacement = await model(a.a, url, 1.05)
      a.m.removeFromParent()
      a.m = replacement
      dirty = 5
    },
  }
}
