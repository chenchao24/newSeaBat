import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { buildShip, buildSwordfish, SHIP_CONFIGS, type ShipObj, type ShipCfg } from './ships';
import { createSky, createSea, createClouds, ATMOS, type Atmo } from './world';
import { ParticlePool, SplashPool, FlashPool, DebrisField } from './fx';
import { NavalAudio } from './audio';

export type CamMode = 'cin' | 'free' | 'top';
export interface HudShip { id: string; name: string; side: 'de' | 'uk'; hp: number; state: string; }
export interface HudData {
  phase: number; phaseName: string; phaseDesc: string;
  clock: string; date: string;
  range: number; tPhase: number; tDur: number;
  ships: HudShip[]; playing: boolean; speed: number; camMode: string;
}
export interface Hooks {
  onHud(h: HudData): void;
  onPhase(p: number, name: string, desc: string): void;
  onEvent(text: string): void;
}

export const PHASES = [
  { name: '接近 · 丹麦海峡', date: '1941年5月24日', min0: 335, min1: 352, dur: 70, atmo: 'dawn',
    desc: '05:35 — 胡德号编队与德国编队在丹麦海峡相互发现，双方以反航向接近，距离约23公里。' },
  { name: '炮战 · 05:52开火', date: '1941年5月24日', min0: 352, min1: 360, dur: 55, atmo: 'dawn',
    desc: '05:52 — 胡德号在约22,900米距离率先开火，俾斯麦号随即还击，威尔士亲王号加入战斗。' },
  { name: '胡德号殉爆 · 06:00', date: '1941年5月24日', min0: 360, min1: 366, dur: 60, atmo: 'battle',
    desc: '06:00 — 俾斯麦号第五轮齐射击穿胡德号后部弹药库，火柱冲天，舰体断裂，3分钟内沉没。' },
  { name: '围击威尔士亲王', date: '1941年5月24日', min0: 366, min1: 372, dur: 45, atmo: 'battle',
    desc: '06:03 — 德舰集中火力攻击威尔士亲王号，后者中弹7发、施放烟幕转向撤离。' },
  { name: '剑鱼雷击 · 舵机卡死', date: '1941年5月26日', min0: 1247, min1: 1265, dur: 72, atmo: 'dusk',
    desc: '20:47 — 皇家方舟号剑鱼式在暮色狂风中发起鱼雷攻击，1枚鱼雷卡死俾斯麦号舵机。' },
  { name: '最后的海战', date: '1941年5月27日', min0: 527, min1: 639, dur: 112, atmo: 'morning',
    desc: '08:47 — 英王乔治五世号与罗德尼号逼近开火，俾斯麦号在炮火中化为燃烧的残骸。' },
  { name: '沉没 · 10:39', date: '1941年5月27日', min0: 639, min1: 645, dur: 42, atmo: 'morning',
    desc: '10:39 — 俾斯麦号向左倾覆，沉入布雷斯特以西约300海里的大西洋。' },
];

interface Shell {
  mesh: THREE.Object3D; start: THREE.Vector3; end: THREE.Vector3; apex: number;
  t0: number; dur: number; trail: THREE.Line; pts: number[]; impact: () => void; done: boolean;
}
interface Torpedo { mesh: THREE.Group; pos: THREE.Vector3; hd: number; speed: number; end: THREE.Vector3; ship: ShipObj; t: number; miss: boolean; }
interface Plane { g: THREE.Group; t0: number; path: [number, number, number, number][]; dropped: boolean; }
interface Timed { t: number; fn: () => void; done: boolean; }

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const smooth = (a: number, b: number, t: number) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x); };
const lerpA = (a: number, b: number, t: number) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * t; };

export class BattleEngine {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private sky: THREE.Mesh; private sea: THREE.Mesh;
  private sun: THREE.DirectionalLight; private hemi: THREE.HemisphereLight;
  private muzzleLight: THREE.PointLight;
  private controls: OrbitControls;
  private atmo: Atmo = {
    sunDir: ATMOS.dawn.sunDir.clone(), sunColor: ATMOS.dawn.sunColor.clone(),
    zenith: ATMOS.dawn.zenith.clone(), horizon: ATMOS.dawn.horizon.clone(),
    sky: ATMOS.dawn.sky.clone(), deep: ATMOS.dawn.deep.clone(), fog: ATMOS.dawn.fog.clone(),
    sunInt: ATMOS.dawn.sunInt, spec: ATMOS.dawn.spec, hemi: ATMOS.dawn.hemi, amp: ATMOS.dawn.amp,
  };
  private atmoTarget: Atmo = ATMOS.dawn;

  smoke!: ParticlePool; fire!: ParticlePool; foam!: ParticlePool; spark!: ParticlePool;
  splash!: SplashPool; flash!: FlashPool; debris!: DebrisField;

  ships = new Map<string, ShipObj>();
  private shells: Shell[] = [];
  private torps: Torpedo[] = [];
  private planes: Plane[] = [];
  private timed: Timed[] = [];
  private hoodBow?: THREE.Group; private hoodStern?: THREE.Group;
  private hoodSplit: { bow: THREE.Group; stern: THREE.Group; t: number } | null = null;
  private surv: THREE.Mesh[] = [];

  phase = 0; lt = 0; playing = false; speed = 1;
  camMode: CamMode = 'cin';
  private shake = 0;
  private raf = 0; private lastNow = 0; private hudT = 0;
  private rodneySalvo = 0;
  audio = new NavalAudio();
  private disposed = false;

  constructor(private canvas: HTMLCanvasElement, private hooks: Hooks) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.camera = new THREE.PerspectiveCamera(55, 1, 4, 52000);
    this.camera.position.set(-14000, 2600, -16000);
    this.sky = createSky(); this.scene.add(this.sky);
    this.sea = createSea(); this.scene.add(this.sea);
    this.scene.add(createClouds());
    this.hemi = new THREE.HemisphereLight('#a8c0d2', '#1c2c38', 0.5);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#ffd9a0', 1.1);
    this.sun.position.copy(ATMOS.dawn.sunDir).multiplyScalar(20000);
    this.scene.add(this.sun);
    this.muzzleLight = new THREE.PointLight('#ffce8a', 0, 6000, 1.6);
    this.scene.add(this.muzzleLight);
    this.smoke = new ParticlePool(this.scene, 1100);
    this.fire = new ParticlePool(this.scene, 500, true);
    this.foam = new ParticlePool(this.scene, 900);
    this.spark = new ParticlePool(this.scene, 420, true);
    this.splash = new SplashPool(this.scene, this.foam);
    this.flash = new FlashPool(this.scene);
    this.debris = new DebrisField(this.scene);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enabled = false;
    this.controls.enableDamping = true;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.setPhase(0);
    this.resize();
    window.addEventListener('resize', this.resize);
    this.lastNow = performance.now();
    const loop = (now: number) => {
      if (this.disposed) return;
      const dt = Math.min(0.05, (now - this.lastNow) / 1000);
      this.lastNow = now;
      this.update(dt);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  resize = () => {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };

  // ================= 阶段 =================
  setPhase(p: number) {
    this.phase = p; this.lt = 0; this.timed = [];
    for (const s of this.ships.values()) this.scene.remove(s.group);
    this.ships.clear();
    this.shells.forEach((s) => { this.scene.remove(s.mesh); this.scene.remove(s.trail); });
    this.shells = [];
    this.torps.forEach((t) => this.scene.remove(t.mesh));
    this.torps = [];
    this.planes.forEach((pl) => this.scene.remove(pl.g));
    this.planes = [];
    if (this.hoodBow) this.scene.remove(this.hoodBow);
    if (this.hoodStern) this.scene.remove(this.hoodStern);
    this.hoodSplit = null;
    this.surv.forEach((s) => this.scene.remove(s));
    this.surv = [];
    this.atmoTarget = ATMOS[PHASES[p].atmo] || ATMOS.dawn;
    this.audio.setWind(p >= 4 ? 1 : 0.4);
    const setup = [this.setupP0, this.setupP1, this.setupP2, this.setupP3, this.setupP4, this.setupP5, this.setupP6][p];
    setup.call(this);
    this.hooks.onPhase(p, PHASES[p].name, PHASES[p].desc);
  }

  private addShip(cfgId: keyof typeof SHIP_CONFIGS, side: 'de' | 'uk', x: number, z: number, hd: number, key?: string): ShipObj {
    const cfg: ShipCfg = SHIP_CONFIGS[cfgId];
    const s = buildShip(cfg, side);
    if (key) s.id = key;
    s.pos.set(x, 0, z); s.heading = hd;
    s.group.position.copy(s.pos); s.group.rotation.y = hd;
    this.scene.add(s.group);
    this.ships.set(key ?? cfgId, s);
    return s;
  }

  private at(t: number, fn: () => void) { this.timed.push({ t, fn, done: false }); }

  private fwd(hd: number) { return v3(Math.sin(hd), 0, Math.cos(hd)); }

  private path(ship: ShipObj, pts: [number, number, number, number][]) {
    // [t, x, z, heading]
    const step = () => {
      const t = this.lt;
      if (t <= pts[0][0]) { ship.pos.set(pts[0][1], 0, pts[0][2]); ship.heading = pts[0][3]; return; }
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        if (t >= a[0] && t <= b[0]) {
          const f = smooth(a[0], b[0], t);
          ship.pos.set(a[1] + (b[1] - a[1]) * f, 0, a[2] + (b[2] - a[2]) * f);
          ship.heading = lerpA(a[3], b[3], f);
          return;
        }
      }
      const e = pts[pts.length - 1];
      ship.pos.set(e[1], 0, e[2]); ship.heading = e[3];
    };
    (ship as unknown as { move?: (dt: number) => void }).move = step;
  }

  // ---------- P0 接近 ----------
  private setupP0() {
    const hood = this.addShip('hood', 'uk', -1500, -10500, 0.26);
    const pow = this.addShip('pow', 'uk', -1838, -11761, 0.26);
    const bis = this.addShip('bismarck', 'de', 4800, 10500, Math.PI + 0.26);
    const prinz = this.addShip('prinz', 'de', 4566, 9627, Math.PI + 0.26);
    const fB = this.fwd(0.26), fG = this.fwd(Math.PI + 0.26);
    this.path(hood, [[0, -1500, -10500, 0.26], [70, -1500 + fB.x * 2000, -10500 + fB.z * 2000, 0.26]]);
    this.path(pow, [[0, -1838, -11761, 0.26], [70, -1838 + fB.x * 2000, -11761 + fB.z * 2000, 0.26]]);
    this.path(bis, [[0, 4800, 10500, Math.PI + 0.26], [70, 4800 + fG.x * 2000, 10500 + fG.z * 2000, Math.PI + 0.26]]);
    this.path(prinz, [[0, 4566, 9627, Math.PI + 0.26], [70, 4566 + fG.x * 2000, 9627 + fG.z * 2000, Math.PI + 0.26]]);
    this.at(3, () => this.event('05:35 胡德号瞭望报告：「发现敌舰烟柱」'));
    this.at(20, () => this.event('05:40 双方完成目视识别，霍兰中将下令增速至28节逼近'));
    this.at(45, () => this.event('05:46 霍兰下令左转20°，意图抢占有利阵位'));
  }

  // ---------- P1 炮战 ----------
  private setupP1() {
    const hood = this.addShip('hood', 'uk', -980, -8560, 0.26);
    const pow = this.addShip('pow', 'uk', -1318, -9821, 0.26);
    const bis = this.addShip('bismarck', 'de', 4280, 8560, Math.PI + 0.26);
    const prinz = this.addShip('prinz', 'de', 4046, 7687, Math.PI + 0.26);
    const fB = this.fwd(0.26), fG = this.fwd(Math.PI + 0.26);
    this.path(hood, [[0, -980, -8560, 0.26], [55, -980 + fB.x * 1400, -8560 + fB.z * 1400, 0.26]]);
    this.path(pow, [[0, -1318, -9821, 0.26], [55, -1318 + fB.x * 1400, -9821 + fB.z * 1400, 0.26]]);
    this.path(bis, [[0, 4280, 8560, Math.PI + 0.26], [55, 4280 + fG.x * 1400, 8560 + fG.z * 1400, Math.PI + 0.26]]);
    this.path(prinz, [[0, 4046, 7687, Math.PI + 0.26], [55, 4046 + fG.x * 1400, 7687 + fG.z * 1400, Math.PI + 0.26]]);
    const gT = () => ({ pos: bis.pos.clone(), heading: bis.heading });
    const hT = () => ({ pos: hood.pos.clone(), heading: hood.heading });
    this.at(2, () => { this.event('05:52 胡德号率先开火 — 距离约22,900米'); this.salvo(hood, gT(), { pattern: 'short', spread: 1400, n: 2 }); });
    this.at(7, () => { this.salvo(bis, hT(), { pattern: 'over', spread: 1600, n: 2 }); this.event('05:53 俾斯麦号还击，首轮跨射胡德号上方'); });
    this.at(16, () => this.salvo(hood, gT(), { pattern: 'short', spread: 1100, n: 2 }));
    this.at(20, () => this.salvo(bis, hT(), { pattern: 'straddle', spread: 500, n: 2, shake: 0.5 }));
    this.at(27, () => { this.salvo(pow, gT(), { pattern: 'straddle', spread: 900, n: 2 }); this.event('05:56 威尔士亲王号加入战斗'); });
    this.at(31, () => this.salvo(prinz, hT(), { pattern: 'straddle', spread: 700, n: 2 }));
    this.at(35, () => this.salvo(bis, hT(), { pattern: 'straddle', spread: 300, n: 2, shake: 0.8 }));
    this.at(40, () => this.salvo(hood, gT(), { pattern: 'short', spread: 900, n: 2 }));
    this.at(45, () => this.salvo(bis, hT(), { pattern: 'straddle', spread: 200, n: 2, shake: 1 }));
    this.at(48, () => { this.salvo(pow, gT(), { pattern: 'hit', spread: 0, n: 2, hitShip: bis, hitLocal: v3(0, 8, 90) }); this.event('05:59 威尔士亲王号命中俾斯麦号舰艏 — 进水1,000吨'); });
    this.at(52, () => { this.salvo(bis, hT(), { pattern: 'hit', spread: 0, n: 2, hitShip: hood, hitLocal: v3(0, 9, -55), big: true }); });
  }

  // ---------- P2 胡德殉爆 ----------
  private setupP2() {
    const hood = this.addShip('hood', 'uk', -616, -7200, 0.26);
    const pow = this.addShip('pow', 'uk', -954, -8463, 0.26);
    const bis = this.addShip('bismarck', 'de', 3916, 7200, Math.PI + 0.26);
    const prinz = this.addShip('prinz', 'de', 3682, 6327, Math.PI + 0.26);
    const fB = this.fwd(0.26), fG = this.fwd(Math.PI + 0.26);
    this.path(hood, [[0, -616, -7200, 0.26], [60, -616 + fB.x * 800, -7200 + fB.z * 800, 0.26]]);
    this.path(pow, [[0, -954, -8463, 0.26], [60, -954 + fB.x * 1500, -8463 + fB.z * 1500, 0.26]]);
    this.path(bis, [[0, 3916, 7200, Math.PI + 0.26], [60, 3916 + fG.x * 1200, 7200 + fG.z * 1200, Math.PI + 0.26]]);
    this.path(prinz, [[0, 3682, 6327, Math.PI + 0.26], [60, 3682 + fG.x * 1200, 6327 + fG.z * 1200, Math.PI + 0.26]]);
    this.at(1.2, () => this.explodeHood());
  }

  private explodeHood() {
    const hood = this.ships.get('hood');
    const pow = this.ships.get('pow');
    const center = hood ? hood.pos.clone().setY(10) : v3(-600, 10, -7180);
    this.event('06:00 俾斯麦号第五轮齐射击穿胡德号弹药库！');
    this.flash.spawn(center, 2600, 1.1, '#fff3d8');
    this.flash.spawn(center.clone().add(v3(0, 120, 0)), 1500, 1.6, '#ffb46a');
    this.debris.burst(center.clone().add(v3(0, 30, 0)), 240);
    this.spark.burst(center, 220, 260, 2.2, 8, 22, new THREE.Color('#ffd9a0'), -160);
    this.smoke.burst(center, 160, 90, 7, 60, 260, new THREE.Color('#2b2b2e'), 26);
    this.fire.burst(center.clone().add(v3(0, 40, 0)), 120, 120, 3.5, 30, 90, new THREE.Color('#ff8f4a'), 40);
    this.foam.burst(center.clone(), 120, 60, 4, 20, 60, new THREE.Color('#e8eef0'), -8);
    this.audio.explosion(1.5);
    this.shake = 1.4;
    // 分裂舰体
    if (hood) {
      this.scene.remove(hood.group);
      this.ships.delete('hood');
      const cfg = SHIP_CONFIGS.hood;
      const bow = new THREE.Group(), stern = new THREE.Group();
      const clone = () => buildShip(cfg, 'uk');
      const full1 = clone(), full2 = clone();
      // 前段：保留 z > -16 的部分
      full1.group.children.forEach((c) => { if (c.position.z > -16) bow.add(c.clone()); });
      full2.group.children.forEach((c) => { if (c.position.z <= -16) stern.add(c.clone()); });
      bow.position.copy(hood.group.position); bow.rotation.y = hood.group.rotation.y;
      stern.position.copy(hood.group.position); stern.rotation.y = hood.group.rotation.y;
      this.scene.add(bow, stern);
      this.hoodBow = bow; this.hoodStern = stern;
      this.hoodSplit = { bow, stern, t: 0 };
      // 断口火光
      this.hoodFire = { pos: hood.group.position.clone(), local: v3(0, 8, -16), t: 0 };
    }
    this.at(9, () => { this.flash.spawn(center.clone().add(v3(0, 60, 40)), 900, 0.9, '#ff9a4d'); this.smoke.burst(center.clone().add(v3(0, 60, 0)), 80, 60, 8, 50, 220, new THREE.Color('#26262a'), 30); this.event('胡德号舰体断成两截，艏艉段相继下沉'); });
    this.at(20, () => { const b = this.ships.get('bismarck'); if (b && pow) this.salvo(pow, { pos: b.pos.clone(), heading: b.heading }, { pattern: 'short', spread: 1200, n: 1 }); });
    this.at(30, () => this.event('仅3人幸存：布里格斯、蒂尔伯恩、邓达斯 — 1,415人随舰沉没'));
  }
  private hoodFire: { pos: THREE.Vector3; local: THREE.Vector3; t: number } | null = null;

  // ---------- P3 围击 ----------
  private setupP3() {
    const pow = this.addShip('pow', 'uk', -176, -6376, 0.26);
    const bis = this.addShip('bismarck', 'de', 3196, 6240, Math.PI + 0.26);
    const prinz = this.addShip('prinz', 'de', 2962, 5367, Math.PI + 0.26);
    this.path(pow, [
      [0, -176, -6376, 0.26], [12, 200, -5900, 0.9], [30, -1500, -6800, 2.6], [45, -4200, -8600, 2.6],
    ]);
    this.path(bis, [
      [0, 3196, 6240, Math.PI + 0.26], [16, 3000, 5400, Math.PI + 0.45], [45, 2400, 2400, Math.PI + 0.15],
    ]);
    this.path(prinz, [
      [0, 2962, 5367, Math.PI + 0.26], [16, 2766, 4527, Math.PI + 0.45], [45, 2166, 1527, Math.PI + 0.15],
    ]);
    const pT = () => ({ pos: pow.pos.clone(), heading: pow.heading });
    this.at(4, () => { this.salvo(bis, pT(), { pattern: 'straddle', spread: 400, n: 2, shake: 0.6 }); this.salvo(prinz, pT(), { pattern: 'straddle', spread: 500, n: 2 }); this.event('06:06 德舰集中火力攻击威尔士亲王号'); });
    this.at(12, () => { this.salvo(bis, pT(), { pattern: 'hit', spread: 0, n: 2, hitShip: pow, hitLocal: v3(0, 14, 30) }); this.event('炮弹命中威尔士亲王号舰桥 — 险些摧毁指挥层'); });
    this.at(20, () => this.salvo(prinz, pT(), { pattern: 'hit', spread: 0, n: 2, hitShip: pow, hitLocal: v3(-6, 7, -40) }));
    this.at(24, () => this.event('威尔士亲王号施放烟幕，转向脱离战斗'));
    this.at(28, () => this.salvo(bis, pT(), { pattern: 'over', spread: 800, n: 2 }));
    this.at(36, () => this.salvo(pow, { pos: bis.pos.clone(), heading: bis.heading }, { pattern: 'short', spread: 1400, n: 1 }));
    this.at(40, () => this.event('吕特晏斯停止追击 — 拒绝扩大战果，亦未返航'));
  }

  // ---------- P4 剑鱼 ----------
  private setupP4() {
    const bis = this.addShip('bismarck', 'de', 0, 0, 2.3);
    this.path(bis, [[0, -800, 800, 2.3], [72, 1200, -1200, 2.3]]);
    for (let i = 0; i < 3; i++) {
      const g = buildSwordfish();
      const t0 = 4 + i * 6;
      g.position.set(-4600, 55, -250 + i * 350);
      this.scene.add(g);
      this.planes.push({
        g, t0, dropped: false,
        path: [
          [t0, -4600, -250 + i * 350, Math.PI / 2],
          [t0 + 15, -1900, -225 + i * 315, Math.PI / 2],
          [t0 + 21, -1550, -210 + i * 300, Math.PI / 2 + 0.05],
          [t0 + 40, 3600, -120 + i * 280 + 700, Math.PI / 2 - 0.15],
        ],
      });
    }
    this.at(5, () => this.event('20:47 皇家方舟号放出15架剑鱼 — 暮色、9级大风、巨浪'));
    this.at(14, () => this.event('剑鱼以90节低速逼近，高炮弹幕在四周炸开'));
    this.at(60, () => this.event('21:03 鱼雷命中舰艉左舷 — 舵机卡死在12°位置！'));
  }

  private dropTorpedo(pl: Plane) {
    const p = pl.g.position.clone(); p.y = 1;
    const bis = this.ships.get('bismarck');
    if (!bis) return;
    const idx = this.planes.indexOf(pl);
    const missZ = idx === 0 ? 520 : idx === 1 ? -540 : 0;
    const end = bis.pos.clone().add(v3(0, 0, missZ));
    const mesh = new THREE.Group();
    const wake = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.6, 14), new THREE.MeshBasicMaterial({ color: '#dfe9ec', transparent: true, opacity: 0.85 }));
    const tip = new THREE.Mesh(new THREE.ConeGeometry(1.4, 4, 8), new THREE.MeshBasicMaterial({ color: '#f2f6f7' }));
    tip.rotation.x = -Math.PI / 2; tip.position.z = 8;
    mesh.add(wake, tip);
    mesh.position.copy(p);
    this.scene.add(mesh);
    const hd = Math.atan2(end.x - p.x, end.z - p.z);
    mesh.rotation.y = hd;
    this.torps.push({ mesh, pos: p, hd, speed: 60, end, ship: bis, t: 0, miss: missZ !== 0 });
    pl.g.children.find((c) => c.name === 'torpedo')?.removeFromParent();
  }

  // ---------- P5 决战 ----------
  private setupP5() {
    const bis = this.addShip('bismarck', 'de', 0, 0, 0);
    const kgv = this.addShip('pow', 'uk', -15000, 2600, Math.PI / 2, 'kgv');
    const rodney = this.addShip('rodney', 'uk', -15500, -2600, Math.PI / 2 - 0.12);
    const norfolk = this.addShip('norfolk', 'uk', 9000, 9000, Math.PI + 0.7);
    // 俾斯麦兜圈
    (bis as unknown as { move?: (dt: number) => void }).move = () => {
      const a = this.lt * 0.075 + 1.2;
      const r = 2300;
      bis.pos.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      bis.heading = a + Math.PI / 2 + 0.25;
    };
    this.path(kgv, [[0, -15000, 2600, Math.PI / 2], [22, -8600, 2100, Math.PI / 2 + 0.06], [60, -4600, 1300, Math.PI / 2 + 0.2], [112, -4200, 1200, Math.PI / 2 + 0.2]]);
    this.path(rodney, [[0, -15500, -2600, Math.PI / 2 - 0.12], [22, -8800, -1900, Math.PI / 2 + 0.02], [60, -4300, -800, Math.PI / 2 + 0.25], [112, -3900, -700, Math.PI / 2 + 0.25]]);
    this.path(norfolk, [[0, 9000, 9000, Math.PI + 0.7], [40, 5200, 5200, Math.PI + 0.7], [112, 4200, 4200, Math.PI + 0.75]]);
    this.at(0.5, () => this.event('08:47 罗德尼号开火 — 距离约20,800米'));
    this.at(1.5, () => this.event('08:48 英王乔治五世号开火'));
    // 罗德尼齐射循环
    for (let t = 6; t < 96; t += 6.5) {
      this.at(t, () => {
        const tgt = { pos: bis.pos.clone(), heading: bis.heading };
        this.rodneySalvo++;
        const r = this.rodneySalvo;
        if (r === 4) { this.salvo(rodney, tgt, { pattern: 'straddle', spread: 260, n: 3, big: true, shake: 1 }); this.event('罗德尼号16英寸炮跨射俾斯麦号 — 英军对德战列舰的首次'); }
        else if (r === 7) { this.salvo(rodney, tgt, { pattern: 'hit', spread: 0, n: 3, hitShip: bis, hitLocal: v3(0, 20, 40), big: true }); this.event('俾斯麦号前部指挥塔被摧毁'); }
        else if (r === 10) { this.salvo(rodney, tgt, { pattern: 'hit', spread: 0, n: 3, hitShip: bis, hitLocal: v3(6, 10, 10), big: true }); this.knockTurret(bis, 0); this.event('安东炮塔被击毁'); }
        else this.salvo(rodney, tgt, { pattern: Math.random() > 0.5 ? 'straddle' : 'hit', spread: 300, n: 3, big: true, hitShip: Math.random() > 0.45 ? bis : undefined, hitLocal: v3((Math.random() - 0.5) * 20, 9, (Math.random() - 0.5) * 140), shake: 0.4 });
      });
    }
    for (let t = 10; t < 96; t += 8) {
      this.at(t, () => {
        const tgt = { pos: bis.pos.clone(), heading: bis.heading };
        if (t > 60 && Math.random() > 0.5) this.salvo(kgv, tgt, { pattern: 'straddle', spread: 350, n: 2, hitShip: Math.random() > 0.5 ? bis : undefined, hitLocal: v3((Math.random() - 0.5) * 18, 8, (Math.random() - 0.5) * 120) });
        else this.salvo(kgv, tgt, { pattern: 'straddle', spread: 400, n: 2, hitShip: Math.random() > 0.4 ? bis : undefined, hitLocal: v3((Math.random() - 0.5) * 18, 8, (Math.random() - 0.5) * 130) });
      });
    }
    for (let t = 24; t < 100; t += 7) {
      this.at(t, () => this.salvo(norfolk, { pos: bis.pos.clone(), heading: bis.heading }, { pattern: 'straddle', spread: 500, n: 2, hitShip: Math.random() > 0.6 ? bis : undefined, hitLocal: v3((Math.random() - 0.5) * 16, 7, (Math.random() - 0.5) * 110) }));
    }
    // 俾斯麦还击
    for (let t = 14; t < 52; t += 9) {
      this.at(t, () => {
        if (this.rodneySalvo > 6 && Math.random() > 0.5) return;
        this.salvo(bis, { pos: rodney.pos.clone(), heading: rodney.heading }, { pattern: Math.random() > 0.5 ? 'short' : 'over', spread: 900, n: 2, shake: 0.35 });
      });
    }
    this.at(30, () => this.knockTurret(bis, 1));
    this.at(46, () => { this.knockTurret(bis, 2); this.event('09:33 俾斯麦号火力逐渐被压制'); });
    this.at(58, () => { this.knockTurret(bis, 3); this.event('09:45 俾斯麦号主炮全部沉默'); });
    this.at(70, () => { bis.state = '重创'; this.event('俾斯麦号上层建筑尽毁，大火蔓延全舰'); });
    this.at(62, () => {
      this.event('托维下令主力脱离 — 多塞特郡号逼近执行鱼雷处分');
      const dor = this.addShip('norfolk', 'uk', 800, -3400, 0.1, 'dorsetshire');
      this.path(dor, [[62, 800, -3400, 0.1], [112, 700, -2900, 0.15]]);
      for (let i = 0; i < 3; i++) {
        this.at(66 + i * 3.5, () => {
          const p = dor.pos.clone(); p.y = 1;
          const mesh = new THREE.Group();
          const wake = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.6, 14), new THREE.MeshBasicMaterial({ color: '#dfe9ec', transparent: true, opacity: 0.85 }));
          mesh.add(wake);
          mesh.position.copy(p);
          this.scene.add(mesh);
          const end = bis.pos.clone().add(v3((i - 1) * 40, 0, 0));
          this.torps.push({ mesh, pos: p, hd: Math.atan2(end.x - p.x, end.z - p.z), speed: 90, end, ship: bis, t: 0, miss: false });
        });
      }
    });
    this.at(103, () => { this.event('鱼雷三枚命中 — 舰员打开通海阀'); bis.hp = 6; });
    this.at(107, () => this.event('俾斯麦号开始向左严重倾覆…'));
  }

  private knockTurret(bis: ShipObj, i: number) {
    const t = bis.turrets[i];
    if (!t || t.knocked) return;
    t.knocked = true;
    const wp = new THREE.Vector3();
    t.group.getWorldPosition(wp); wp.y += 6;
    this.flash.spawn(wp, 260, 0.5, '#ffb46a');
    this.spark.burst(wp, 60, 90, 1.4, 4, 12, new THREE.Color('#ffc27a'), -120);
    this.smoke.burst(wp, 30, 24, 6, 20, 90, new THREE.Color('#26262a'), 20);
    this.audio.hit();
  }

  // ---------- P6 尾声 ----------
  private setupP6() {
    const bis = this.addShip('bismarck', 'de', 0, 0, 1.4);
    bis.hp = 3; bis.state = '倾覆中';
    bis.fires.push({ local: v3(0, 12, 30), t: 0 }, { local: v3(-8, 9, -40), t: 0 });
    // 幸存者
    const raftMat = new THREE.MeshStandardMaterial({ color: '#c9803a', roughness: 0.9 });
    const headMat = new THREE.MeshStandardMaterial({ color: '#d8a04a', roughness: 0.8 });
    for (let i = 0; i < 26; i++) {
      const isRaft = i < 3;
      const m = new THREE.Mesh(isRaft ? new THREE.BoxGeometry(5, 1, 8) : new THREE.SphereGeometry(1.1, 6, 5), isRaft ? raftMat : headMat);
      const a = Math.random() * Math.PI * 2, r = 200 + Math.random() * 1500;
      m.position.set(Math.cos(a) * r, 0.6, Math.sin(a) * r + 600);
      this.scene.add(m);
      this.surv.push(m);
    }
    this.at(2, () => this.event('多塞特郡号与毛利号救起111人 — 因潜艇警报中止救援'));
    this.at(14, () => this.event('2,221名舰员中约2,104人阵亡，含舰队司令吕特晏斯与舰长林德曼'));
    this.at(26, () => this.event('德国水面舰队自此再未进入大西洋 — 「莱茵演习」终结'));
  }

  // ================= 炮击 =================
  private salvo(ship: ShipObj, target: { pos: THREE.Vector3; heading: number }, opts: {
    pattern: 'short' | 'over' | 'straddle' | 'hit'; spread: number; n: number;
    hitShip?: ShipObj; hitLocal?: THREE.Vector3; big?: boolean; shake?: number;
  }) {
    const usable = ship.turrets.filter((t) => !t.knocked);
    if (!usable.length) return;
    const toTarget = target.pos.clone().sub(ship.pos);
    const dist = toTarget.length();
    const flight = Math.min(3.4, Math.max(1.6, dist / 9000));
    const apex = dist * 0.24;
    const tHd = target.heading;
    const along = v3(Math.sin(tHd), 0, Math.cos(tHd));
    for (let i = 0; i < opts.n; i++) {
      const turret = usable[i % usable.length];
      turret.yaw = Math.atan2(toTarget.x, toTarget.z) - ship.heading;
      let impact: THREE.Vector3;
      if (opts.pattern === 'hit' && opts.hitShip && i === opts.n - 1) {
        impact = opts.hitShip.pos.clone();
        if (opts.hitLocal) impact.add(opts.hitLocal.clone().applyAxisAngle(v3(0, 1, 0), opts.hitShip.heading));
      } else {
        const a = (Math.random() - 0.5) * 2;
        const c = (Math.random() - 0.5) * 2;
        let alongOff = 0;
        if (opts.pattern === 'short') alongOff = -opts.spread * (0.35 + Math.random() * 0.65);
        else if (opts.pattern === 'over') alongOff = opts.spread * (0.35 + Math.random() * 0.65);
        else alongOff = a * opts.spread * 0.5;
        const cross = c * Math.max(120, opts.spread * 0.28);
        const crossDir = v3(along.z, 0, -along.x);
        impact = target.pos.clone().addScaledVector(along, alongOff).addScaledVector(crossDir, cross);
      }
      const muzzle = new THREE.Vector3();
      turret.group.getWorldPosition(muzzle); muzzle.y += 6;
      const cal = turret.cal;
      const isHit = opts.pattern === 'hit' && opts.hitShip && i === opts.n - 1;
      const hitShipRef = opts.hitShip;
      const hitLocal = opts.hitLocal;
      const shakeAmt = opts.shake || 0;
      const big = opts.big;
      this.spawnShell(muzzle, impact, flight, apex, cal, () => {
        if (isHit && hitShipRef) {
          const hp = hitShipRef.pos.clone(); hp.y += 8;
          if (hitLocal) hp.copy(hitShipRef.pos.clone().add(hitLocal.clone().applyAxisAngle(v3(0, 1, 0), hitShipRef.heading)));
          this.flash.spawn(hp.clone(), big ? 420 : 260, 0.6, '#ffc27a');
          this.spark.burst(hp, 90, 130, 1.6, 5, 14, new THREE.Color('#ffd9a0'), -150);
          this.smoke.burst(hp, 40, 30, 6.5, 22, 100, new THREE.Color('#2b2b2e'), 24);
          this.audio.hit();
          this.shake = Math.max(this.shake, 0.5 + shakeAmt * 0.3);
          hitShipRef.hp = Math.max(0, hitShipRef.hp - (big ? 9 : 6));
          hitShipRef.fires.push({ local: (hitLocal || v3(0, 8, 0)).clone(), t: 0 });
          if (hitShipRef.hp < 45 && hitShipRef.state === '完好') hitShipRef.state = '受损';
          if (hitShipRef.hp < 22) hitShipRef.state = '重创';
        } else {
          const water = impact.clone(); water.y = 0;
          this.splash.spawn(water, big ? cal * 330 : cal * 290);
          const dCam = this.camera.position.distanceTo(water);
          if (dCam < 6000) { this.audio.splashNear(Math.max(0.25, 1 - dCam / 6000)); this.shake = Math.max(this.shake, shakeAmt * Math.max(0, 1 - dCam / 5000)); }
        }
      });
    }
    // 炮口闪光
    const t0 = usable[0];
    const mp = new THREE.Vector3();
    t0.group.getWorldPosition(mp); mp.y += 6;
    this.muzzleLight.position.copy(mp);
    this.muzzleLight.intensity = 6;
    (t0.flash.material as THREE.MeshBasicMaterial).opacity = 1;
    t0.cooldown = 0.18;
    t0.barrels.children.forEach((b) => { b.position.z -= 1.6; });
    this.audio.fire(0.7);
  }

  private spawnShell(start: THREE.Vector3, end: THREE.Vector3, dur: number, apex: number, cal: number, impact: () => void) {
    const mesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(Math.max(0.8, cal * 2.2), Math.max(8, cal * 34), 4, 8),
      new THREE.MeshBasicMaterial({ color: '#ffe0b0' })
    );
    mesh.rotation.x = Math.PI / 2;
    const holder = new THREE.Group();
    holder.add(mesh);
    holder.position.copy(start);
    this.scene.add(holder);
    const geo = new THREE.BufferGeometry();
    const pts: number[] = [];
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(60 * 3), 3));
    const trail = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: '#ffce8a', transparent: true, opacity: 0.5 }));
    trail.frustumCulled = false;
    this.scene.add(trail);
    this.shells.push({ mesh: holder, start: start.clone(), end: end.clone(), apex, t0: this.lt + Math.random() * 0.25, dur, trail, pts, impact, done: false });
    void cal;
  }

  // ================= 事件/工具 =================
  private event(text: string) { this.hooks.onEvent(text); }

  clockString(): { clock: string; date: string } {
    const p = PHASES[this.phase];
    const f = Math.min(1, this.lt / p.dur);
    const min = p.min0 + (p.min1 - p.min0) * f;
    const h = Math.floor(min / 60) % 24;
    const m = Math.floor(min % 60);
    return { clock: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`, date: p.date };
  }

  // ================= 主循环 =================
  private update(dt: number) {
    if (this.playing) this.lt += dt * this.speed;
    const sDt = this.playing ? dt * this.speed : 0;
    // 定时事件
    if (this.playing) {
      for (const ev of this.timed) if (!ev.done && this.lt >= ev.t) { ev.done = true; ev.fn(); }
      const p = PHASES[this.phase];
      if (this.lt >= p.dur && this.phase < PHASES.length - 1) this.setPhase(this.phase + 1);
    }
    // 舰船运动
    for (const s of this.ships.values()) {
      const mv = (s as unknown as { move?: (dt: number) => void }).move;
      if (mv && this.playing) mv(sDt);
      s.group.position.copy(s.pos);
      s.group.rotation.y = s.heading;
      s.group.rotation.z = Math.sin(this.lt * 0.7 + s.pos.x * 0.001) * 0.008;
      s.group.rotation.x = Math.sin(this.lt * 0.5 + s.pos.z * 0.001) * 0.006;
      // 尾迹
      if (this.playing && Math.random() < 0.5) {
        const back = this.fwd(s.heading).multiplyScalar(-s.cfg.L * 0.48);
        const wp = s.pos.clone().add(back); wp.y = 1;
        this.foam.spawn(wp, v3((Math.random() - 0.5) * 4, 1, (Math.random() - 0.5) * 4), 5, 5, 22, new THREE.Color('#c8d6da'), 0, 0.99);
      }
      // 烟囱排烟
      if (this.playing && Math.random() < 0.3) {
        const wp = new THREE.Vector3();
        s.smokeAnchor.getWorldPosition(wp);
        const drift = v3(-Math.cos(s.heading) * 6, 9 + Math.random() * 5, Math.sin(s.heading) * 6);
        this.smoke.spawn(wp, drift, 3.2, 5, 26, new THREE.Color('#3a3f44'), 4, 0.99);
      }
      // 舰上火灾
      for (const f of s.fires) {
        f.t += sDt;
        if (Math.random() < 0.35) {
          const wp = s.pos.clone().add(f.local.clone().applyAxisAngle(v3(0, 1, 0), s.heading)); wp.y += f.local.y;
          this.fire.spawn(wp.clone(), v3((Math.random() - 0.5) * 6, 14 + Math.random() * 10, (Math.random() - 0.5) * 6), 0.8, 8, 20, new THREE.Color('#ff9a4d'), 10, 0.96);
          this.smoke.spawn(wp, v3((Math.random() - 0.5) * 5, 16 + Math.random() * 12, (Math.random() - 0.5) * 5), 5, 16, 70, new THREE.Color('#2e2e31'), 16, 0.985);
        }
      }
      // 炮塔复位/后坐恢复
      for (const t of s.turrets) {
        if (t.cooldown > 0) {
          t.cooldown -= dt;
          (t.flash.material as THREE.MeshBasicMaterial).opacity = Math.max(0, t.cooldown / 0.18);
          t.barrels.children.forEach((b) => {
            const bz = (b.userData.bz as number) ?? 0;
            b.position.z += (1.6 / 0.18) * dt * 0.5;
            if (b.position.z > bz) b.position.z = bz;
          });
        }
        if (t.knocked) t.barrels.rotation.x = -0.35;
        else {
          let dy = t.yaw - t.group.rotation.y;
          dy = Math.atan2(Math.sin(dy), Math.cos(dy));
          t.group.rotation.y += dy * Math.min(1, dt * 2.2);
        }
      }
    }
    // 胡德断体下沉
    if (this.hoodSplit && this.playing) {
      const hs = this.hoodSplit;
      hs.t += sDt;
      const f = Math.min(1, hs.t / 26);
      hs.bow.rotation.x = -f * 0.5;
      hs.bow.position.y = -f * f * 42;
      hs.stern.rotation.z = f * 2.1;
      hs.stern.position.y = -(Math.min(1, hs.t / 18) ** 2) * 40;
      if (hs.t < 14 && Math.random() < 0.6) {
        const wp = hs.bow.position.clone(); wp.y = Math.max(2, wp.y + 8);
        this.smoke.spawn(wp, v3((Math.random() - 0.5) * 8, 22, (Math.random() - 0.5) * 8), 7, 30, 130, new THREE.Color('#26262a'), 18, 0.985);
        this.fire.spawn(wp, v3(0, 16, 0), 1.2, 20, 46, new THREE.Color('#ff8f4a'), 12, 0.96);
      }
    }
    if (this.hoodFire && this.playing && this.hoodFire.t < 16) {
      this.hoodFire.t += sDt;
      if (Math.random() < 0.8) {
        const wp = this.hoodFire.pos.clone().add(this.hoodFire.local); wp.y = 10;
        this.fire.spawn(wp.clone(), v3((Math.random() - 0.5) * 10, 40 + Math.random() * 30, (Math.random() - 0.5) * 10), 1.6, 26, 80, new THREE.Color('#ffb066'), 20, 0.97);
        this.smoke.spawn(wp, v3((Math.random() - 0.5) * 8, 55, (Math.random() - 0.5) * 8), 9, 40, 200, new THREE.Color('#212124'), 24, 0.99);
      }
    }
    // 俾斯麦最终倾覆（P5末段 & P6）
    const bis = this.ships.get('bismarck');
    if (bis && (this.phase === 5 || this.phase === 6)) {
      let roll = 0, sink = 0;
      if (this.phase === 5) {
        const f = smooth(106, 112, this.lt);
        roll = f * 0.9;
        if (this.lt > 104 && Math.random() < 0.5) {
          const wp = bis.pos.clone(); wp.y = 4;
          this.foam.burst(wp, 3, 20, 2, 6, 18, new THREE.Color('#e2ebee'), -6);
        }
      } else {
        const f = Math.min(1, this.lt / 12);
        roll = 0.9 + f * 1.6;
        sink = Math.min(1, this.lt / 22) ** 1.6 * 46;
        bis.pos.set(0, 0, 600);
        if (this.lt < 14 && Math.random() < 0.7) {
          const wp = bis.pos.clone().add(v3((Math.random() - 0.5) * 120, 2, (Math.random() - 0.5) * 180));
          this.foam.spawn(wp, v3((Math.random() - 0.5) * 10, 6, (Math.random() - 0.5) * 10), 4, 8, 26, new THREE.Color('#e2ebee'), -4, 0.99);
        }
      }
      bis.group.rotation.z = roll;
      bis.group.position.y = -sink;
    }
    // 炮弹
    for (const s of this.shells) {
      if (s.done) continue;
      const e = (this.lt - s.t0) / s.dur;
      if (e < 0) continue;
      if (e >= 1) {
        s.done = true;
        this.scene.remove(s.mesh); this.scene.remove(s.trail);
        s.impact();
        continue;
      }
      s.mesh.position.lerpVectors(s.start, s.end, e);
      s.mesh.position.y += Math.sin(e * Math.PI) * s.apex;
      s.pts.push(s.mesh.position.x, s.mesh.position.y, s.mesh.position.z);
      if (s.pts.length > 60 * 3) s.pts.splice(0, 3);
      const attr = s.trail.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < 60; i++) {
        const j = Math.max(0, s.pts.length - (60 - i) * 3);
        attr.setXYZ(i, s.pts[j] || s.mesh.position.x, s.pts[j + 1] || s.mesh.position.y, s.pts[j + 2] || s.mesh.position.z);
      }
      attr.needsUpdate = true;
    }
    this.shells = this.shells.filter((s) => !s.done);
    // 鱼雷
    for (const t of this.torps) {
      t.t += sDt;
      if (!t.miss) {
        const desired = Math.atan2(t.ship.pos.x - t.pos.x, t.ship.pos.z - t.pos.z);
        t.hd = lerpA(t.hd, desired, Math.min(1, sDt * 0.9));
        t.mesh.rotation.y = t.hd;
      }
      t.pos.x += Math.sin(t.hd) * t.speed * sDt;
      t.pos.z += Math.cos(t.hd) * t.speed * sDt;
      t.mesh.position.copy(t.pos);
      if (this.playing && Math.random() < 0.8) {
        this.foam.spawn(t.pos.clone().add(v3(0, 0.4, 0)), v3((Math.random() - 0.5) * 3, 0.5, (Math.random() - 0.5) * 3), 3, 3, 10, new THREE.Color('#dfe9ec'), 0, 0.995);
      }
      const hitDist = t.pos.distanceTo(t.miss ? t.end : t.ship.pos);
      if (t.t > 120 || hitDist < (t.miss ? 60 : 150)) {
        t.t = -1;
        if (t.miss) {
          this.splash.spawn(t.end.clone(), 70);
          this.audio.splashNear(0.4);
          this.event('鱼雷从舰旁掠过 — 未命中');
        } else {
          const wp = t.ship.pos.clone(); wp.y = 6;
          this.flash.spawn(wp, 380, 0.55, '#ffc27a');
          this.splash.spawn(t.end.clone(), 110);
          this.spark.burst(wp, 60, 100, 1.3, 4, 13, new THREE.Color('#ffd9a0'), -130);
          this.smoke.burst(wp, 24, 20, 6, 18, 80, new THREE.Color('#2b2b2e'), 22);
          this.audio.torpedoHit();
          this.shake = Math.max(this.shake, 0.8);
          t.ship.hp = Math.max(0, t.ship.hp - 8);
          t.ship.fires.push({ local: v3((Math.random() - 0.5) * 10, 6, -90), t: 0 });
          if (this.phase === 4) this.event('俾斯麦号舵机舱被毁 — 航向锁死，只能向左打转');
        }
      }
    }
    this.torps = this.torps.filter((t) => t.t >= 0);
    // 飞机
    for (const pl of this.planes) {
      const t = this.lt;
      const pts = pl.path;
      if (t < pts[0][0]) continue;
      let done = false;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        if (t >= a[0] && t <= b[0]) {
          const f = smooth(a[0], b[0], t);
          pl.g.position.set(a[1] + (b[1] - a[1]) * f, 55 + (i === 2 ? f * f * 420 : 0) + Math.sin(t * 2 + pl.t0) * 4, a[2] + (b[2] - a[2]) * f);
          pl.g.rotation.y = lerpA(a[3], b[3], f);
          pl.g.rotation.z = Math.sin(t * 1.7) * 0.08;
          if (i === 1 && f > 0.92 && !pl.dropped) { pl.dropped = true; this.dropTorpedo(pl); }
          done = true;
          break;
        }
      }
      if (!done && t > pts[pts.length - 1][0]) {
        pl.g.position.y += 40 * sDt;
        pl.g.position.x += 60 * sDt;
      }
    }
    // 幸存者起伏
    for (let i = 0; i < this.surv.length; i++) {
      this.surv[i].position.y = 0.6 + Math.sin(this.lt * 1.6 + i) * 0.5;
    }
    // 特效
    this.smoke.update(dt); this.fire.update(dt); this.foam.update(dt); this.spark.update(dt);
    this.splash.update(dt); this.flash.update(dt); this.debris.update(dt);
    this.muzzleLight.intensity *= Math.pow(0.001, dt);
    // 大气插值
    const k = 1 - Math.exp(-dt * 0.55);
    const a = this.atmo, b = this.atmoTarget;
    (a.sunDir as THREE.Vector3).lerp(b.sunDir, k);
    (a.sunColor as THREE.Color).lerp(b.sunColor, k);
    (a.zenith as THREE.Color).lerp(b.zenith, k);
    (a.horizon as THREE.Color).lerp(b.horizon, k);
    (a.sky as THREE.Color).lerp(b.sky, k);
    (a.deep as THREE.Color).lerp(b.deep, k);
    (a.fog as THREE.Color).lerp(b.fog, k);
    a.sunInt += (b.sunInt - a.sunInt) * k; a.spec += (b.spec - a.spec) * k;
    a.hemi += (b.hemi - a.hemi) * k; a.amp += (b.amp - a.amp) * k;
    const skyU = (this.sky.material as THREE.ShaderMaterial).uniforms;
    skyU.uSunDir.value.copy(a.sunDir); skyU.uSunColor.value.copy(a.sunColor);
    skyU.uZenith.value.copy(a.zenith); skyU.uHorizon.value.copy(a.horizon); skyU.uSunInt.value = a.sunInt;
    const seaU = (this.sea.material as THREE.ShaderMaterial).uniforms;
    seaU.uTime.value += dt * (0.6 + a.amp * 0.2);
    seaU.uAmp.value = a.amp; seaU.uSunDir.value.copy(a.sunDir); seaU.uSunColor.value.copy(a.sunColor);
    seaU.uSky.value.copy(a.sky); seaU.uDeep.value.copy(a.deep); seaU.uFog.value.copy(a.fog); seaU.uSpec.value = a.spec;
    this.sun.position.copy(a.sunDir).multiplyScalar(20000);
    this.sun.color.copy(a.sunColor); this.sun.intensity = a.sunInt * 1.25;
    this.hemi.intensity = a.hemi;
    // 相机
    this.updateCamera(dt);
    this.renderer.render(this.scene, this.camera);
    // HUD
    this.hudT += dt;
    if (this.hudT > 0.12) {
      this.hudT = 0;
      this.hooks.onHud(this.hudData());
    }
  }

  private hudData(): HudData {
    const p = PHASES[this.phase];
    const { clock, date } = this.clockString();
    const ships: HudShip[] = [];
    const nameOf: Record<string, string> = { bismarck: '俾斯麦号', prinz: '欧根亲王号', hood: '胡德号', pow: '威尔士亲王号', kgv: '英王乔治五世号', rodney: '罗德尼号', norfolk: '诺福克号', dorsetshire: '多塞特郡号' };
    for (const s of this.ships.values()) {
      ships.push({ id: s.id, name: nameOf[s.id] || s.id, side: s.turrets[0].cal > 0.3 ? (s.id === 'bismarck' || s.id === 'prinz' ? 'de' : 'uk') : s.id === 'bismarck' || s.id === 'prinz' ? 'de' : 'uk', hp: s.hp, state: s.state });
    }
    // 距离：德旗舰 ↔ 最近英舰
    let range = 0;
    const de = this.ships.get('bismarck');
    if (de) {
      let min = Infinity;
      for (const s of this.ships.values()) if (s.id !== 'bismarck' && s.id !== 'prinz') min = Math.min(min, s.pos.distanceTo(de.pos));
      range = min === Infinity ? 0 : Math.round(min);
    }
    return {
      phase: this.phase, phaseName: p.name, phaseDesc: p.desc, clock, date,
      range, tPhase: this.lt, tDur: p.dur, ships, playing: this.playing, speed: this.speed, camMode: this.camMode,
    };
  }

  // ================= 相机 =================
  private camPos = new THREE.Vector3(-14000, 2600, -16000);
  private camLook = new THREE.Vector3();

  private updateCamera(dt: number) {
    if (this.camMode === 'free') {
      this.controls.target.copy(this.actionCenter());
      this.controls.update();
      this.applyShake();
      return;
    }
    let shot = this.cinShot();
    if (this.camMode === 'top') {
      const c = this.actionCenter();
      shot = { pos: c.clone().add(v3(0, 18500, 1)), look: c };
    }
    const { pos, look } = shot;
    const k = 1 - Math.exp(-dt * 3.2);
    this.camPos.lerp(pos, k);
    this.camLook.lerp(look, k);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
    this.applyShake();
  }

  private applyShake() {
    if (this.shake > 0.01) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake * 26;
      this.camera.position.y += (Math.random() - 0.5) * this.shake * 18;
      this.camera.position.z += (Math.random() - 0.5) * this.shake * 26;
      this.shake *= 0.9;
    }
  }

  private actionCenter(): THREE.Vector3 {
    const c = new THREE.Vector3();
    let n = 0;
    for (const s of this.ships.values()) { c.add(s.pos); n++; }
    if (this.hoodSplit) { c.add(this.hoodSplit.bow.position); n++; }
    return n ? c.multiplyScalar(1 / n) : v3(0, 0, 0);
  }

  private cinShot(): { pos: THREE.Vector3; look: THREE.Vector3 } {
    const t = this.lt;
    const g = (id: string) => this.ships.get(id);
    const hood = g('hood'), pow = g('pow'), bis = g('bismarck'), prinz = g('prinz'), rodney = g('rodney'), kgv = g('kgv');
    const seg = (t0: number, t1: number, p0: THREE.Vector3, p1: THREE.Vector3, l0: THREE.Vector3, l1: THREE.Vector3) => {
      const f = smooth(t0, t1, t);
      return { pos: p0.clone().lerp(p1, f), look: l0.clone().lerp(l1, f) };
    };
    const q = (s: ShipObj | undefined, off: [number, number, number], lookAt?: THREE.Vector3) => {
      const p = s ? s.pos.clone() : v3(0, 0, 0);
      return { pos: p.clone().add(v3(off[0], off[1], off[2])), look: lookAt ? lookAt.clone() : p.clone().add(v3(0, 20, 0)) };
    };
    switch (this.phase) {
      case 0:
        if (t < 12) return seg(0, 12, v3(-16000, 3200, -17000), v3(-9000, 1400, -13500), hood ? hood.pos.clone() : v3(0, 0, -10000), bis ? bis.pos.clone() : v3(4800, 0, 10500));
        if (t < 28) return q(hood, [-1300, 380, -1600], bis?.pos.clone().add(v3(0, 20, 0)));
        if (t < 44) return q(bis, [-1400, 260, -1200], hood?.pos.clone().add(v3(0, 20, 0)));
        if (t < 58) return seg(44, 58, v3(9500, 90, -2000), v3(9500, 70, 1500), v3(-980, 12, -8560), v3(4280, 12, 8560));
        return q(hood, [-700, 90, -900], v3(4280, 15, 8560));
      case 1:
        if (t < 14) return q(hood, [-500, 160, -700], bis?.pos.clone().add(v3(0, 10, 0)));
        if (t < 30) return q(bis, [1500, 240, 1800], hood?.pos.clone().add(v3(0, 10, 0)));
        if (t < 44) return seg(30, 44, v3(-4500, 130, -9500), v3(-4200, 110, -6800), v3(4280, 8, 8560), v3(-616, 10, -7200));
        return seg(44, 55, v3(-5200, 400, -6600), v3(-5600, 320, -7400), v3(-616, 12, -7200), v3(-616, 12, -7200));
      case 2: {
        const wc = v3(-600, 0, -7180);
        if (t < 7) return seg(0, 7, v3(2200, 240, -4600), v3(2600, 300, -5600), wc.clone().setY(20), wc.clone().setY(60));
        if (t < 30) {
          const a = t * 0.16;
          return { pos: v3(-600 + Math.cos(a) * 2400, 420 + Math.sin(a * 0.7) * 120, -7180 + Math.sin(a) * 2400), look: wc.clone().setY(60 - t * 1.4) };
        }
        if (t < 46) return seg(30, 46, v3(-2800, 200, -8800), v3(-2400, 150, -8000), wc.clone().setY(-8), wc.clone().setY(-14));
        return seg(46, 60, v3(-2400, 150, -8000), v3(-600, 2600, -8800), wc.clone(), wc.clone().setY(200));
      }
      case 3:
        if (t < 18) return q(bis, [1300, 300, 1500], pow?.pos.clone().add(v3(0, 10, 0)));
        if (t < 34) return q(pow, [-1100, 260, -1400], bis?.pos.clone().add(v3(0, 10, 0)));
        return q(prinz, [900, 180, 1100], pow?.pos.clone().add(v3(0, 6, 0)));
      case 4: {
        if (t < 20) return q(bis, [-1500, 200, -1800], v3(-6500, 60, 0));
        if (t < 48) return seg(20, 48, v3(-1800, 90, -2400), v3(-400, 70, -1900), v3(-3000, 4, 0), v3(0, 4, 0));
        if (t < 64) return q(bis, [900, 130, -1500], bis?.pos.clone().add(v3(0, 4, -100)));
        return seg(64, 72, v3(900, 130, -1500), v3(2600, 700, -3000), bis!.pos.clone(), bis!.pos.clone());
      }
      case 5:
        if (t < 14) return seg(0, 14, v3(-1200, 3400, -6500), v3(-3600, 900, -4200),
          rodney && kgv ? rodney.pos.clone().add(kgv.pos).multiplyScalar(0.5) : v3(-15000, 0, 0),
          bis ? bis.pos.clone() : v3(0, 0, 0));
        if (t < 34) return q(rodney, [-1200, 260, -1600], bis?.pos.clone().add(v3(0, 10, 0)));
        if (t < 58) return seg(34, 58, v3(1600, 400, -2800), v3(2200, 300, -1400), bis!.pos.clone().add(v3(0, 20, 0)), bis!.pos.clone().add(v3(0, 20, 0)));
        if (t < 86) {
          const a = 2.2 + t * 0.05;
          return { pos: bis!.pos.clone().add(v3(Math.cos(a) * 2600, 600, Math.sin(a) * 2600)), look: bis!.pos.clone().add(v3(0, 30, 0)) };
        }
        if (t < 104) return q(kgv, [-1800, 320, -1500], bis!.pos.clone().add(v3(0, 10, 0)));
        return seg(104, 112, v3(1800, 500, -2200), v3(1200, 900, -1800), bis!.pos.clone(), bis!.pos.clone());
      default: {
        const f = Math.min(1, t / 36);
        return { pos: v3(0, 1200 + f * 6500, 600 + f * 2600), look: v3(0, 0, 400) };
      }
    }
  }

  // ================= 控制 =================
  play() { this.playing = true; if (this.audio.enabled) this.audio.init(); }
  pause() { this.playing = false; }
  toggle() { this.playing ? this.pause() : this.play(); }
  restart() { this.rodneySalvo = 0; this.playing = true; this.setPhase(0); }
  jumpPhase(p: number) { this.setPhase(p); }
  setSpeed(s: number) { this.speed = s; }
  setCam(m: CamMode) {
    this.camMode = m;
    this.controls.enabled = m === 'free';
    if (m === 'free') {
      const c = this.actionCenter();
      this.controls.target.copy(c);
      this.camera.position.copy(c.clone().add(v3(3200, 1800, 3200)));
    }
    if (m === 'top') {
      const c = this.actionCenter();
      this.camPos.copy(c.clone().add(v3(0, 19000, 1)));
      this.camLook.copy(c);
    }
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.resize);
    this.controls.dispose();
    this.renderer.dispose();
  }
}
