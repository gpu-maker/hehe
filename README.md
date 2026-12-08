# LAST WITHDRAWAL

A low-poly, third-person bank heist game built with **Three.js (r128)**, HTML5, CSS3 and vanilla JavaScript.
No build step, no backend, no Node.js: open `index.html` and play.

---

## How to run

1. Unzip the `LAST_WITHDRAWAL` folder anywhere.
2. Double-click **`index.html`** (Chrome, Edge or Firefox recommended).
3. Click **START HEIST**. The game captures your mouse; press **Esc** to pause and release it.

An internet connection is needed on first load: Three.js and the optional post-processing passes are loaded from
public CDNs (cdnjs → jsDelivr → unpkg fallbacks). If bloom/grading scripts fail to load, the game still runs without them.
If Three.js itself cannot be loaded, or WebGL is missing, a clear error screen is shown instead of a blank page.

All models, textures and sounds are generated procedurally at runtime, so nothing else needs to be downloaded.

---

## Controls

| Key | Action |
| --- | --- |
| **W A S D** | Move / drive |
| **Mouse** | Camera |
| **Left click** | Shoot |
| **Right click** | Aim (over-the-shoulder) |
| **Shift** | Sprint |
| **Space** | Jump / handbrake while driving |
| **E** | Interact (tap or hold, as prompted) |
| **R** | Reload |
| **F** | Enter / exit vehicle (carjack occupied cars) |
| **H** | Horn |
| **Esc** | Pause / release mouse |
| **Tab** | Toggle the on-screen controls hint |

---

## The heist

1. **Enter** Meridian Savings & Trust through the glass doors.
2. **Find the vault keycard** in the manager's office. The security guard gets suspicious if he sees you in staff areas (watch the *GUARD SUSPICIOUS* meter).
3. **Open the vault** by holding **E** on the keypad. The vault door swings open and a silent alarm goes out.
4. **Bag the cash**: at least 3 of the 6 piles ($860K is on the table).
5. **Escape the bank**: the front doors or the staff exit at the back. Backup arrives as soon as you step outside.
6. **Reach the getaway car** in the east alley (any car works, but the getaway car is faster and tougher).
7. **Lose the police and hide in the safehouse garage** (south-west, green house icon). Police must not see you go in.

**Win:** stop inside the safehouse while no officer has eyes on you.
**Lose:** health reaches zero (WASTED) or you get arrested at one star (BUSTED). Restart from the end screen or the pause menu.

Pickups: first-aid kits and ammo boxes in the bank's break room and security room; downed officers drop magazines.
Health slowly regenerates up to 40 when you avoid damage.

---

## Wanted system

| Stars | Police response |
| --- | --- |
| ★ | Nearby officers investigate and try to arrest you |
| ★★ | Active pursuit; officers open fire |
| ★★★ | Reinforcements are dispatched on foot |
| ★★★★ | Police cruisers join the chase and try to ram you |
| ★★★★★ | Maximum response: more units, faster spawns, better aim |

Police **do not** know where you are at all times. They learn your position from:
- **Sight**: vision cones, range and line-of-sight raycasts. Concealment cuts their range to a few metres.
- **Hearing**: gunfire within earshot gives them an approximate position.
- **Radio**: witnesses calling 911, the guard's panic button, the bank's silent alarm.

When they lose sight of you, the stars flash and a search timer runs. They check your last known position, then
spread out and check nearby alleys and hiding spots. Stay hidden until the timer runs out and they lose the trail.
Hiding spots (dumpsters, hedges, bushes, the garage) are shown as blue dots on the minimap while you are wanted.

---

## Project structure

```
LAST_WITHDRAWAL/
├── index.html          Boot loader (CDN fallbacks, progress, error screen) + all UI markup
├── style.css           Menus and HUD
├── README.md
├── js/
│   ├── loader-config.js  CDN + script manifest used by the boot loader
│   ├── main.js           Renderer, post-processing, input/pointer lock, game state, main loop, restart
│   ├── player.js         Player rig, locomotion, collision, interaction, vehicles, health
│   ├── camera.js         Third-person camera: orbit, aim, collision, shake, chase cam, menu cam
│   ├── weapons.js        Glock 17-style model, ballistics, player weapon (ammo, recoil, reload)
│   ├── policeAI.js       Officers + guard FSM, perception, combat, police car AI, dispatch
│   ├── wantedSystem.js   Five-star heat, sightings, search and evasion
│   ├── vehicles.js       Procedural cars, physics, collisions, lights, traffic AI
│   ├── bank.js           Bank exterior/interior, doors, vault, cash, pickups, alarm
│   ├── city.js           Environment, roads, buildings, props, trees, lights, road graph
│   ├── collision.js      Utilities, geometry batching, AABB world + DDA raycasts, A* navigation grid
│   ├── characters.js     Humanoid rig + procedural animation, actor base, civilians
│   ├── missions.js       Objective chain, marker, interaction system, win condition
│   ├── effects.js        Pooled particles, tracers, muzzle flashes, decals, shells, cash
│   ├── audio.js          Procedural WebAudio sound effects, siren, engine, alarm, music bed
│   └── ui.js             HUD, minimap, menus, settings
└── assets/
    ├── models/   (procedural: see characters.js, vehicles.js, weapons.js)
    ├── textures/ (procedural canvas textures: see city.js)
    └── sounds/   (procedural WebAudio: see audio.js)
```

The `assets` folders are placeholders. Every asset is generated in code so the game runs straight from `index.html`
without a local web server (browsers block loading model files over `file://`).

---

## Technical notes

- **Rendering:** ACES Filmic tone mapping, sRGB output, PCF soft shadows from a sun that follows the player (texel-snapped
  to avoid shimmering), hemisphere + ambient fill, exponential fog, PMREM sky reflections on glass, paint and metal.
- **Post-processing (optional):** MSAA half-float render target, Unreal bloom, and a custom grade pass (split toning,
  contrast, saturation, vignette, chromatic aberration, film grain, damage desaturation).
- **Efficiency:** the static world is batched into about 15 merged, vertex-coloured meshes. Trees, light pools and lamp
  glows are instanced. Particles, tracers, decals, shells and lights are pooled, and the number of lights stays fixed so
  shaders never recompile mid-game.
- **Collision:** a spatial-hash AABB world with cylinder push-out for characters, step-up/stairs, ceilings,
  multi-circle car hulls, car-vs-car impulses, car-vs-pedestrian impacts and Amanatides–Woo DDA raycasts for bullets,
  line of sight and camera collision.
- **AI navigation:** a 1 m navigation grid with obstacle inflation, door awareness, A* with a binary heap,
  string-pulled paths, stuck detection and local separation. Police cars use a road graph (Dijkstra) and obstacle feelers.
- **Delta-time** simulation with a clamped step, and window resizing are handled.

### Settings

The quality preset (Low / Medium / High / Ultra) controls render scale and shadow resolution.
You can also toggle bloom and grading, shadows, FOV, mouse sensitivity, invert Y, volume, camera shake and an FPS counter.
Settings are saved in `localStorage`.

### Troubleshooting

- **Black screen or error screen:** make sure WebGL is enabled and the CDNs are reachable.
- **Low FPS:** pick the *Low* or *Medium* preset, or turn off bloom and shadows in Settings.
- **Mouse not captured:** click inside the game. Some embedded browsers block pointer lock; the game then falls back to free mouse movement.

*LAST WITHDRAWAL is a work of fiction. All names, places and weapons are fictional video-game representations.*
