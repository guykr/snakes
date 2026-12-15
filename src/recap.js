import { SIZE } from './world.js'

// Explain a player death for the recap: what ended the run, where it touched
// the player, and where to place the static label. World.step records the cause as it
// resolves the death, so later meals, drains or zoom changes in the same
// step can't move the blame.
export function deathRecap(world, events) {
  const p = world.player
  const cause = events.find((e) => e.type === 'death' && e.snake === p)?.cause
  if (cause?.by) {
    const { by } = cause
    return { killer: by, name: by.name, ring: { x: by.x, y: by.y, radius: by.radius }, x: cause.x, y: cause.y }
  }
  if (cause?.obstacle) return { killer: null, name: 'Spikes', ring: cause.obstacle, x: cause.x, y: cause.y }
  if (world.reason === 'You hit the border') {
    // Mark the closest point on the wall.
    const edges = [
      [p.x, { x: 0, y: p.y }],
      [p.y, { x: p.x, y: 0 }],
      [SIZE - p.x, { x: SIZE, y: p.y }],
      [SIZE - p.y, { x: p.x, y: SIZE }],
    ].sort((a, b) => a[0] - b[0])
    return { killer: null, name: 'Border', ring: null, ...edges[0][1] }
  }
  return { killer: null, name: '', ring: null, x: p.x, y: p.y }
}
