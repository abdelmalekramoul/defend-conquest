# Defend & Conquest (browser extension)

A classic real-time strategy game: open your headquarters, dig ore, build a base, and send tanks, soldiers, jets and ships against the enemy. Two high tech armies fight with rail guns, mind control and energy shields. Everything is modelled in realistic 3D and shown from one fixed angle, like the strategy games of around 2000.

![A fight over an ore field](docs/battle.jpg)

## Install (no compiling needed)
1. On GitHub press Code > Download ZIP, then unzip it.
2. Open chrome://extensions (Edge: edge://extensions, Brave: brave://extensions).
3. Turn on "Developer mode".
4. Click "Load unpacked" and choose the "dist" folder.
5. Click the puzzle icon in the toolbar, then "Defend & Conquest". The game opens in a new tab.

Keep the unzipped folder where it is; the browser runs the game from it. The game never goes online.

## What is in it
- **Two armies.** The Coalition builds white towers full of blue light, and has fast tanks, jets, light beams, phase weapons and rail guns. The Dominion builds black armour with glowing seams, and has heavy tanks, lightning, plasma, fire, mind control and airships. 41 units and 34 buildings.
- **Conquest.** One to three computer opponents on four levels, alone or in teams, on 7 battlefields or a new random one each time.
- **Defend.** Build for a few minutes, then hold out against waves that keep growing.
- **Eight missions.** Four for each army.
- **Four superweapons.** Nuclear missile, orbital beam, phase gate and iron veil. Paratroopers come on top of that.
- **Special troops.** Infiltrators who steal credits, psions who take over tanks, phase troopers, sharpshooters, medics, repair rigs, gunships, hover transports, drone carriers and a truck that is one big bomb.
- **More to use.** Ships and submarines, energy shields, engineers who capture buildings and oil derricks, town houses your soldiers can shoot from, crates, and promotions for units that win fights.
- **Your speed.** The game runs from half to four times the normal speed. Change it at any time in the sidebar, in the pause menu or in Settings.
- **Saving.** Five places, and one that is saved by itself every few minutes. "Load game" is in the main menu.

## Controls

| Mouse and keys | What it does |
| --- | --- |
| Click | Select, or give the order that the pointer shows |
| Drag | Select everybody in the box |
| Double click | Select all of the same kind in view |
| Right click | Cancel and deselect |
| Hold the right button, arrow keys, screen edges | Scroll |
| Wheel | Zoom |
| Ctrl + 1 to 9 | Make a group. Its number selects it, pressed twice it goes there |
| Ctrl + click | Fire at the ground, or at anything |
| Shift + click | Add to the selection, or line up more orders. In the sidebar: order five at once |
| A, then click | Attack everything on the way |
| D | Deploy: open the headquarters, dig in, unload |
| S, X | Stop, scatter |
| T, P, N | All of the same kind, all fighters in view, next unit |
| H, Space | Go to the headquarters, go to the last event |
| Q W E R | The four pages of the sidebar |
| K, L | Repair, sell |
| Page Up, Page Down | Game faster, slower |
| M | Sound off and on |
| Esc | Cancel, or open the menu |

If you like to give orders with the right button, or want a bigger or smaller mouse pointer, change it in Settings. If the game is not smooth on your computer, choose the quality "Low" there.

## Compile after changing the code
1. Install Node.js (version 22.18 or newer) from https://nodejs.org
2. Open a terminal inside the project folder.
3. Run: npm install
4. Run: npm run build
5. On the extensions page, press the reload arrow on Defend & Conquest.

`npm start` opens a test server, `npm run check` checks the types and `npm test` plays battles and missions without a picture.

## Where things are (src folder)
- data: every number of every unit and building, the battlefields, the missions, what is said
- sim: the battle itself: moving, shooting, ore, building, the computer commander. It knows nothing about the screen
- art: the 3D models, made of code
- render: the picture: ground, water, light, units, explosions, radar, the photos in the sidebar
- game: mouse and keyboard, menus, saving, sound
- ui: main menu, sidebar and all other panels (TSX)
- extension: what happens when you click the icon

To change how strong something is or what it costs, edit src/data/rules.ts and build again.

The light on the models and all sounds are made in advance and lie in dist/assets. The build leaves them alone. After changing a model run `npm run bake`, after changing a sound or a spoken line run `npm run bake:sound` (needs ffmpeg and pico2wave).
