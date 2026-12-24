import * as THREE from 'three';
import { model } from './stock.ts';

const M = new THREE.Matrix4(), feet = new Map<string, number[]>();
/** The part of a model that is close to the ground: its middle and half its size, forward and to the side. */
export function foot(name: string): number[] {
  let f = feet.get(name); if (f) return f; const b = [9, 9, -9, -9];
  for (const p of model(name).parts) for (let i = 0; i < p.pos.length; i += 3) { if (p.pos[i + 1] + p.pivot[1] > 0.3) continue; const x = p.pos[i] + p.pivot[0], z = p.pos[i + 2] + p.pivot[2]; b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], z); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], z); }
  feet.set(name, f = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2, (b[2] - b[0]) / 2, (b[3] - b[1]) / 2]); return f;
}

/** Soft dark patches under everything that stands on the ground, where the light of the sky cannot get in. */
export class Contact {
  mesh: THREE.InstancedMesh; private n = 0; private k: THREE.InstancedBufferAttribute; private cap: number;
  constructor(cap: number) {
    this.cap = cap; const g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2); this.k = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1).setUsage(THREE.DynamicDrawUsage); g.setAttribute('iK', this.k);
    this.mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'attribute float iK; varying vec2 vU; varying float vK; void main() { vU = position.xz; vK = iK; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); gl_Position.z -= .0007; }', fragmentShader: 'varying vec2 vU; varying float vK; void main() { vec2 q = vU * vU * abs(vU); gl_FragColor = vec4(.012, .012, .014, smoothstep(1., .42, pow(q.x * sign(q.x) + q.y * sign(q.y), .3333)) * vK); }' }), cap); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.renderOrder = 0;
  }
  begin() { this.n = 0; }
  /** m: place and turn of the thing; x, z: middle of the patch; l, w: half its size; k: how dark. */
  add(m: THREE.Matrix4, x: number, z: number, l: number, w: number, k: number) { if (this.n >= this.cap) return; M.makeScale(l, 1, w); M.setPosition(x, 0.015, z); M.premultiply(m); M.toArray(this.mesh.instanceMatrix.array, this.n * 16); this.k.array[this.n++] = k; }
  end() { const { mesh, k, n } = this; mesh.count = n; mesh.visible = n > 0; if (!n) return; for (const [a, c] of [[mesh.instanceMatrix, 16], [k, 1]] as const) { a.clearUpdateRanges(); a.addUpdateRange(0, n * c); a.needsUpdate = true; } }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.dispose(); }
}
