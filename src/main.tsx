import { render } from 'preact';
import { DEFS } from './data/rules.ts';
import { badge } from './render/icons.ts';
import { canPlace } from './sim/base.ts';
import { settleBase } from './sim/modes.ts';
import type { World } from './sim/world.ts';
import { Game } from './game/game.ts';
import { App } from './ui/App.tsx';

const ui = document.getElementById('ui')!, stop = (title: string, text: string) => render(<div class="app coalition"><div class="stage dark"><section class="sheet"><header><h2>{title}</h2><p>{text}</p></header></section></div></div>, ui);
try {
  const g = new Game(document.getElementById('view') as HTMLCanvasElement, document.getElementById('marks') as HTMLCanvasElement); let hidden = false;
  render(<App g={g} />, ui);
  const loop = (t: number) => { requestAnimationFrame(loop); if (!hidden) g.frame(t); }; requestAnimationFrame(loop);
  document.addEventListener('visibilitychange', () => { hidden = document.hidden; g.sound.suspend(hidden); if (hidden && g.screen === 'play' && g.match && !g.match.w.over) g.go('pause'); });
  document.addEventListener('webglcontextlost', e => { if ((e.target as HTMLElement).isConnected) stop('The graphics card stopped', 'Reload the page to continue. The last automatic save is still there. If this happens often, choose a lower picture quality in the settings.'); }, true);
  addEventListener('beforeunload', () => { if (g.match && !g.match.w.over) g.save('auto'); });
  // for testing from the console
  Object.assign(window, { game: Object.assign(g, { test: { size: (t: string) => [DEFS[t].w, DEFS[t].h], can: canPlace, base: (w: World, o: number, l: string[], at: [number, number]) => settleBase(w, w.players[o], o, l, at), icon: () => badge(g.view.stage) } }) });
} catch (e) { console.error(e); stop('This browser cannot show the game', 'It needs WebGL 2. Update your browser, or turn on hardware acceleration in its settings.'); }
