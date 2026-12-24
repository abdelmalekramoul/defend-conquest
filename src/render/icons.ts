import * as THREE from 'three';
import { COLORS, DEFS, LIST, type PowerId } from '../data/rules.ts';
import { Herd } from './herd.ts';
import { WEATHER } from './light.ts';
import { shared } from './skin.ts';
import type { Stage } from './stage.ts';
import { model } from './stock.ts';

const W = 200, H = 150, COLS = 8;
/** One big picture with a photo of every unit and building, taken from the 3D models. */
export interface Sheet { url: string; at: Record<string, [number, number]>; cols: number; rows: number }

/** Takes all the photos in the colour of the player, on the canvas of the game before the match is drawn there. */
export async function photos(stage: Stage, color: number): Promise<Sheet> {
  const ids = [...LIST.filter(d => d.tab || d.role === 'hq').map(d => d.id), 'f_nuke', 'f_para'], rows = Math.ceil(ids.length / COLS), r = stage.r, w0 = stage.w, h0 = stage.h, p0 = r.getPixelRatio(), fog = shared.uFogK.value.clone(), snow = shared.uSnow.value, at: Sheet['at'] = {};
  const s = new THREE.Scene(), herd = new Herd(), sky0 = WEATHER.green, sun = new THREE.DirectionalLight(sky0.sun, sky0.power), team = new THREE.Color(COLORS[color].hex).multiplyScalar(0.82), cam = new THREE.PerspectiveCamera(24, W / H, 0.1, 100); shared.uFogK.value.set(0, 0); shared.uSnow.value = 0;
  s.environment = stage.scene.environment; s.environmentIntensity = 1.15; sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.001; sun.shadow.normalBias = 0.015; s.add(sun, sun.target, herd.group);
  // gravel that disappears in the haze behind the model
  const haze = { coalition: 0x8597a4, dominion: 0x9d8674, any: 0x92979a }, soil = { coalition: 0x5d625e, dominion: 0x66574a, any: 0x5f5f58 }, mat = new THREE.MeshStandardMaterial({ roughness: 1 }), floor = new THREE.Mesh(new THREE.CircleGeometry(60, 48).rotateX(-Math.PI / 2), mat), fogs = new THREE.Fog(0, 1, 2); floor.receiveShadow = true; s.add(floor); s.fog = fogs;
  mat.onBeforeCompile = q => { q.uniforms.uTurf = shared.uTurf; q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ = position.xz;'); q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ; uniform sampler2D uTurf;').replace('#include <color_fragment>', 'diffuseColor.rgb *= .2 + .9 * texture2D(uTurf, vQ * .23).g + .6 * texture2D(uTurf, vQ * .061).g;'); };
  r.setPixelRatio(1); r.setSize(W * COLS, H * rows, false); r.setScissorTest(true); const M = new THREE.Matrix4();
  ids.forEach((id, i) => {
    const d = DEFS[id], m = model(id), box = new THREE.Box3(), v = new THREE.Vector3(), c = i % COLS, y = Math.floor(i / COLS), sea = d?.kind === 'sea' || d?.role === 'yard'; at[id] = [c, y]; herd.begin();
    m.parts.forEach((p, k) => { const turn = d?.kind === 'bld' && (p.name === 'turret' || p.name === 'barrel') ? -0.5 : 0; M.makeRotationY(turn); M.setPosition(...p.pivot); if (id === 'f_nuke') { M.makeRotationZ(0.9); M.setPosition(0, 1.1, 0); } herd.add(id, k, M, team); for (let q = 0; q < p.pos.length; q += 9) box.expandByPoint(v.set(p.pos[q], p.pos[q + 1], p.pos[q + 2]).applyMatrix4(M)); }); herd.end();
    if (sea) box.min.y = Math.max(box.min.y, -0.15); box.min.y = Math.max(box.min.y, -0.1); const o = box.getCenter(new THREE.Vector3()), z = box.getSize(new THREE.Vector3()), R = Math.max(z.length() * (d?.kind === 'inf' ? 0.4 : d?.kind === 'bld' ? 0.415 : 0.4), z.y * 0.64, 0.2), az = d?.kind === 'bld' ? 0.78 : 0.62, el = d?.kind === 'bld' ? 0.46 : 0.36, L = R / Math.tan((12 * Math.PI) / 180);
    const side = (d?.side === 'civil' ? 'any' : d?.side) ?? 'dominion'; o.y -= R * 0.17; cam.position.set(o.x + Math.cos(az) * Math.cos(el) * L, o.y + Math.sin(el) * L, o.z + Math.sin(az) * Math.cos(el) * L); cam.near = L * 0.3; cam.far = L * 6; cam.updateProjectionMatrix(); cam.lookAt(o);
    sun.position.set(o.x - 2 * R, o.y + 4.2 * R, o.z + 3 * R); sun.target.position.copy(o); Object.assign(sun.shadow.camera, { left: -2 * R, right: 2 * R, top: 2 * R, bottom: -2 * R, near: 0.1, far: 12 * R }); sun.shadow.camera.updateProjectionMatrix();
fogs.color.set(haze[side]); fogs.near = L * 0.95; fogs.far = L * 1.75; s.background = fogs.color; floor.position.y = sea ? 0 : d?.kind === 'air' ? -2.2 : id === 'f_nuke' ? -1 : 0; mat.color.set(sea ? 0x2a4f5e : soil[side]); r.setViewport(c * W, (rows - 1 - y) * H, W, H); r.setScissor(c * W, (rows - 1 - y) * H, W, H); r.render(s, cam);
  });
  const q = document.createElement('canvas'); q.width = W * COLS; q.height = H * rows; q.getContext('2d')!.drawImage(r.domElement, 0, 0);
  r.setScissorTest(false); r.setPixelRatio(p0); stage.resize(w0, h0); r.setViewport(0, 0, w0, h0); shared.uFogK.value.copy(fog); shared.uSnow.value = snow; herd.dispose(); floor.geometry.dispose(); mat.dispose(); sun.shadow.map?.dispose();
  const b = await new Promise<Blob | null>(ok => q.toBlob(ok, 'image/jpeg', 0.9)); return { url: b ? URL.createObjectURL(b) : '', at, cols: COLS, rows };
}
export const POWER_PICTURE: Record<PowerId, string> = { nuke: 'f_nuke', lance: 'c_lance', gate: 'c_gate', veil: 'd_veil', drop: 'f_para' };

/** Picture for the extension: a tank in front of its colours. */
export function badge(stage: Stage): string {
  const N = 512, r = stage.r, s = new THREE.Scene(), herd = new Herd(), sun = new THREE.DirectionalLight(WEATHER.green.sun, WEATHER.green.power), cam = new THREE.PerspectiveCamera(13.5, 1, 0.1, 100), M = new THREE.Matrix4(), fog = shared.uFogK.value.clone(), p0 = r.getPixelRatio(), w0 = stage.w, h0 = stage.h; shared.uFogK.value.set(0, 0);
  s.environment = stage.scene.environment; s.environmentIntensity = 1.2; sun.position.set(-3, 5, 4); s.add(sun, herd.group); herd.begin(); model('lynx').parts.forEach((p, k) => { const t = p.name === 'turret' || p.name === 'barrel'; M.makeRotationY(t ? -0.42 : 0); M.setPosition(...p.pivot); herd.add('lynx', k, M, new THREE.Color(COLORS[0].hex).multiplyScalar(0.85)); }); herd.end();
  cam.position.set(5.6, 3.5, 5.0); cam.lookAt(0.14, 0.24, 0); r.setPixelRatio(1); r.setSize(N, N, false); r.setClearColor(0, 0); r.setViewport(0, 0, N, N); s.background = new THREE.Color(0x00ff00); r.render(s, cam);
  const a = document.createElement('canvas'); a.width = a.height = N; const g = a.getContext('2d')!; g.drawImage(r.domElement, 0, 0); const d = g.getImageData(0, 0, N, N); for (let i = 0; i < d.data.length; i += 4) { const [R, G, B] = [d.data[i], d.data[i + 1], d.data[i + 2]], k = Math.max(0, Math.min(1, (G - Math.max(R, B)) / 150)); if (k > 0) { d.data[i + 3] = 255 * (1 - k); d.data[i + 1] = Math.max(R, B); } } g.putImageData(d, 0, 0);
  const o = document.createElement('canvas'); o.width = o.height = 128; const c = o.getContext('2d')!, R = 26; c.beginPath(); c.roundRect(4, 4, 120, 120, R); c.save(); c.clip(); const bg = c.createLinearGradient(0, 0, 128, 128); bg.addColorStop(0, '#f0a24a'); bg.addColorStop(0.5, '#b5321c'); bg.addColorStop(1, '#3a0d0a'); c.fillStyle = bg; c.fillRect(0, 0, 128, 128); c.fillStyle = 'rgba(255,225,160,.32)'; for (let i = 0; i < 9; i++) { const q = -Math.PI * (0.06 + i * 0.11); c.beginPath(); c.moveTo(64, 78); c.lineTo(64 + Math.cos(q) * 130, 78 + Math.sin(q) * 130); c.lineTo(64 + Math.cos(q - 0.17) * 130, 78 + Math.sin(q - 0.17) * 130); c.fill(); } c.fillStyle = 'rgba(20,8,6,.55)'; c.beginPath(); c.ellipse(64, 94, 58, 17, 0, 0, 7); c.fill(); c.restore(); c.imageSmoothingQuality = 'high'; c.drawImage(a, 0, 0, N, N, -8, -6, 144, 144); c.lineWidth = 3; c.strokeStyle = 'rgba(255,226,170,.75)'; c.beginPath(); c.roundRect(5.5, 5.5, 117, 117, R - 1); c.stroke();
  r.setPixelRatio(p0); stage.resize(w0, h0); r.setViewport(0, 0, w0, h0); r.setClearColor(0, 1); shared.uFogK.value.copy(fog); herd.dispose(); return o.toDataURL('image/png');
}
