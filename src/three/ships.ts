import * as THREE from 'three';

// 1 unit = 1 米。+z 为舰艏方向。

const M = (color: string, rough = 0.82, metal = 0.18) =>
  new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });

function hullGeo(L: number, B: number, draft: number, fb: number, bowR = 0.34, sternR = 0.2): THREE.BufferGeometry {
  const stations = 26;
  const prof = [
    [-1, fb, 0], [-0.98, fb * 0.16, 1], [-0.9, -draft * 0.45, 2], [-0.5, -draft, 3],
    [0.5, -draft, 4], [0.9, -draft * 0.45, 5], [0.98, fb * 0.16, 6], [1, fb, 7],
  ];
  const pos: number[] = [];
  const idx: number[] = [];
  const ring: number[][] = [];
  for (let i = 0; i <= stations; i++) {
    const s = -1 + (2 * i) / stations;
    const ab = Math.abs(s);
    let f = 1;
    if (s > 1 - bowR * 2) f = Math.cos(Math.min(1, (s - (1 - bowR * 2)) / (bowR * 2)) * Math.PI * 0.5);
    else if (s < -(1 - sternR * 2)) f = Math.cos(Math.min(1, (-s - (1 - sternR * 2)) / (sternR * 2)) * Math.PI * 0.5);
    f = Math.max(f, 0.02);
    const z = s * L * 0.5;
    const shear = 1 + Math.max(0, ab - 0.75) * 0.35; // 舷缘外飘
    const base = i * prof.length;
    const ringPts: number[] = [];
    prof.forEach((p) => {
      const hw = (B / 2) * f * (p[2] === 0 || p[2] === 7 ? shear : 1);
      const y = p[1] + (p[1] > 0 ? Math.max(0, ab - 0.7) * 1.4 : 0);
      pos.push(hw * p[0], y, z);
      ringPts.push(pos.length / 3 - 1);
    });
    ring.push(ringPts);
  }
  for (let i = 0; i < stations; i++) {
    for (let j = 0; j < prof.length - 1; j++) {
      const a = ring[i][j], b = ring[i][j + 1], c = ring[i + 1][j + 1], d = ring[i + 1][j];
      idx.push(a, b, c, a, c, d);
    }
  }
  // 甲板与船底封盖
  const deckPts = ring.map((r) => r[0]);
  const keelPts = ring.map((r) => r[3]);
  const dc = pos.length / 3; pos.push(0, fb + 0.3, 0);
  for (let i = 0; i < deckPts.length - 1; i++) idx.push(dc, deckPts[i + 1], deckPts[i]);
  const kc = pos.length / 3; pos.push(0, -draft, 0);
  for (let i = 0; i < keelPts.length - 1; i++) idx.push(kc, keelPts[i], keelPts[i + 1]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export interface TurretCfg { z: number; guns: 2 | 3 | 4; cal: number; barb: number; }
export interface ShipCfg {
  id: string; L: number; B: number; draft: number; fb: number;
  hull: string; deck: string; upper: string; dark: string;
  turrets: TurretCfg[];
  funnels: { z: number; r: number; h: number; x?: number }[];
  blocks: { z: number; x?: number; w: number; h: number; d: number; y?: number; c?: string }[];
  masts: { z: number; h: number }[];
  stripes?: boolean;
}

export interface TurretObj {
  group: THREE.Group; barrels: THREE.Group; pos: THREE.Vector3;
  yaw: number; pitch: number; knocked: boolean; cal: number;
  flash: THREE.Mesh; cooldown: number;
}

export interface ShipObj {
  id: string; cfg: ShipCfg; group: THREE.Group;
  turrets: TurretObj[]; pos: THREE.Vector3; heading: number;
  hp: number; maxHp: number; state: string; fires: { local: THREE.Vector3; t: number }[];
  smokeAnchor: THREE.Object3D;
  bowSect?: THREE.Group; sternSect?: THREE.Group; splitAt?: number;
}

function makeTurret(t: TurretCfg, upper: string, dark: string): TurretObj {
  const g = new THREE.Group();
  const barb = new THREE.Mesh(new THREE.CylinderGeometry(t.barb, t.barb + 0.8, 2.4, 18), M(dark));
  barb.position.y = 1.2;
  g.add(barb);
  const w = t.cal * 18 + t.guns * 3;
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, 3.6, t.cal * 26), M(upper, 0.7));
  body.position.set(0, 4.2, t.cal * 4);
  g.add(body);
  const face = new THREE.Mesh(new THREE.BoxGeometry(w, 3.2, 1.6), M(dark, 0.6, 0.3));
  face.position.set(0, 4.3, t.cal * 4 + t.cal * 13 + 0.4);
  g.add(face);
  const barrels = new THREE.Group();
  const bl = t.cal * 52;
  for (let i = 0; i < t.guns; i++) {
    const off = (i - (t.guns - 1) / 2) * 3.6;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, bl, 8), M('#2c3338', 0.5, 0.5));
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(off, 0, bl / 2);
    barrel.userData.bz = bl / 2;
    barrels.add(barrel);
  }
  barrels.position.set(0, 4.6, t.cal * 4 + t.cal * 13);
  g.add(barrels);
  const flash = new THREE.Mesh(
    new THREE.SphereGeometry(4.5, 8, 8),
    new THREE.MeshBasicMaterial({ color: '#ffd9a0', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  flash.position.set(0, 4.6, t.cal * 4 + t.cal * 13 + bl + 2);
  flash.scale.set(1, 1, 2.4);
  g.add(flash);
  g.position.set(0, 0, t.z);
  return { group: g, barrels, pos: new THREE.Vector3(), yaw: 0, pitch: 0.15, knocked: false, cal: t.cal, flash, cooldown: 0 };
}

function ensignTexture(side: 'de' | 'uk'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 96; c.height = 64;
  const g = c.getContext('2d')!;
  if (side === 'uk') {
    g.fillStyle = '#e8e4da'; g.fillRect(0, 0, 96, 64);
    g.fillStyle = '#b8342c';
    g.fillRect(40, 0, 16, 64); g.fillRect(0, 24, 96, 16);
    g.strokeStyle = '#b8342c'; g.lineWidth = 4; g.strokeRect(2, 2, 92, 60);
  } else {
    g.fillStyle = '#3a4148'; g.fillRect(0, 0, 96, 64);
    g.fillStyle = '#e8e4da'; g.fillRect(28, 8, 40, 48);
    g.fillStyle = '#1c2126';
    g.fillRect(43, 8, 10, 48); g.fillRect(28, 27, 40, 10);
    g.fillStyle = '#8f1d1d'; g.fillRect(0, 0, 24, 12);
  }
  return new THREE.CanvasTexture(c);
}

export function buildShip(cfg: ShipCfg, side: 'de' | 'uk'): ShipObj {
  const group = new THREE.Group();
  const hull = new THREE.Mesh(hullGeo(cfg.L, cfg.B, cfg.draft, cfg.fb), M(cfg.hull, 0.85, 0.15));
  group.add(hull);
  // 水线带
  const wl = new THREE.Mesh(new THREE.BoxGeometry(cfg.B * 0.96, 2.6, cfg.L * 0.8), M('#232a30', 0.9));
  wl.position.y = -0.4;
  group.add(wl);
  // 甲板色
  const deckM = M(cfg.deck, 0.95, 0.05);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(cfg.B * 0.88, 0.5, cfg.L * 0.92), deckM);
  deck.position.y = cfg.fb + 0.45;
  group.add(deck);
  // 波罗的海伪装条纹
  if (cfg.stripes) {
    const stripeM = M('#14181c', 0.8);
    const whiteM = M('#c9cdd2', 0.8);
    [cfg.L * 0.42, cfg.L * 0.34].forEach((z, i) => {
      const s1 = new THREE.Mesh(new THREE.BoxGeometry(cfg.B * 0.9, 0.3, 3), i % 2 ? stripeM : whiteM);
      s1.position.set(0, cfg.fb + 0.75, z); s1.rotation.y = 0.9;
      const s2 = s1.clone(); s2.position.z = -z; s2.rotation.y = -0.9;
      group.add(s1, s2);
    });
  }
  // 上层建筑
  cfg.blocks.forEach((b) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), M(b.c || cfg.upper, 0.78));
    m.position.set(b.x || 0, cfg.fb + b.h / 2 + (b.y || 0), b.z);
    group.add(m);
  });
  // 烟囱
  cfg.funnels.forEach((f) => {
    const fun = new THREE.Mesh(new THREE.CylinderGeometry(f.r * 0.82, f.r, f.h, 14), M(cfg.upper, 0.7));
    fun.position.set(f.x || 0, cfg.fb + f.h / 2, f.z);
    fun.rotation.z = 0.09;
    group.add(fun);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(f.r * 0.85, f.r * 0.85, f.h * 0.16, 14), M('#1c2126'));
    cap.position.set(f.x || 0, cfg.fb + f.h * 0.96, f.z - 1.4);
    group.add(cap);
  });
  // 桅杆 + 军旗
  const flagTex = ensignTexture(side);
  cfg.masts.forEach((ms, i) => {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.6, ms.h, 6), M('#2c3338'));
    mast.position.set(0, cfg.fb + ms.h / 2, ms.z);
    group.add(mast);
    if (i === 0) {
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(6, 4), new THREE.MeshBasicMaterial({ map: flagTex, side: THREE.DoubleSide }));
      flag.position.set(3.2, cfg.fb + ms.h - 2, ms.z);
      flag.name = 'flag';
      group.add(flag);
    }
    const rf = new THREE.Mesh(new THREE.BoxGeometry(7, 1.4, 1.4), M(cfg.dark));
    rf.position.set(0, cfg.fb + ms.h * 0.72, ms.z);
    group.add(rf);
  });
  // 主炮塔
  const turrets = cfg.turrets.map((t) => {
    const to = makeTurret(t, cfg.upper, cfg.dark);
    group.add(to.group);
    return to;
  });
  // 救生艇等细节
  for (let i = 0; i < 4; i++) {
    const boat = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.2, 8), M('#5d4a33', 0.9));
    boat.position.set((i % 2 ? 1 : -1) * (cfg.B * 0.32), cfg.fb + 6.5, -cfg.L * 0.05 + Math.floor(i / 2) * 11);
    group.add(boat);
  }
  const smokeAnchor = new THREE.Object3D();
  smokeAnchor.position.set(0, cfg.fb + 8, 0);
  group.add(smokeAnchor);
  group.traverse((o) => { o.castShadow = false; });
  return {
    id: cfg.id, cfg, group, turrets, pos: new THREE.Vector3(), heading: 0,
    hp: 100, maxHp: 100, state: '完好', fires: [], smokeAnchor,
  };
}

// ---------- 各舰配置 ----------
export const SHIP_CONFIGS: Record<string, ShipCfg> = {
  bismarck: {
    id: 'bismarck', L: 251, B: 36, draft: 10, fb: 10.5,
    hull: '#414c55', deck: '#4d565d', upper: '#79848c', dark: '#31393f',
    stripes: true,
    turrets: [
      { z: 82, guns: 2, cal: 0.38, barb: 8 }, { z: 60, guns: 2, cal: 0.38, barb: 8 },
      { z: -68, guns: 2, cal: 0.38, barb: 8 }, { z: -92, guns: 2, cal: 0.38, barb: 8 },
    ],
    funnels: [{ z: 6, r: 3.6, h: 19 }, { z: -24, r: 3.4, h: 17 }],
    blocks: [
      { z: 30, w: 16, h: 16, d: 20 }, { z: 30, w: 10, h: 8, d: 12, y: 16 }, { z: 30, w: 6, h: 6, d: 7, y: 24 },
      { z: 4, w: 20, h: 5, d: 16 }, { z: -40, w: 14, h: 6, d: 18 },
    ],
    masts: [{ z: 24, h: 44 }, { z: -46, h: 30 }],
  },
  prinz: {
    id: 'prinz', L: 212, B: 21.7, draft: 7.2, fb: 8.5,
    hull: '#454f58', deck: '#515a61', upper: '#7c8790', dark: '#333b42',
    turrets: [
      { z: 72, guns: 2, cal: 0.203, barb: 6 }, { z: 52, guns: 2, cal: 0.203, barb: 6 },
      { z: -62, guns: 2, cal: 0.203, barb: 6 }, { z: -82, guns: 2, cal: 0.203, barb: 6 },
    ],
    funnels: [{ z: 8, r: 3, h: 16 }, { z: -20, r: 2.8, h: 14 }],
    blocks: [{ z: 28, w: 12, h: 14, d: 16 }, { z: 28, w: 8, h: 7, d: 9, y: 14 }, { z: -36, w: 11, h: 5, d: 15 }],
    masts: [{ z: 22, h: 36 }, { z: -42, h: 24 }],
  },
  hood: {
    id: 'hood', L: 262, B: 31.8, draft: 10.2, fb: 12,
    hull: '#4a545d', deck: '#57616a', upper: '#6d7880', dark: '#39434b',
    turrets: [
      { z: 96, guns: 2, cal: 0.381, barb: 8.5 }, { z: 72, guns: 2, cal: 0.381, barb: 8.5 },
      { z: -84, guns: 2, cal: 0.381, barb: 8.5 }, { z: -112, guns: 2, cal: 0.381, barb: 8.5 },
    ],
    funnels: [{ z: 22, r: 3.4, h: 17 }, { z: -8, r: 3.2, h: 15 }],
    blocks: [
      { z: 44, w: 15, h: 13, d: 18 }, { z: 44, w: 9, h: 7, d: 10, y: 13 }, { z: -30, w: 13, h: 5, d: 16 },
    ],
    masts: [{ z: 36, h: 40 }, { z: -52, h: 30 }],
    splitAt: -16,
  } as ShipCfg & { splitAt: number },
  pow: {
    id: 'pow', L: 227, B: 34.3, draft: 10.5, fb: 10.8,
    hull: '#79838c', deck: '#87919a', upper: '#98a2ab', dark: '#5a646d',
    turrets: [
      { z: 78, guns: 4, cal: 0.356, barb: 8 }, { z: 52, guns: 4, cal: 0.356, barb: 8 },
      { z: -84, guns: 2, cal: 0.356, barb: 7.5 },
    ],
    funnels: [{ z: 2, r: 4, h: 18 }],
    blocks: [{ z: 26, w: 17, h: 17, d: 22 }, { z: 26, w: 10, h: 8, d: 12, y: 17 }, { z: -30, w: 14, h: 5, d: 16 }],
    masts: [{ z: 20, h: 40 }, { z: -44, h: 26 }],
  },
  rodney: {
    id: 'rodney', L: 216, B: 32.3, draft: 10.6, fb: 10.2,
    hull: '#5b656e', deck: '#68727b', upper: '#7f8992', dark: '#454f57',
    turrets: [
      { z: 72, guns: 3, cal: 0.406, barb: 9 }, { z: 46, guns: 3, cal: 0.406, barb: 9 }, { z: 20, guns: 3, cal: 0.406, barb: 9 },
    ],
    funnels: [{ z: -26, r: 4.6, h: 20 }],
    blocks: [{ z: -4, w: 18, h: 20, d: 24 }, { z: -4, w: 11, h: 9, d: 13, y: 20 }, { z: -48, w: 13, h: 5, d: 15 }],
    masts: [{ z: -12, h: 42 }, { z: -56, h: 26 }],
  },
  norfolk: {
    id: 'norfolk', L: 192, B: 19, draft: 6.5, fb: 8,
    hull: '#7e8891', deck: '#8c969f', upper: '#9aa4ad', dark: '#5d6770',
    turrets: [
      { z: 66, guns: 2, cal: 0.203, barb: 5.5 }, { z: 48, guns: 2, cal: 0.203, barb: 5.5 },
      { z: -58, guns: 2, cal: 0.203, barb: 5.5 }, { z: -76, guns: 2, cal: 0.203, barb: 5.5 },
    ],
    funnels: [{ z: 12, r: 2.6, h: 15 }, { z: -14, r: 2.6, h: 15 }],
    blocks: [{ z: 30, w: 10, h: 11, d: 14 }, { z: -34, w: 9, h: 4, d: 12 }],
    masts: [{ z: 24, h: 34 }, { z: -40, h: 22 }],
  },
};

// ---------- 剑鱼式鱼雷机 ----------
export function buildSwordfish(): THREE.Group {
  const g = new THREE.Group();
  const bodyM = M('#3d4a5a', 0.7);
  const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.5, 9, 8), bodyM);
  fuse.rotation.x = Math.PI / 2;
  g.add(fuse);
  const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.8, 2.2, 8), M('#2c3338', 0.5, 0.5));
  nose.rotation.x = Math.PI / 2; nose.position.z = 5.4;
  g.add(nose);
  const prop = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 0.2, 10), new THREE.MeshBasicMaterial({ color: '#a8b2ba', transparent: true, opacity: 0.35 }));
  prop.rotation.x = Math.PI / 2; prop.position.z = 6.6;
  g.add(prop);
  const wingM = M('#455366', 0.8);
  const upper = new THREE.Mesh(new THREE.BoxGeometry(13.9, 0.25, 2.6), wingM);
  upper.position.y = 2.6;
  const lower = new THREE.Mesh(new THREE.BoxGeometry(13.9, 0.25, 2.4), wingM);
  lower.position.y = 0.7; lower.position.z = 0.3;
  g.add(upper, lower);
  for (const sx of [-1, 1]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2, 4), M('#2c3338'));
    strut.position.set(sx * 4, 1.65, 0.1);
    g.add(strut);
    const gear = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.6, 4), M('#2c3338'));
    gear.position.set(sx * 1.4, -0.8, 3);
    g.add(gear);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.35, 8), M('#1c2126'));
    wheel.rotation.z = Math.PI / 2; wheel.position.set(sx * 1.4, -1.6, 3);
    g.add(wheel);
  }
  const tail = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.2, 1.4), wingM);
  tail.position.set(0, 1, -4.6);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2, 1.6), wingM);
  fin.position.set(0, 1.6, -4.8);
  g.add(tail, fin);
  const torpedo = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 5, 8), M('#4a4238', 0.6, 0.4));
  torpedo.rotation.x = Math.PI / 2; torpedo.position.set(0, -0.9, 1.5);
  torpedo.name = 'torpedo';
  g.add(torpedo);
  return g;
}
