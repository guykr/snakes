# Gulp!

This experimental branch opens Gulp! at `/`. The built `dist/index.html` is a
standalone copy of Gulp! that works offline. To compare the two games, run
`npm run dev` and open `/classic.html` for Snake Rush. Each game stores its own
record and preferences.

## How to play

Choose Pip, Boba or Sunny and press Play or Enter. Steer with the mouse,
arrows or WASD. Hold Space or a mouse button to boost. On a touchscreen,
drag to steer and hold a second finger down to boost. Pause with P, Escape
or the pause button.

- Swim into any smaller creature to eat it, even if it touches you from behind.
  Green arrows mark prey. Red exclamation marks warn of larger creatures that
  can eat you. Equal sizes bounce apart.
- Only catches grow your body. Every catch adds one to your score. Larger prey
  fill more of the growth bar. Rivals feed on each other, grow and change
  form after every third meal until they reach Sea Dragon.
- Each full bar takes you up one level. The camera pulls back as you enter a
  fresh habitat with larger rivals. You keep your color and total catches.
  Fill the final bar to win.

| Level | Form | Growth needed |
| --- | --- | --- |
| 1 | Your starter | 6 |
| 2 | Puff | 10 |
| 3 | Manta | 14 |
| 4 | Shark | 18 |
| 5 | Sea Dragon | 22 |

The fixed-step simulation lives in `src/reef/ocean.js`. The interface, creatures,
water and camera are in `src/reef/`. Both games use `src/controls.js` and
`src/audio.js`. Run `node --test test/ocean.test.js` for the food chain or
`npx playwright test reef.spec.js` for the interface. See [Development](#development)
and [Play over Wi-Fi](#play-over-wi-fi) below.

## Snake Rush comparison

A single-player browser game with free steering, 18 computer-controlled rivals, and a 22,800 × 22,800 arena. All artwork, sounds, fonts, and logic run locally.

### Depth layers

Your current score sets your layer. Start on Layer 1 and descend at **150**, **600**, **2,400**, **9,600** points and every fourfold increase after that. The top-right indicator shows the next threshold. Losing points to a Ghost can lift you back up. The shrinking ring gives you 1.2 seconds to clear other snakes on arrival in either direction. Borders always remain lethal.

Blue silhouettes are live snakes swimming below you. You can cross them safely. Shallower snakes disappear from view. Collisions, bites, Ghost Drain, Magnet, pellets, power-ups, and food trails stay within their own layer. The crown and radar track your current layer.

Layers 1 and 2 have about 21,600 scattered pellets worth 2 points each. From Layer 3 through Layer 7, each dive halves the density and doubles the points per pellet, up to 64 points. This keeps the view clear as the camera pulls back. The six pellets on your opening path are worth 1 point each.

When you or a rival lands on a deeper layer, a blue shockwave pushes nearby snakes away on that layer. It reaches about five snake widths from the landing point and hits hardest near the center. A return dive after floating also creates a wave. Rising to a shallower layer does not.

Two obstacles appear from Layer 2 onward. Only your head triggers them. Both keep a consistent size on screen as you grow. Their positions stay fixed, and their contact boundaries follow the visible obstacles as the camera zooms out.

- **Cyan repellers** bounce snakes away. Hold boost as you hit one to float up exactly one layer for five seconds. You can eat and hunt there. When the countdown ends, you dive to the layer for your current score. Another repeller during the float just bounces you away.
- **Red spikes** kill on contact even with Ghost. The arrival ring protects against both obstacles while you steer clear. Second Chance works after a spike hit.

### Play Snake Rush

Open `/classic.html` on the development server. Use the menu arrows to choose Viper, Classic, or Visor, then choose a color and press Play or Enter.

| Input | Steer | Boost |
| --- | --- | --- |
| Keyboard | Arrow keys or WASD, including diagonals | Hold Space |
| Mouse | Point where you want to go | Hold a mouse button |
| Touch | Drag anywhere | Hold a second finger down |

Press Escape or P to pause. Your own tail is safe. Avoid the border and other snakes. On head-on impact, both snakes die unless one can eat the other or Ghost is active. A defeated snake dissolves from head to tail, leaving a glowing trail of food for 36 seconds. Thicker snakes leave larger balls worth more points, scattered across the width of their bodies.

Earn **100 points at normal speed** for one Second Chance per run. Boosting pauses the meter. Points earned during boost still grow your snake and count toward your score, but never fill the meter. Release boost to resume from where you left off.

After a death, choose Continue to keep your score and size in the same arena, or Start over for a fresh run. Continuing clears active powers and replaces them with three seconds of Ghost. Your old food drops disappear, and the border is still lethal.

The longest snake in each layer wears its crown. A snake at least three times as long as another can eat it by steering its head into any part of the smaller snake. The hunter receives one third of the usual dropped food immediately. The rest stays on the trail. Lime outlines and EAT badges mark edible rivals and a red ! warns of hunters that can eat you. Ghost lets both snakes pass through each other.

The field starts with 360 scattered power-ups and one on your opening path. Power-ups work together. Each pickup adds its full duration to the time remaining. The combined strength lasts until that power's timer runs out, then starts fresh on the next pickup.

Pink sparks spiral toward your head for Magnet. Gold bands travel down your body for Growth, and violet trails brighten when you boost with Ghost. These effects stack. Each effect flickers during its final three seconds. The timers in the upper left stay visible even when reduced motion disables the animations.

- Magnet adds 9 seconds. Repeated pickups multiply pull speed and range by 1.5 each, up to 2.25× the original magnet.
- Double growth adds 10 seconds. The multiplier rises from 2× to 4× to 8× and applies to food, trails, and bites.
- Ghost adds 6 seconds of safe passage through rivals. The border remains lethal.

#### Ghost Drain

Boost through a purple DRAIN target with your head to steal 20% of its current score, rounded up to a maximum of 50 points. A hit shortens the rival and adds the stolen growth to you. Double growth multiplies your gain without increasing the rival's loss. Cross several rivals to chain steals.

Each rival can be drained once per uninterrupted Ghost effect, including extensions. A new Ghost after expiry resets the targets. Other ghosts are immune. Rivals can use the same attack, but you keep your peak score and any earned Second Chance. The three seconds of Ghost after a continue work the same way.

The camera pulls back as your snake grows longer and thicker. Cruise and boost speed scale with zoom, with a gradual bonus of up to 12%. Double your snake's thickness and you can pick up food from twice as far away. Power-ups get a little extra reach, and Magnet pulls food from beyond your pickup area.

After the first three seconds, rivals anticipate your route and dash across it. Smaller rivals try to evade you. Once you have 90 points, some new rivals start closer to your size.

The radar shows nearby snakes and approaching boundaries. The game keeps the best score, head, color, and sound setting in local storage when available.

## Play over Wi-Fi

Connect the computer and phone to the same trusted network. From the project folder on the host, run `npm run lan -- --host <LAN-IP>` with the computer's local IPv4 address. On a Mac with Wi-Fi on en0, you can use

```sh
npm run lan -- --host "$(ipconfig getifaddr en0)"
```

Open the Network URL printed by Vite on the other device. Keep the host awake and the command running while playing. Press Ctrl+C to stop sharing. Restart the command to pick up code changes or a new Wi-Fi address.

This serves the built game on port 4173. Each browser runs its own arena with computer-controlled rivals and saves its own scores.

## Development

Use Node.js 22.12+ and npm. From a fresh checkout, run

```sh
npm ci
npx playwright install chromium
npm run dev
```

Open the local URL printed by Vite. Chromium is only needed for browser tests and screenshots.
See [AGENTS.md](AGENTS.md) for the code map and focused test commands.

| Command | What it does |
| --- | --- |
| `npm run check` | Runs `npm test` followed by `npm run test:browser`. |
| `npm test` | Runs the Node simulation and animation tests without a browser. |
| `npm run build` | Creates a standalone `dist/index.html` with embedded assets. |
| `npm run test:browser` | Builds once, checks controls, audio and rendering against Vite, and verifies the HTML plays offline in isolation. |
| `npm run capture` | Builds and saves desktop and emulated phone screenshots of the menu and opening play in a new `previews/capture-*` folder. |

Playwright starts its own server on `127.0.0.1:5196`. Keep that port free.
Check `test-results/` for failure screenshots before rerunning tests.
The capture script fixes the browser clock and random seed for comparisons on the
same machine. These settings apply only to the capture session.

Physics runs at 120 fixed steps per second. Rendering uses requestAnimationFrame with adaptive canvas resolution. A spatial grid limits food queries to nearby cells. Rivals far outside the view are replaced near the player's region to keep encounters frequent across the large map.

Fredoka is distributed under the SIL Open Font License. The standalone build embeds the font license.
