import { useEffect, useReducer } from 'preact/hooks';
import type { Game } from '../game/game.ts';
import { Hint, Hud } from './hud.tsx';
import { End, Help, Loading, Missions, Pause, Saves, Settings, Setup, Title } from './menus.tsx';

export function App({ g }: { g: Game }) {
  const [, up] = useReducer((n: number) => n + 1, 0); useEffect(() => { g.onChange = () => up(0); up(0); }, [g]);
  const { screen: s, match: m } = g; let page; switch (s) {
    case 'boot': page = <div class="stage dark"><div class="work" /></div>; break; case 'title': page = <Title g={g} />; break; case 'conquest': case 'defend': page = <Setup g={g} mode={s} key={s} />; break; case 'missions': page = <Missions g={g} />; break; case 'load': case 'save': page = <Saves g={g} write={s === 'save'} key={s} />; break; case 'settings': page = <Settings g={g} />; break; case 'help': page = <Help g={g} />; break; case 'loading': page = <Loading g={g} />; break; case 'pause': page = m && <Pause g={g} />; break; case 'end': page = m && <End g={g} />; break; default: page = m && <Hud g={g} m={m} />;
  }
  return <div class={`app ${g.side} on-${s}`}>{page}<Hint g={g} /></div>;
}
