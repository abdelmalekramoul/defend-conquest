import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { clamp } from '../core/math.ts';
import type { Field } from '../sim/field.ts';
import { noiseTexture, shared } from './skin.ts';

const S2 = Math.SQRT2, SIN = 0.5, COS = Math.cos(Math.PI / 6);
/** Width of one map tile on the screen at normal zoom. */
export const TILE = 84;
export type Quality = 0 | 1 | 2;

/**
 * Camera, light and the canvas. The camera never turns: it looks down at 30 degrees from the corner of the grid,
 * so a square tile is exactly twice as wide as it is high.
 */
export class Stage {
  r: THREE.WebGLRenderer; scene = new THREE.Scene(); cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 260);
  w = 1; h = 1; zoom = 1; x = 0; y = 0; shake = 0; field: Field | null = null; quality: Quality;
  private sun = new THREE.DirectionalLight(0xfff0d8, 3.1); private sky = new THREE.HemisphereLight(0xcfe2ff, 0x6b6248, 1.05); private flashes: { l: THREE.PointLight; t: number; life: number; k: number }[] = []; private ratio = 1; private jx = 0; private jy = 0;

  constructor(canvas: HTMLCanvasElement, quality: Quality) {
    this.quality = quality; const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: quality > 0, powerPreference: 'high-performance', alpha: false });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1; r.setClearColor(0, 1); r.info.autoReset = false;
    const pm = new THREE.PMREMGenerator(r); this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; this.scene.environmentIntensity = 0.5; pm.dispose(); shared.uN.value ??= noiseTexture();
    const { sun } = this; sun.castShadow = true; const s = [1024, 2048, 4096][quality]; sun.shadow.mapSize.set(s, s); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.025; sun.shadow.radius = 1.6; this.scene.add(sun, sun.target, this.sky);
    for (let i = 0; i < [0, 3, 6][quality]; i++) { const l = new THREE.PointLight(0xffa050, 0, 9, 1.7); l.position.y = -50; this.flashes.push({ l, t: 1, life: 1, k: 0 }); this.scene.add(l); }
    this.ratio = Math.min(devicePixelRatio || 1, [1, 1.5, 2][quality]); r.setPixelRatio(this.ratio);
  }
  /** Colours of the light for each kind of land. */
  mood(theme: 'green' | 'snow' | 'desert') { this.sun.color.set({ green: 0xfff0d8, snow: 0xf4f2ff, desert: 0xffe6c0 }[theme]); this.sun.intensity = { green: 3.5, snow: 2.55, desert: 3.2 }[theme]; this.sky.color.set({ green: 0xcfe2ff, snow: 0xd6e6ff, desert: 0xdfe4f4 }[theme]); this.sky.intensity = { green: 0.95, snow: 0.78, desert: 0.85 }[theme]; }
  /** Makes the picture coarser when the computer cannot keep up. */
  scaleTo(k: number) { const p = Math.max(0.6, Math.min(this.ratio, k)); if (Math.abs(p - this.r.getPixelRatio()) > 0.01) this.r.setPixelRatio(p); }
  get full() { return this.ratio; }
  resize(w: number, h: number) { this.w = Math.max(1, w); this.h = Math.max(1, h); this.r.setSize(this.w, this.h, true); }

  /** Pixels per map unit. */
  get ppu() { return (TILE / S2) * this.zoom; }
  /** The normal zoom: everything is drawn larger on a tall window, so that a big screen does not make small tanks. */
  get near() { return clamp(this.h / 800, 1, 1.6); }
  px(x: number, y: number) { return this.w / 2 + (x - y - this.x + this.y) * (this.ppu / S2) + this.jx; }
  py(x: number, y: number, z: number) { return this.h / 2 + ((x + y - this.x - this.y) / S2) * SIN * this.ppu - z * COS * this.ppu + this.jy; }
  /** The place that is seen at a point of the screen when it is z high. */
  over(sx: number, sy: number, z: number): [number, number] { const a = ((sx - this.w / 2) / this.ppu) * S2, v = (((sy - this.h / 2) / this.ppu + z * COS) * S2) / SIN; return [this.x + (v + a) / 2, this.y + (v - a) / 2]; }
  /** The place on the ground under a point of the screen. Hills in front hide what is behind them. */
  ground(sx: number, sy: number): [number, number] {
    const f = this.field, at = (z: number) => this.over(sx, sy, z);
    if (!f) return at(0); let p = at(0);
    for (let z = 4.2; z > -0.4; z -= 0.12) { p = at(z); if (f.z(p[0], p[1]) >= z) { let lo = z, hi = z + 0.12; for (let i = 0; i < 5; i++) { const m = (lo + hi) / 2, q = at(m); if (f.z(q[0], q[1]) >= m) lo = m; else hi = m; } return at(lo); } } return at(-0.32);
  }
  /** Moves the view by pixels. */
  pan(dx: number, dy: number) { const a = (dx / this.ppu) * S2, v = (dy / this.ppu) * S2 / SIN; this.look(this.x + (v + a) / 2, this.y + (v - a) / 2); }
  look(x: number, y: number) {
    this.x = x; this.y = y; const f = this.field; if (!f) return; // stay inside the map
    const m = f.spec.m, hu = (this.w / 2 / this.ppu) * S2, hv = (this.h / 2 / this.ppu) * S2 / SIN; let u = x - y, v = x + y - f.n; const U = Math.max(0, m - hu + 0.6), V0 = Math.min(0, -m + hv + 0.8), V1 = Math.max(0, m - hv - 0.6);
    u = clamp(u, -U, U); v = clamp(v, V0, V1); this.x = (v + f.n + u) / 2; this.y = (v + f.n - u) / 2;
  }
  zoomBy(k: number, sx = this.w / 2, sy = this.h / 2) { const [x, y] = this.ground(sx, sy); this.zoom = clamp(this.zoom * k, 0.45, 2.2); const [x2, y2] = this.ground(sx, sy); this.look(this.x + x - x2, this.y + y - y2); }
  /** True when something around this point can be seen. */
  sees(x: number, y: number, r: number) { const X = this.px(x, y), Y = this.py(x, y, 0), k = r * this.ppu; return X > -k && X < this.w + k && Y > -k && Y < this.h + k; }

  flash(x: number, z: number, y: number, color: number, k: number, life: number) { let f = this.flashes[0]; if (!f || !this.sees(x, z, 6)) return; for (const q of this.flashes) if (q.t / q.life > f.t / f.life) f = q; f.l.color.set(color); f.l.position.set(x, y, z); f.t = 0; f.life = life; f.k = k; }

  render(dt: number) {
    const { cam, sun, ppu } = this, ax = this.w / 2 / ppu, ay = this.h / 2 / ppu;
    this.shake = Math.max(0, this.shake - dt * (0.6 + this.shake * 1.4)); const q = Math.min(1, this.shake) * 16; this.jx = (Math.random() - 0.5) * q; this.jy = (Math.random() - 0.5) * q;
    for (const f of this.flashes) { f.t += dt; const u = 1 - f.t / f.life; f.l.intensity = u > 0 ? f.k * u * u : 0; }
    cam.left = -ax - this.jx / ppu; cam.right = ax - this.jx / ppu; cam.top = ay + this.jy / ppu; cam.bottom = -ay + this.jy / ppu; cam.updateProjectionMatrix();
    cam.position.set(this.x + (COS / S2) * 120, SIN * 120, this.y + (COS / S2) * 120); cam.lookAt(this.x, 0, this.y); cam.updateMatrixWorld();
    // the shadow picture covers just what is on the screen, and moves in whole dots so that edges do not crawl
    const z = new THREE.Vector3(-36, 46, 22).normalize(), X = new THREE.Vector3(-1, 0, -1).cross(z).normalize(), Y = z.clone().cross(X), d = new THREE.Vector3(); let ex = 0, ey = 0;
    for (const a of [-1, 1]) for (const b of [-1, 1]) for (const t of [-1, 5]) { const u = a * ax * S2, v = ((b * ay + t * COS) * S2) / SIN; d.set((v + u) / 2, t, (v - u) / 2); ex = Math.max(ex, Math.abs(d.dot(X))); ey = Math.max(ey, Math.abs(d.dot(Y))); }
    ex = Math.ceil(ex + 2); ey = Math.ceil(ey + 1); const n = sun.shadow.mapSize.x, tx = (2 * ex) / n, ty = (2 * ey) / n; d.set(this.x, 0, this.y); const sx = d.dot(X), sy = d.dot(Y); d.addScaledVector(X, Math.round(sx / tx) * tx - sx).addScaledVector(Y, Math.round(sy / ty) * ty - sy);
    sun.target.position.copy(d); sun.position.copy(d).addScaledVector(z, 70); const c = sun.shadow.camera; c.up.set(-1, 0, -1); if (c.right !== ex || c.top !== ey) { c.left = -ex; c.right = ex; c.top = ey; c.bottom = -ey; c.near = 5; c.far = 160; c.updateProjectionMatrix(); }
    this.r.info.reset(); this.r.render(this.scene, cam);
  }
}
