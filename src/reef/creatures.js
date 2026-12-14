// Highlight, body, shade, outline, fin and fin shadow.
const colors = [
  ['#bdfff0', '#34f5ce', '#01a8bc', '#073b68', '#ff83b6', '#e63780'],
  ['#ffe1ff', '#d79aff', '#8753ed', '#392179', '#ffafce', '#f14b98'],
  ['#fffab4', '#ffcd33', '#ff8526', '#832f49', '#ff9259', '#f34442'],
  ['#ffdac9', '#ff8693', '#f33477', '#771d58', '#ffcf52', '#ff7628'],
  ['#c4faff', '#50caff', '#3164ed', '#102a78', '#92f9ff', '#27bedc'],
  ['#ffffbd', '#bbf43b', '#40c85f', '#075469', '#fee95e', '#f19e2e'],
]
const paths = new Map()
function shape(d) {
  if (!paths.has(d)) paths.set(d, new Path2D(d))
  return paths.get(d)
}
export function oval(c, x, y, rx, ry, color, rot = 0) {
  c.beginPath()
  c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2)
  c.fillStyle = color
  c.fill()
}

export function gradient(c, y, end, ...colors) {
  const g = c.createLinearGradient(0, y, 0, end)
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color))
  return g
}

function eye(c, x, y, size, angry, blink) {
  c.save()
  c.translate(x, y)
  c.scale(size, size)
  if (blink) {
    c.beginPath()
    c.arc(0, -5, 12, 0.2, Math.PI - 0.2)
    c.lineWidth = 5
    c.strokeStyle = '#12264b'
    c.stroke()
  } else {
    if (angry) {
      c.clip(shape('M-30 -40L30 -7V40H-30Z'))
    }
    oval(c, 0, 2, 23, 27, '#10376644')
    oval(c, 0, 0, 22, 25, 'white')
    oval(c, 2, 0, 18, 21, '#081740')
    oval(c, 3, 12, 12, 6, '#2152a0', -0.18)
    oval(c, -3, -8, 6.7, 7, 'white')
    oval(c, 10, 4, 3.5, 3.5, '#c5faff')
  }
  c.restore()
}

// Artwork uses a 100-unit body radius. Fins paddle around their actual roots.
export function drawCreature(c, x, y, r, kind, color, t, angle = 0, eating = false) {
  const [light, base, shade, ink, accent, tip] = colors[color]
  const wave = Math.sin(t * 4 + color)
  const dir = Math.cos(angle) < 0 ? -1 : 1
  c.save()
  c.translate(x, y)
  c.rotate(Math.sin(angle) * dir * 0.38)
  c.scale((dir * r) / 100, r / 100)
  c.lineJoin = c.lineCap = 'round'
  function paint(d, fill, line = 5, stroke = ink) {
    const path = shape(d)
    if (fill) {
      c.fillStyle = fill
      c.fill(path)
    }
    if (line) {
      c.strokeStyle = stroke
      c.lineWidth = line
      c.stroke(path)
    }
    return path
  }
  const fin = gradient(c, -65, 60, accent, tip)
  const skin = gradient(c, -85, 90, light, base, shade)
  function pair(draw) {
    for (const side of [-1, 1]) {
      c.save()
      c.scale(side, 1)
      draw(side)
      c.restore()
    }
  }

  if (kind === 0 || kind === 6) {
    // Axolotl frills, or swept horns on the final form.
    pair(() => {
      c.translate(76, -18)
      c.rotate(wave * 0.08)
      for (let i = 0; i < 3; i++) {
        c.save()
        c.rotate(i * 0.65 - 0.84)
        c.scale(i === 1 ? 1.12 : 0.96, 1)
        paint('M-10 -18Q68 -45 66 -8Q64 16 -10 15Z', gradient(c, -24, 16, '#ffe2df', accent, tip))
        paint('M3 2Q29 -6 43 -6', null, 5, tip)
        c.restore()
      }
      if (kind === 6) paint('M-40 -41Q2 -58 16 -105Q39 -57 0 -22Z', '#ffdb56')
    })
  } else if (kind === 1) {
    for (let i = -2; i <= 2; i++) {
      c.save()
      c.translate(i * 31, 40 - Math.abs(i) * 5)
      c.rotate(-i * 0.2 + Math.sin(t * 4 + i) * 0.24)
      paint('M-22 0Q-28 58 -5 68Q19 77 21 42L22 0Z', gradient(c, 15, 72, shade, base))
      oval(c, 3, 53, 8, 6, light)
      c.restore()
    }
  } else if (kind === 4) {
    pair(() => {
      c.rotate(wave * 0.12)
      paint('M38 -55Q98 -80 154 -37Q123 -36 118 4Q104 63 45 61Z', skin)
      paint('M72 44Q108 27 116 -11Q109 40 72 51Z', light, 0)
    })
  } else {
    c.save()
    c.translate(-77, 0)
    c.rotate(wave * 0.2)
    paint('M10 0Q-76 -99 -59 -18L-54 0Q-76 91 6 20Z', kind === 5 ? skin : fin)
    c.restore()
    paint(
      kind === 5
        ? 'M-52 -59Q-42 -97 -61 -124Q-14 -115 9 -60Z'
        : 'M-52 -50Q-71 -127 -21 -99Q-3 -97 12 -60Z',
      kind === 5 ? skin : fin,
    )
  }
  if (kind === 3) {
    for (let i = 0; i < 12; i++) {
      c.save()
      c.rotate((i * Math.PI) / 6)
      paint('M-22 -79L-3 -116Q0 -121 4 -115L22 -79Z', accent)
      c.restore()
    }
  }
  if (kind === 6) {
    paint('M-53 -47L-42 -105L-24 -92L0 -144L24 -92L42 -105L53 -47Z', fin)
  }
  const body = [
    'M-95 -5C-91 -110 73 -112 94 -20C123 88 12 102 -56 77Q-110 59 -95 -5Z',
    'M-90 28C-109 -130 104 -131 92 27Q91 73 0 69Q-90 74 -90 28Z',
    'M-100 -2C-88 -113 79 -108 99 -8C114 89 -77 126 -100 -2Z',
    'M-95 0A95 95 0 1 0 95 0A95 95 0 1 0 -95 0',
    'M-86 -25Q-76 -88 -7 -87Q78 -89 86 -22Q105 62 0 98Q-96 62 -86 -25Z',
    'M-100 -2Q-75 -91 18 -76Q74 -72 107 -15Q123 25 68 62Q-25 109 -100 -2Z',
    'M-84 -51Q-49 -97 0 -86Q66 -99 90 -34Q136 87 0 86Q-124 81 -84 -51Z',
  ][kind]
  const path = paint(body, skin, 6)
  c.save()
  c.clip(path)
  c.lineWidth = 16
  c.strokeStyle = '#ffffff44'
  c.stroke(path)
  oval(c, 11, 85, 85, 62, gradient(c, 23, 89, '#ffffffd9', light))
  if (kind === 2) {
    paint('M-63 -84Q-85 1 -47 81L-21 90Q-56 0 -34 -91Z', '#fff6d6', 0)
  }
  oval(c, -32, -57, 28, 9, '#ffffffa8', -0.33)
  oval(c, 4, -62, 6, 5, '#ffffffae')
  for (let i = 0; i < 3; i++) {
    oval(c, 36 + i * 11, -51 + i * 5, 5 - i, 5 - i, '#ffffff98')
  }
  c.restore()
  if (kind !== 1 && kind !== 4) {
    pair(() => {
      c.translate(71, 44)
      c.rotate(wave * 0.16)
      paint('M-10 7C-4 37 48 54 31 12Q19 -8 4 -9', gradient(c, -8, 32, light, base, shade), 4)
    })
  }
  c.translate(kind === 2 || kind === 5 ? 23 : 6, kind === 1 ? -8 : 0)
  const angry = kind === 5 || kind === 6
  const blink = t > 0 && (t + 1.5 + kind * 0.56) % 4.2 < 0.12
  pair(() => {
    oval(c, 58, 22, 14, 7.5, '#ff7194c9')
    eye(c, 39, -6, 1, angry, blink)
  })
  if (eating) {
    oval(c, 0, 32, 29, 30, '#361435')
    oval(c, 0, 49, 18, 10, '#ff657d')
  } else {
    paint('M-19 22Q0 29 19 22Q14 46 0 46Q-14 46 -19 22Z', '#481636', 3)
    paint('M-11 37Q-4 29 11 37Q0 51 -11 37Z', '#ff718c', 0)
    if (angry) paint('M-16 24L-10 34L-6 25L6 25L10 34L16 24Z', 'white', 0)
  }
  c.restore()
}
