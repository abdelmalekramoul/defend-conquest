import { clamp } from '../core/math.ts';
import { DEFS, isWall } from '../data/rules.ts';
import { SEA } from '../sim/field.ts';
import type { Ev } from '../sim/state.ts';
import type { World } from '../sim/world.ts';
import * as THREE from 'three';
import { Actors } from './actors.ts';
import { Battle } from './battle.ts';
import { Contact } from './contact.ts';
import { Domes } from './dome.ts';
import { Fx } from './fx.ts';
import { Ground } from './ground.ts';
import { Herd } from './herd.ts';
import { ghost, shared } from './skin.ts';
import { Stage, type Quality } from './stage.ts';
import { Stills } from './stills.ts';
import { model } from './stock.ts';

const GOOD = new THREE.Color(0x58ff70), BAD = new THREE.Color(0xff4030), M = new THREE.Matrix4();

/** The whole picture of one match. */
export class View {
  /** The building that is being placed, if any. */
  plan: { t: string; cx: number; cy: number; ok: boolean } | null = null; private ghost = new Herd(ghost(), false);
  stage: Stage; herd = new Herd(); contact = new Contact(1500); domes = new Domes(); fx: Fx; ground!: Ground; stills!: Stills; actors!: Actors; battle!: Battle; world: World | null = null; me = -1; time = 0; private slow = 0; private quality: Quality;
  constructor(canvas: HTMLCanvasElement, quality: Quality) { this.quality = quality; this.stage = new Stage(canvas, quality); this.fx = new Fx([0.45, 0.8, 1][quality]); this.stage.scene.add(this.contact.mesh, this.herd.group, this.domes.mesh, this.fx.mesh, this.ghost.group); }

  open(w: World, me: number) {
    this.close(); this.world = w; this.me = me; const s = this.stage, f = w.field; s.field = f; s.mood(f.spec.theme); s.shake = 0;
    this.ground = new Ground(f, this.quality); this.stills = new Stills(f); this.actors = new Actors(f.spec.theme); this.battle = new Battle(s, this.fx, this.ground, this.stills, this.actors);
    s.scene.add(this.ground.group, this.stills.group); this.ground.soak(true, w.bld, i => { const b = w.byId.get(i); return !!b && isWall(b.t); }); this.shroud(1);
  }
  close() { if (!this.world) return; this.world = null; this.fx.clear(); this.stage.scene.remove(this.ground.group, this.stills.group); this.ground.dispose(); this.stills.dispose(); }
  private shroud(k: number) { const w = this.world!, p = this.me >= 0 ? w.players[this.me] : null; this.ground.fog(p?.seen ?? null, p?.vis ?? null, k); }
  event(e: Ev) { if (this.world) this.battle.event(this.world, e, this.me); }

  /** Draws the match. k says how far we are between two ticks. */
  frame(k: number, dt: number, live = true) {
    const w = this.world, s = this.stage; if (!w) { s.r.clear(); return; }
    this.time += dt; shared.uT.value = this.time; this.slow += dt; const { herd } = this;
    if (this.slow > 0.06) { this.shroud(clamp(this.slow * 5)); if (Math.floor(this.time * 2) !== Math.floor((this.time - this.slow) * 2)) this.ground.soak(false, w.bld, i => { const b = w.byId.get(i); return !!b && isWall(b.t); }); this.slow = 0; }
    const { contact, domes } = this; herd.begin(); contact.begin(); domes.begin(); this.actors.draw(w, this.me, k, dt, this.time, s, herd, contact, this.fx, this.ground); this.battle.draw(w, this.me, k, dt, this.time, herd, domes); herd.end(); contact.end(); domes.end();
    this.ghost.begin(); if (this.plan) { const { t, cx, cy, ok } = this.plan, d = DEFS[t], x = cx + d.w! / 2, y = cy + d.h! / 2; model(t).parts.forEach((p, i) => { M.makeRotationY(p.name === 'turret' || p.name === 'barrel' ? -Math.PI / 4 : 0); M.setPosition(x + p.pivot[0], (d.role === 'yard' ? SEA : w.field.z(x, y)) + p.pivot[1] + 0.02, y + p.pivot[2]); this.ghost.add(t, i, M, ok ? GOOD : BAD); }); } this.ghost.end();
    this.stills.draw(w, s, this.time, this.me >= 0 ? w.players[this.me].seen : null); this.fx.update(live ? dt : 0); this.ground.print(s.r, dt); s.render(dt);
  }
}
