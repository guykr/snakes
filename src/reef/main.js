import '@fontsource-variable/fredoka'
import './reef.css'
import { Ocean, STEP, species, starters } from './ocean.js'
import { ReefView } from './view.js'
import { unlock, play, setMuted } from '../audio.js'
import { bindControls } from '../controls.js'

const $ = (id) => document.getElementById(id)
const view = new ReefView($('field'), $('hero'))
window.addEventListener('resize', () => view.resize())

function save(key, value) {
  try {
    localStorage.setItem('gulp-' + key, value)
  } catch {}
}
function load(key) {
  try {
    return localStorage.getItem('gulp-' + key)
  } catch {
    return null
  }
}

let starter,
  ocean,
  state = 'menu'
let previous = 0,
  accumulator = 0,
  toastUntil = 0
let muted = load('mute') === 'true'
let best = Number(load('best')) || 0
$('best').textContent = best
const sound = (type) => {
  if (!muted) play(type)
}
function soundIcon() {
  $('sound').ariaLabel = muted ? 'Unmute' : 'Mute'
  $('sound')
    .querySelector('use')
    .setAttribute('href', muted ? '#quiet' : '#loud')
}
soundIcon()
$('sound').onclick = () => {
  muted = !muted
  if (!muted) unlock()
  setMuted(muted)
  soundIcon()
  sound('choose')
  save('mute', muted)
}

function choose(i) {
  starter = (i + starters.length) % starters.length
  $('style').textContent = starters[starter]
  $('dots').innerHTML = starters
    .map((_, i) => (i === starter ? '<i class="active"></i>' : '<i></i>'))
    .join('')
  save('starter', starter)
}
$('prev').onclick = () => choose(starter - 1)
$('next').onclick = () => choose(starter + 1)
choose(Number(load('starter')) || 0)
$('help').onclick = () => $('guide').showModal()
$('okay').onclick = () => $('guide').close()

const { controls, clearControls } = bindControls({
  state: () => state,
  player: () => ocean.player,
  head: () => ({ x: view.w / 2, y: view.h / 2 }),
  muted: () => muted,
  cycle: (delta) => choose(starter + delta),
  start,
  pause,
})

function show(mode) {
  state = mode
  const menu = state === 'menu'
  $('menu').hidden = $('help').hidden = !menu
  $('pause').hidden = $('current').hidden = $('hud').hidden = menu
  $('toast').hidden = true
  $('field').style.cursor = menu ? 'default' : 'crosshair'
  $('finish').close()
  document.activeElement.blur()
  clearControls()
  accumulator = 0
}

function start() {
  if (!muted) unlock()
  sound('start')
  ocean = new Ocean(starter)
  toastUntil = 0
  view.lastBite = -1
  show('playing')
  updateHud()
}

function finish(paused, hunter) {
  show(paused ? 'paused' : 'over')
  const { level, player, score, won } = ocean
  if (!paused && score > best) {
    best = score
    $('best').textContent = best
    save('best', best)
  }
  $('title').textContent = paused ? 'Paused' : won ? 'Reef champion!' : 'Gulped!'
  $('reason').textContent = paused
    ? species[player.kind] + ' · ' + ocean.growth + '/' + ocean.goal + ' growth'
    : won
      ? 'You mastered all five forms!'
      : 'A bigger ' + species[hunter.kind] + ' ate you.'
  $('summary').textContent = 'Level ' + level + '  ·  ' + score + ' eaten'
  $('again').textContent = paused ? 'Resume' : 'Play again'
  $('finish').showModal()
}

function pause() {
  if (state === 'playing') finish(true)
}
$('start').onclick = start
$('pause').onclick = pause
$('again').onclick = () => (state === 'paused' ? show('playing') : start())
$('home').onclick = () => show('menu')
$('finish').oncancel = (e) => {
  e.preventDefault()
  show(state === 'paused' ? 'playing' : 'menu')
}
window.addEventListener('blur', pause)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause()
})

function updateHud() {
  const { player, level, score, growth, goal } = ocean
  $('score').textContent = score
  $('level').textContent = 'Lv. ' + level + ' · ' + species[player.kind]
  $('goal').textContent =
    growth + '/' + goal + '  →  ' + (species[starters.length + level - 1] || 'Win')
  $('meter').max = goal
  $('meter').value = growth
}

function feedback() {
  for (const event of ocean.events) {
    if (event.type === 'bite') {
      sound('bite')
      view.lastBite = ocean.time
      view.gain = event.gain
      updateHud()
    } else if (event.type === 'evolve') {
      sound('lift')
      $('toast').textContent = 'Level ' + ocean.level + ' · ' + species[ocean.player.kind] + '!'
      toastUntil = ocean.time + 1.45
    } else if (event.type === 'death') {
      sound('death')
      finish(false, event.hunter)
    } else sound('bounce')
  }
  ocean.events.length = 0
  if (ocean.won) {
    sound('bonus')
    finish(false)
  }
  $('toast').hidden = state !== 'playing' || ocean.time >= toastUntil
}

function frame(now) {
  const dt = Math.min(0.08, (now - previous) / 1000)
  previous = now
  if (state === 'menu') view.menu(now / 1000, starter)
  else if (state === 'playing') {
    controls(ocean.player)
    accumulator += dt
    while (accumulator >= STEP && !ocean.player.dead && !ocean.won) {
      ocean.step()
      accumulator -= STEP
    }
    feedback()
    view.game(ocean)
  }
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
