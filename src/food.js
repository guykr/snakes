// A sparse uniform grid. Food lookups depend on the visible area or the
// pickup radius, not on the number of pellets on the entire field.
const CELL = 200
const CELLS_PER_TILE = 4
export const TILE = CELL * CELLS_PER_TILE
const tileKey = (f) => key(Math.floor(f.x / TILE), Math.floor(f.y / TILE))
// Expanded layers span more than 1,000 cells and extend into negative coordinates.
const key = (x, y) => `${x},${y}`
const index = (n) => Math.floor(n / CELL)

export class FoodGrid {
  constructor(items = [], populateTile = null) {
    this.populateTile = populateTile
    this.populated = new Set()
    this.cells = new Map()
    this.drops = new Set()
    // Conservative bound for contact and viewport queries on this layer.
    this.maxDropSize = 0
    this.tiles = new Map()
    for (const f of items) this.add(f)
  }

  // Deeper fields only need food in regions a snake or camera has visited.
  populate(x, y) {
    const k = key(x, y)
    if (this.populated.has(k)) return
    this.populated.add(k)
    this.populateTile(this, x * TILE, y * TILE)
  }

  // A tile spans 4×4 cells. Only rebuild visible lists when food changes.
  tile(x, y, populate = true) {
    if (populate && this.populateTile) this.populate(x, y)
    const k = key(x, y)
    if (!this.tiles.has(k)) {
      const items = []
      const left = x * CELLS_PER_TILE,
        top = y * CELLS_PER_TILE
      for (let j = top; j < top + CELLS_PER_TILE; j++)
        for (let i = left; i < left + CELLS_PER_TILE; i++) {
          const bucket = this.cells.get(key(i, j))
          if (bucket) for (const f of bucket) items.push(f)
        }
      this.tiles.set(k, items)
    }
    return this.tiles.get(k)
  }

  add(f) {
    this.tiles.delete(tileKey(f))
    const k = key(index(f.x), index(f.y))
    if (!this.cells.has(k)) this.cells.set(k, new Set())
    this.cells.get(k).add(f)
    if (f.expires) {
      this.drops.add(f)
      this.maxDropSize = Math.max(this.maxDropSize, f.size || 0)
    }
  }

  remove(f) {
    this.tiles.delete(tileKey(f))
    this.cells.get(key(index(f.x), index(f.y))).delete(f)
    if (f.expires) {
      this.drops.delete(f)
      if (!this.drops.size) this.maxDropSize = 0
    }
  }

  pull(f, s, fraction) {
    const x = f.x + (s.x - f.x) * fraction
    const y = f.y + (s.y - f.y) * fraction
    const moved = index(x) !== index(f.x) || index(y) !== index(f.y)
    if (moved) this.remove(f)
    f.x = x
    f.y = y
    if (moved) this.add(f)
    else this.tiles.delete(tileKey(f))
  }

  near(point, rx, ry = rx) {
    if (this.populateTile) {
      for (let j = Math.floor((point.y - ry) / TILE); j <= (point.y + ry) / TILE; j++)
        for (let i = Math.floor((point.x - rx) / TILE); i <= (point.x + rx) / TILE; i++)
          this.populate(i, j)
    }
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
