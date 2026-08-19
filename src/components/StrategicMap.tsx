import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ROUTES, EVENTS, LAND, ICE_EDGE, BASES, SEA_LABELS, MAP_CHIPS, clockOf,
  type MapRoute, type MapEvent,
} from '../data/history';

// ---------- 等距圆柱投影 ----------
const LON0 = -46, LON1 = 20, LAT0 = 72, LAT1 = 49;
const W = 1000;
const H = Math.round((W * (LAT0 - LAT1)) / ((LON1 - LON0) * Math.cos((61 * Math.PI) / 180)));
const px = (lon: number) => ((lon - LON0) / (LON1 - LON0)) * W;
const py = (lat: number) => ((LAT0 - lat) / (LAT0 - LAT1)) * H;
const T_MAX = 240;

function routePos(r: MapRoute, t: number): { x: number; y: number; ang: number } | null {
  const p = r.points;
  if (t < p[0][0] || t > p[p.length - 1][0]) return null;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i], b = p[i + 1];
    if (t >= a[0] && t <= b[0]) {
      const f = b[0] === a[0] ? 0 : (t - a[0]) / (b[0] - a[0]);
      const lat = a[1] + (b[1] - a[1]) * f;
      const lon = a[2] + (b[2] - a[2]) * f;
      const nlat = b[1], nlon = b[2];
      const ang = (Math.atan2(px(nlon) - px(lon), -(py(nlat) - py(lat))) * 180) / Math.PI;
      return { x: px(lon), y: py(lat), ang };
    }
  }
  const last = p[p.length - 1];
  return { x: px(last[2]), y: py(last[1]), ang: 0 };
}

function partialPath(r: MapRoute, t: number): string {
  const p = r.points;
  if (t <= p[0][0]) return '';
  let d = `M ${px(p[0][2]).toFixed(1)} ${py(p[0][1]).toFixed(1)}`;
  for (let i = 1; i < p.length; i++) {
    if (p[i][0] <= t) d += ` L ${px(p[i][2]).toFixed(1)} ${py(p[i][1]).toFixed(1)}`;
    else {
      const a = p[i - 1], b = p[i];
      const f = (t - a[0]) / (b[0] - a[0]);
      d += ` L ${px(a[2] + (b[2] - a[2]) * f).toFixed(1)} ${py(a[1] + (b[1] - a[1]) * f).toFixed(1)}`;
      break;
    }
  }
  return d;
}

const SPEEDS = [
  { label: '1×', v: 2.2 },
  { label: '4×', v: 8.8 },
  { label: '12×', v: 26 },
];

export default function StrategicMap() {
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speedIdx, setSpeedIdx] = useState(1);
  const [selected, setSelected] = useState<MapEvent | null>(null);
  const [hovered, setHovered] = useState<MapEvent | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const raf = useRef(0);
  const last = useRef(performance.now());
  const timeRef = useRef(time);
  timeRef.current = time;

  useEffect(() => {
    if (!playing) return;
    last.current = performance.now();
    const loop = (now: number) => {
      const dt = (now - last.current) / 1000;
      last.current = now;
      setTime((t) => {
        const nt = t + dt * SPEEDS[speedIdx].v;
        if (nt >= T_MAX) { setPlaying(false); return T_MAX; }
        return nt;
      });
      raf.current = requestAnimationFrame(loop);
    };
    raf.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf.current);
  }, [playing, speedIdx]);

  const clock = clockOf(time);
  const passedEvents = useMemo(() => EVENTS.filter((e) => e.t <= time), [time]);
  const latestEvent = passedEvents.length ? passedEvents[passedEvents.length - 1] : null;

  useEffect(() => {
    if (!latestEvent || !listRef.current) return;
    const el = listRef.current.querySelector(`[data-ev="${latestEvent.id}"]`);
    el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [latestEvent?.id]);

  const seek = (t: number) => setTime(Math.max(0, Math.min(T_MAX, t)));

  const markers = ROUTES.filter((r) => r.id !== 'victair').map((r) => ({ r, pos: routePos(r, time) })).filter((m) => m.pos);

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 p-3 lg:p-4">
      {/* 工具栏 */}
      <div className="flex flex-wrap items-center gap-3">
        <button className={`btn-ghost ${playing ? 'active' : ''}`} onClick={() => setPlaying(!playing)}>
          {playing ? '❚❚ 暂停' : '▶ 推演'}
        </button>
        <div className="flex gap-1">
          {SPEEDS.map((s, i) => (
            <button key={s.label} className={`btn-ghost px-3 ${i === speedIdx ? 'active' : ''}`} onClick={() => setSpeedIdx(i)}>
              {s.label}
            </button>
          ))}
        </div>
        <div className="panel flex items-baseline gap-3 px-4 py-1.5">
          <span className="hud-num text-[15px] font-semibold text-brass-300">{clock.time}</span>
          <span className="text-[12px] text-foam-300">{clock.date} · {clock.weekday}</span>
        </div>
        <div className="ml-auto flex flex-wrap gap-1.5">
          {MAP_CHIPS.map((c) => (
            <button
              key={c.label}
              className={`btn-ghost px-2.5 py-1 text-[11px] ${Math.abs(time - c.t) < 1.2 ? 'active' : ''}`}
              onClick={() => { seek(c.t - 2); if (c.t >= T_MAX - 2) seek(T_MAX - 1); }}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-3 xl:flex-row">
        {/* 海图 */}
        <div className="panel relative min-h-0 flex-1 overflow-hidden">
          <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full" preserveAspectRatio="xMidYMid meet">
            <defs>
              <radialGradient id="seaGrad" cx="50%" cy="42%" r="80%">
                <stop offset="0%" stopColor="#0d1f33" />
                <stop offset="100%" stopColor="#07111d" />
              </radialGradient>
              <filter id="glowR" x="-60%" y="-60%" width="220%" height="220%">
                <feGaussianBlur stdDeviation="3" result="b" />
                <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
              </filter>
            </defs>

            <rect width={W} height={H} fill="url(#seaGrad)" />

            {/* 经纬网格 */}
            {Array.from({ length: 13 }, (_, i) => LON0 + i * 5).map((lon) => (
              <g key={`lo${lon}`}>
                <line x1={px(lon)} y1={0} x2={px(lon)} y2={H} stroke="rgba(139,163,174,0.10)" strokeWidth={lon % 10 === 0 ? 1 : 0.5} />
                <text x={px(lon) + 3} y={12} className="grat-label">{Math.abs(lon)}°{lon < 0 ? 'W' : 'E'}</text>
              </g>
            ))}
            {Array.from({ length: 9 }, (_, i) => LAT1 + i * 3).map((lat) => (
              <g key={`la${lat}`}>
                <line x1={0} y1={py(lat)} x2={W} y2={py(lat)} stroke="rgba(139,163,174,0.10)" strokeWidth={lat % 10 === 0 ? 1 : 0.5} />
                <text x={5} y={py(lat) - 3} className="grat-label">{lat}°N</text>
              </g>
            ))}

            {/* 陆地 */}
            {LAND.filter((l) => !l.sea).map((l) => (
              <polygon
                key={l.id}
                points={l.pts.map(([lon, lat]) => `${px(lon).toFixed(1)},${py(lat).toFixed(1)}`).join(' ')}
                fill="#12263a" stroke="#33587a" strokeWidth={1.1} strokeLinejoin="round"
              />
            ))}
            {LAND.filter((l) => l.sea).map((l) => (
              <polygon
                key={l.id}
                points={l.pts.map(([lon, lat]) => `${px(lon).toFixed(1)},${py(lat).toFixed(1)}`).join(' ')}
                fill="#0a1a2c" stroke="#2c5575" strokeWidth={0.8}
              />
            ))}

            {/* 冰缘 */}
            <polyline
              points={ICE_EDGE.map(([lon, lat]) => `${px(lon).toFixed(1)},${py(lat).toFixed(1)}`).join(' ')}
              fill="none" stroke="#9fd8e8" strokeWidth={1.2} strokeDasharray="6 5" opacity={0.6}
            />
            <text x={px(-33.5)} y={py(69.35)} className="grat-label" fill="#9fd8e8" opacity={0.75} fontSize={9}>冰缘 1941.5</text>

            {/* 海域/陆域注记 */}
            {SEA_LABELS.map((s) => (
              <text key={s.text} x={px(s.lon)} y={py(s.lat)} className="map-water-label" fontSize={s.size}
                textAnchor="middle" transform={s.rot ? `rotate(${s.rot} ${px(s.lon)} ${py(s.lat)})` : undefined}>
                {s.text}
              </text>
            ))}
            {LAND.filter((l) => l.label).map((l) => (
              <text key={`lb${l.id}`} x={px(l.label!.lon)} y={py(l.label!.lat)} className="map-label" fontSize={l.label!.size} textAnchor="middle">
                {l.label!.text}
              </text>
            ))}

            {/* 基地 */}
            {BASES.map((b) => (
              <g key={b.name}>
                <rect x={px(b.lon) - 3.5} y={py(b.lat) - 3.5} width={7} height={7}
                  fill={b.side === 'de' ? '#e04b3a' : '#4f83cc'} stroke="#0a1420" strokeWidth={1} transform={`rotate(45 ${px(b.lon)} ${py(b.lat)})`} />
                <text x={px(b.lon) + 7} y={py(b.lat) + 3.5} fontSize={9.5} fill="#c3d3da" fontFamily="Noto Sans SC">{b.name}</text>
              </g>
            ))}

            {/* 航线：底迹 + 已航行 */}
            {ROUTES.map((r) => {
              const full = `M ${r.points.map(([ , lat, lon]) => `${px(lon).toFixed(1)} ${py(lat).toFixed(1)}`).join(' L ')}`;
              const col = r.side === 'de' ? '#ef6b52' : '#7fb3d5';
              const part = partialPath(r, time);
              return (
                <g key={r.id}>
                  <path d={full} fill="none" stroke={col} strokeWidth={r.width * 0.7} opacity={0.16} strokeDasharray="2 5" />
                  {part && (
                    <>
                      <path d={part} fill="none" stroke={col} strokeWidth={r.width + 2.4} opacity={0.14} filter="url(#glowR)" />
                      <path d={part} fill="none" stroke={col} strokeWidth={r.width} strokeLinecap="round" strokeLinejoin="round" />
                    </>
                  )}
                </g>
              );
            })}

            {/* 事件标记 */}
            {EVENTS.map((e) => {
              const passed = e.t <= time;
              const col = e.side === 'de' ? '#ef6b52' : '#7fb3d5';
              const isLatest = latestEvent?.id === e.id;
              const sel = selected?.id === e.id;
              return (
                <g key={e.id} className="cursor-pointer" onClick={() => setSelected(e)}
                  onMouseEnter={() => setHovered(e)} onMouseLeave={() => setHovered(null)}>
                  {isLatest && passed && (
                    <circle cx={px(e.lon)} cy={py(e.lat)} r={10} fill="none" stroke={col} strokeWidth={1.5}
                      style={{ transformOrigin: `${px(e.lon)}px ${py(e.lat)}px`, animation: 'pulseRing 1.8s ease-out infinite' }} />
                  )}
                  <rect x={px(e.lon) - 5} y={py(e.lat) - 5} width={10} height={10}
                    fill={passed ? col : '#0e1d2e'} stroke={col} strokeWidth={1.4}
                    opacity={passed ? 1 : 0.45} transform={`rotate(45 ${px(e.lon)} ${py(e.lat)})`} />
                  {(sel || hovered) && (
                    <text x={px(e.lon)} y={py(e.lat) - 11} textAnchor="middle" fontSize={10.5}
                      fill="#e8cf8a" fontFamily="Noto Sans SC" stroke="#060d16" strokeWidth={3} paintOrder="stroke">
                      {e.title}
                    </text>
                  )}
                </g>
              );
            })}

            {/* 舰船标记 */}
            {markers.map(({ r, pos }) => {
              const col = r.side === 'de' ? '#ff8a70' : '#a8d0f0';
              const isAir = r.id === 'catalina' || r.id === 'victair';
              return (
                <g key={`m${r.id}`} transform={`translate(${pos!.x} ${pos!.y})`}>
                  <circle r={9} fill={col} opacity={0.12} />
                  <path
                    d={isAir ? 'M0,-6 L5,4 L0,2 L-5,4 Z' : 'M0,-7 L4.5,6 L0,3.4 L-4.5,6 Z'}
                    fill={col} stroke="#060d16" strokeWidth={1}
                    transform={`rotate(${pos!.ang})`}
                  />
                  <text x={10} y={4} fontSize={9.5} fill={col} fontFamily="Noto Sans SC" stroke="#060d16" strokeWidth={2.5} paintOrder="stroke">
                    {r.name.split('(')[0]}
                  </text>
                </g>
              );
            })}

            {/* 罗盘 */}
            <g transform={`translate(52 ${H - 58})`} opacity={0.85}>
              <circle r={24} fill="rgba(10,20,32,.7)" stroke="#8a6d1d" strokeWidth={1} />
              <path d="M0,-18 L4,4 L0,0 L-4,4 Z" fill="#d9b968" />
              <path d="M0,18 L4,-4 L0,0 L-4,-4 Z" fill="#33587a" />
              <text y={-28} textAnchor="middle" fontSize={10} fill="#d9b968" fontFamily="Cinzel">N</text>
            </g>
            {/* 比例尺 */}
            <g transform={`translate(${W - 190} ${H - 30})`}>
              <line x1={0} y1={0} x2={141} y2={0} stroke="#8ba3ae" strokeWidth={1.4} />
              {[0, 70.5, 141].map((x) => <line key={x} x1={x} y1={-4} x2={x} y2={4} stroke="#8ba3ae" strokeWidth={1.2} />)}
              <text x={0} y={-8} fontSize={9} fill="#8ba3ae" fontFamily="IBM Plex Mono">0</text>
              <text x={60} y={-8} fontSize={9} fill="#8ba3ae" fontFamily="IBM Plex Mono">250</text>
              <text x={126} y={-8} fontSize={9} fill="#8ba3ae" fontFamily="IBM Plex Mono">500 km</text>
            </g>
          </svg>

          {/* 图例 */}
          <div className="panel absolute right-3 top-3 px-3 py-2 text-[11px] leading-5 text-foam-300">
            <div className="flex items-center gap-2"><span className="inline-block h-[3px] w-6 rounded bg-[#ef6b52]" />德国舰队航迹</div>
            <div className="flex items-center gap-2"><span className="inline-block h-[3px] w-6 rounded bg-[#7fb3d5]" />皇家海军航迹</div>
            <div className="flex items-center gap-2"><span className="inline-block h-2.5 w-2.5 rotate-45 border border-[#8ba3ae]" />关键事件</div>
          </div>
        </div>

        {/* 右栏 */}
        <div className="flex min-h-0 flex-col gap-3 xl:w-[340px]">
          <div className="panel p-3">
            <div className="flex items-center justify-between">
              <span className="panel-title">作战进程</span>
              <span className="chip">{passedEvents.length} / {EVENTS.length}</span>
            </div>
            <div className="brass-rule my-2" />
            <div ref={listRef} className="max-h-[34vh] space-y-1 overflow-y-auto pr-1 xl:max-h-[30vh]">
              {EVENTS.map((e) => {
                const passed = e.t <= time;
                const c = clockOf(e.t);
                return (
                  <button key={e.id} data-ev={e.id}
                    className={`block w-full rounded border px-2.5 py-1.5 text-left transition-all ${selected?.id === e.id ? 'border-brass-500/70 bg-abyss-700' : passed ? 'border-transparent bg-abyss-800/80 hover:border-foam-500/30' : 'border-transparent opacity-40 hover:opacity-70'}`}
                    onClick={() => { setSelected(e); seek(e.t); }}>
                    <div className="flex items-center gap-2">
                      <span className={`hud-num text-[10px] ${e.side === 'de' ? 'text-signal-400' : 'text-royal-400'}`}>{c.date.slice(5)} {c.time}</span>
                      <span className="chip !py-0 text-[9px]">{e.tag}</span>
                    </div>
                    <div className="mt-0.5 text-[12px] font-medium text-foam-100">{e.title}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="panel flex-1 p-3">
            <div className="panel-title">事件详情</div>
            <div className="brass-rule my-2" />
            {selected || latestEvent ? (
              (() => { const e = selected || latestEvent!; const c = clockOf(e.t); return (
                <div key={e.id} className="anim-fade-in">
                  <div className="flex items-center gap-2">
                    <span className={`inline-block h-2.5 w-2.5 rotate-45 ${e.side === 'de' ? 'bg-signal-500' : 'bg-royal-500'}`} />
                    <span className="hud-num text-[11px] text-foam-300">{c.date} {c.time}</span>
                    <span className="ml-auto text-[11px] text-foam-500">{Math.abs(e.lat).toFixed(1)}°N {Math.abs(e.lon).toFixed(1)}°W</span>
                  </div>
                  <h3 className="mt-1.5 font-serifsc text-[17px] font-bold text-brass-300">{e.title}</h3>
                  <p className="mt-1.5 text-[12.5px] leading-6 text-foam-300">{e.detail}</p>
                </div>
              ); })()
            ) : (
              <p className="text-[12px] leading-6 text-foam-500">点击 ▶ 推演 或事件标记，查看「莱茵演习」行动全过程：哥腾哈芬出击 → 丹麦海峡炮战 → 31小时追踪 → 剑鱼雷击 → 最后决战。</p>
            )}
          </div>
        </div>
      </div>

      {/* 时间轴 */}
      <div className="panel px-4 py-2.5">
        <div className="relative h-[54px] select-none">
          <div className="absolute inset-x-0 top-[24px] h-[6px] rounded bg-abyss-700" />
          <div className="absolute top-[24px] h-[6px] rounded bg-gradient-to-r from-signal-500/80 to-brass-500/80" style={{ width: `${(time / T_MAX) * 100}%` }} />
          {/* 日刻度 */}
          {Array.from({ length: 11 }, (_, i) => i * 24).map((t) => (
            <div key={t} className="absolute top-[16px] cursor-pointer" style={{ left: `${(t / T_MAX) * 100}%` }} onClick={() => seek(t)}>
              <div className="h-[14px] w-px -translate-x-1/2 bg-foam-500/50" />
              <div className="hud-num -translate-x-1/2 text-[9.5px] text-foam-500">{t === 240 ? '6/1' : `5/${18 + t / 24}`}</div>
            </div>
          ))}
          {/* 事件刻度 */}
          {EVENTS.map((e) => (
            <div key={e.id} className="absolute top-[20px] cursor-pointer" style={{ left: `${(e.t / T_MAX) * 100}%` }}
              onClick={() => { setSelected(e); seek(e.t); }} title={e.title}>
              <div className={`h-2.5 w-2.5 -translate-x-1/2 rotate-45 border ${e.t <= time ? (e.side === 'de' ? 'border-signal-400 bg-signal-500' : 'border-royal-400 bg-royal-500') : 'border-foam-500/60 bg-abyss-800'}`} />
            </div>
          ))}
          {/* 播放头 */}
          <div className="pointer-events-none absolute top-[8px]" style={{ left: `${(time / T_MAX) * 100}%` }}>
            <div className="h-[32px] w-[2px] -translate-x-1/2 bg-brass-400 shadow-[0_0_10px_rgba(201,162,39,.8)]" />
          </div>
          {/* 点击轨道 */}
          <div className="absolute inset-x-0 top-[18px] h-[18px] cursor-pointer"
            onClick={(ev) => {
              const rect = (ev.currentTarget as HTMLDivElement).getBoundingClientRect();
              seek(((ev.clientX - rect.left) / rect.width) * T_MAX);
            }} />
        </div>
      </div>
    </div>
  );
}
