import * as T from '../../vendor/three.js'
import { shadowMap, colors, medal } from './print.js'
const store = new Map()
function cached(k, f) {
  if (!store.has(k)) store.set(k, f())
  return store.get(k)
}
export function paint(color, m = 0, r = 0.55) {
  if (color.isMaterial) return color
  if (color.isTexture) return new T.MeshStandardMaterial({ map: color, metalness: m, roughness: r })
  return cached(
    [color, m, r].join(),
    () => new T.MeshStandardMaterial({ color, metalness: m, roughness: r }),
  )
}
export const gold = paint('#edb257', 0.72, 0.32),
  rim = paint('#b67632', 0.68, 0.38),
  oak = paint('#362131'),
  blue = paint('#142c42')
export function put(parent, obj, x = 0, y = 0, z = 0) {
  parent.add(obj)
  obj.position.set(x, y, z)
  return obj
}
export function group(parent, ...xyz) {
  return put(parent, new T.Group(), ...xyz)
}
export function mesh(parent, geo, mat, ...xyz) {
  const obj = put(parent, new T.Mesh(geo, Array.isArray(mat) ? mat : paint(mat)), ...xyz)
  obj.receiveShadow = obj.castShadow = true
  return obj
}
export function box(p, w, h, d, mat, x = 0, y = 0, z = 0, r = 0.034) {
  return mesh(
    p,
    cached('b' + [w, h, d, r], () => new T.RoundedBoxGeometry(w, h, d, 2, r)),
    mat,
    x,
    y,
    z,
  )
}
export function drum(p, a, b, h, mat, y, n = 64, x = 0, z = 0) {
  return mesh(
    p,
    cached('c' + [a, b, h, n], () => new T.CylinderGeometry(a, b, h, n)),
    mat,
    x,
    y,
    z,
  )
}
export function top(p, r, y, mat, n = 96) {
  const geo = cached('t' + [r, n], () => new T.CircleGeometry(r, n).rotateX(-Math.PI / 2))
  const m = mesh(p, geo, mat, 0, y, 0)
  m.castShadow = false
  return m
}
export function sheet(p, w, d, y, mat) {
  const obj = mesh(
    p,
    cached('s' + [w, d], () => new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2)),
    mat,
    0,
    y,
    0,
  )
  obj.castShadow = false
  return obj
}
export function shadow(p, w, d, y = 0.012, opacity = 0.8) {
  const a = sheet(
    p,
    w,
    d,
    y,
    cached(
      'shadow' + opacity,
      () => new T.MeshBasicMaterial({ map: shadowMap(), transparent: true, depthWrite: false, opacity }),
    ),
  )
  a.receiveShadow = false
  return a
}
export function hex(p, r, mat, center, reverse) {
  const edge = paint('#8e6645', 0.02, 0.79)
  drum(p, r, r - 0.025, 0.025, edge, 0.014, 6).rotation.y = Math.PI / 6
  drum(p, r, r, 0.079, center ? rim : paint('#c8ac7b', 0, 0.8), 0.065, 6).rotation.y = Math.PI / 6
  drum(p, r - 0.022, r, 0.021, center ? gold : edge, 0.115, 6).rotation.y = Math.PI / 6
  if (center) top(p, r - 0.022, 0.127, mat, 6)
  else {
    const geometry = cached('printedHex' + r, () => {
      const geo = new T.CircleGeometry(r - 0.022, 6).rotateX(-Math.PI / 2)
      const uv = geo.attributes.uv
      for (let i = 0; i < uv.count; i++) uv.setY(i, 0.5 + ((uv.getY(i) - 0.5) * 2) / Math.sqrt(3))
      return geo
    })
    const front = mesh(p, geometry, mat, 0, 0.127, 0)
    front.castShadow = false
    const back = mesh(p, geometry, reverse, 0, 0.001, 0)
    back.rotation.x = Math.PI
    back.castShadow = false
  }
  shadow(p, r * 2.7, r * 2.7, 0.002)
}
export function pawn(parent, id) {
  const p = group(parent)
  const shape = [
    [0, 0],
    [0.24, 0],
    [0.276, 0.02],
    [0.286, 0.052],
    [0.285, 0.09],
    [0.27, 0.112],
    [0.245, 0.12],
    [0.25, 0.165],
    [0.213, 0.21],
    [0.158, 0.255],
    [0.117, 0.4],
    [0.118, 0.475],
    [0.148, 0.53],
    [0.181, 0.545],
    [0.183, 0.59],
    [0.114, 0.625],
    [0.114, 0.66],
    [0, 0.68],
  ]
  const mat = paint(colors[id], 0.06, 0.26)
  mesh(
    p,
    cached(
      'pawn',
      () =>
        new T.LatheGeometry(
          shape.map((q) => new T.Vector2(...q)),
          40,
        ),
    ),
    mat,
  )
  mesh(
    p,
    cached('sphere', () => new T.SphereGeometry(0.197, 32, 18)),
    mat,
    0,
    0.777,
    0,
  )
  drum(p, 0.183, 0.185, 0.042, gold, 0.565, 40)
  drum(p, 0.28, 0.28, 0.033, gold, 0.106, 40)
  drum(p, 0.239, 0.256, 0.018, mat, 0.019, 40)
  drum(p, 0.05, 0.075, 0.057, gold, 0.98, 24)
  return p
}
export function coin(p, n, x, y, z, color) {
  const a = group(p, x, y, z)
  const mat = color ? paint(color, 0.1, 0.34) : gold
  drum(a, 0.31, 0.28, 0.04, mat, 0.02, 40)
  drum(a, 0.31, 0.31, 0.065, mat, 0.065, 40)
  drum(a, 0.284, 0.31, 0.025, mat, 0.11, 40)
  top(
    a,
    0.282,
    0.124,
    cached('m' + n + color, () => paint(medal(n, color), color ? 0.08 : 0.52, 0.36)),
    40,
  )
  return a
}
export function landmark(parent, id) {
  const k = id % 5,
    v = Math.floor(id / 5) % 4
  const p = group(parent, 0, 0.268, -0.15)
  p.rotation.y = v % 2 ? -0.38 : 0.4
  shadow(p, 1.92, 1.37, 0.006, 0.69)
  const stone = '#e8cf9e',
    coal = '#353b4a',
    roof = ['#a32c25', '#e49624', '#2773a1', '#78439b', '#227454'][k]
  const tree = (x, z, h) => {
    drum(p, 0.065, 0.08, 0.27, '#633224', 0.14, 8, x, z)
    for (let i = 0; i < 3; i++)
      drum(
        p,
        0.018,
        h * (0.32 - 0.047 * i),
        h * 0.49,
        ['#225c47', '#317961', '#4c9366'][i],
        h * (0.36 + 0.21 * i),
        9,
        x,
        z,
      )
  }
  const tower = (x, z, h, r = 0.18) => {
    drum(p, r, r, h, stone, h / 2, 8, x, z)
    drum(p, r * 1.16, r * 1.16, 0.07, gold, h, 8, x, z)
    drum(p, 0.013, r * 1.36, 0.38, roof, h + 0.22, 8, x, z)
    box(p, 0.055, 0.15, 0.04, coal, x, h - 0.15, z + r, 0.008)
  }
  if (k === 4) {
    drum(p, 0.62, 0.66, 0.09, '#7ba166', 0.054, 10)
    if (v > 0) drum(p, 0.31, 0.4, 0.07, '#45969b', 0.088, 12, 0.15, 0.12)
    tree(-0.37, -0.06, 0.73)
    tree(0.05, -0.24, 1.05)
    tree(0.37, 0.09, 0.67)
    tree(-0.13, 0.24, 0.55)
  } else if (k === 2) {
    for (let [i, j, h] of [
      [-0.33, 0.03, 0.75],
      [0, -0.2, 1.04],
      [0.32, 0.12, 0.52],
      [0, 0.27, 0.38],
    ]) {
      box(p, 0.31, h, 0.31, roof, i, h / 2, j)
      for (let a = 0.13; a < h; a += 0.17) box(p, 0.33, 0.052, 0.33, '#98dcdf', i, a, j, 0.012)
      box(p, 0.33, 0.06, 0.33, stone, i, h, j)
    }
    drum(p, 0, 0.033, 0.33, gold, 1.215, 10, 0, -0.2)
  } else if (k === 3 || (k === 0 && v === 1)) {
    box(p, 0.84, 0.46, 0.6, stone, 0, 0.236, 0)
    box(p, 0.88, 0.12, 0.65, roof, 0, 0.51, 0)
    tower(-0.41, 0.19, 0.54)
    tower(0.41, 0.19, 0.54)
    tower(0, -0.14, 0.81, 0.234)
    box(p, 0.18, 0.28, 0.08, coal, 0, 0.14, 0.31)
  } else {
    box(p, 1.18, 0.09, 0.84, stone, 0, 0.05, 0)
    box(p, 1.07, 0.086, 0.75, '#c5a375', 0, 0.127, 0)
    box(p, 0.85, 0.44, 0.51, k === 0 ? '#a64436' : '#b87c34', 0, 0.36, -0.07)
    for (let i = -2; i <= 2; i++) drum(p, 0.054, 0.068, 0.43, stone, 0.369, 12, i * 0.21, 0.26)
    box(p, 1.11, 0.086, 0.81, stone, 0, 0.598, 0)
    if (k === 0 || v === 3) {
      drum(p, 0.03, 0.78, 0.42, roof, 0.84, 4).rotation.y = Math.PI / 4
      drum(p, 0.045, 0.045, 0.11, gold, 1.04, 12)
    } else {
      for (let i = 0; i < 7; i++)
        box(
          p,
          1.14,
          0.08,
          0.15,
          i % 2 ? stone : roof,
          0,
          0.72 - Math.abs(3 - i) * 0.05,
          (i - 3) * 0.12,
          0.015,
        )
      box(p, 1.06, 0.12, 0.23, roof, 0, 0.24, 0.4)
    }
  }
  p.scale.setScalar(0.92)
  return p
}
// Runtime replacement of a procedural piece. Coordinates are normalized at the base.
export async function model(parent, url, height = 1) {
  const { scene } = await new T.GLTFLoader().loadAsync(url)
  const b = new T.Box3().setFromObject(scene),
    size = b.getSize(new T.Vector3()),
    c = b.getCenter(new T.Vector3())
  if (!size.y) throw Error('모델의 높이가 없습니다.')
  scene.position.sub(new T.Vector3(c.x, b.min.y, c.z))
  const root = group(parent)
  root.add(scene)
  root.scale.setScalar(height / size.y)
  scene.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true
  })
  return root
}
