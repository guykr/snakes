import { DROP_LIFETIME, SPACE, taper } from './world.js'
export const DEATH_DURATION = 0.86
const WAVE_DURATION = 0.58 // Fraction of the animation to travel to the tail.
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
// The same candy-colored sprites are used in the picker and on the field.
export const drainColor = '#e5a5ff'
export const edibleColor = '#bcff48'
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
  while (source.width >= 12) {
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
const balls = palette.map(([, light, bright, base]) =>
  sprite(192, (c) => {
    c.scale(0.3, 0.3)
    disc(c, 0, 0, 3.33, shine(c, 0, 0, 3.33, [
      [0, light],
      [0.22, bright + 'd9'],
      [0.39, base + '70'],
      [0.65, bright + '24'],
      [1, bright + '00'],
    ]))
    disc(
      c,
      0,
      0,
      1.14,
      shine(c, -0.19, -0.26, 1.14, [
        [0, '#ffffff'],
        [0.26, light],
        [0.62, bright],
        [0.8, base + 'd9'],
        [1, base + '00'],
      ]),
    )
    oval(c, -0.28, -0.36, 0.29, 0.18, -0.63, '#ffffffbd')
  }),
)
function stamp(c, img, x, y, r, pixelScale = 1) {
  const diameter = r * 2 * pixelScale
  while (img.small && img.small.width >= diameter * 0.86) img = img.small
  c.drawImage(img, x - r, y - r, r * 2, r * 2)
}

export function pellet(c, f, t, pixelScale = 1) {
  const pulse = Math.sin(t * 3 + (f.x + f.y) * 0.014)
  let size = f.size ? f.size * (1 + 0.035 * pulse) : (f.value > 1 ? 8.5 : 6) * (1 + 0.075 * pulse)
  if (f.fromHead !== undefined && f.expires - t > DROP_LIFETIME - DEATH_DURATION && !reducedMotion.matches) {
    const age = (t - (f.expires - DROP_LIFETIME)) / DEATH_DURATION - WAVE_DURATION * f.fromHead
    // Pop out as the skin retracts, then settle to the edible radius.
    if (age <= 0) return
    if (age < 0.32) size *= Math.min(1, age / 0.15) + 0.17 * Math.sin(Math.PI * age / 0.32)
  }
  stamp(c, balls[f.color], f.x, f.y, size / 0.3, pixelScale)
}

// Both symbols are baked once. The solid rim is the contact boundary.
const repeller = sprite(256, (c) => {
  c.drawImage(glows[0], -1, -1, 2, 2)
  c.scale(0.55, 0.55)
  disc(c, 0, 0, 1.04, '#021330')
  disc(c, 0, 0, 1, '#beffff')
  disc(c, 0, 0, 0.92, '#00e9ff')
  disc(c, 0, 0, 0.83, '#0477c0')
  disc(c, 0, 0, 0.76, shine(c, 0, 0.52, 0.8, [
    [0, '#03d4ef'], [0.55, '#035799'], [1, '#071443'],
  ]))
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.strokeStyle = '#e2ffff'
  c.lineWidth = 0.13
  for (const y of [-0.14, 0.27]) {
    c.beginPath()
    c.moveTo(-0.37, y + 0.09)
    c.lineTo(0, y - 0.18)
    c.lineTo(0.37, y + 0.09)
    c.stroke()
  }
  for (let i = 0; i < 4; i++) {
    c.rotate(Math.PI / 2)
    disc(c, 0, -0.875, 0.07, 'white')
  }
})

const spikes = sprite(256, (c) => {
  c.scale(0.55, 0.55)
  disc(c, 0, 0, 1.8, shine(c, 0, 0, 1.8, [
    [0, '#ff2600'], [0.43, '#ff302691'], [1, '#ff172600'],
  ]))
  c.lineJoin = 'round'
  for (let i = 0; i < 12; i++) {
    c.rotate(Math.PI / 6)
    c.beginPath()
    c.moveTo(-0.2, -0.54)
    c.lineTo(0, -1.04)
    c.lineTo(0.2, -0.54)
    c.closePath()
    c.strokeStyle = '#410825'
    c.lineWidth = 0.08
    c.stroke()
    c.fillStyle = '#ff512f'
    c.fill()
    c.beginPath()
    c.moveTo(-0.16, -0.56)
    c.lineTo(0, -1.04)
    c.lineTo(0.02, -0.54)
    c.fillStyle = '#ffe0ab'
    c.fill()
  }
  disc(c, 0, 0, 0.68, '#ff3520')
  disc(c, 0, 0, 0.60, '#ffa452')
  disc(c, 0, 0, 0.55, '#420827')
  disc(c, 0, -0.06, 0.37, '#fff0d6')
  c.fillRect(-0.23, 0.12, 0.46, 0.25)
  for (const side of [-1, 1]) {
    oval(c, side * 0.16, 0, 0.12, 0.1, -0.4 * side, '#430421')
    c.fillRect(side * 0.08 - 0.023, 0.26, 0.046, 0.13)
  }
})

export function obstacleArt(c, o, t, scale) {
  const lift = o.type === 'repeller'
  stamp(c, lift ? repeller : spikes, o.x, o.y, o.radius / 0.55, scale)
  if (lift && !reducedMotion.matches) {
    const u = t % 1
    c.beginPath()
    c.arc(o.x, o.y, o.radius * (1 + 0.52 * u), 0, Math.PI * 2)
    c.lineWidth = o.radius * 0.06
    c.strokeStyle = 'rgba(110,255,255,' + (1 - u) * 0.85 + ')'
    c.stroke()
  }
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
  powerGlyph(c, type, dark, 2)
  c.restore()
}

function powerGlyph(c, type, dark, multiplier) {
  c.fillStyle = '#fff'
  if (type === 'double') {
    c.fillStyle = '#5c2a01'
    c.scale(0.01, 0.01)
    c.font = '700 99px "Fredoka Variable", sans-serif'
    c.textAlign = 'center'
    c.fillText(multiplier + '×', 0, 33)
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
}

// The neck badges have a dark bezel instead of a pickup's floating ring.
// Cache each symbol once, including the three possible Growth strengths.
const badges = new Map()
function powerBadge(type, multiplier) {
  const key = type === 'double' ? multiplier : type
  if (!badges.has(key)) {
    const [, light, bright, base, dark] = palette[powers[type][1]]
    const badge = sprite(128, (c) => {
      disc(c, 0, 0, 1, '#040b26')
      disc(c, 0, 0, 0.89, light)
      disc(c, 0, 0, 0.79, shine(c, -0.15, -0.45, 0.82, [
        [0, bright],
        [0.68, base],
        [1, dark],
      ]))
      c.scale(1.03, 1.03)
      powerGlyph(c, type, dark, multiplier)
    })
    badges.set(key, badge)
  }
  return badges.get(key)
}

const warningSeconds = 3
const powerTypes = Object.keys(powers)

function powerAlpha(left) {
  return left <= warningSeconds && !reducedMotion.matches
    ? 0.61 + 0.39 * Math.cos(4 * Math.PI * left)
    : 1
}

// Fixed-distance samples keep effects attached through turns and dives
// without walking the full length of a giant.
function neckPoint(s, distance, size, dive) {
  const path = s.path
  const last = path.at(-1)
  const lead = Math.hypot(s.x - last.x, s.y - last.y)
  const index = path.length - 1 - (distance - lead) / SPACE
  if (index < 0 || index >= path.length - 1) return null
  const j = Math.floor(index)
  const a = path[j]
  const b = path[j + 1]
  const scale = dive ? dive.scaleAt(distance) : 1
  return {
    x: s.x + (a.x + (b.x - a.x) * (index - j) - s.x) * scale,
    y: s.y + (a.y + (b.y - a.y) * (index - j) - s.y) * scale,
    nx: (a.y - b.y) / SPACE,
    ny: (b.x - a.x) / SPACE,
    radius: size * scale,
  }
}

function neonStroke(c, width, color, core) {
  c.lineWidth = width
  c.strokeStyle = color
  c.stroke()
  c.lineWidth = width * 0.38
  c.strokeStyle = core
  c.stroke()
}

function magnetStreams(c, s, t, r) {
  c.save()
  c.translate(s.x, s.y)
  c.scale(r, r)
  const reach = 2.8 + 0.8 * s.magnetMultiplier
  for (let i = 0; i < 8; i++) {
    const u = (t * 1.25 + i * 0.375) % 1
    const a = i * Math.PI / 4 + t * 0.8 + u * u
    const d = 1.12 + reach * (1 - u)
    const x = d * Math.cos(a), y = d * Math.sin(a)
    c.globalAlpha = powerAlpha(s.effects.magnet) * Math.sin(Math.PI * u)
    c.beginPath()
    c.moveTo(x, y)
    c.quadraticCurveTo(
      (d + 0.42) * Math.cos(a - 0.17), (d + 0.42) * Math.sin(a - 0.17),
      (d + 0.94) * Math.cos(a - 0.23), (d + 0.94) * Math.sin(a - 0.23),
    )
    neonStroke(c, 0.15, '#ff247fc9', '#ffcaec')
    stamp(c, glows[1], x, y, 0.76, r)
    disc(c, x, y, 0.13, '#fff4fd')
  }
  c.restore()
}

function growthWaves(c, s, t, dive) {
  const count = 1 + Math.log2(s.growthMultiplier)
  for (let i = 0; i < count; i++) {
    const u = (t * 0.8 + i / count) % 1
    const p = neckPoint(s, (1.2 + 10 * u) * s.radius, s.radius, dive)
    if (!p) continue
    c.save()
    c.globalAlpha = powerAlpha(s.effects.double) * Math.sin(u * Math.PI)
    const x = p.nx * p.radius, y = p.ny * p.radius
    c.transform(x, y, -y, x, p.x, p.y)
    c.beginPath()
    c.moveTo(-1, -0.23)
    c.quadraticCurveTo(0, 0.7, 1, -0.23)
    neonStroke(c, 0.31, '#ff9e07b8', '#fffcaf')
    for (const side of [-1, 1]) {
      const at = side * (1.08 + 0.88 * u)
      stamp(c, glows[2], at, 0, 0.88, p.radius)
      c.fillStyle = '#fffba6'
      c.fillRect(at - 0.26, -0.07, 0.52, 0.14)
      c.fillRect(at - 0.07, -0.26, 0.14, 0.52)
    }
    c.restore()
  }
}

function ghostTrails(c, s, t, dive) {
  const phase = t * 7
  c.globalAlpha = powerAlpha(s.effects.ghost)
  for (const side of [-1, 1]) {
    c.beginPath()
    for (let j = 0; j <= 24; j++) {
      const u = j / 24
      const p = neckPoint(s, (0.6 + 10 * u) * s.radius, s.radius, dive)
      if (!p) break
      const swell = Math.sin(phase - 10 * u + side)
      const offset = side * p.radius * (1.22 + u * (0.48 + 0.38 * swell))
      const x = p.x + p.nx * offset, y = p.y + p.ny * offset
      c.lineTo(x, y)
      if (j % 3 === 0) stamp(c, glows[3], x, y, p.radius * (0.96 + 0.34 * swell))
    }
    neonStroke(c, s.radius * (s.boost ? 0.34 : 0.2), '#a449ffe0', s.boost ? '#fff' : '#f6c5ff')
  }
}

export function powerEffects(c, s, t, dive) {
  const { ghost, double, magnet } = s.effects
  if (reducedMotion.matches || !(ghost || double || magnet)) return
  c.save()
  c.lineCap = c.lineJoin = 'round'
  if (ghost) ghostTrails(c, s, t, dive)
  if (double) growthWaves(c, s, t, dive)
  if (magnet) magnetStreams(c, s, t, s.radius * (dive ? dive.scaleAt(0) : 1))
  c.restore()
}

export function snakePowers(c, s, zoom, dive, dpr = 1) {
  const active = powerTypes.filter((type) => s.effects[type])
  if (!active.length) return
  const r = s.radius
  let size = Math.min(r * 0.94, Math.max(10 / zoom, r * 0.68))
  const slots = []
  // Compress the spacing in a tight coil, keeping the eyes and symbols clear.
  for (let attempt = 0; attempt < 7; attempt++) {
    slots.length = 0
    let distance = r * 1.18 + size
    for (const type of active) {
      const p = neckPoint(s, distance, size, dive)
      if (!p || Math.hypot(p.x - s.x, p.y - s.y) < 0.8 * r + p.radius * 0.8) break
      if (slots.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < p.radius + q.radius)) break
      slots.push({ ...p, type })
      distance += size * 2.5
    }
    if (slots.length === active.length) break
    size *= 0.86
  }
  c.save()
  for (const { type, x, y, radius } of slots) {
    const left = s.effects[type]
    const warning = left <= warningSeconds
    c.globalAlpha = powerAlpha(left)
    stamp(c, glows[powers[type][1]], x, y, radius * 1.8, zoom * dpr)
    stamp(c, powerBadge(type, s.growthMultiplier), x, y, radius, zoom * dpr)
    if (warning) {
      // The draining ring also gives a steady cue with reduced motion.
      c.globalAlpha = 1
      c.beginPath()
      c.arc(x, y, radius * 0.94, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * left / warningSeconds)
      c.strokeStyle = '#fff'
      c.lineWidth = 1.6 / zoom
      c.stroke()
    }
  }
  c.restore()
}

function tongue(c, t) {
  const f = 0.05 * Math.sin(t * 18)
  const reach = 1.78 + 0.14 * Math.sin(t * 12)
  c.strokeStyle = '#ff395d'
  c.lineCap = c.lineJoin = 'round'
  c.lineWidth = 0.09
  c.beginPath()
  c.moveTo(1.03, 0)
  c.quadraticCurveTo(1.47, f, reach, 0)
  c.lineTo(reach + 0.23, -0.14 + f)
  c.moveTo(reach, 0)
  c.lineTo(reach + 0.23, 0.14 + f)
  c.stroke()
}

function face(c, s, t, r, angle, outline, rim) {
  c.save()
  c.translate(s.x, s.y)
  const mode = s.style ?? 0
  c.rotate(angle)
  c.scale(r, r)
  const [, light, bright, base, dark] = palette[s.color]
  if (mode !== 2 && Math.cos(4 * t + s.color) > -0.65) tongue(c, t)
  const head = new Path2D(
    mode === 0
      ? 'M-.84 -.90 C-.55 -.92 -.56 -1.21 -.02 -1.14 Q.53 -1.08 1.24 -.52 C1.59 -.26 1.59 .26 1.24 .52 Q.53 1.08 -.02 1.14 C-.56 1.21 -.55 .92 -.84 .90'
      : 'M-1 -.89 Q.02 -1.27 .71 -.86 C1.59 -.43 1.59 .43 .71 .86 Q.02 1.27 -1 .89',
  )
  const fill = c.createLinearGradient(0, -1.1, 0, 1.1)
  for (const [a, color] of [
    [0, base],
    [0.2, bright],
    [0.42, bright],
    [0.84, base],
    [1, dark],
  ])
    fill.addColorStop(a, color)
  if (outline) {
    c.strokeStyle = rim
    c.lineWidth = 0.11 + outline * 2
    c.stroke(head)
  }
  c.strokeStyle = '#05132e'
  c.lineWidth = 0.11
  c.stroke(head)
  // Soften the transition from the head into the neck.
  head.quadraticCurveTo(-0.48, 0, mode === 0 ? -0.84 : -1, mode === 0 ? -0.9 : -0.89)
  c.fillStyle = fill
  c.fill(head)
  if (mode === 2) {
    const visor = new Path2D(
      'M.02 -1.01 C1.68 -1.14 1.68 1.14 .02 1.01 Q-.38 1 -.31 .59 Q-.12 0 -.31 -.59 Q-.38 -1 .02 -1.01',
    )
    c.fillStyle = '#09132d'
    c.fill(visor)
    oval(c, 0.29, -0.64, 0.37, 0.106, 0.22, '#445781')
    for (const d of [-1, 1]) oval(c, 0.52, d * 0.39, 0.11, 0.225, 0, light)
  } else {
    for (const d of [-1, 1]) {
      c.save()
      c.scale(1, d)
      if (mode === 0) {
        c.fillStyle = dark
        c.fill(new Path2D('M-.98 .59 Q-.24 .73 .68 .35 L.46 .82 Q.14 1.15 -.98 .59'))
        oval(c, 0.35, 0.69, 0.352, 0.218, -0.38, '#071531')
        oval(c, 0.37, 0.676, 0.261, 0.155, -0.38, '#ffe35c')
        oval(c, 0.42, 0.66, 0.078, 0.151, -0.32, '#081026')
        disc(c, 0.49, 0.55, 0.049, 'white')
      } else {
        oval(c, 0.36, 0.602, 0.292, 0.28, 0, '#071436')
        disc(c, 0.31, 0.53, 0.089, 'white')
        disc(c, 0.488, 0.66, 0.04, '#bbfaff')
      }
      oval(c, 1.04, 0.189, 0.09, 0.048, -0.37, dark)
      c.restore()
    }
    oval(c, -0.31, -0.52, 0.339, 0.056, 0.07, '#ffffff8c')
  }
  c.restore()
}

// Build two continuous edges along the trail. The nested paths below
// shade the full tube and taper its tail without separate body segments.
function ribbon(c, points, width, offset, dy, paint) {
  c.beginPath()
  for (let i = 0; i < points.length; i++) {
    const p = points[i]
    c.lineTo(p.x + p.nx * (offset + width), p.y + p.ny * (offset + width) + dy)
  }
  for (let i = points.length - 1; i >= 0; i--) {
    const p = points[i]
    c.lineTo(p.x + p.nx * (offset - width), p.y + p.ny * (offset - width) + dy)
  }
  c.closePath()
  c.fillStyle = paint
  c.fill()
}

// Omit a midpoint only if the center and both shaded edges stay within
// a fraction of a pixel. Markings still follow the original samples.
function simplify(points, zoom) {
  const result = [points[0]]
  const tolerance = (0.85 / zoom) ** 2
  for (let j = 1; j < points.length - 1; j++) {
    const a = points[j - 1],
      b = points[j],
      c = points[j + 1]
    const dx = a.x + c.x - 2 * b.x,
      dy = a.y + c.y - 2 * b.y
    const nx = a.nx + c.nx - 2 * b.nx,
      ny = a.ny + c.ny - 2 * b.ny
    if ((dx + nx) ** 2 + (dy + ny) ** 2 < tolerance && (dx - nx) ** 2 + (dy - ny) ** 2 < tolerance) {
      j++
      if (j < points.length - 1) result.push(c)
    } else result.push(b)
  }
  result.push(points.at(-1))
  return result
}

function visibleTrails(s, view, stride) {
  const { x, y, path, radius: r } = s
  // Cull off-screen stretches as separate ribbons. Keep one sample beyond
  // each cut and preserve distance from the head for the markings.
  const runs = []
  let points = null
  const pad = r * 3 + stride * SPACE
  const last = path.at(-1)
  const lead = Math.hypot(x - last.x, y - last.y)
  let length = 0,
    previous = s
  for (let j = path.length - 1; j >= 0; j = j === 0 ? -1 : Math.max(0, j - stride)) {
    const p = path[j]
    if (
      view &&
      (p.x < view.left - pad ||
        p.x > view.right + pad ||
        p.y < view.top - pad ||
        p.y > view.bottom + pad)
    ) {
      points = null
      continue
    }
    const near = path[j + 1] ?? s,
      far = path[j - 1] ?? p
    const dx = near.x - far.x,
      dy = near.y - far.y
    const d = Math.sqrt(dx * dx + dy * dy)
    if (d < 0.001) continue
    if (!points) {
      points = []
      runs.push(points)
    }
    if (view) {
      length = (path.length - 1 - j) * SPACE + lead
    } else {
      length += Math.hypot(p.x - previous.x, p.y - previous.y)
      previous = p
    }
    const radius = r * taper(j / (path.length - 1))
    points.push({ x: p.x, y: p.y, nx: (-dy / d) * radius, ny: (dx / d) * radius, radius, length })
  }
  return runs
}

// The food is already live. Peel away the old skin from head to tail,
// drawing only the visible strips over the balls as the wave passes.
export function dissolve(c, s, view, zoom, progress) {
  const r = s.radius
  const [, light, bright, base, dark] = palette[s.color]
  const stride = Math.max(1, Math.floor(Math.min(r * 0.45, 12 / zoom) / SPACE))
  const length = Math.max(SPACE, (s.path.length - 1) * SPACE)
  c.save()
  for (const points of visibleTrails(s, view, stride)) {
    let first = 0
    const sparks = []
    let next = 0
    for (const p of points) {
      const age = progress - WAVE_DURATION * (p.length / length)
      const shrink = Math.max(0, Math.min(1, age / 0.2))
      if (age > 0 && age < 0.4 && p.length >= next) {
        sparks.push({ ...p, u: age / 0.4 })
        next = p.length + r * 0.95
      }
      if (shrink === 1) first++
      const scale = (1 - shrink * shrink) * (1 + 0.2 * Math.sin(Math.PI * shrink))
      p.nx *= scale
      p.ny *= scale
    }
    if (first < points.length) {
      const skin = points.slice(Math.max(0, first - 1))
      ribbon(c, skin, 1, 0, 0, '#06112f')
      ribbon(c, skin, 0.94, 0, 0, dark)
      ribbon(c, skin, 0.87, -0.055, 0, base)
      ribbon(c, skin, 0.72, -0.11, 0, bright)
      ribbon(c, skin, 0.27, -0.38, 0, light + '85')
      ribbon(c, skin, 0.06, -0.6, 0, light)
    }
    for (const p of sparks) {
      const u = p.u
      c.globalAlpha = 1 - u
      stamp(c, glows[s.color], p.x, p.y, r * 1.65)
      const flash = r * 0.36 * Math.sin(Math.PI * u)
      oval(c, p.x, p.y, flash, flash * 0.17, 0, '#fff')
      oval(c, p.x, p.y, flash * 0.17, flash, 0, '#fff')
      for (const side of [-1, 1]) {
        const drift = side * (0.48 + 1.6 * u)
        const x = p.x + p.nx * drift
        const y = p.y + p.ny * drift
        const size = r * 0.25 * Math.sin(Math.PI * u)
        oval(c, x, y, size, size * 0.25, 0, light)
        oval(c, x, y, size * 0.25, size, 0, '#fff')
      }
    }
    c.globalAlpha = 1
  }
  // Expanding shockwave at the impact, scaled to the dying head.
  if (progress < 0.55) {
    const u = progress / 0.55
    c.globalAlpha = (1 - u) ** 2
    stamp(c, glows[s.color], s.x, s.y, r * (3 + 3 * u))
    disc(c, s.x, s.y, r * (1.4 - u), '#fff')
    c.beginPath()
    c.arc(s.x, s.y, r * (1 + 3.5 * (2 * u - u * u)), 0, 2 * Math.PI)
    c.lineWidth = r * (0.28 - 0.22 * u)
    c.strokeStyle = light
    c.stroke()
  }
  c.restore()
}

// Draw submerged snakes behind pickups. Their cool, muted silhouette stays
// distinct from the bright translucent Ghost power on the active layer.
export function deepSnake(c, s, view, zoom, depth) {
  const r = s.radius
  const stride = Math.max(1, Math.floor(Math.min(r * 0.55, 18 / zoom) / SPACE))
  const runs = visibleTrails(s, view, stride)
  if (!runs.length) return
  c.save()
  c.globalAlpha = 0.74 / depth
  for (const points of runs) {
    ribbon(c, points, 1, 0, 0, '#233a70')
    if (!view.distant) ribbon(c, points, 0.87, -0.07, 0, '#324b88')
    if (!view.compact) ribbon(c, points, 0.22, -0.39, 0, '#4363a3')
    const step = Math.max(1, Math.round((r * 1.4) / (stride * SPACE)))
    for (let j = step; j < points.length; j += step) {
      const point = points[j]
      disc(c, point.x, point.y, point.radius * 0.22, '#192d5c')
    }
  }
  c.translate(s.x, s.y)
  c.rotate(s.angle)
  c.scale(r, r)
  const head = new Path2D('M-1 -0.89 Q0 -1.45 1.13 -0.62 Q1.92 0 1.13 0.62 Q0 1.45 -1 0.89Z')
  c.fillStyle = '#344d8a'
  c.fill(head)
  for (const side of [-1, 1]) {
    oval(c, 0.35, side * 0.64, 0.36, 0.17, -side * 0.38, '#122454')
    oval(c, 0.4, side * 0.64, 0.16, 0.09, -side * 0.38, '#90bcff')
  }
  c.restore()
}

export function snakeArt(c, s, t, outline = 0, zoom = 1, rim = edibleColor, view = null, dive = null) {
  const { x, y, color: i, radius: r } = s
  const [, light, bright, base, dark] = palette[i]
  const step = view?.distant ? Math.min(r * 0.56, 16 / zoom) : Math.min(r * 0.45, 12 / zoom)
  const stride = view ? Math.max(1, Math.floor(step / SPACE)) : 1
  const runs = visibleTrails(s, view, stride)
  const small = view && r * zoom < (view.compact ? 32 : 8)
  if (!runs.length) return
  c.save()
  const ghost = s.effects?.ghost > 0
  if (ghost) {
    c.globalAlpha *= s.boost ? 0.78 : 0.48
    if (s.boost) {
      rim = '#f7e1ff'
      outline = Math.min(0.42, (2.8 + 0.6 * Math.sin(t * 16)) / (r * zoom))
    }
  }
  let headAngle = s.angle
  for (const points of runs) {
    // Only project the disposable drawing samples, never the collision path.
    if (dive) {
      for (const point of points) {
        const scale = dive.scaleAt(point.length)
        point.x = x + (point.x - x) * scale
        point.y = y + (point.y - y) * scale
        point.nx *= scale
        point.ny *= scale
        point.radius *= scale
      }
    }
    if (s.boost || (s.effects?.magnet && !view?.distant)) {
      // Fade the light down the neck instead of stacking translucent
      // discs along the entire body of a coiled giant.
      const alpha = c.globalAlpha
      const glowStep = Math.max(1, Math.round(r / (SPACE * stride)))
      for (let j = 0; j < points.length; j += glowStep) {
        const p = points[j]
        const fade = Math.min(1, 2 - p.length / (12 * r))
        if (fade <= 0) break
        c.globalAlpha = alpha * fade
        stamp(c, glows[ghost ? 3 : i], p.x, p.y, p.radius * (ghost ? 2.7 : 2.05))
      }
      c.globalAlpha = alpha
    }
    const edges = view && points.length > 10 ? simplify(points, zoom) : points
    if (!small) ribbon(c, edges, 1.08, 0, 0.2 * r, '#03072380')
    if (outline) ribbon(c, edges, 1 + outline, 0, 0, rim)
    ribbon(c, edges, 1, 0, 0, '#06112f')
    if (!small) ribbon(c, edges, 0.94, 0, 0, dark)
    ribbon(c, edges, 0.865, -0.055, 0, base)
    ribbon(c, edges, 0.675, -0.125, 0, bright)
    if (!view?.distant) ribbon(c, edges, 0.27, -0.38, 0, light + '5a')
    if (!small) ribbon(c, edges, 0.054, -0.607, 0, '#ffffff8c')
    if (!small) ribbon(c, edges, 0.04, 0.76, 0, bright + '9c')
    const gap = r * 1.35
    let next = r * 1.68
    next += Math.max(0, Math.ceil((points[0].length - next) / gap)) * gap
    for (let k = 1; k < points.length; k++) {
      const b = points[k],
        a0 = points[k - 1]
      if (a0.length < r * 0.82 && b.length >= r * 0.82) {
        const f = (r * 0.82 - a0.length) / (b.length - a0.length)
        headAngle = Math.atan2(y - (a0.y + (b.y - a0.y) * f), x - (a0.x + (b.x - a0.x) * f))
      }
      if (r * zoom < 4 || b.length < next || b.radius < r * 0.47) continue
      // Place markings at exact distances so they glide between trail samples.
      const f = (next - a0.length) / (b.length - a0.length)
      const mix = (key) => a0[key] + (b[key] - a0[key]) * f
      const p = { x: mix('x'), y: mix('y'), nx: mix('nx'), ny: mix('ny'), radius: mix('radius') }
      if (small) {
        disc(c, p.x + p.nx * 0.12, p.y + p.ny * 0.12, p.radius * 0.25, dark + '7d')
        next += gap
        continue
      }
      const a = Math.atan2(-p.nx, p.ny)
      oval(c, p.x + p.nx * 0.12, p.y + p.ny * 0.12, p.radius * 0.27, p.radius * 0.215, a, dark + '7d')
      oval(c, p.x - p.nx * 0.3, p.y - p.ny * 0.3, p.radius * 0.115, p.radius * 0.097, a, light)
      next += gap
    }
  }
  face(c, s, t, dive ? r * dive.scaleAt(0) : r, headAngle, outline, rim)
  c.restore()
}
