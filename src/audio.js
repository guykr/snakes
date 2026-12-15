let context, output, noise, rush
let lastSnack = -Infinity
let streak = 0
const notes = [330, 392, 494, 587, 659, 784, 988, 1175]
const lastPlayed = new Map()

export function unlock() {
  if (!window.AudioContext) return
  if (!context) {
    context = new AudioContext()
    // Keep overlapping hits and reward chords below the clipping point.
    const compressor = context.createDynamicsCompressor()
    compressor.threshold.value = -14
    compressor.knee.value = 6
    compressor.ratio.value = 8
    compressor.attack.value = 0.003
    compressor.release.value = 0.12
    output = context.createGain()
    const master = context.createGain()
    master.gain.value = 0.62
    output.connect(compressor).connect(master).connect(context.destination)

    noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate)
    const samples = noise.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
  }
  if (context.state !== 'running') context.resume().catch(() => {})
}

export function setMuted(muted) {
  if (!context) return
  if (muted) setBoost(false)
  output.gain.setTargetAtTime(muted ? 0 : 1, context.currentTime, 0.005)
}

// Each voice fades in before its decay, even for the shortest clicks.
function envelope(source, start, duration, volume, attack) {
  const amp = context.createGain()
  amp.gain.setValueAtTime(0, start)
  amp.gain.linearRampToValueAtTime(volume, start + attack)
  amp.gain.exponentialRampToValueAtTime(0.0001, start + duration)
  source.connect(amp).connect(output)
}

function tone(start, from, to, duration, volume, type = 'sine', attack = 0.005) {
  const wave = context.createOscillator()
  wave.type = type
  wave.frequency.setValueAtTime(from, start)
  wave.frequency.exponentialRampToValueAtTime(to, start + duration * 0.44)
  envelope(wave, start, duration, volume, attack)
  wave.start(start)
  wave.stop(start + duration)
}

function wind(start, from, to, seconds) {
  const source = context.createBufferSource()
  source.buffer = noise
  const filter = context.createBiquadFilter()
  filter.type = 'bandpass'
  filter.Q.value = 0.85
  filter.frequency.setValueAtTime(from, start)
  filter.frequency.exponentialRampToValueAtTime(to, start + seconds)
  source.connect(filter)
  return { source, filter }
}

function puff(start, from, to, duration, volume, attack = 0.006) {
  const { source, filter } = wind(start, from, to, duration * 0.65)
  envelope(filter, start, duration, volume, attack)
  source.start(start, Math.random())
  source.stop(start + duration)
}

// A single quiet loop lasts for the entire press, regardless of frame rate.
export function setBoost(active) {
  if (!context || active === Boolean(rush)) return
  const t = context.currentTime
  if (!active) {
    rush.amp.gain.setTargetAtTime(0, t, 0.032)
    rush.source.stop(t + 0.2)
    rush = null
    return
  }
  const { source, filter } = wind(t, 180, 460, 0.26)
  source.loop = true
  const amp = context.createGain()
  amp.gain.setValueAtTime(0, t)
  amp.gain.setTargetAtTime(0.05, t, 0.065)
  filter.connect(amp).connect(output)
  source.start(t)
  rush = { source, amp }
  puff(t, 420, 1850, 0.35, 0.21, 0.075)
  tone(t, 98, 294, 0.32, 0.09, 'triangle', 0.045)
}

// Bell-like plucks share a scale with the food streak.
function chime(start, pitches, spacing, duration = 0.42) {
  pitches.forEach((hz, i) => {
    const t = start + spacing * i
    tone(t, hz * 1.01, hz, duration, 0.105)
    tone(t, hz * 2.01, hz * 2, duration * 0.52, 0.033)
  })
}

export function play(sound) {
  if (!context) return
  const t = context.currentTime
  // A giant can collect dozens of drops in a single simulation step.
  if (t - (lastPlayed.get(sound) ?? -Infinity) < 0.055) return
  lastPlayed.set(sound, t)

  switch (sound) {
    case 'eat': {
      streak = t - lastSnack < 0.42 ? streak + 1 : 0
      lastSnack = t
      const hz = notes[streak < notes.length ? streak : 4 + (streak % 4)]
      tone(t, hz * 0.64, hz, 0.115, 0.13)
      tone(t, hz * 1.8, hz * 2, 0.055, 0.026)
      puff(t, 2100, 680, 0.045, 0.1)
      break
    }
    case 'choose':
      tone(t, 590, 880, 0.095, 0.075)
      break
    case 'start':
      lastSnack = -Infinity
      tone(t, 164, 82, 0.36, 0.15, 'triangle')
      chime(t, [330, 494, 659, 988], 0.065)
      break
    case 'magnet':
      puff(t, 250, 3200, 0.39, 0.21, 0.14)
      tone(t, 165, 660, 0.44, 0.085, 'triangle', 0.115)
      chime(t + 0.18, [659, 988], 0.055)
      break
    case 'double':
      chime(t, [494, 659, 988, 1318], 0.06, 0.34)
      tone(t + 0.16, 165, 330, 0.3, 0.12, 'triangle')
      break
    case 'ghost':
      puff(t, 3200, 430, 0.68, 0.17, 0.09)
      tone(t, 415, 622, 0.7, 0.084, 'sine', 0.115)
      tone(t, 422, 617, 0.74, 0.067, 'sine', 0.125)
      tone(t + 0.17, 1244, 830, 0.55, 0.04, 'sine', 0.085)
      tone(t + 0.32, 622, 415, 0.49, 0.055, 'sine', 0.11)
      break
    case 'bounce':
      tone(t, 165, 510, 0.16, 0.13, 'triangle')
      tone(t + 0.06, 490, 330, 0.13, 0.07)
      break
    case 'lift':
      puff(t, 250, 3100, 0.55, 0.19)
      tone(t, 147, 880, 0.61, 0.105, 'sine', 0.1)
      chime(t + 0.08, [440, 659, 880, 1318], 0.08, 0.32)
      break
    case 'dive':
      puff(t, 2300, 180, 0.82, 0.24, 0.1)
      tone(t, 494, 82, 0.88, 0.11, 'sine', 0.07)
      tone(t + 0.46, 164, 330, 0.36, 0.075)
      tone(t + 0.57, 247, 494, 0.31, 0.06)
      break
    case 'drain':
      puff(t, 3300, 450, 0.25, 0.32)
      tone(t, 740, 145, 0.26, 0.135, 'triangle')
      chime(t + 0.095, [622, 1244], 0.06, 0.33)
      break
    case 'drained':
      puff(t, 2100, 220, 0.25, 0.19)
      tone(t, 830, 415, 0.22, 0.12, 'triangle')
      tone(t + 0.105, 622, 208, 0.28, 0.14, 'triangle')
      break
    case 'bite':
      puff(t, 2600, 380, 0.19, 0.48)
      puff(t + 0.032, 3900, 900, 0.075, 0.34)
      puff(t + 0.074, 1500, 350, 0.14, 0.42)
      tone(t, 310, 74, 0.31, 0.21, 'triangle')
      chime(t + 0.09, [392, 784], 0.057, 0.3)
      break
    case 'bonus':
      tone(t + 0.08, 154, 88, 0.21, 0.13)
      tone(t + 0.23, 165, 110, 0.24, 0.16)
      chime(t + 0.25, [659, 988, 1318, 988, 1568], 0.088, 0.52)
      break
    case 'revive':
      puff(t, 200, 2200, 0.55, 0.18, 0.16)
      chime(t, [330, 392, 494, 659, 784, 988, 1318], 0.052, 0.48)
      break
    case 'rewind':
      puff(t, 280, 3200, 0.37, 0.22, 0.17)
      tone(t, 110, 690, 0.36, 0.09, 'triangle', 0.13)
      tone(t + 0.29, 160, 52, 0.92, 0.11)
      break
    case 'death':
      puff(t, 1900, 120, 0.57, 0.42)
      tone(t, 220, 48, 0.78, 0.22, 'triangle')
      tone(t + 0.08, 494, 247, 0.43, 0.1)
      tone(t + 0.23, 330, 82, 0.62, 0.12, 'triangle')
      break
  }
}
