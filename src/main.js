import '@fontsource-variable/fredoka'
import './style.css'
import { unlock, play, setBoost, setMuted } from './audio.js'
import { DeathReplay } from './replay.js'
import { Renderer } from './render.js'
import { layerHue } from './sky.js'
import { DEATH_DURATION, palette, powers, powerIcon, obstacleArt } from './art.js'
import { World, STEP, BONUS_SCORE, FLOAT_SECONDS, REVIVE_SECONDS, layerStart } from './world.js'
import { deathRecap } from './recap.js'

const $ = (id) => document.getElementById(id)
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
let replay
const renderer = new Renderer($('field'))
// Repainting the sky is costly, so wait for the window to settle. Paused and
// finished runs don't draw every frame: redraw them on the resized canvas.
let resizing
window.addEventListener('resize', () => {
  clearTimeout(resizing)
  resizing = setTimeout(() => {
    renderer.resize()
    if (state === 'paused' || state === 'over') renderer.game(world, 0)
  }, 150)
})
let color = 0
function select(i) {
  color = (i + palette.length) % palette.length
  for (const [j, b] of [...$('colors').children].entries()) b.setAttribute('aria-pressed', color === j)
}
palette.forEach(([name, light, bright, base, dark], i) => {
  const b = document.createElement('button')
  b.ariaLabel = name
  b.style.cssText = '--light:' + light + ';--bright:' + bright + ';--base:' + base + ';--dark:' + dark
  b.onclick = () => select(i)
  $('colors').append(b)
})
const styles = ['Viper', 'Classic', 'Visor']
let style = 0
function chooseHead(i) {
  style = (i + styles.length) % styles.length
  $('style').textContent = styles[style]
  save('style', style)
}
$('next').onclick = () => chooseHead(style + 1)
$('prev').onclick = () => chooseHead(style - 1)

const save = (key, value) => {
  try {
    localStorage.setItem('rush-' + key, value)
  } catch {}
}
const read = (key) => {
  try {
    return localStorage.getItem('rush-' + key)
  } catch {
    return null
  }
}
let muted = read('mute') === 'true'
let best = Number(read('best')) || 0,
  runBest = best
let state = 'menu',
  world,
  previous = 0,
  accumulator = 0,
  replayTime = 0
let lastLeader,
  biteText,
  biteColor,
  biteUntil = 0
let lastEffects = ''
let lastFloat = 0
const keys = new Set(),
  fingers = new Map()
let steering = null,
  mouseDown = false,
  mouse = null
const sound = (type) => {
  if (!muted) play(type)
}

function audioIcon() {
  $('sound').ariaLabel = muted ? 'Unmute' : 'Mute'
  $('sound')
    .querySelector('use')
    .setAttribute('href', muted ? '#quiet' : '#loud')
}
$('sound').onclick = () => {
  muted = !muted
  if (!muted) unlock()
  setMuted(muted)
  if (state === 'playing') $('sound').blur()
  sound('choose')
  save('mute', muted)
  audioIcon()
}
audioIcon()
$('best').textContent = best
$('meter').max = BONUS_SCORE
$('bonusHint').textContent =
  'Earn ' + BONUS_SCORE + ' points without boosting for one Second Chance. Boosting pauses the meter.'
$('continueHint').textContent =
  'Keep your score and size. Return with ' + REVIVE_SECONDS + ' seconds of Ghost.'
select(Number(read('color')) || 0)
chooseHead(Number(read('style')) || 0)

for (const [key, [name, i]] of Object.entries(powers)) {
  const item = document.createElement('div')
  const icon = document.createElement('canvas')
  icon.width = icon.height = 120
  powerIcon(icon.getContext('2d'), key, 60, 60, 33, 0)
  const description = {
    magnet: '+9s each. Pull up to 2.25× farther.',
    double: '+10s each. Stack 2×, 4×, then 8×.',
    ghost: '+6s. Boost through rivals to steal 20% of their score, up to 50 each.',
  }[key]
  item.innerHTML =
    '<span><b style="color:' + palette[i][1] + '">' + name + '</b><br>' + description + '</span>'
  item.prepend(icon)
  $('powerList').append(item)
}
for (const [type, name, color, tip] of [
  [
    'repeller',
    'Repeller',
    '#74faff',
    'Bounces you away. Boost into it to float up one layer for ' + FLOAT_SECONDS + ' seconds.',
  ],
  ['spikes', 'Spikes', '#ff947c', 'Head contact is lethal, even with Ghost.'],
]) {
  const item = document.createElement('div')
  const icon = document.createElement('canvas')
  icon.width = icon.height = 120
  obstacleArt(icon.getContext('2d'), { type, x: 60, y: 60, radius: 38 }, 0, 1)
  item.innerHTML =
    '<span><b style="color:' + color + '">' + name + ' · Layer 2+</b><br>' + tip + '</span>'
  item.prepend(icon)
  $('powerList').append(item)
}
$('help').onclick = () => $('guide').showModal()
$('okay').onclick = () => $('guide').close()

function clearControls() {
  setBoost(false)
  keys.clear()
  fingers.clear()
  steering = mouse = null
  mouseDown = false
  $('stick').hidden = true
}

function show(mode) {
  state = mode
  const menu = mode === 'menu'
  $('menu').hidden = !menu
  $('help').hidden = !menu
  const watching = mode === 'replay'
  $('record').hidden = watching
  $('replay').hidden = $('rewind').hidden = true
  $('transport').hidden = !watching
  const hideHud = menu || watching
  $('pause').hidden = hideHud
  $('current').hidden = hideHud
  $('leader').hidden = hideHud
  $('depth').hidden = hideHud
  $('effects').hidden = hideHud
  $('bonus').hidden = mode !== 'playing' || world.continueUsed
  $('field').style.cursor = hideHud ? 'default' : 'crosshair'
  $('finish').close()
  // Closing the dialog refocuses #pause, and Enter or Space would press it.
  if (mode === 'playing') document.activeElement.blur()
  clearControls()
  accumulator = 0
}

function start() {
  if (!muted) unlock()
  sound('start')
  save('color', color)
  world = new World(color)
  world.player.style = style
  replay = new DeathReplay()
  replay.record(world)
  saveBest()
  runBest = best
  biteUntil = 0
  renderer.zoom = null
  renderer.clearEffects()
  renderer.head = null
  $('score').textContent = '0'
  $('bonus').classList.remove('ready')
  updateBonus()
  show('playing')
  document.activeElement.blur()
}

function finish(paused) {
  show(paused ? 'paused' : 'over')
  const score = world.player.score
  if (!paused) saveBest()
  // Saves on leaving the page don't count: celebrate those records here.
  // Another tab's higher record does count.
  const record = world.player.peak > runBest && world.player.peak === best
  if (!paused) runBest = best
  const offer = !paused && world.hasContinue
  $('life').toggleAttribute('hidden', !offer)
  $('offer').hidden = !offer
  $('again').className = offer ? 'secondary' : 'primary'
  $('title').textContent = paused
    ? 'Paused'
    : offer
      ? 'Second Chance'
      : record
        ? 'New best!'
        : 'Game over'
  $('reason').textContent = paused ? 'Ready when you are' : world.reason
  $('summary').innerHTML = '<span>Score<b>' + score + '</b></span><span>Best<b>' + best + '</b></span>'
  $('again').textContent = paused ? 'Resume' : offer ? 'Start over' : 'Play again'
  $('finish').showModal()
}
// Another tab may have saved a higher record since this page loaded.
function saveBest() {
  const stored = Number(read('best')) || 0
  const top = Math.max(stored, best, world ? world.player.peak : 0)
  if (top > stored) save('best', top)
  if (top === best) return
  best = top
  $('best').textContent = best
}
function pause() {
  if (state === 'playing') finish(true)
}
$('start').onclick = start
$('pause').onclick = pause
$('continue').onclick = () => {
  if (state !== 'over' || !world.revive()) return
  replay.record(world)
  if (!muted) unlock()
  biteUntil = 0
  renderer.head = null
  renderer.clearEffects()
  renderer.zoom = null
  show('playing')
  sound('revive')
  document.activeElement.blur()
}
// iOS suspends audio in the background. Resume it on this tap.
$('again').onclick = () => {
  if (state !== 'paused') return start()
  if (!muted) unlock()
  show('playing')
}
$('home').onclick = () => {
  saveBest()
  show('menu')
}
// Escape resumes a pause or leaves a finished run, but never throws away a
// Second Chance. The browser may also force the dialog closed on a repeated
// Escape, so handle every close that didn't come from show().
$('finish').oncancel = (e) => {
  if (state === 'over' && world.hasContinue) e.preventDefault()
}
$('finish').onclose = () => {
  // A close queued by Resume can arrive after a blur has paused again.
  if ($('finish').open) return
  if (state === 'paused') show('playing')
  else if (state === 'over') world.hasContinue ? $('finish').showModal() : show('menu')
}
window.addEventListener('blur', pause)
window.addEventListener('pagehide', saveBest)
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return
  saveBest()
  pause()
})

const directions = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS']
window.addEventListener('keydown', (e) => {
  if ($('guide').open || $('finish').open) {
    if (e.repeat && (e.code === 'Space' || e.code === 'Enter')) e.preventDefault()
    return
  }
  if (state === 'replay') {
    const shortcut = e.code === 'Space' || e.code === 'Enter'
    if (e.code === 'Escape' || (shortcut && document.activeElement === document.body)) {
      e.preventDefault()
      if (!e.repeat) endReplay()
    }
    return
  }
  if (state === 'menu') {
    if (e.code === 'ArrowLeft') chooseHead(style - 1)
    if (e.code === 'ArrowRight') chooseHead(style + 1)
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
  if (state !== 'playing') return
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
window.addEventListener('keyup', (e) => {
  keys.delete(e.code)
  if (e.code === 'Space' && state === 'playing') e.preventDefault()
})

const field = $('field')
field.oncontextmenu = (e) => e.preventDefault()
field.onpointerdown = (e) => {
  if (state !== 'playing') return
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
  if (d > 5) world.player.target = Math.atan2(dy, dx)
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
  if (state !== 'playing') return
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
  else if (mouse && renderer.head) {
    const x = mouse.x - renderer.head.x,
      y = mouse.y - renderer.head.y
    if (x * x + y * y > 144) p.target = Math.atan2(y, x)
  }
  p.boost = keys.has('Space') || mouseDown || fingers.size > 1
  setBoost(p.boost && !muted)
}

function updateBonus() {
  if (world.continueUsed) return
  const { bonusProgress, boost } = world.player
  const label = world.hasContinue
    ? 'Second Chance ready'
    : (boost ? 'Meter paused' : 'Second Chance') + ' · ' + bonusProgress + '/' + BONUS_SCORE
  if ($('bonusLabel').textContent === label) return
  $('meter').value = bonusProgress
  $('bonusLabel').textContent = label
  if (world.hasContinue) {
    $('bonus').classList.add('ready')
    sound('bonus')
  }
}

function feedback() {
  updateBonus()
  const p = world.player
  // Overlapping trails can produce many pickup events in a single frame.
  if ($('score').textContent !== String(p.score)) $('score').textContent = p.score
  const seconds = Math.ceil(p.floatLeft)
  if (p.layer !== renderer.layer || seconds !== lastFloat) {
    lastFloat = seconds
    $('nextLayer').textContent = seconds
      ? '↑ Float ' + seconds + 's'
      : '↓ at ' + layerStart(p.layer + 1).toLocaleString('en-US')
  }
  if (p.layer !== renderer.layer) {
    const descending = p.layerGrace > 0 && p.layer > renderer.layer
    renderer.diveFrom =
      (descending || p.floatLeft) && !matchMedia('(prefers-reduced-motion: reduce)').matches
        ? renderer.layer
        : null
    if (descending) sound('dive')
    renderer.layer = p.layer
    renderer.clearEffects()
    $('layer').textContent = 'Layer ' + p.layer
    $('depth').style.setProperty('--shade', layerHue(p.layer))
  }
  $('depth').classList.toggle('entering', p.layerGrace > 0)
  const leader = world.leader
  if (leader !== lastLeader) {
    $('leader').hidden = !leader
    if (leader) {
      $('leaderName').textContent = leader.name
      $('leaderName').style.color = palette[leader.color][1]
    }
    lastLeader = leader
  }
  if (leader && $('leaderScore').textContent !== String(leader.score))
    $('leaderScore').textContent = leader.score
  for (const event of world.events) {
    const { type, food, snake, hunter, gain, stolen } = event
    if (type === 'lift' || type === 'bounce') {
      sound(type)
      renderer.burst(event.obstacle.x, event.obstacle.y, 0, 24)
      if (type === 'bounce' && !p.floatLeft) {
        biteColor = '#85ffff'
        biteText = 'Boost to float up'
        biteUntil = world.time + 1.6
      }
      continue
    }
    if (type === 'drain') {
      if (event.layer === p.layer) renderer.drain(event)
      if (hunter === p || snake === p) {
        const attacking = hunter === p
        sound(attacking ? 'drain' : 'drained')
        biteColor = attacking ? '#f2bdff' : '#ff899a'
        biteText = attacking ? 'Drained ' + snake.name + ' +' + gain : hunter.name + ' stole ' + stolen
        biteUntil = world.time + 1.5
      }
      continue
    }
    if (type === 'eat') {
      sound(food.power || 'eat')
      renderer.burst(
        food.x,
        food.y,
        food.power ? powers[food.power][1] : food.color,
        food.power ? 28 : 6,
      )
    } else {
      if (hunter === p) {
        biteColor = '#bbff49'
        biteText = 'Ate ' + snake.name + '  +' + gain
        biteUntil = world.time + 1.75
        sound('bite')
      }
      if (snake === p) {
        saveBest()
        replayTime = 0
        if (reducedMotion.matches) {
          sound('death')
          renderer.recap = { ...deathRecap(world, world.events), age: 0, still: true }
          show('dying')
          $('effects').hidden = $('depth').hidden = true
        } else {
          renderer.recap = { ...replay.hit, age: 0, still: false }
          show('replay')
        }
      } else if (snake.layer === p.layer && !p.dead) renderer.death(snake)
    }
  }
  world.events.length = 0
  let html = world.time < biteUntil ? '<div style="color:' + biteColor + '">' + biteText + '</div>' : ''
  for (const [key, [name, i]] of Object.entries(powers)) {
    if (!p.effects[key]) continue
    let label = name
    if (key === 'ghost' && p.boost) label = 'Ghost Drain'
    if (key === 'double') label = 'Growth ' + p.growthMultiplier + '×'
    if (key === 'magnet' && p.magnetMultiplier > 1) label += ' ' + p.magnetMultiplier + '×'
    html +=
      '<div style="color:' + palette[i][1] + '">' + label + ' · ' + Math.ceil(p.effects[key]) + 's</div>'
  }
  if (p.effects.ghost && !p.boost) html += '<span class="drainHint">Boost to steal</span>'
  if (html !== lastEffects) $('effects').innerHTML = lastEffects = html
}

function endReplay() {
  if (state === 'replay') finish(false)
}
$('skip').onclick = endReplay

function drawReplay(dt) {
  replayTime += dt
  const shot = replay.sample(replayTime)
  if (reducedMotion.matches) return endReplay()
  if (shot.rewinding && $('replay').hidden) {
    $('replay').hidden = false
    sound('rewind')
  }
  if (shot.impact >= 0 && shot.impact < dt) sound('death')
  $('rewind').hidden = !shot.rewinding
  const label = shot.rewinding ? '«' : shot.impact >= 0 ? 'HIT' : shot.speed.toFixed(1) + '×'
  if ($('speed').textContent !== label) $('speed').textContent = label
  $('played').style.transform = 'scaleX(' + shot.progress + ')'
  renderer.game(world, dt, shot)
  if (shot.impact >= DEATH_DURATION + 0.2) endReplay()
}

function frame(now) {
  const dt = Math.min(0.08, (now - previous) / 1000)
  previous = now
  if (state === 'playing' || state === 'menu') renderer.adjustQuality(dt)
  if (state === 'menu') renderer.menu(now / 1000, color, style)
  else if (state === 'playing') {
    controls(world.player)
    accumulator += dt
    while (accumulator >= STEP && !world.player.dead) {
      world.step()
      if (!reducedMotion.matches) replay.record(world)
      accumulator -= STEP
    }
    feedback()
    if (state === 'replay') drawReplay(0)
    else renderer.game(world, dt)
  } else if (state === 'replay') drawReplay(dt)
  else if (state === 'dying') {
    renderer.game(world, dt)
    if ((replayTime += dt) >= 1.75) finish(false)
  }
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
