import { paintSky } from './sky.js'
import { edibleColor, snakeArt, pellet, powerIcon, palette } from './art.js'
import { SIZE, cameraScale } from './world.js'

const tau = Math.PI * 2
const clamp = (v, min, max) => Math.min(max, Math.max(min, v))

function hexTile() {
  const tile = document.createElement('canvas')
  tile.width = 144
  tile.height = 84
  const c = tile.getContext('2d')
  c.strokeStyle = '#65a5ff1b'
  c.lineWidth = 1.7
  c.beginPath()
  c.moveTo(0, 42)
  c.lineTo(48, 42)
  c.lineTo(72, 0)
  c.lineTo(120, 0)
  c.lineTo(144, 42)
  c.moveTo(48, 42)
  c.lineTo(72, 84)
  c.lineTo(120, 84)
  c.lineTo(144, 42)
  c.stroke()
  return tile
}

function sparkle(c, x, y, r) {
  c.beginPath()
  c.moveTo(x, y - r)
  for (let a = 0; a < 4; a++)
    c.quadraticCurveTo(
      x,
      y,
      x + r * 0.78 * Math.cos((a * Math.PI) / 2),
      y + r * Math.sin((a * Math.PI) / 2),
    )
  c.fill()
}

function mealBadge(c, name, compact) {
  const width = compact ? 0 : Math.ceil(c.measureText(name).width) + 12
  const left = -(width + 38) / 2
  c.beginPath()
  c.roundRect(left, -10, width + 38, 20, 9)
  c.fillStyle = '#081834'
  c.fill()
  c.strokeStyle = edibleColor
  c.lineWidth = 1.5
  c.stroke()
  if (!compact) {
    c.fillStyle = 'white'
    c.fillText(name, 19, 5)
  }
  c.beginPath()
  c.roundRect(left, -10, 38, 20, compact ? 9 : [9, 4, 4, 9])
  c.fillStyle = edibleColor
  c.fill()
  c.font = '700 13px "Fredoka Variable", sans-serif'
  c.fillStyle = '#153818'
  c.fillText('EAT', left + 19, 4.5)
}

function crown(c, x, y, width) {
  c.save()
  c.translate(x, y)
  c.scale(width / 24, width / 24)
  c.lineJoin = 'round'
  c.strokeStyle = '#361e17'
  c.lineWidth = 3
  const shape = new Path2D('M1 -8 L7 -3 L12 -11 L17 -3 L23 -8 L20 6 H4Z M4 7H20V10H4Z')
  c.stroke(shape)
  c.fillStyle = '#ffd83c'
  c.fill(shape)
  c.fillStyle = '#fff8c7'
  c.fillRect(6, 3, 12, 1.5)
  c.restore()
}

function menuSnake(c, x, y, r, color, t, rotation, reach, wave, hero = false, style = 0) {
  c.save()
  c.translate(x, y)
  c.rotate(rotation)
  const path = []
  for (let j = 110; j >= 0; j--) {
    const u = j / 110
    const phase = Math.sin(t * 1.8 + color) * 0.52
    const curve = Math.sin(u * wave + phase) - Math.sin(phase)
    path.push({ x: -reach * u, y: r * (curve * (hero ? 1.1 : 1.85) + 0.22 * Math.sin(t * 2 + color)) })
  }
  const head = path.at(-1),
    p = path.at(-4)
  const angle = Math.atan2(head.y - p.y, head.x - p.x)
  snakeArt(c, { ...head, path, angle, radius: r, color, style }, t)
  c.restore()
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas
    this.c = canvas.getContext('2d', { alpha: false })
    this.grid = this.c.createPattern(hexTile(), 'repeat')
    this.pixelLimit = 3600000
    this.slowFrames = 0
    this.particles = []
    this.resize()
  }

  adjustQuality(dt) {
    // Reduce only the canvas backing resolution on sustained missed frames.
    // Keep CSS, controls and physics at their original size and speed.
    if (this.pixelLimit <= 1150000) return
    this.slowFrames = Math.max(0, this.slowFrames + (dt > 0.024 ? 1 : -0.35))
    if (this.slowFrames > 14) {
      this.slowFrames = 0
      this.pixelLimit = Math.max(1150000, this.canvas.width * this.canvas.height * 0.56)
      const z = this.zoom
      this.resize()
      this.zoom = z
    }
  }

  resize() {
    const w = (this.w = window.innerWidth),
      h = (this.h = window.innerHeight)
    const dpr = (this.dpr = Math.min(2, devicePixelRatio, Math.sqrt(this.pixelLimit / (w * h))))
    this.canvas.width = Math.round(w * dpr)
    this.canvas.height = Math.round(h * dpr)
    const bg = this.c.createRadialGradient(
      w * 0.5,
      h * 0.42,
      0,
      w * 0.5,
      h * 0.45,
      Math.hypot(w, h) * 0.64,
    )
    bg.addColorStop(0, '#101d4c')
    bg.addColorStop(0.47, '#0a1235')
    bg.addColorStop(1, '#04071c')
    this.bg = document.createElement('canvas')
    this.bg.width = this.canvas.width
    this.bg.height = this.canvas.height
    const layer = this.bg.getContext('2d', { alpha: false })
    layer.scale(dpr, dpr)
    layer.fillStyle = bg
    layer.fillRect(0, 0, w + 1, h + 1)
    paintSky(layer, w, h)
    this.u = Math.min(h, w * 0.82)
    this.portrait = w / h < 0.88
    let seed = 7839
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    this.dots = []
    for (let i = 0; i < (w * h) / (this.portrait ? 1130 : 2440); i++) {
      const x = random(),
        y = random(),
        mid = Math.abs(x - 0.5)
      const star = i % 4 !== 0
      const clear =
        (mid * w < this.u * 0.47 &&
          (this.portrait
            ? Math.abs(y - 0.22) < 0.067 ||
              Math.abs(y - 0.44) < 0.077 ||
              Math.abs(y - 0.55) < 0.035 ||
              Math.abs(y - 0.67) < 0.067
            : y > 0.105 && y < 0.82)) ||
        (mid * w < 300 && y > 0.82 && y < 0.96) ||
        (y < 0.11 && mid > 0.3)
      if (clear && (!star || random() < 0.65)) continue
      this.dots.push({
        x: x * w,
        y: y * h,
        color: Math.floor(random() * 6),
        size: (0.48 + random() ** 2 * 1.16) * clamp(this.u / 860, 0.73, 1.35) * (star ? 1.55 : 5.3),
        star,
      })
    }
    this.zoom = null
  }

  background(x = 0, y = 0, z = 1) {
    const { c, w, h, dpr } = this
    c.resetTransform()
    c.drawImage(this.bg, 0, 0)
    c.setTransform(dpr, 0, 0, dpr, 0, 0)
    c.save()
    const s = z * 0.59
    c.translate(-x, -y)
    c.scale(s, s)
    c.fillStyle = this.grid
    c.fillRect(x / s, y / s, w / s, h / s)
    c.restore()
  }

  menu(t, color, style) {
    const { w, h, u, c, portrait } = this
    this.background(0, 0, portrait ? 0.78 : 1)
    for (const dot of this.dots) {
      if (dot.star) {
        const { x, y, size } = dot
        c.globalAlpha = 0.5 + 0.28 * Math.sin(t * 2 + x)
        c.fillStyle = size > 1.95 ? '#b9ecff' : '#598ed9'
        if (size > 1.95) sparkle(c, x, y, size * 2.6)
        else c.fillRect(x, y, size, size)
        c.globalAlpha = 1
      } else pellet(c, dot, t)
    }
    const side = portrait ? 0.158 : Math.max(0.078, ((w - u * 0.83) / w) * 0.36)
    const r = Math.min(h * 0.035, w * 0.031)
    const rim = Math.max(w * 0.34, r * 13)
    menuSnake(c, w * side, h * (portrait ? 0.31 : 0.345), r, 1, t, portrait ? 0.28 : 0.92, rim, 9.3)
    menuSnake(c, w * (1 - side * 0.85), h * (portrait ? 0.338 : 0.292), r * 0.91, 2, t, 3.03, rim, 10.1)
    menuSnake(c, w * side * 0.98, h * (portrait ? 0.747 : 0.786), r * 0.9, 4, t, -0.16, rim, 9.9)
    menuSnake(c, w * (1 - side * 1.02), h * (portrait ? 0.765 : 0.714), r * 1.1, 3, t, 3.98, rim, 10)
    const width = u * 0.565
    menuSnake(
      c,
      w / 2 + width * 0.47,
      h * (portrait ? 0.44 : 0.452),
      u * 0.044,
      color,
      t,
      -0.04,
      width,
      9.42,
      true,
      style,
    )
  }

  burst(x, y, color, n) {
    for (let j = 0; j < n; j++) {
      const a = Math.random() * tau,
        v = 40 + Math.random() * 115
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        color,
        time: Math.random() * 0.26 + 0.2,
      })
    }
  }

  game(world, dt) {
    const { w, h, c } = this
    const p = world.player,
      t = world.time
    const scale = cameraScale(p, w, h)
    this.zoom = this.zoom === null ? scale : this.zoom + (scale - this.zoom) * (1 - Math.exp(-3 * dt))
    const z = this.zoom
    const x = clamp(p.x, Math.min(SIZE / 2, (w * 0.3) / z), Math.max(SIZE / 2, SIZE - (w * 0.3) / z))
    const y = clamp(p.y, Math.min(SIZE / 2, (h * 0.3) / z), Math.max(SIZE / 2, SIZE - (h * 0.3) / z))
    const left = x * z - w / 2,
      top = y * z - h / 2
    this.head = { x: p.x * z - left, y: p.y * z - top }
    this.background(left, top, z)
    c.save()
    c.translate(-left, -top)
    c.scale(z, z)
    c.beginPath()
    c.rect(0, 0, SIZE, SIZE)
    c.rect(-100000, -100000, 200000, 200000)
    c.fillStyle = '#260e29d9'
    c.fill('evenodd')
    if (left < 90 || top < 90 || left + w > SIZE * z - 90 || top + h > SIZE * z - 90) {
      c.strokeStyle = '#ff3861'
      c.lineWidth = 7
      c.shadowBlur = 18
      c.shadowColor = '#ff345e'
      c.strokeRect(0, 0, SIZE, SIZE)
      c.shadowBlur = 0
      c.setLineDash([14, 12])
      c.strokeStyle = '#ff97a4'
      c.lineWidth = 2
      c.strokeRect(12, 12, SIZE - 24, SIZE - 24)
      c.setLineDash([])
    }
    const visible = (o, pad) =>
      o.x * z > left - pad && o.x * z < left + w + pad && o.y * z > top - pad && o.y * z < top + h + pad
    world.viewRadius = Math.hypot(w, h) / (2 * z) + 200
    for (const f of world.food.near({ x, y }, (w / 2 + 52) / z, (h / 2 + 52) / z)) {
      if (f.power) powerIcon(c, f.power, f.x, f.y, 16, t)
      else pellet(c, f, t)
    }
    for (let i = world.snakes.length - 1; i >= 0; i--) {
      const s = world.snakes[i]
      if (visible(s, 70) || s.path.some((pt) => visible(pt, 70))) {
        const outline = !p.dead && p.canEat(s) ? Math.min(0.45, 2.35 / (z * s.radius)) : 0
        snakeArt(c, s, t, outline, z)
      }
    }
    const leader = world.leader
    // Mark every edible body, but keep text on the closest visible targets.
    const distance = (s) => (p.x - s.x) ** 2 + (p.y - s.y) ** 2
    const badges = world.snakes
      .filter((s) => visible(s, 0) && p.canEat(s))
      .sort((a, b) => distance(a) - distance(b))
      .slice(0, w < 500 ? 3 : 5)
    for (const rival of world.snakes) {
      if (!visible(rival, 50)) continue
      const champion = rival === leader
      if (!champion && rival === p) continue
      const edible = !p.dead && p.canEat(rival),
        danger = rival.canEat(p)
      if (edible && !badges.includes(rival)) continue
      const label = (danger ? '! ' : '') + rival.name
      c.save()
      c.translate(rival.x, rival.y - rival.radius * 1.2 - 17 / z)
      c.scale(1 / z, 1 / z)
      c.font = '600 15px "Fredoka Variable", sans-serif'
      c.textAlign = 'center'
      if (edible) {
        mealBadge(c, rival.name, rival.radius * z < 8 || w < 500)
        c.restore()
        continue
      }
      c.lineWidth = 4
      c.lineJoin = 'round'
      const x = champion ? 13 : 0
      c.strokeStyle = '#050e29'
      c.strokeText(label, x, 5)
      c.fillStyle = danger ? '#ff7181' : champion ? '#ffdf5a' : '#e1ebff'
      c.fillText(label, x, 5)
      if (champion) crown(c, -c.measureText(label).width / 2 - 11, 0, 20)
      c.restore()
    }
    if (p.boost && !p.dead) {
      this.burst(p.x - p.radius * Math.cos(p.angle), p.y - p.radius * Math.sin(p.angle), p.color, 2)
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const b = this.particles[i]
      if ((b.time -= dt) <= 0) {
        this.particles.splice(i, 1)
        continue
      }
      b.x += dt * b.vx
      b.y += dt * b.vy
      c.fillStyle = palette[b.color][1]
      sparkle(c, b.x, b.y, b.time * 14)
    }
    c.restore()
    this.map(world)
  }

  map(world) {
    const { c, w, h } = this,
      size = clamp(Math.min(h, w) * 0.145, 71, 132)
    c.save()
    c.translate(w - size - 19, h - size - 20)
    c.fillStyle = '#06122ab3'
    c.strokeStyle = '#94ccff65'
    c.lineWidth = 2
    c.beginPath()
    c.roundRect(0, 0, size, size, 10)
    c.fill()
    c.stroke()
    c.clip()
    const range = Math.max(3800, world.viewRadius * 2)
    const p = world.player
    const local = (value, center) => ((value - center) / range + 0.5) * size
    c.strokeStyle = '#ff446e'
    c.strokeRect(local(0, p.x), local(0, p.y), (size * SIZE) / range, (size * SIZE) / range)
    c.globalAlpha = 0.66
    for (const s of world.snakes) {
      c.fillStyle = palette[s.color][2]
      for (let i = 0; i < s.path.length; i += Math.max(7, Math.floor(range / (size * 6)))) {
        const point = s.path[i]
        c.fillRect(local(point.x, p.x) - 0.8, local(point.y, p.y) - 0.8, 1.6, 1.6)
      }
    }
    c.globalAlpha = 1
    for (const s of world.snakes) {
      c.fillStyle = s === p ? '#fff' : p.canEat(s) ? edibleColor : palette[s.color][2]
      c.beginPath()
      c.arc(local(s.x, p.x), local(s.y, p.y), s === p ? 3.8 : 1.8, 0, tau)
      c.fill()
    }
    const leader = world.leader
    if (leader)
      crown(
        c,
        clamp(local(leader.x, p.x), 8, size - 8),
        clamp(local(leader.y, p.y) - 6, 8, size - 8),
        12,
      )
    c.restore()
  }
}
