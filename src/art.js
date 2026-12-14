// The same candy-colored sprites are used in the picker and on the field.
export const palette = [
  ['Aqua', '#adffff', '#19f6ff', '#02bde9', '#0567c8'],
  ['Rose', '#ffb6d2', '#ff528d', '#fb2364', '#b70a57'],
  ['Mango', '#fff8a1', '#ffdd37', '#ff9807', '#dd5507'],
  ['Grape', '#f2c5ff', '#c582ff', '#9743ff', '#5721bf'],
  ['Lime', '#e8ff9d', '#a4fa34', '#59da13', '#199943'],
  ['Azure', '#c6e7ff', '#59b7ff', '#3573fc', '#223dc6'],
]

function sprite(size, paint) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const c = canvas.getContext('2d')
  c.translate(size / 2, size / 2)
  c.scale(size / 2, size / 2)
  paint(c)
  // Pre-filter smaller sprites once so rotation stays smooth when zoomed out.
  let source = canvas
  while (source.width >= 48) {
    const copy = document.createElement('canvas')
    copy.width = copy.height = source.width / 2
    copy.getContext('2d').drawImage(source, 0, 0, copy.width, copy.height)
    source.small = copy
    source = copy
  }
  return canvas
}

function disc(c, x, y, r, color) {
  c.fillStyle = color
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fill()
}

function oval(c, x, y, w, h, a, color) {
  c.fillStyle = color
  c.beginPath()
  c.ellipse(x, y, w, h, a, 0, Math.PI * 2)
  c.fill()
}

function shine(c, x, y, r, stops) {
  const g = c.createRadialGradient(x, y, 0, 0, 0, r)
  for (const [offset, color] of stops) g.addColorStop(offset, color)
  return g
}

function paintPath(c, path, color, stroke, width = 0.026) {
  const shape = new Path2D(path)
  c.fillStyle = color
  c.fill(shape)
  if (stroke) {
    c.strokeStyle = stroke
    c.lineWidth = width
    c.stroke(shape)
  }
}

function gradient(c, colors) {
  const g = c.createLinearGradient(0, -1, 0, 1)
  colors.forEach((color, j) => g.addColorStop(j / (colors.length - 1), color))
  return g
}

// Scutes are drawn in local coordinates, with the nose pointing right.
// Transparent edges allow adjacent plates to overlap around bends.
function scute(c, [, light, bright, base, dark], pattern) {
  disc(c, 0, 0, 1, '#020927')
  disc(c, 0, 0, 0.966, gradient(c, [bright, dark, base, bright, base, dark, bright]))
  disc(c, 0, 0, 0.88, gradient(c, [dark, base, bright, base, base, dark, dark]))
  const inlay = pattern === 0 ? light : bright
  for (const d of [-1, 1]) {
    c.save()
    c.scale(1, d)
    paintPath(
      c,
      'M-.9 0 Q-.67 .46 -.27 .79 Q.1 .9 .47 .65 V0Z',
      gradient(c, [dark, base, bright, base, dark]),
      dark,
      0.02,
    )
    paintPath(c, 'M-.68 .13 Q-.32 .74 .03 .69 L.39 .44 L.21 .1Z', dark + '99')
    paintPath(c, 'M-.43 .5 L-.08 .75 Q.18 .75 .36 .56 Q.06 .66 -.43 .5', inlay)
    oval(c, -0.1, 0.855, 0.13, 0.038, 0.03, light)
    c.restore()
  }
  paintPath(
    c,
    'M-.93 0 Q-.38 -.51 .1 -.48 L.55 0 L.1 .48 Q-.38 .51 -.93 0',
    gradient(c, [dark, bright, inlay, base, dark]),
    dark,
    0.042,
  )
  paintPath(c, 'M-.8 0 Q-.3 -.38 .06 -.41 L.29 -.22 L-.31 -.14Z', '#ffffff65')
  paintPath(c, 'M-.9 0 L-.12 .14 L.22 0 L-.13 .32Z', base + '9c')
  if (pattern === 0) paintPath(c, 'M-.61 0 L-.12 -.15 L.16 0 L-.12 .15Z', '#fff')
  oval(c, -0.16, -0.62, 0.15, 0.049, -0.1, '#ffffffba')
}

function dragon(c, [, light, bright, base, dark]) {
  c.scale(0.56, 0.56)
  // Swept cheek fins and a pair of ivory horns.
  for (const d of [-1, 1]) {
    c.save()
    c.scale(1, d)
    paintPath(
      c,
      'M-.1 .45 Q-.52 .98 -1.46 1.04 L-1.16 .63 L-1.55 .54 L-.77 .03Z',
      gradient(c, [bright, dark, base, bright, dark]),
      '#030f32',
      0.06,
    )
    paintPath(c, 'M-.3 .57 Q-.7 .81 -1.34 .96 L-1 .55Z', light)
    paintPath(c, 'M-.29 .22 Q-.89 .23 -1.56 .77 Q-1.13 -.13 -.5 -.15Z', dark, '#08173e', 0.04)
    paintPath(c, 'M-.48 .18 Q-1 .21 -1.48 .69 Q-.97 .08 -.48 .18', bright)
    c.restore()
  }
  c.scale(1.12, 0.945)
  disc(c, 0, 0, 1, '#061333')
  disc(
    c,
    0,
    0,
    0.956,
    shine(c, -0.36, -0.46, 0.99, [
      [0, light],
      [0.33, bright],
      [0.74, base],
      [0.96, dark],
      [1, bright],
    ]),
  )
  for (const d of [-1, 1]) {
    c.save()
    c.scale(1, d)
    paintPath(
      c,
      'M-.52 .32 Q-.99 .48 -1.2 1.17 Q-.83 .8 -.35 .77 Q-.16 .62 -.52 .32',
      '#ffe199',
      '#10204a',
      0.05,
    )
    paintPath(c, 'M-.46 .44 Q-.89 .56 -1.12 1.05 Q-.84 .7 -.47 .68Z', '#ffffee')
    paintPath(c, 'M-.63 .26 Q-.21 .11 .16 .23 L-.28 .78 Q-.7 .58 -.63 .26', dark)
    c.restore()
  }
  paintPath(c, 'M-.84 0 L-.47 -.27 L.03 0 L-.47 .27Z', dark)
  paintPath(c, 'M-.79 0 L-.48 -.19 L-.11 0 L-.48 .19Z', light)
  paintPath(c, 'M-.79 0 L-.11 0 L-.48 .19Z', bright)
  oval(c, 0.65, 0, 0.31, 0.44, 0, light + '8f')
  oval(c, 0.79, -0.16, 0.08, 0.044, 0.46, '#fff9')
}
const plates = palette.map((p) => [0, 1].map((pattern) => sprite(128, (c) => scute(c, p, pattern))))
const heads = palette.map((p) => sprite(320, (c) => dragon(c, p)))
const shade = sprite(96, (c) =>
  disc(
    c,
    0,
    0,
    1,
    shine(c, 0, 0, 1, [
      [0, '#010521cb'],
      [0.73, '#000621a0'],
      [1, '#00062200'],
    ]),
  ),
)
const glows = palette.map(([, , color]) =>
  sprite(96, (c) =>
    disc(
      c,
      0,
      0,
      1,
      shine(c, 0, 0, 1, [
        [0, color + 'cd'],
        [0.32, color + '6f'],
        [0.6, color + '20'],
        [1, color + '00'],
      ]),
    ),
  ),
)
const balls = palette.map((p, i) =>
  sprite(96, (c) => {
    c.drawImage(glows[i], -1, -1, 2, 2)
    c.scale(0.31, 0.31)
    disc(c, 0, 0, 1, p[3])
    disc(
      c,
      0,
      -0.03,
      0.88,
      shine(c, -0.32, -0.46, 0.93, [
        [0, '#fff'],
        [0.25, p[1]],
        [0.74, p[2]],
        [1, p[3]],
      ]),
    )
    disc(c, -0.25, -0.4, 0.22, '#fff9')
  }),
)
const eye = sprite(128, (c) => {
  disc(c, 0, 0, 1, '#041638')
  disc(
    c,
    0,
    0,
    0.89,
    shine(c, -0.2, -0.25, 0.9, [
      [0, '#fff'],
      [0.68, '#fff'],
      [1, '#c2e9ff'],
    ]),
  )
  disc(c, 0.19, 0, 0.66, '#0c3563')
  disc(c, 0.2, 0, 0.57, '#197cb3')
  disc(c, 0.24, 0, 0.49, '#070829')
  disc(c, 0.08, -0.23, 0.17, 'white')
  disc(c, 0.44, 0.14, 0.079, '#c5fdff')
})

function stamp(c, img, x, y, r, pixelScale = 1) {
  const diameter = r * 2 * pixelScale
  while (img.small && img.small.width >= diameter * 0.86) img = img.small
  c.drawImage(img, x - r, y - r, r * 2, r * 2)
}

export function pellet(c, f, t) {
  const size = (f.size || (f.value === 3 ? 8.5 : 5.4)) * (1 + 0.075 * Math.sin(t * 3 + f.x))
  stamp(c, balls[f.color], f.x, f.y, size / 0.31)
}

export const powers = {
  magnet: ['Magnet', 1],
  double: ['Double growth', 2],
  ghost: ['Ghost', 3],
}
export function powerIcon(c, type, x, y, r, t) {
  const i = powers[type][1]
  const [, light, bright, base, dark] = palette[i]
  c.save()
  c.translate(x, y)
  c.scale(r, r)
  stamp(c, glows[i], 0, 0, 2.9)
  c.strokeStyle = bright
  c.lineWidth = 0.04
  c.beginPath()
  c.arc(0, 0, 1.28 + 0.085 * Math.cos(t * 3), 0, 2 * Math.PI)
  c.stroke()
  disc(c, 0, 0, 1, light)
  disc(
    c,
    0,
    0,
    0.9,
    shine(c, -0.1, -0.6, 1, [
      [0, bright],
      [0.72, base],
      [1, dark],
    ]),
  )
  c.fillStyle = '#fff'
  if (type === 'double') {
    c.fillStyle = '#5c2a01'
    c.scale(0.01, 0.01)
    c.font = '700 99px "Fredoka Variable", sans-serif'
    c.textAlign = 'center'
    c.fillText('2×', 0, 33)
  } else if (type === 'magnet') {
    c.rotate(0.6)
    c.lineWidth = 0.29
    c.strokeStyle = 'white'
    c.beginPath()
    c.moveTo(-0.4, -0.48)
    c.lineTo(-0.4, 0.09)
    c.arc(0, 0.09, 0.4, Math.PI, 0, true)
    c.lineTo(0.4, -0.48)
    c.stroke()
    c.fillStyle = '#76274d'
    for (const d of [-1, 1]) c.fillRect(d * 0.4 - 0.15, -0.32, 0.3, 0.07)
  } else {
    c.beginPath()
    c.arc(0, -0.1, 0.5, Math.PI, Math.PI * 2)
    c.lineTo(0.5, 0.55)
    for (let j = 1; j <= 6; j++) c.lineTo(0.5 - j / 6, j % 2 ? 0.38 : 0.55)
    c.fill()
    for (const d of [-1, 1]) disc(c, d * 0.19, -0.07, 0.095, dark)
  }
  c.restore()
}

function face(c, x, y, r, angle, i, t, hero, pixelScale) {
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  c.scale(r, r)
  if (hero || Math.sin(4 * t + i) > 0.3) {
    c.lineWidth = 0.105
    c.strokeStyle = '#ff3b65'
    c.lineJoin = c.lineCap = 'round'
    const flick = 0.06 * Math.sin(t * 10)
    c.beginPath()
    c.moveTo(0.84, 0)
    c.quadraticCurveTo(1.12, flick * 2, 1.32, flick)
    c.lineTo(1.51, flick - 0.12)
    c.moveTo(1.32, flick)
    c.lineTo(1.51, flick + 0.12)
    c.stroke()
  }
  pixelScale *= r
  stamp(c, heads[i], 0, 0, 1 / 0.56, pixelScale)
  const blink = Math.pow(Math.max(0, Math.cos(1.53 * t + i)), 180)
  for (const d of [-1, 1]) {
    c.save()
    c.translate(0.185, d * 0.511)
    c.scale(1, 1 - 0.92 * blink)
    stamp(c, eye, 0, 0, 0.437, pixelScale)
    c.restore()
    oval(c, 0.78, d * 0.12, 0.066, 0.043, d * 0.35, '#07163baf')
  }

  c.restore()
}

// Walk backwards along the path and interpolate evenly spaced segments from
// the head. No segment jumps when a sample enters or leaves the path.
export function snakeArt(c, s, t, hero = false) {
  const { x, y, path, color: i, angle, radius: r } = s
  const m = c.getTransform()
  const pixelScale = Math.hypot(m.a, m.b)
  const segments = []
  let px = x,
    py = y,
    offset = r * 1.08
  for (let n = path.length - 1; n >= 0; n--) {
    const p = path[n],
      dx = p.x - px,
      dy = p.y - py
    const d = Math.sqrt(dx * dx + dy * dy)
    while (offset <= d) {
      segments.push(px + (dx * offset) / d, py + (dy * offset) / d)
      offset += r * 0.59
    }
    offset -= d
    px = p.x
    py = p.y
  }
  const boost = s.boost || s.effects?.magnet > 0
  if (s.effects?.ghost > 0) c.globalAlpha = 0.54
  const taper = (j) => Math.min(1, 0.26 + (segments.length - j) * 0.052)
  for (let j = 0; j < segments.length; j += 4) {
    const size = r * taper(j)
    stamp(c, shade, segments[j], segments[j + 1] + 0.15 * size, size * 1.4)
    stamp(c, glows[i], segments[j], segments[j + 1], size * (boost ? 2.6 : 1.55))
  }
  stamp(c, shade, x, y + r * 0.22, r * 1.65)
  for (let j = segments.length - 2; j >= 0; j -= 2) {
    const dx = (segments[j - 2] ?? x) - (segments[j + 2] ?? segments[j])
    const dy = (segments[j - 1] ?? y) - (segments[j + 3] ?? segments[j + 1])
    c.save()
    c.translate(segments[j], segments[j + 1])
    c.rotate(Math.atan2(dy, dx))
    stamp(c, plates[i][j % 6 === 0 ? 0 : 1], 0, 0, r * taper(j), pixelScale)
    c.restore()
  }
  face(c, x, y, 1.24 * r, angle, i, t, hero, pixelScale)
  c.globalAlpha = 1
}
