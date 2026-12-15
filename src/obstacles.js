const BASE_RADIUS = 38

// One obstacle per jittered cell. Collision probes only visit the cells
// overlapped by the head, even when the camera covers the whole arena.
export class ObstacleField {
  constructor(layer, { min, size }, scale) {
    this.min = min
    // Bound the grid even after the camera reaches its zoom limit.
    this.count = Math.min(32, Math.max(2, 2 * Math.round(size / (2 * 650 * scale))))
    this.cell = size / this.count
    // Preserve the original spacing for background rivals until the first visit.
    this.radius = this.cell * 0.073
    const field = this
    this.items = []
    let seed = layer * 73819
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const position = (i) => min + (i + 0.23 + 0.54 * random()) * this.cell
    for (let row = 0; row < this.count; row++) {
      for (let col = 0; col < this.count; col++) {
        this.items.push({
          x: position(col),
          y: position(row),
          get radius() {
            return field.radius
          },
          type: (row + col + layer) % 2 ? 'spikes' : 'repeller',
        })
      }
    }
  }

  // Share the contact radius with every sprite without resizing the grid.
  setZoom(zoom) {
    this.radius = BASE_RADIUS / zoom
  }

  contact(point, radius) {
    const reach = radius + this.radius
    const x = point.x - this.min, y = point.y - this.min
    const left = Math.max(0, Math.floor((x - reach) / this.cell))
    const top = Math.max(0, Math.floor((y - reach) / this.cell))
    const right = Math.min(this.count - 1, Math.floor((x + reach) / this.cell))
    const bottom = Math.min(this.count - 1, Math.floor((y + reach) / this.cell))
    for (let j = top; j <= bottom; j++) {
      for (let i = left; i <= right; i++) {
        const o = this.items[j * this.count + i]
        const distance = (point.x - o.x) ** 2 + (point.y - o.y) ** 2
        // Leave a little forgiveness between the spike tips.
        const hit = radius + (o.type === 'spikes' ? 0.9 : 1) * o.radius
        if (distance <= hit * hit) return o
      }
    }
  }
}
