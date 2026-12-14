import { diveFrame, liftFrame, drawWake, drawImpact } from './dive.js'
import { TILE } from './food.js'
import { paintSky, shadeSky } from './sky.js'
import {
  DEATH_DURATION,
  drainColor,
  edibleColor,
  deepSnake,
  dissolve,
  snakeArt,
  powerEffects,
  snakePowers,
  obstacleArt,
  pellet,
  powerIcon,
  palette,
} from './art.js'
import { SIZE, SPACE, cameraScale, LAYER_GRACE } from './world.js'

const tau = Math.PI * 2
const clamp = (v, min, max) => Math.min(max, Math.max(min, v))
const dotColors = palette.map(([, , hex]) => hex.slice(1).match(/../g).map((s) => parseInt(s, 16)))

// Blend tiny pellets over the four neighboring pixels so motion stays
// smooth even when the camera pans a fraction of a pixel per frame.
function dot(data, offset, color, weight) {
  if (data[offset + 3] >= weight) return
  data[offset] = color[0]
  data[offset + 1] = color[1]
  data[offset + 2] = color[2]
  data[offset + 3] = weight
}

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

function targetBadge(c, rival, compact, drain, champion) {
  const accent = drain ? drainColor : edibleColor
  const labelWidth = drain ? 56 : 38
  const nameWidth = compact ? 0 : Math.ceil(c.measureText(rival.name).width) + 12
  const width = labelWidth + nameWidth
  const left = -width / 2
  c.beginPath()
  c.roundRect(left, -10, width, 20, 9)
  c.fillStyle = '#081834'
  c.fill()
  c.strokeStyle = accent
  c.lineWidth = 1.5
  c.stroke()
  if (!compact) {
    c.fillStyle = 'white'
    c.fillText(rival.name, labelWidth / 2, 5)
  }
  c.beginPath()
  c.roundRect(left, -10, labelWidth, 20, compact ? 9 : [9, 4, 4, 9])
  c.fillStyle = accent
  c.fill()
  c.font = '700 13px "Fredoka Variable", sans-serif'
  c.fillStyle = drain ? '#35134f' : '#153818'
  c.fillText(drain ? 'DRAIN' : 'EAT', left + labelWidth / 2, 4.5)
  if (champion) crown(c, left - 14, 0, 20)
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
    this.compact = false
    this.clearEffects()
    this.tiles = new Map()
    this.resize()
  }

  adjustQuality(dt) {
    // Shed detail only after sustained missed frames. Keep CSS, controls
    // and physics at their original size and speed.
    // A phone's entire high-DPI canvas can be smaller than the desktop floor.
    const floor = Math.min(1150000, this.w * this.h)
    if (this.pixelLimit <= floor) return
    this.slowFrames = Math.max(0, this.slowFrames + (dt > 0.024 ? 1 : -0.35))
    if (this.slowFrames > 14) {
      this.slowFrames = 0
      this.compact = true
      this.pixelLimit = Math.max(floor, this.canvas.width * this.canvas.height * 0.56)
      const z = this.zoom
      this.resize()
      this.zoom = z
    }
  }

  resize() {
    this.skyLayer = null
    this.oldSky = null
    const w = window.innerWidth,
      h = window.innerHeight
    // A larger viewport should retain at least the usual desktop pixel budget.
    this.pixelLimit = Math.max(this.pixelLimit, Math.min(1150000, w * h))
    const dpr = (this.dpr = Math.min(2, devicePixelRatio, Math.sqrt(this.pixelLimit / (w * h))))
    this.canvas.width = Math.round(w * dpr)
    this.canvas.height = Math.round(h * dpr)
    // A quality change only scales the same background. Resample the
    // existing nebula instead of regenerating its noise during a frame.
    if (this.bg && this.w === w && this.h === h) {
      const copy = document.createElement('canvas')
      copy.width = this.canvas.width
      copy.height = this.canvas.height
      copy.getContext('2d', { alpha: false }).drawImage(this.bg, 0, 0, copy.width, copy.height)
      this.bg = copy
      return
    }
    this.w = w
    this.h = h
    this.tiles.clear()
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

  background(x = 0, y = 0, z = 1, layer = 1, dive = null) {
    const { c, w, h, dpr } = this
    if (this.skyLayer !== layer) {
      // Reuse the departing sky unless a resize invalidated it mid-dive.
      if (dive?.opacity) {
        this.oldSky = this.skyLayer === dive.from ? this.sky : shadeSky(this.bg, dive.from)
      }
      this.sky = shadeSky(this.bg, layer)
      this.skyLayer = layer
    }
    c.resetTransform()
    c.drawImage(this.sky, 0, 0)
    if (this.oldSky && dive?.opacity) {
      c.globalAlpha = dive.opacity
      c.drawImage(this.oldSky, 0, 0)
      c.globalAlpha = 1
    } else this.oldSky = null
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

  clearEffects() {
    this.particles = []
    this.drains = []
    this.deaths = []
  }

  burst(x, y, color, n) {
    // A single bite through overlapping trails can trigger many pickups.
    n = Math.min(n, 400 - this.particles.length)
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

  drain(event) {
    this.burst(event.x, event.y, 3, 21)
    this.drains.push({ ...event, age: 0 })
  }

  death(snake) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    this.deaths.push({ snake, age: 0 })
    this.burst(snake.x, snake.y, snake.color, 20)
  }

  drawDrains(player, dt, z) {
    const c = this.c
    for (let i = this.drains.length - 1; i >= 0; i--) {
      const hit = this.drains[i]
      hit.age += dt
      if (hit.age > 0.85) {
        this.drains.splice(i, 1)
        continue
      }
      const { x, y, hunter, snake, gain, stolen, age } = hit
      c.save()
      c.translate(x, y)
      c.scale(1 / z, 1 / z)
      c.globalAlpha = Math.min(1, (0.85 - age) * 4)
      if (age < 0.42) {
        c.save()
        c.globalAlpha = 1 - age / 0.42
        c.strokeStyle = drainColor
        c.lineWidth = 4 - age * 7
        c.beginPath()
        c.arc(0, 0, 18 + age * 129, 0, tau)
        c.stroke()
        c.restore()
      }
      // Wisps spiral from the crossing point into the moving ghost's head.
      for (let j = 0; j < 10; j++) {
        const u = (age - j * 0.029) / 0.42
        if (u <= 0 || u >= 1) continue
        const a = j * 2.4 + u * 4
        const r = (24 + 2 * j) * Math.sin(u * Math.PI)
        c.fillStyle = j % 2 ? '#fff' : drainColor
        sparkle(
          c,
          (hunter.x - x) * z * u + Math.cos(a) * r,
          (hunter.y - y) * z * u + Math.sin(a) * r,
          7 - 3 * u,
        )
      }
      if (player === hunter || player === snake) {
        const text = player === hunter ? '+' + gain : '−' + stolen
        c.textAlign = 'center'
        c.font = '700 26px "Fredoka Variable", sans-serif'
        c.lineWidth = 5
        c.strokeStyle = '#210832'
        c.fillStyle = player === hunter ? '#f6daff' : '#ff9aac'
        c.strokeText(text, 0, -26 - age * 66)
        c.fillText(text, 0, -26 - age * 66)
      }
      c.restore()
    }
  }

  // When a pellet is roughly a pixel wide, batch the field in one bitmap.
  // Moving food no longer forces dozens of tile textures to be repainted.
  drawDots(food, x, y, z, t, rx, ry) {
    const { c, canvas, dpr } = this
    // Upscale slightly to give single-pixel food a soft halo. Limit the
    // upload size on large screens, independent of the main canvas DPR.
    const density = Math.min(0.75, Math.sqrt(360000 / (this.w * this.h)))
    const width = Math.ceil(this.w * density)
    const height = Math.ceil(this.h * density)
    if (!this.dotsCanvas || this.dotsCanvas.width !== width || this.dotsCanvas.height !== height) {
      this.dotsCanvas = document.createElement('canvas')
      this.dotsCanvas.width = width
      this.dotsCanvas.height = height
      this.pixels = c.createImageData(width, height)
    }
    const data = this.pixels.data
    data.fill(0)
    const sx = (z * width) / this.w
    const sy = (z * height) / this.h
    const right = Math.min(SIZE, x + rx)
    const bottom = Math.min(SIZE, y + ry)
    const large = []
    for (let j = Math.max(0, Math.floor((y - ry) / TILE)); j * TILE <= bottom; j++) {
      for (let i = Math.max(0, Math.floor((x - rx) / TILE)); i * TILE <= right; i++) {
        for (const f of food.tile(i, j)) {
          if (f.power || f.size) {
            if (Math.abs(f.x - x) <= rx && Math.abs(f.y - y) <= ry) large.push(f)
            continue
          }
          const px = (f.x - x) * sx + width / 2 - 0.5
          const py = (f.y - y) * sy + height / 2 - 0.5
          if (px < 0 || py < 0 || px >= width - 1 || py >= height - 1) continue
          const ix = Math.floor(px)
          const iy = Math.floor(py)
          const u = px - ix
          const v = py - iy
          const offset = (ix + iy * width) * 4
          const color = dotColors[f.color]
          dot(data, offset, color, 320 * (1 - u) * (1 - v))
          dot(data, offset + 4, color, 320 * u * (1 - v))
          dot(data, offset + 4 * width, color, 320 * (1 - u) * v)
          dot(data, offset + 4 * width + 4, color, 320 * u * v)
        }
      }
    }
    this.dotsCanvas.getContext('2d').putImageData(this.pixels, 0, 0)
    c.save()
    c.resetTransform()
    c.drawImage(this.dotsCanvas, 0, 0, canvas.width, canvas.height)
    c.restore()
    for (const f of large) {
      if (f.power) powerIcon(c, f.power, f.x, f.y, 16, t)
      else pellet(c, f, t, z * dpr)
    }
  }

  drawFood(food, x, y, z, t, player) {
    const { w, h, c, dpr } = this
    const margin = Math.max(64, food.maxDropSize * 4.2)
    const rx = w / (2 * z) + margin,
      ry = h / (2 * z) + margin
    if (this.compact && z * dpr < 0.14) {
      this.tiles.clear()
      this.drawDots(food, x, y, z, t, rx, ry)
      return
    }
    if (z > (this.compact ? 0.38 : 0.24)) {
      this.tiles.clear()
      for (const f of food.near({ x, y }, rx, ry)) {
        if (f.power) powerIcon(c, f.power, f.x, f.y, 16, t)
        else pellet(c, f, t)
      }
      return
    }

    // At distant zoom most food is only a pixel or two across. Cache the
    // food and the subpixel pulse of its glow at a stable resolution.
    const scale = z * dpr > 0.31 ? 0.5 : z * dpr > 0.15 ? 0.25 : 0.125
    const pad = 64
    const side = TILE + 2 * pad
    // A Magnet can dirty many tiles every tick. Batch distant changes on
    // slow devices, but always redraw within pickup range of the player.
    const live = side / 2 + player.pickupRadius + player.speed * 0.1
    const next = new Map()
    const right = Math.min(x + rx, SIZE),
      bottom = Math.min(y + ry, SIZE)
    for (let j = Math.max(0, Math.floor((y - ry) / TILE)); j * TILE <= bottom; j++) {
      for (let i = Math.max(0, Math.floor((x - rx) / TILE)); i * TILE <= right; i++) {
        const items = food.tile(i, j)
        if (!items.length) continue
        const left = i * TILE - pad,
          top = j * TILE - pad
        const key = j * 1000 + i
        let tile = this.tiles.get(key)
        if (!tile || tile.scale !== scale) {
          const canvas = document.createElement('canvas')
          canvas.width = canvas.height = side * scale
          tile = { canvas, scale }
        }
        // Large balls and their halos can span several tiles. Draw them
        // directly so they stay round and respond immediately to Magnet.
        if (tile.source !== items) {
          tile.source = items
          tile.balls = items.filter((f) => f.size)
        }
        const nearby =
          Math.abs(left + side / 2 - player.x) < live && Math.abs(top + side / 2 - player.y) < live
        const refresh = !this.compact || nearby || tile.food !== food || t - tile.time >= 0.1
        if (tile.items !== items && refresh) {
          const ctx = tile.canvas.getContext('2d')
          ctx.setTransform(scale, 0, 0, scale, -left * scale, -top * scale)
          ctx.clearRect(left, top, side, side)
          tile.items = items
          tile.food = food
          tile.time = t
          for (const f of items) {
            if (f.size) continue
            if (f.power) powerIcon(ctx, f.power, f.x, f.y, 16, 0)
            else pellet(ctx, f, 0, scale)
          }
        }
        next.set(key, tile)
        c.drawImage(tile.canvas, left, top, side, side)
      }
    }
    for (const tile of next.values()) {
      for (const f of tile.balls) {
        if (Math.abs(f.x - x) <= rx && Math.abs(f.y - y) <= ry) pellet(c, f, t, z * dpr)
      }
    }
    this.tiles = next
  }

  drawDive(world, dive, z, view) {
    const p = world.player
    const c = this.c
    c.save()
    c.translate(p.x, p.y)
    c.scale(1 / z, 1 / z)
    drawWake(c, dive.u, p.radius * z * 1.75, Math.min(this.w, this.h))
    c.restore()

    // Let the old plane sweep out past the player as the camera descends.
    if (!dive.opacity) return
    c.save()
    c.translate(p.x, p.y)
    const scale = dive.surface / dive.zoom
    c.scale(scale, scale)
    c.translate(-p.x, -p.y)
    c.globalAlpha = dive.opacity
    const reach = Math.min(1200, (Math.max(this.w, this.h) / 2 + 60) / (scale * z))
    for (const f of world.foodAt(dive.from).near(p, reach)) {
      if (f.power) powerIcon(c, f.power, f.x, f.y, 16, world.time)
      else pellet(c, f, world.time)
    }
    for (const s of world.snakes) {
      if (s.layer === dive.from) snakeArt(c, s, world.time, 0, z * scale, edibleColor, view)
    }
    for (const o of world.obstaclesAt(dive.from)?.items ?? []) {
      if (Math.abs(o.x - p.x) < reach + o.radius && Math.abs(o.y - p.y) < reach + o.radius)
        obstacleArt(c, o, world.time, z * scale * this.dpr)
    }
    c.restore()
  }

  game(world, dt) {
    const { w, h, c } = this
    const p = world.player,
      t = world.time
    const scale = cameraScale(p, w, h)
    this.zoom = this.zoom === null ? scale : this.zoom + (scale - this.zoom) * (1 - Math.exp(-3 * dt))
    const dive = diveFrame(p, this.diveFrom) ?? liftFrame(p, this.diveFrom)
    const z = this.zoom * (dive?.zoom ?? 1)
    const x = clamp(p.x, Math.min(SIZE / 2, (w * 0.3) / z), Math.max(SIZE / 2, SIZE - (w * 0.3) / z))
    const y = clamp(p.y, Math.min(SIZE / 2, (h * 0.3) / z), Math.max(SIZE / 2, SIZE - (h * 0.3) / z))
    const left = x * z - w / 2,
      top = y * z - h / 2
    this.head = { x: p.x * z - left, y: p.y * z - top }
    this.background(left, top, z, p.layer, dive)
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
    world.viewRadius = Math.hypot(w, h) / (2 * this.zoom) + 200
    const view = {
      left: left / z,
      top: top / z,
      right: (left + w) / z,
      bottom: (top + h) / z,
      compact: this.compact,
      distant: this.compact && z < 0.17,
    }
    const inView = (s) => {
      const pad = s.radius * 3
      return (
        s.maxX >= view.left - pad &&
        s.minX <= view.right + pad &&
        s.maxY >= view.top - pad &&
        s.minY <= view.bottom + pad
      )
    }
    const below = world.snakes
      .filter((s) => s.layer > p.layer && inView(s))
      .sort((a, b) => b.layer - a.layer)
    for (const s of below) {
      const depth = s.layer - p.layer
      deepSnake(c, s, view, z, depth + (dive?.opacity ?? 0))
      if (visible(s, 0) && depth === 1 && !dive?.opacity) {
        c.save()
        c.translate(s.x, s.y - s.radius * 1.15 - 12 / z)
        c.scale(1 / z, 1 / z)
        c.textAlign = 'center'
        c.font = '600 13px "Fredoka Variable", sans-serif'
        c.fillStyle = '#93b6ed'
        c.fillText('↓ Layer ' + s.layer, 0, 0)
        c.restore()
      }
    }
    if (dive) c.globalAlpha = 1 - dive.opacity
    // The simulation freezes on player death. Keep the food reveal and
    // the dissolving skin in sync until the results screen appears.
    const dying = p.dead && this.deaths.find((effect) => effect.snake === p)
    this.drawFood(world.food, x, y, z, t + (dying ? dying.age + dt : 0), p)
    for (let i = this.deaths.length - 1; i >= 0; i--) {
      const effect = this.deaths[i]
      const s = effect.snake
      effect.age += dt
      if (effect.age >= DEATH_DURATION || s.layer !== p.layer) this.deaths.splice(i, 1)
      else if (inView(s)) dissolve(c, s, view, z, effect.age / DEATH_DURATION)
    }
    if (dive) c.globalAlpha = 1
    for (const wave of world.waves) {
      if (wave.layer === p.layer && visible(wave, wave.range * z * 1.2)) drawImpact(c, wave, z)
    }
    for (let i = world.snakes.length - 1; i >= 0; i--) {
      const s = world.snakes[i]
      if (s.layer !== p.layer) continue
      if (inView(s)) {
        const drain = p.canDrain(s)
        const outline = !p.dead && (p.canEat(s) || drain) ? Math.min(0.45, 2.35 / (z * s.radius)) : 0
        if (dive && s === p) this.drawDive(world, dive, z, view)
        if (dive?.opacity && s !== p) {
          deepSnake(c, s, view, z, 1 / dive.opacity)
          c.globalAlpha = 1 - dive.opacity
        }
        snakeArt(c, s, t, outline, z, drain ? drainColor : edibleColor, view, s === p ? dive : null)
        if (dive) c.globalAlpha = 1
        if (s.layerGrace) {
          c.save()
          c.globalAlpha = 0.9 * Math.min(1, s.layerGrace * 4)
          c.strokeStyle = '#a4edff'
          c.lineWidth = 2 / z
          c.beginPath()
          c.arc(
            s.x,
            s.y,
            s.radius * 1.65 * (dive && s === p ? dive.scaleAt(0) : 1) + 7 / z,
            -Math.PI / 2,
            -Math.PI / 2 + (tau * s.layerGrace) / LAYER_GRACE,
          )
          c.stroke()
          c.restore()
        }
        if (s === p) {
          powerEffects(c, s, t, dive)
          snakePowers(c, s, z, dive, this.dpr)
        }
      }
    }
    // Draw solid hazards above trails so a coiled rival can't hide spikes.
    c.save()
    c.globalAlpha = 1 - (dive?.opacity ?? 0)
    for (const o of world.obstaclesAt(p.layer)?.items ?? []) {
      if (visible(o, o.radius * 2 * z)) obstacleArt(c, o, t, z * this.dpr)
    }
    c.restore()
    const leader = world.leader
    // Mark every edible body, but keep text on the closest visible targets.
    const distance = (s) => (p.x - s.x) ** 2 + (p.y - s.y) ** 2
    const badges = world.snakes
      .filter((s) => visible(s, 0) && (p.canEat(s) || p.canDrain(s)))
      .sort((a, b) => distance(a) - distance(b))
      .slice(0, w < 500 ? 3 : 5)
    for (const rival of world.snakes) {
      if (rival.layer !== p.layer || !visible(rival, 50) || dive?.opacity > 0.3) continue
      const champion = rival === leader
      if (!champion && rival === p) continue
      const edible = !p.dead && p.canEat(rival),
        danger = rival.canEat(p)
      const drain = p.canDrain(rival)
      if ((edible || drain) && !champion && !badges.includes(rival)) continue
      const label = (danger ? '! ' : '') + rival.name
      c.save()
      c.translate(rival.x, rival.y - rival.radius * 1.2 - 17 / z)
      c.scale(1 / z, 1 / z)
      c.font = '600 15px "Fredoka Variable", sans-serif'
      c.textAlign = 'center'
      if (edible || drain) {
        targetBadge(c, rival, rival.radius * z < 8 || w < 500, drain, champion)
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
    this.drawDrains(p, dt, z)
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
    // Connect samples a couple of map pixels apart in one stroke per snake.
    const stride = Math.max(1, Math.floor((2 * range) / (size * SPACE)))
    c.lineWidth = 1.6
    c.lineJoin = 'round'
    for (const s of world.snakes) {
      if (s.layer !== p.layer) continue
      c.strokeStyle = palette[s.color][2]
      c.beginPath()
      c.moveTo(local(s.x, p.x), local(s.y, p.y))
      for (let i = s.path.length - 1; i >= 0; i -= stride) {
        const point = s.path[i]
        c.lineTo(local(point.x, p.x), local(point.y, p.y))
      }
      c.lineTo(local(s.path[0].x, p.x), local(s.path[0].y, p.y))
      c.stroke()
    }
    c.globalAlpha = 1
    for (const s of world.snakes) {
      if (s.layer !== p.layer) continue
      c.fillStyle =
        s === p ? '#fff' : p.canDrain(s) ? drainColor : p.canEat(s) ? edibleColor : palette[s.color][2]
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
