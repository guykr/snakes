import { gradient, oval } from './creatures.js'

export function sparkle(c, x, y, r, color) {
  c.fillStyle = color
  c.beginPath()
  c.moveTo(x, y - r)
  for (let i = 0; i < 4; i++)
    c.quadraticCurveTo(
      x,
      y,
      x + Math.cos((i * Math.PI) / 2) * r * 0.68,
      y + Math.sin((i * Math.PI) / 2) * r,
    )
  c.fill()
}

function kelp(c, x, y, size, shade, light) {
  c.save()
  c.translate(x, y)
  c.scale(size, size)
  for (let i = -3; i <= 3; i++) {
    c.save()
    c.rotate(i * 0.33)
    c.scale(1, 1 - Math.abs(i) * 0.1 - (i % 2 ? 0.23 : 0))
    c.fillStyle = gradient(c, -135, 0, light, shade)
    c.fill(new Path2D('M0 0C-60 -54 22 -72 -10 -140C50 -100 -18 -62 0 0'))
    c.fillStyle = '#bcffff2d'
    c.fill(new Path2D('M0 0C-43 -65 27 -72 -10 -140C23 -76 -58 -54 0 0'))
    c.restore()
  }
  c.restore()
}

function coral(c, x, y, size, color, shade) {
  c.save()
  c.translate(x, y)
  c.scale(size, size)
  c.lineCap = 'round'
  c.strokeStyle = gradient(c, -110, 0, color, shade)
  function branch(len, depth, sign) {
    c.lineWidth = 6 + depth * 3
    c.beginPath()
    c.moveTo(0, 0)
    c.quadraticCurveTo(sign * 6, -len * 0.68, 0, -len)
    c.stroke()
    if (!depth) return
    c.translate(0, -len)
    for (const side of [-1, 1]) {
      c.save()
      c.rotate(side * 0.51 + sign * 0.29)
      branch(len * (sign === side ? 0.71 : 0.87), depth - 1, side)
      c.restore()
    }
  }
  branch(43, 3, 1)
  c.restore()
}

const water = [
  ['#29edeb', '#078ac7', '#084da0', '#102966', '#071943'],
  ['#74f8de', '#09b7b1', '#09729d', '#073567', '#071735'],
  ['#9adeff', '#4584dc', '#43429f', '#272164', '#140f47'],
  ['#ffb7ae', '#d46295', '#7b3892', '#382371', '#1e103a'],
  ['#fcdb86', '#e18460', '#b3426f', '#5f2461', '#280f47'],
]

// Cache the detailed reef and sunbeams at the viewport's resolution.
export function backdrop(w, h, ratio, level) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(w * ratio)
  canvas.height = Math.ceil(h * ratio)
  const c = canvas.getContext('2d')
  c.scale(ratio, ratio)
  let seed = 288
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const palette = water[level - 1]
  c.fillStyle = gradient(c, 0, h, ...palette)
  c.fillRect(0, 0, w, h)
  const glow = c.createRadialGradient(w / 2, 0, 0, w / 2, 0, w * 0.68)
  glow.addColorStop(0, '#ccffff55')
  glow.addColorStop(1, '#00124544')
  c.fillStyle = glow
  c.fillRect(0, 0, w, h)
  for (let i = 0; i < 28; i++) {
    const x = random() * w
    const width = (0.01 + random() * 0.062) * w
    const slope = (x - w * 0.68) * 0.75
    c.fillStyle = gradient(c, 0, h * 0.76, '#daffff21', '#daffff00')
    c.beginPath()
    c.moveTo(x, 0)
    c.lineTo(x + width, 0)
    c.lineTo(x + slope + width * 1.6, h * 0.8)
    c.lineTo(x + slope, h * 0.8)
    c.fill()
  }
  for (let i = 0; i < 90; i++)
    oval(c, random() * w, random() ** 3 * h * 0.075, random() * w * 0.08, random() * 5, '#e4ffff25')
  for (let i = 0; i < (w * h) / 3100; i++) {
    const r = random() ** 5 * 7 + 0.8
    oval(c, random() * w, random() * h, r, r, r > 3 ? '#b4ffff0c' : '#c2ffff57')
  }
  const s = Math.min(w / 1100, h / 700)
  // Distant shoals.
  for (let i = 0; i < 5; i++) {
    c.save()
    c.translate(w * [0.06, 0.86, 0.25, 0.77, 0.43][i], h * [0.37, 0.33, 0.64, 0.61, 0.86][i])
    c.scale(i % 2 ? -s : s, s)
    for (let j = 0; j < 8; j++) {
      const x = random() * 130,
        y = random() * 70,
        r = 3 + random() * 9
      c.fillStyle = '#042b6340'
      c.beginPath()
      c.moveTo(x - r * 1.2, y - r * 0.55)
      c.quadraticCurveTo(x, y + r * 0.85, x + r, y)
      c.quadraticCurveTo(x, y - r * 0.85, x - r * 1.2, y + r * 0.55)
      c.fill()
    }
    c.restore()
  }
  for (let layer = 0; layer < 3; layer++) {
    c.fillStyle = palette[4]
    c.globalAlpha = 0.24 + 0.22 * layer
    for (let i = 0; i < 65; i++) {
      const x = random() * w
      const y = h * (0.9 - (Math.abs(x / w - 0.5) * 2) ** 3 * 0.34 + layer * 0.1 + random() * 0.26)
      oval(c, x, y, w * 0.076, h * 0.19, palette[4])
      if (i % 3 === 0) kelp(c, x, y - h * 0.13, s * random(), palette[4], palette[4])
    }
  }
  c.globalAlpha = 1
  const unit = Math.min(h / 720, w / 770)
  for (const side of [-1, 1]) {
    c.save()
    c.translate(side === 1 ? 0 : w, h)
    c.scale(unit * side, unit)
    if (side === -1) c.translate(0, 20)
    kelp(c, 20, -100, 1.65, '#06296b', '#13afaf')
    kelp(c, 100, -12, 1.4, '#14205e', '#594adc')
    coral(c, 118, -25, side > 0 ? 1.25 : 1.65, '#ff839f', '#a3268c')
    kelp(c, 210, 15, 1.1, '#0648ac', '#1ac7b8')
    coral(c, 270, 8, 0.76, '#ffbe6e', '#e65585')
    kelp(c, 40, 16, 1.25, '#09235c', '#07a6b0')
    for (let i = 0; i < 15; i++) {
      const x = random() * 380
      oval(
        c,
        x,
        x * 0.29 - 10 + random() * 26,
        95,
        55,
        gradient(c, x * 0.29 - 70, 50, '#183476', '#060f36'),
      )
    }
    kelp(c, 135, 58, 1, '#111448', '#4053aa')
    c.restore()
  }
  return canvas
}
