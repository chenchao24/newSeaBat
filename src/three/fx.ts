import * as THREE from 'three';
import { softTexture } from './world';

// ---------- 通用粒子池 ----------
export class ParticlePool {
  private max: number;
  private cursor = 0;
  private pos: Float32Array;
  private vel: Float32Array;
  private life: Float32Array;
  private maxLife: Float32Array;
  private size0: Float32Array;
  private size1: Float32Array;
  private col: Float32Array;
  private grav: Float32Array;
  private drag: Float32Array;
  private live: Uint8Array;
  private geo: THREE.BufferGeometry;
  private aSize: Float32Array;
  private aAlpha: Float32Array;
  private aCol: Float32Array;
  points: THREE.Points;
  alive = 0;

  constructor(scene: THREE.Scene, max: number, additive = false) {
    this.max = max;
    this.pos = new Float32Array(max * 3).fill(-99999);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max).fill(1);
    this.size0 = new Float32Array(max);
    this.size1 = new Float32Array(max);
    this.col = new Float32Array(max * 3).fill(1);
    this.grav = new Float32Array(max);
    this.drag = new Float32Array(max).fill(1);
    this.live = new Uint8Array(max);
    this.aSize = new Float32Array(max);
    this.aAlpha = new Float32Array(max);
    this.aCol = new Float32Array(max * 3);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('aSize', new THREE.BufferAttribute(this.aSize, 1));
    this.geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.aAlpha, 1));
    this.geo.setAttribute('aCol', new THREE.BufferAttribute(this.aCol, 3));
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uTex: { value: softTexture() } },
      vertexShader: `
        attribute float aSize; attribute float aAlpha; attribute vec3 aCol;
        varying float vA; varying vec3 vC;
        void main(){
          vA = aAlpha; vC = aCol;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * (420.0 / max(1.0, -mv.z));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform sampler2D uTex; varying float vA; varying vec3 vC;
        void main(){
          float a = texture2D(uTex, gl_PointCoord).a * vA;
          if(a < 0.012) discard;
          gl_FragColor = vec4(vC, a);
        }`,
    });
    this.points = new THREE.Points(this.geo, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  spawn(p: THREE.Vector3, v: THREE.Vector3, life: number, s0: number, s1: number, color: THREE.Color, grav = 0, drag = 1) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.max;
    this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
    this.vel[i * 3] = v.x; this.vel[i * 3 + 1] = v.y; this.vel[i * 3 + 2] = v.z;
    this.life[i] = life; this.maxLife[i] = life;
    this.size0[i] = s0; this.size1[i] = s1;
    this.col[i * 3] = color.r; this.col[i * 3 + 1] = color.g; this.col[i * 3 + 2] = color.b;
    this.grav[i] = grav; this.drag[i] = drag;
    this.live[i] = 1;
  }

  burst(center: THREE.Vector3, n: number, speed: number, life: number, s0: number, s1: number, color: THREE.Color, grav = 0, upBias = 0.6) {
    const v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      v.set(Math.random() - 0.5, Math.random() * upBias + 0.1, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.4 + Math.random() * 0.8));
      const p = center.clone().add(new THREE.Vector3((Math.random() - 0.5) * 12, Math.random() * 6, (Math.random() - 0.5) * 12));
      this.spawn(p, v, life * (0.6 + Math.random() * 0.7), s0, s1, color, grav, 0.94);
    }
  }

  update(dt: number) {
    let alive = 0;
    for (let i = 0; i < this.max; i++) {
      if (!this.live[i]) { this.aAlpha[i] = 0; continue; }
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.live[i] = 0; this.aAlpha[i] = 0; this.pos[i * 3 + 1] = -99999;
        continue;
      }
      alive++;
      const dr = Math.pow(this.drag[i], dt * 60);
      this.vel[i * 3] *= dr; this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * dr + this.grav[i] * dt; this.vel[i * 3 + 2] *= dr;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      const f = 1 - this.life[i] / this.maxLife[i];
      this.aAlpha[i] = f < 0.12 ? f / 0.12 : 1 - (f - 0.12) / 0.88;
      this.aSize[i] = this.size0[i] + (this.size1[i] - this.size0[i]) * f;
      this.aCol[i * 3] = this.col[i * 3]; this.aCol[i * 3 + 1] = this.col[i * 3 + 1]; this.aCol[i * 3 + 2] = this.col[i * 3 + 2];
    }
    this.alive = alive;
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;
    this.geo.attributes.aAlpha.needsUpdate = true;
    this.geo.attributes.aCol.needsUpdate = true;
  }
}

// ---------- 跨射水柱 ----------
interface Splash { mesh: THREE.Mesh; ring: THREE.Mesh; t: number; dur: number; h: number; r: number; }
export class SplashPool {
  private splashes: Splash[] = [];
  constructor(scene: THREE.Scene, private foam: ParticlePool) {
    const colGeo = new THREE.ConeGeometry(1, 1, 10, 1, true);
    colGeo.translate(0, 0.5, 0);
    const ringGeo = new THREE.RingGeometry(0.82, 1, 26);
    ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 16; i++) {
      const mesh = new THREE.Mesh(colGeo, new THREE.MeshBasicMaterial({ color: '#e6eef0', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
      const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#dce8ea', transparent: true, opacity: 0, depthWrite: false }));
      mesh.visible = ring.visible = false;
      scene.add(mesh, ring);
      this.splashes.push({ mesh, ring, t: 1, dur: 1, h: 1, r: 1 });
    }
  }
  spawn(pos: THREE.Vector3, h: number) {
    const s = this.splashes.find((x) => x.t >= 1) || this.splashes[0];
    s.t = 0; s.dur = 2.1; s.h = h; s.r = h * 0.16;
    s.mesh.position.copy(pos); s.mesh.position.y = Math.max(pos.y, 0);
    s.mesh.visible = s.ring.visible = true;
    s.ring.position.copy(s.mesh.position); s.ring.position.y += 1.5;
    // 水花飞溅粒子
    const v = new THREE.Vector3();
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2;
      v.set(Math.cos(a) * (14 + Math.random() * 22), 26 + Math.random() * 40, Math.sin(a) * (14 + Math.random() * 22));
      this.foam.spawn(s.mesh.position.clone().add(new THREE.Vector3(0, 4, 0)), v, 1.6 + Math.random(), 5, 14, new THREE.Color('#dfe9ec'), -32, 0.985);
    }
  }
  update(dt: number) {
    for (const s of this.splashes) {
      if (s.t >= 1) continue;
      s.t = Math.min(1, s.t + dt / s.dur);
      const e = s.t;
      const hNow = s.h * (e < 0.22 ? e / 0.22 : 1 - (e - 0.22) * 0.45);
      const rNow = s.r * (0.5 + e * 1.6);
      s.mesh.scale.set(rNow, Math.max(0.1, hNow), rNow);
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - e * e);
      const rs = s.r * (1 + e * 9);
      s.ring.scale.set(rs, 1, rs);
      (s.ring.material as THREE.MeshBasicMaterial).opacity = 0.6 * (1 - e);
      if (s.t >= 1) { s.mesh.visible = s.ring.visible = false; }
    }
  }
}

// ---------- 爆炸闪光 ----------
export class FlashPool {
  private flashes: { sp: THREE.Sprite; t: number; dur: number; s: number }[] = [];
  private tex: THREE.Texture;
  constructor(scene: THREE.Scene) {
    this.tex = softTexture();
    for (let i = 0; i < 8; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, color: '#ffdca0', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      sp.visible = false;
      scene.add(sp);
      this.flashes.push({ sp, t: 1, dur: 1, s: 1 });
    }
  }
  spawn(pos: THREE.Vector3, size: number, dur = 0.5, color = '#ffdca0') {
    const f = this.flashes.find((x) => x.t >= 1) || this.flashes[0];
    f.t = 0; f.dur = dur; f.s = size;
    f.sp.position.copy(pos); f.sp.visible = true;
    (f.sp.material as THREE.SpriteMaterial).color.set(color);
  }
  update(dt: number) {
    for (const f of this.flashes) {
      if (f.t >= 1) continue;
      f.t = Math.min(1, f.t + dt / f.dur);
      const sc = f.s * (0.3 + f.t * 1.4);
      f.sp.scale.set(sc, sc, 1);
      (f.sp.material as THREE.SpriteMaterial).opacity = (1 - f.t) * 0.95;
      if (f.t >= 1) f.sp.visible = false;
    }
  }
}

// ---------- 碎片 ----------
export class DebrisField {
  private mesh: THREE.InstancedMesh;
  private vel: THREE.Vector3[] = [];
  private rot: THREE.Euler[] = [];
  private rv: THREE.Vector3[] = [];
  private life: number[] = [];
  private dummy = new THREE.Object3D();
  private n: number;
  constructor(scene: THREE.Scene, n = 48) {
    this.n = n;
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(5, 2.5, 9), new THREE.MeshStandardMaterial({ color: '#2e363c', roughness: 0.9 }), n);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.visible = false;
    scene.add(this.mesh);
    for (let i = 0; i < n; i++) {
      this.vel.push(new THREE.Vector3()); this.rot.push(new THREE.Euler()); this.rv.push(new THREE.Vector3()); this.life.push(0);
      this.dummy.position.set(0, -9999, 0); this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
  }
  burst(center: THREE.Vector3, speed: number) {
    this.mesh.visible = true;
    for (let i = 0; i < this.n; i++) {
      this.dummy.position.copy(center).add(new THREE.Vector3((Math.random() - 0.5) * 40, Math.random() * 10, (Math.random() - 0.5) * 60));
      this.life[i] = 3 + Math.random() * 3;
      this.vel[i].set((Math.random() - 0.5) * speed, speed * (0.5 + Math.random()), (Math.random() - 0.5) * speed);
      this.rv[i].set(Math.random() * 4, Math.random() * 4, Math.random() * 4);
      this.rot[i].set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    }
  }
  update(dt: number) {
    if (!this.mesh.visible) return;
    let any = false;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) { this.dummy.position.set(0, -9999, 0); this.dummy.updateMatrix(); this.mesh.setMatrixAt(i, this.dummy.matrix); continue; }
      any = true;
      this.life[i] -= dt;
      this.vel[i].y -= 40 * dt;
      this.dummy.position.addScaledVector(this.vel[i], dt);
      this.rot[i].x += this.rv[i].x * dt; this.rot[i].y += this.rv[i].y * dt; this.rot[i].z += this.rv[i].z * dt;
      this.dummy.rotation.copy(this.rot[i]);
      if (this.dummy.position.y < 1 && this.vel[i].y < 0) this.life[i] = Math.min(this.life[i], 0.4);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (!any) this.mesh.visible = false;
  }
}
