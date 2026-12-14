// Keep the opening sky blue. Beyond the first six layers, advance by
// the golden angle so adjoining depths stay visually distinct.
const hues = [215, 175, 273, 338, 33, 143]
export function layerHue(layer) {
  return hues[layer - 1] ?? (hues.at(-1) + (layer - hues.length) * 137.508) % 360
}

// Recolor just the baked sky, preserving cloud texture and star brightness.
export function shadeSky(sky, layer) {
  if (layer === 1) return sky
  const canvas = document.createElement('canvas')
  const w = (canvas.width = sky.width)
  const h = (canvas.height = sky.height)
  const c = canvas.getContext('2d', { alpha: false })
  c.drawImage(sky, 0, 0)
  const hue = layerHue(layer)
  const tint = c.createLinearGradient(0, 0, w, h)
  tint.addColorStop(0, `hsl(${hue - 16} 85% 43%)`)
  tint.addColorStop(0.5, `hsl(${hue} 80% 43%)`)
  tint.addColorStop(1, `hsl(${hue + 18} 85% 43%)`)
  c.globalCompositeOperation = 'color'
  c.globalAlpha = 0.87
  c.fillStyle = tint
  c.fillRect(0, 0, w, h)
  return canvas
}

// Bake the nebula at resize time. Several layers of smoothed noise give
// the clouds a fine grain without putting a filter in the frame loop.
export function paintSky(ctx, w, h) {
  let seed = 293
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const panel = document.createElement('canvas')
  const width = (panel.width = 512),
    height = (panel.height = 384)
  const c = panel.getContext('2d')
  const pixels = c.createImageData(width, height)
  const cells = Float32Array.from({ length: 65536 }, rand)
  const blend = (a, b, f) => a + (b - a) * f
  const ease = (t) => t * t * (3 - 2 * t)
  function noise(x, y) {
    const i = Math.floor(x) + Math.floor(y) * 256
    const dx = ease(x % 1)
    return blend(
      blend(cells[i], cells[i + 1], dx),
      blend(cells[i + 256], cells[i + 257], dx),
      ease(y % 1),
    )
  }
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const u = x / width,
        v = y / height
      const bend = noise(u * 5, v * 4) - 0.5
      const cloud =
        noise(u * 9 + 2, v * 6 + 1) * 0.49 +
        noise(u * 24, v * 21) * 0.29 +
        noise(u * 53, v * 49) * 0.14 +
        noise(u * 153, v * 148) * 0.08
      const distance = v - 0.72 + u * 0.48 + bend * 0.52
      const light = Math.exp(-distance * distance * 14) * Math.pow(cloud, 3)
      const violet = (1 + Math.cos(8 * u + 2 * v)) * 0.5
      const k = (x + y * width) * 4
      pixels.data[k] = 12 + violet * 103
      pixels.data[k + 1] = 36 + (1 - violet) * 141
      pixels.data[k + 2] = 245
      pixels.data[k + 3] = Math.min(150, light * 305)
    }
  c.putImageData(pixels, 0, 0)
  ctx.drawImage(panel, 0, 0, w, h)
  for (let i = 0; i < (w * h) / 970; i++) {
    const x = rand() * w,
      y = rand() * h
    const radius = 0.15 + 0.93 * rand() ** 3
    ctx.fillStyle = 'rgba(183,214,255,' + (0.12 + rand() * 0.5) + ')'
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.fill()
  }
}
