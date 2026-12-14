// A sparse uniform grid. Food lookups depend on the visible area or the
// pickup radius, not on the number of pellets on the entire field.
const CELL = 200
const key = (x, y) => x + y * 1000
const index = (n) => Math.floor(n / CELL)

export class FoodGrid {
  constructor(items = []) {
    this.cells = new Map()
    this.drops = new Set()
    for (const f of items) this.add(f)
  }

  add(f) {
    const k = key(index(f.x), index(f.y))
    if (!this.cells.has(k)) this.cells.set(k, new Set())
    this.cells.get(k).add(f)
    if (f.expires) this.drops.add(f)
  }

  remove(f) {
    this.cells.get(key(index(f.x), index(f.y))).delete(f)
    if (f.expires) this.drops.delete(f)
  }

  pull(f, s, fraction) {
    const x = f.x + (s.x - f.x) * fraction
    const y = f.y + (s.y - f.y) * fraction
    const moved = index(x) !== index(f.x) || index(y) !== index(f.y)
    if (moved) this.remove(f)
    f.x = x
    f.y = y
    if (moved) this.add(f)
  }

  near(point, rx, ry = rx) {
    const found = []
    const left = index(point.x - rx),
      right = index(point.x + rx)
    const top = index(point.y - ry),
      bottom = index(point.y + ry)
    for (let y = top; y <= bottom; y++)
      for (let x = left; x <= right; x++) {
        const bucket = this.cells.get(key(x, y))
        if (!bucket) continue
        for (const f of bucket) {
          if (Math.abs(f.x - point.x) <= rx && Math.abs(f.y - point.y) <= ry) found.push(f)
        }
      }
    return found
  }

  expire(time) {
    for (const f of this.drops) if (f.expires <= time) this.remove(f)
  }
}
