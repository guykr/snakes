import { drawCreature, oval } from './creatures.js'
import { backdrop, sparkle } from './water.js'

function bubble(c, x, y, r) {
  oval(c, x, y, r, r, '#8affff12')
  c.strokeStyle = '#bcffff5c'
  c.lineWidth = 1.3
  c.stroke()
  oval(c, x - r * 0.37, y - r * 0.55, r * 0.31, r * 0.14, '#ffffffb5', -0.55)
}

export class ReefView {
  constructor(canvas, hero) {
    this.canvas = canvas
    this.c = canvas.getContext('2d', { alpha: false })
    this.hero = hero.getContext('2d')
    this.reduce = matchMedia('(prefers-reduced-motion: reduce)')
    this.resize()
  }

  resize() {
    this.w = innerWidth
    this.h = innerHeight
    this.ratio = Math.min(devicePixelRatio, 2, Math.sqrt(2600000 / (this.w * this.h)))
    this.canvas.width = this.w * this.ratio
    this.canvas.height = this.h * this.ratio
    this.c.scale(this.ratio, this.ratio)
    this.level = null
  }

  water(time, level) {
    const { c, w, h } = this
    if (this.level !== level) {
      this.bg = backdrop(w, h, this.ratio, level)
      this.level = level
    }
    c.drawImage(this.bg, 0, 0, w, h)
    for (let i = 1; i <= 42; i++) {
      const x = ((i * 0.618) % 1) * w + Math.sin(time + i) * 6
      const y = h + 20 - ((((i * 0.3584) % 1) * (h + 40) + time * (8 + (i % 9))) % (h + 40))
      if (i % 4 === 0) sparkle(c, x, y, (i % 9) + 2, '#d5ffffaa')
      else bubble(c, x, y, (i % 7) + 1)
    }
  }

  menu(time, starter) {
    const t = this.reduce.matches ? 0 : time
    const { c, w, h, hero } = this
    this.water(t, 1)
    const scale = Math.min(w / 1200, h / 720)
    for (const [x, y, r, kind, color] of [
      [0.14, 0.28, 63, 2, 2],
      [0.21, 0.64, 76, 1, 1],
      [0.056, 0.51, 28, 4, 0],
      [0.85, 0.34, 78, 3, 3],
      [0.79, 0.66, 52, 2, 5],
      [0.946, 0.58, 33, 1, 4],
    ]) {
      const narrow = w < h * 1.18
      const px = narrow ? (x < 0.5 ? 0.085 : 0.915) : x
      const py = narrow ? (r === 63 || r === 78 ? 0.133 : y * 1.52 - 0.18) : y
      const dx = px * w + 9 * Math.cos(t + r)
      const dy = py * h + 9 * Math.sin(t * 1.6 + r)
      drawCreature(
        c,
        dx,
        dy,
        scale * r * (narrow ? 1.06 : 1),
        kind,
        color,
        t,
        x > 0.5 ? Math.PI - 0.46 : -0.38,
      )
      bubble(c, dx + (x > 0.5 ? -1 : 1) * r * scale, dy - r * scale, 8 * scale)
    }
    hero.clearRect(0, 0, 900, 600)
    const halo = hero.createRadialGradient(450, 300, 120, 450, 300, 300)
    halo.addColorStop(0, '#51ffffaa')
    halo.addColorStop(1, '#51ffff00')
    oval(hero, 450, 300, 300, 300, halo)
    for (const [x, y, r] of [
      [128, 195, 27],
      [160, 141, 11],
      [696, 104, 19],
      [760, 363, 25],
      [195, 466, 19],
    ])
      sparkle(hero, x, y, r * (1 + 0.15 * Math.cos(t * 3 + x)), '#fdffbc')
    drawCreature(hero, 450, 291 + Math.sin(t * 2.2) * 13, 247, starter, starter, t)
  }

  game(ocean) {
    const { c, w, h } = this
    const { player: p, level, time, arrival } = ocean
    const reduced = this.reduce.matches
    const t = reduced ? 0 : time
    this.water(t, level)
    const rise = !reduced && level > 1 ? Math.max(0, 1 - (time - arrival) / 0.85) : 0
    const scale = Math.max(0.58, Math.min(1.55, Math.min(w, h) / 690)) * (1 + 0.62 * rise ** 2)
    c.save()
    c.translate(w / 2, h / 2)
    // Flecks of plankton drift past the player to show direction and speed.
    const dx = (p.x * scale * 0.66) % 181,
      dy = (p.y * scale * 0.66) % 181
    for (let x = -Math.ceil(w / 362) * 181 - 181; x <= w / 2 + 181; x += 181)
      for (let y = -Math.ceil(h / 362) * 181 - 181; y <= h / 2 + 181; y += 181) {
        oval(c, x - dx, y - dy, 2, 2, '#91f7ff66')
        oval(c, x + 85 - dx, y + 46 - dy, 1.4, 1.4, '#ffffff91')
        bubble(c, x + 46 - dx, y + 108 - dy, 3)
      }

    c.textAlign = 'center'
    c.lineJoin = 'round'
    for (const a of ocean.animals) {
      if (a === p) continue
      const x = (a.x - p.x) * scale,
        y = (a.y - p.y) * scale,
        r = a.radius * scale
      if (Math.abs(x) > w / 2 + 2 * r || Math.abs(y) > h / 2 + 2 * r) continue
      drawCreature(c, x, y, r, a.kind, a.color, t, a.angle)
      const cy = y - r - 13
      c.lineWidth = 2
      c.strokeStyle = '#072453'
      if (p.radius > a.radius) {
        c.beginPath()
        c.moveTo(x - 9, cy - 4)
        c.lineTo(x, cy)
        c.lineTo(x + 9, cy - 4)
        c.lineTo(x, cy + 7)
        c.closePath()
        c.fillStyle = '#bbff42'
        c.fill()
        c.stroke()
      } else {
        const danger = p.radius < a.radius
        oval(c, x, cy, 10, 10, danger ? '#ef2951' : '#3572a9')
        c.strokeStyle = danger ? '#ffa8a7' : '#cdeaff'
        c.stroke()
        c.fillStyle = 'white'
        c.font = '700 18px "Fredoka Variable"'
        c.fillText(danger ? '!' : '=', x, cy + 6)
      }
    }

    const r = p.radius * scale
    const bite = time - this.lastBite
    if (!reduced) {
      for (let i = 0; i < (p.boost ? 18 : 7); i++) {
        const u = (t * 2 + i * 0.373) % 1
        const back = r * 0.6 + u * (p.boost ? 110 : 48) * scale
        const offset = Math.sin(i * 15 + t) * r * 0.58
        bubble(
          c,
          -Math.cos(p.angle) * back - Math.sin(p.angle) * offset,
          -Math.sin(p.angle) * back + Math.cos(p.angle) * offset,
          (1 - u) * 5 + 1,
        )
      }
      if (rise > 0) {
        c.lineWidth = 6 * rise
        c.strokeStyle = '#ffffff96'
        c.beginPath()
        c.arc(0, 0, r + 320 * (1 - rise), 0, Math.PI * 2)
        c.stroke()
      }
    }
    const glow = c.createRadialGradient(0, 0, r * 0.45, 0, 0, r * 2)
    glow.addColorStop(0, '#8bfaffaa')
    glow.addColorStop(1, '#8bfaff00')
    oval(c, 0, 0, r * 2, r * 2, glow)
    c.beginPath()
    c.arc(0, 0, r * 1.34, 0, Math.PI * 2)
    c.lineWidth = 2
    c.strokeStyle = '#ffffffad'
    c.stroke()
    // The face stays upright. A pointer on the halo shows the exact heading.
    c.save()
    c.rotate(p.angle)
    c.translate(r * 1.34, 0)
    c.beginPath()
    c.moveTo(-2, -7)
    c.lineTo(10, 0)
    c.lineTo(-2, 7)
    c.closePath()
    c.strokeStyle = '#133782'
    c.stroke()
    c.fillStyle = 'white'
    c.fill()
    c.restore()
    drawCreature(c, 0, 0, r, p.kind, p.color, t, p.angle, bite < 0.18)
    if (!reduced && bite < 0.46) {
      const u = bite / 0.46
      const distance = r * (1 + u)
      for (let i = 0; i < 9; i++) {
        const angle = (2 * Math.PI * i) / 9 + u * 0.35
        sparkle(c, Math.cos(angle) * distance, Math.sin(angle) * distance, (1 - u) * 9, '#fff7aa')
      }
    }
    if (bite < 0.68 || time < 2) {
      c.font = '700 19px "Fredoka Variable"'
      c.lineWidth = 4
      c.strokeStyle = '#062659'
      c.fillStyle = bite < 0.68 ? '#ccff52' : 'white'
      const label = bite < 0.68 ? '+' + this.gain : 'YOU'
      const y = -r * 1.42 - 14 - (reduced ? 0 : Math.min(0.68, bite) * 26)
      c.strokeText(label, 0, y)
      c.fillText(label, 0, y)
    }
    c.restore()
  }
}
