import * as THREE from 'three';

// ---------- 天空穹顶 ----------
export function createSky(): THREE.Mesh {
  const geo = new THREE.SphereGeometry(40000, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uSunDir: { value: new THREE.Vector3(0.6, 0.25, 0.5) },
      uZenith: { value: new THREE.Color('#28466b') },
      uHorizon: { value: new THREE.Color('#c8b494') },
      uSunColor: { value: new THREE.Color('#ffd9a0') },
      uSunInt: { value: 1.0 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main(){
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 uSunDir; uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uSunColor; uniform float uSunInt;
      varying vec3 vDir;
      void main(){
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.5));
        col = mix(col * 0.72, col, smoothstep(-0.12, 0.02, h));
        float s = max(dot(d, normalize(uSunDir)), 0.0);
        col += uSunColor * (pow(s, 1400.0) * 1.6 + pow(s, 90.0) * 0.45 + pow(s, 8.0) * 0.16) * uSunInt;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  m.renderOrder = -10;
  return m;
}

// ---------- 海面 ----------
export const SEA_VERT = `
  uniform float uTime; uniform float uAmp;
  varying vec3 vWorld; varying vec3 vNormal; varying float vH;
  float waveH(vec2 p){
    float h = 0.0;
    h += sin(p.x*0.026 + uTime*0.8) * sin(p.y*0.031 - uTime*0.6);
    h += 0.52 * sin(p.x*0.052 - uTime*1.15 + p.y*0.043);
    h += 0.27 * sin(p.x*0.097 + p.y*0.083 + uTime*1.6);
    h += 0.13 * sin(p.x*0.21 - p.y*0.17 - uTime*2.2);
    return h;
  }
  void main(){
    vec3 pos = position;
    vec2 wp = (modelMatrix * vec4(pos,1.0)).xz;
    float h = waveH(wp) * uAmp;
    pos.y += h;
    float e = 2.5;
    float hx = waveH(wp + vec2(e,0.0)) * uAmp;
    float hz = waveH(wp + vec2(0.0,e)) * uAmp;
    vNormal = normalize(vec3(h - hx, e, h - hz));
    vWorld = (modelMatrix * vec4(pos,1.0)).xyz;
    vH = h;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  }`;

export const SEA_FRAG = `
  uniform vec3 uSunDir; uniform vec3 uSunColor; uniform vec3 uSky; uniform vec3 uDeep; uniform vec3 uFog; uniform float uAmp; uniform float uSpec;
  varying vec3 vWorld; varying vec3 vNormal; varying float vH;
  void main(){
    vec3 N = normalize(vNormal);
    vec3 V = normalize(cameraPosition - vWorld);
    float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
    vec3 col = mix(uDeep, uSky, fres * 0.82);
    vec3 R = reflect(-V, N);
    float spec = pow(max(dot(R, normalize(uSunDir)), 0.0), 220.0);
    col += uSunColor * spec * uSpec;
    float foam = smoothstep(0.62, 1.05, vH / (uAmp * 1.9 + 0.0001)) * 0.28;
    col = mix(col, vec3(0.82, 0.87, 0.89), foam);
    float d = distance(cameraPosition, vWorld);
    float f = 1.0 - exp(-d * d * 0.0000000019);
    col = mix(col, uFog, f);
    gl_FragColor = vec4(col, 1.0);
  }`;

export function createSea(): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(44000, 44000, 210, 210);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uAmp: { value: 2.4 },
      uSunDir: { value: new THREE.Vector3(0.6, 0.25, 0.5) },
      uSunColor: { value: new THREE.Color('#ffd9a0') },
      uSky: { value: new THREE.Color('#5d7d99') },
      uDeep: { value: new THREE.Color('#0d2434') },
      uFog: { value: new THREE.Color('#8fa5b3') },
      uSpec: { value: 1.2 },
    },
    vertexShader: SEA_VERT,
    fragmentShader: SEA_FRAG,
  });
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  return m;
}

// ---------- 柔和粒子贴图 ----------
export function softTexture(inner = 'rgba(255,255,255,1)', mid = 'rgba(255,255,255,0.45)'): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.4, mid);
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  return t;
}

// ---------- 云层 ----------
export function createClouds(): THREE.Group {
  const grp = new THREE.Group();
  const tex = softTexture('rgba(255,255,255,0.85)', 'rgba(235,240,244,0.32)');
  for (let i = 0; i < 16; i++) {
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.2 + Math.random() * 0.3, depthWrite: false });
    const s = new THREE.Sprite(mat);
    const a = Math.random() * Math.PI * 2;
    const r = 9000 + Math.random() * 18000;
    s.position.set(Math.cos(a) * r, 1400 + Math.random() * 1600, Math.sin(a) * r);
    const sc = 5000 + Math.random() * 8000;
    s.scale.set(sc, sc * 0.32, 1);
    grp.add(s);
  }
  return grp;
}

// ---------- 环境光照配置（随阶段插值） ----------
export interface Atmo {
  sunDir: THREE.Vector3; sunColor: THREE.Color; zenith: THREE.Color;
  horizon: THREE.Color; sky: THREE.Color; deep: THREE.Color; fog: THREE.Color;
  sunInt: number; spec: number; hemi: number; amp: number;
}

export const ATMOS: Record<string, Atmo> = {
  dawn: {
    sunDir: new THREE.Vector3(0.75, 0.14, -0.4).normalize(),
    sunColor: new THREE.Color('#ffc27a'), zenith: new THREE.Color('#2c4a6e'),
    horizon: new THREE.Color('#d8b48c'), sky: new THREE.Color('#7d94a6'),
    deep: new THREE.Color('#10283a'), fog: new THREE.Color('#a8b2b8'),
    sunInt: 1.0, spec: 1.5, hemi: 0.5, amp: 2.2,
  },
  battle: {
    sunDir: new THREE.Vector3(0.62, 0.3, -0.3).normalize(),
    sunColor: new THREE.Color('#ffe2b0'), zenith: new THREE.Color('#33557c'),
    horizon: new THREE.Color('#b9c4cc'), sky: new THREE.Color('#8ba2b2'),
    deep: new THREE.Color('#0e2739'), fog: new THREE.Color('#9fb0ba'),
    sunInt: 0.9, spec: 1.0, hemi: 0.62, amp: 2.4,
  },
  dusk: {
    sunDir: new THREE.Vector3(-0.8, 0.08, 0.35).normalize(),
    sunColor: new THREE.Color('#ff9a4d'), zenith: new THREE.Color('#233a58'),
    horizon: new THREE.Color('#e8935a'), sky: new THREE.Color('#5d6f84'),
    deep: new THREE.Color('#0c1f30'), fog: new THREE.Color('#8d8a90'),
    sunInt: 1.15, spec: 1.9, hemi: 0.38, amp: 3.4,
  },
  morning: {
    sunDir: new THREE.Vector3(0.45, 0.52, -0.55).normalize(),
    sunColor: new THREE.Color('#fff1d6'), zenith: new THREE.Color('#3c608a'),
    horizon: new THREE.Color('#c3ced6'), sky: new THREE.Color('#93a9b8'),
    deep: new THREE.Color('#123047'), fog: new THREE.Color('#aab8c2'),
    sunInt: 0.95, spec: 0.8, hemi: 0.72, amp: 2.8,
  },
};
