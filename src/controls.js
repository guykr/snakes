import { setBoost } from './audio.js'

const $ = (id) => document.getElementById(id)

export function bindControls({ state, player, head, muted, cycle, start, pause }) {
  const keys = new Set(),
    fingers = new Map()
  let steering = null,
    mouseDown = false,
    mouse = null

  function clearControls() {
    setBoost(false)
    keys.clear()
    fingers.clear()
    steering = mouse = null
    mouseDown = false
    $('stick').hidden = true
  }

  const directions = [
    'ArrowLeft',
    'ArrowRight',
    'ArrowUp',
    'ArrowDown',
    'KeyA',
    'KeyD',
    'KeyW',
    'KeyS',
  ]
  window.addEventListener('keydown', (e) => {
    if ($('guide').open || $('finish').open) {
      if (e.repeat && (e.code === 'Space' || e.code === 'Enter')) e.preventDefault()
      return
    }
    if (state() === 'menu') {
      if (e.code === 'ArrowLeft') cycle(-1)
      if (e.code === 'ArrowRight') cycle(1)
      if (
        (e.code === 'Enter' || e.code === 'Space') &&
        document.activeElement === document.body &&
        !e.repeat
      ) {
        e.preventDefault()
        start()
      }
      return
    }
    if (state() !== 'playing') return
    if (e.code === 'Escape' || e.code === 'KeyP') {
      e.preventDefault()
      pause()
      return
    }
    if (directions.includes(e.code) || e.code === 'Space') {
      e.preventDefault()
      keys.add(e.code)
      if (e.code !== 'Space') mouse = null
    }
  })
  window.addEventListener('keyup', (e) => keys.delete(e.code))

  const field = $('field')
  field.oncontextmenu = (e) => e.preventDefault()
  field.onpointerdown = (e) => {
    if (state() !== 'playing') return
    field.setPointerCapture(e.pointerId)
    if (e.pointerType === 'mouse') {
      mouseDown = true
      mouse = { x: e.clientX, y: e.clientY }
      return
    }
    mouse = null
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (steering === null) {
      steering = e.pointerId
      $('stick').hidden = false
      moveStick(e)
    }
  }

  function moveStick(e) {
    const origin = fingers.get(steering)
    let dx = e.clientX - origin.x,
      dy = e.clientY - origin.y
    const d = Math.hypot(dx, dy)
    if (d > 5) player().target = Math.atan2(dy, dx)
    if (d > 40) {
      dx *= 40 / d
      dy *= 40 / d
      origin.x = e.clientX - dx
      origin.y = e.clientY - dy
    }
    $('stick').style.left = origin.x + 'px'
    $('stick').style.top = origin.y + 'px'
    $('stick').firstElementChild.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'
  }

  field.onpointermove = (e) => {
    if (state() !== 'playing') return
    if (e.pointerType === 'mouse') mouse = { x: e.clientX, y: e.clientY }
    else if (e.pointerId === steering) moveStick(e)
  }
  field.onlostpointercapture =
    field.onpointerup =
    field.onpointercancel =
      (e) => {
        if (e.pointerType === 'mouse') mouseDown = false
        fingers.delete(e.pointerId)
        if (e.pointerId === steering) {
          steering = null
          $('stick').hidden = true
        }
      }

  function controls(p) {
    const held = (a, b) => Number(keys.has(a) || keys.has(b))
    const dx = held('ArrowRight', 'KeyD') - held('ArrowLeft', 'KeyA')
    const dy = held('ArrowDown', 'KeyS') - held('ArrowUp', 'KeyW')
    if (dx || dy) p.target = Math.atan2(dy, dx)
    else if (mouse && head()) {
      const x = mouse.x - head().x,
        y = mouse.y - head().y
      if (x * x + y * y > 144) p.target = Math.atan2(y, x)
    }
    p.boost = keys.has('Space') || mouseDown || fingers.size > 1
    setBoost(p.boost && !muted())
  }

  return { controls, clearControls }
}
