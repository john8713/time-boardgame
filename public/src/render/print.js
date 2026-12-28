import * as T from '../../vendor/three.js'
export const colors = ['#159d98', '#df5144', '#9160d0', '#efa51e']
export const inks = ['#a93830', '#be8022', '#256693', '#764985', '#22795c']
const gold = '#e4bb71',
  navy = '#12273a'
function ink(w, h, paint, grain = 0) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  const c = el.getContext('2d')
  c.translate(w / 2, h / 2)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  const ring = (r, width = 2, color = gold, n = 0) => {
    c.beginPath()
    if (n)
      for (let i = 0; i < n; i++)
        c.lineTo(r * Math.cos((i * Math.PI * 2) / n), r * Math.sin((i * Math.PI * 2) / n))
    else c.arc(0, 0, r, 0, Math.PI * 2)
    c.closePath()
    c.strokeStyle = color
    c.lineWidth = width
    c.stroke()
  }
  const text = (s, x, y, size, color = gold, font = 'Georgia') => {
    c.fillStyle = color
    c.font = 'bold ' + size + 'px ' + font
    c.fillText(s, x, y)
  }
  const fill = (s) => {
    c.fillStyle = s
    c.fillRect(-w / 2, -h / 2, w, h)
  }
  const ticks = (n, r, end, big = 5, d = 1, color = gold) => {
    c.save()
    for (let i = 0; i < n; i++) {
      c.fillStyle = color
      c.fillRect(-d / 2, -r, i % big ? d : 2 * d, i % big ? end * 0.48 : end)
      c.rotate((2 * Math.PI) / n)
    }
    c.restore()
  }
  paint(c, ring, text, fill, ticks)
  if (grain) {
    const px = c.getImageData(0, 0, w, h)
    for (let i = 0; i < px.data.length; i += 4) {
      const a = grain * (Math.random() - 0.5)
      for (let k = 0; k < 3; k++) px.data[i + k] += a
    }
    c.putImageData(px, 0, 0)
  }
  const t = new T.CanvasTexture(el)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 8
  return t
}
export const dial = () =>
  ink(
    2048,
    2048,
    (c, ring, text, fill, ticks) => {
      const bg = c.createRadialGradient(0, 0, 50, 0, 0, 1040)
      bg.addColorStop(0, '#266071')
      bg.addColorStop(0.78, '#12293f')
      bg.addColorStop(0.94, '#172f43')
      bg.addColorStop(1, '#0b1828')
      fill(bg)
      for (let i = 0; i < 1800; i++) {
        c.fillStyle = i % 5 ? '#fdf5c77a' : gold
        c.fillRect(
          (Math.random() - 0.5) * 2048,
          (Math.random() - 0.5) * 2048,
          Math.random() * 4,
          Math.random() * 4,
        )
      }
      for (let i = 0; i < 12; i++) {
        c.save()
        c.translate(0, -410)
        ring(412, 2, '#deba7355')
        ring(531, 1, '#deba7344')
        c.restore()
        c.rotate(Math.PI / 6)
      }
      for (let r of [1005, 988, 977, 925, 914, 838, 826, 797, 780, 520, 293])
        ring(r, [1005, 925, 826].includes(r) ? 6 : 2)
      ticks(240, 973, 45, 5, 2.5)
      ticks(120, 815, 28, 5, 2)
      const romans = 'XII I II III IV V VI VII VIII IX X XI'.split(' ')
      for (let i = 0; i < 12; i++) {
        text(romans[i], 0, -873, 62, '#ffdb91')
        c.rotate(Math.PI / 12)
        text('✦', 0, -875, 42)
        for (let j of [-155, -115, -76, 76, 115, 155]) text('·', j, -875 + (j * j) / 1750, 32)
        c.rotate(Math.PI / 12)
      }
    },
    18,
  )
export const face = (name, stamp) =>
  ink(
    512,
    512,
    (c, r, t, fill, ticks) => {
      fill('#1a3c53')
      r(247, 5, gold, 6)
      r(236, 3, '#eddcb8', 6)
      c.fillStyle = '#183648'
      c.fill()
      r(226, 2, gold, 6)
      r(184)
      r(164)
      r(120)
      ticks(60, 184, 19, 5, 2)
      for (let i = 0; i < 8; i++) {
        t('✦', 0, -144, 25)
        c.rotate(Math.PI / 4)
      }
      t('✧', 0, 0, 128)
      c.fillStyle = '#102637'
      c.fillRect(-126, 109, 252, 67)
      t(name, 0, 145, 43, '#ffe6a3', 'Title')
      if (stamp) t(stamp, 0, -147, 29, '#ffe6a3', 'Title')
    },
    17,
  )
export const dieFace = (n) =>
  ink(192, 192, (c, r, t, fill) => {
    fill('#fff1cb')
    for (let [i, j] of [
      [[0, 0]],
      [
        [-1, -1],
        [1, 1],
      ],
      [
        [-1, -1],
        [0, 0],
        [1, 1],
      ],
      [
        [-1, -1],
        [1, 1],
        [-1, 1],
        [1, -1],
      ],
      [
        [-1, -1],
        [1, 1],
        [0, 0],
        [-1, 1],
        [1, -1],
      ],
      [
        [-1, -1],
        [1, 1],
        [-1, 1],
        [1, -1],
        [1, 0],
        [-1, 0],
      ],
    ][n - 1]) {
      c.beginPath()
      c.arc(i * 51, j * 51, n === 1 ? 25 : 15, 0, 7)
      c.fillStyle = n === 1 ? '#ad2320' : navy
      c.fill()
    }
  })
export const medal = (n, color) =>
  ink(256, 256, (c, r, t, fill, ticks) => {
    fill(color || '#dfa645')
    const fg = color ? '#fff5cb' : '#754514'
    r(120, 6, fg)
    r(91, 3, fg)
    ticks(48, 116, 21, 4, 3, fg)
    if (color) {
      c.fillStyle = '#fff7e5'
      c.beginPath()
      c.arc(0, 0, 87, 0, Math.PI * 2)
      c.fill()
      t(n, 0, 5, n >= 10 ? 101 : 127, navy, 'Arial')
    } else t(n, 0, 7, 115, fg)
  })
export const shadowMap = () =>
  ink(128, 128, (c, r, t, fill) => {
    const gr = c.createRadialGradient(0, 0, 0, 0, 0, 64)
    gr.addColorStop(0, '#150902ef')
    gr.addColorStop(0.54, '#150902ac')
    gr.addColorStop(1, '#15090200')
    fill(gr)
  })
