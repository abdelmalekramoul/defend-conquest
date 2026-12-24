import * as THREE from 'three';
import { geometry, shade, skin } from './skin.ts';
import { model } from './stock.ts';

interface Batch { mesh: THREE.InstancedMesh; team: THREE.InstancedBufferAttribute; state: THREE.InstancedBufferAttribute; cap: number; n: number }

/** Draws many copies of the same model at once. Every frame starts empty and is filled again with what can be seen. */
export class Herd {
  group = new THREE.Group(); private sets = new Map<string, Batch[]>(); private mat: THREE.Material; private dark = shade(); private solid: boolean;
  constructor(mat: THREE.Material = skin(), solid = true) { this.mat = mat; this.solid = solid; }
  begin() { for (const l of this.sets.values()) for (const b of l) b.n = 0; }
  private batch(geo: THREE.BufferGeometry, cap: number): Batch {
    const g = new THREE.BufferGeometry(); g.index = geo.index; for (const k of Object.keys(geo.attributes)) if (k[0] !== 'i') g.setAttribute(k, geo.attributes[k]);
    const mesh = new THREE.InstancedMesh(g, this.mat, cap), team = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3), state = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    for (const a of [mesh.instanceMatrix, team, state]) a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iTeam', team); g.setAttribute('iState', state); mesh.customDepthMaterial = this.dark; mesh.castShadow = mesh.receiveShadow = this.solid; mesh.frustumCulled = false; this.group.add(mesh); return { mesh, team, state, cap, n: 0 };
  }
  private parts(name: string) { let l = this.sets.get(name); if (!l) this.sets.set(name, l = model(name).parts.map(p => this.batch(geometry(p), 8))); return l; }
  /** Adds one piece. build: 0 to 1 while it unfolds; dmg: 0 to 1; roll: how far the tracks went; mode: see skin.ts. */
  add(name: string, part: number, m: THREE.Matrix4, c: THREE.Color, build = 1, dmg = 0, roll = 0, mode = 0) {
    const l = this.parts(name); let b = l[part];
    if (b.n >= b.cap) { const o = b; b = l[part] = this.batch(o.mesh.geometry, o.cap * 2); b.n = o.n; (b.mesh.instanceMatrix.array as Float32Array).set(o.mesh.instanceMatrix.array); (b.team.array as Float32Array).set(o.team.array); (b.state.array as Float32Array).set(o.state.array); this.group.remove(o.mesh); o.mesh.dispose(); }
    m.toArray(b.mesh.instanceMatrix.array, b.n * 16); b.team.setXYZ(b.n, c.r, c.g, c.b); b.state.setXYZW(b.n++, build, dmg, roll, mode);
  }
  end() { for (const l of this.sets.values()) for (const b of l) { b.mesh.count = b.n; b.mesh.visible = b.n > 0; if (!b.n) continue; for (const [a, k] of [[b.mesh.instanceMatrix, 16], [b.team, 3], [b.state, 4]] as const) { a.clearUpdateRanges(); a.addUpdateRange(0, b.n * k); a.needsUpdate = true; } } }
  dispose() { for (const l of this.sets.values()) for (const b of l) { b.mesh.geometry.dispose(); b.mesh.dispose(); } this.sets.clear(); this.mat.dispose(); this.dark.dispose(); }
}
