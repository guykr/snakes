let context
let lastSnack = 0
export function unlock() {
  if (!window.AudioContext) return
  context ??= new AudioContext()
  if (context.state === 'suspended') context.resume().catch(() => {})
}

export function play(sound) {
  if (!context) return
  const time = context.currentTime
  if (sound === 'eat') {
    if (time - lastSnack < 0.05) return
    lastSnack = time
  }
  const frequencies = {
    eat: [590 + Math.random() * 155],
    choose: [450],
    start: [330, 494, 659],
    power: [523, 659, 784, 1047],
    drain: [415, 622, 830, 1244],
    drained: [369, 277, 185],
    death: [262, 196, 147, 110],
  }[sound]
  frequencies.forEach((hz, i) => {
    const wave = context.createOscillator(),
      gain = context.createGain()
    const start = time + i * 0.083
    wave.type = 'sine'
    wave.frequency.setValueAtTime(hz, start)
    wave.frequency.exponentialRampToValueAtTime(hz * (sound === 'death' ? 0.65 : 1.23), start + 0.135)
    gain.gain.setValueAtTime(0.001, start)
    gain.gain.exponentialRampToValueAtTime(0.076, start + 0.009)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.18)
    wave.connect(gain).connect(context.destination)
    wave.start(start)
    wave.stop(start + 0.2)
  })
}
