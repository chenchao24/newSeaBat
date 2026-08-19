import { useEffect, useRef, useState } from 'react';
import { BattleEngine, PHASES, type HudData, type CamMode } from '../three/engine';

const PHASE_SHORT = ['接近', '炮战', '胡德殉爆', '围击', '剑鱼雷击', '最后决战', '沉没'];
const SPEEDS = [0.5, 1, 2, 4];

export default function BattleView() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<BattleEngine | null>(null);
  const [hud, setHud] = useState<HudData | null>(null);
  const [events, setEvents] = useState<{ id: number; clock: string; text: string }[]>([]);
  const [intro, setIntro] = useState<{ phase: number; name: string; desc: string } | null>(null);
  const [sound, setSound] = useState(false);
  const evId = useRef(0);
  const introTimer = useRef(0);

  useEffect(() => {
    if (!canvasRef.current) return;
    const eng = new BattleEngine(canvasRef.current, {
      onHud: (h) => setHud(h),
      onEvent: (text) => {
        evId.current++;
        const id = evId.current;
        setEvents((prev) => [...prev.slice(-7), { id, clock: engineRef.current?.clockString().clock ?? '', text }]);
      },
      onPhase: (p, name, desc) => {
        setIntro({ phase: p, name, desc });
        window.clearTimeout(introTimer.current);
        introTimer.current = window.setTimeout(() => setIntro(null), 4200);
      },
    });
    engineRef.current = eng;
    return () => { eng.dispose(); engineRef.current = null; };
  }, []);

  const eng = () => engineRef.current;
  const togglePlay = () => {
    const e = eng(); if (!e) return;
    e.toggle();
    setHud((h) => (h ? { ...h, playing: e.playing } : h));
  };

  const hpColor = (hp: number) => (hp > 60 ? '#7fae72' : hp > 30 ? '#d9a441' : '#e04b3a');

  return (
    <div className="relative h-full min-h-0 w-full overflow-hidden bg-abyss-950">
      <canvas ref={canvasRef} className="h-full w-full" />

      {/* 顶部左：阶段 + 战钟 */}
      <div className="pointer-events-none absolute left-4 top-4 max-w-[46%]">
        <div className="anim-fade-up">
          <div className="flex items-center gap-2">
            <span className="chip border-brass-500/60 text-brass-300">阶段 {hud ? hud.phase + 1 : 1} / 7</span>
            <span className="font-serifsc text-[13px] font-bold tracking-widest text-brass-300 text-shadow-deep">{hud?.phaseName ?? PHASES[0].name}</span>
          </div>
          <div className="mt-1.5 flex items-baseline gap-3 text-shadow-deep">
            <span className="hud-num text-[42px] font-semibold leading-none text-foam-100">{hud?.clock ?? '05:35'}</span>
            <span className="text-[12px] text-foam-300">{hud?.date ?? PHASES[0].date}</span>
          </div>
          {hud && hud.range > 0 && (
            <div className="mt-1 text-[12px] text-foam-300 text-shadow-deep">
              至敌舰距离 <span className="hud-num text-[15px] font-semibold text-brass-300">{(hud.range / 1000).toFixed(1)}</span> 千米
              <span className="hud-num ml-2 text-foam-500">(≈ {(hud.range / 1852).toFixed(1)} 海里 · {Math.round(hud.range / 185.2)} 链)</span>
            </div>
          )}
        </div>
      </div>

      {/* 顶部右：控制 */}
      <div className="absolute right-4 top-4 flex flex-col items-end gap-2">
        <div className="flex gap-1.5">
          <button className={`btn-ghost ${hud?.playing ? 'active' : ''}`} onClick={togglePlay}>
            {hud?.playing ? '❚❚ 暂停' : '▶ 开始'}
          </button>
          <button className="btn-ghost" onClick={() => { eng()?.restart(); setEvents([]); }}>↺ 重演</button>
          <button className={`btn-ghost ${sound ? 'active' : ''}`} onClick={() => {
            const on = !sound; setSound(on); eng()?.audio.setEnabled(on);
          }}>{sound ? '♪ 音效开' : '♪ 音效关'}</button>
        </div>
        <div className="flex gap-1.5">
          {SPEEDS.map((s) => (
            <button key={s} className={`btn-ghost px-3 ${hud?.speed === s ? 'active' : ''}`} onClick={() => eng()?.setSpeed(s)}>{s}×</button>
          ))}
        </div>
        <div className="flex gap-1.5">
          {([['cin', '导演镜头'], ['free', '自由视角'], ['top', '战术俯视']] as [CamMode, string][]).map(([m, label]) => (
            <button key={m} className={`btn-ghost ${hud?.camMode === m ? 'active' : ''}`} onClick={() => eng()?.setCam(m)}>{label}</button>
          ))}
        </div>
      </div>

      {/* 左下：舰队状态 */}
      {hud && hud.ships.length > 0 && (
        <div className="pointer-events-none absolute bottom-20 left-4 w-[240px]">
          <div className="panel px-3 py-2.5">
            <div className="panel-title mb-2">舰队状态</div>
            {hud.ships.map((s) => (
              <div key={s.id} className="mb-1.5 last:mb-0">
                <div className="flex items-center justify-between text-[11.5px]">
                  <span className={s.side === 'de' ? 'text-signal-400' : 'text-royal-400'}>{s.name}</span>
                  <span className="hud-num text-[10px] text-foam-500">{s.state} {Math.round(s.hp)}%</span>
                </div>
                <div className="mt-0.5 h-[3px] rounded bg-abyss-700">
                  <div className="hp-bar h-full rounded" style={{ width: `${s.hp}%`, backgroundColor: hpColor(s.hp) }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 右下：事件流 */}
      <div className="pointer-events-none absolute bottom-20 right-4 flex w-[340px] max-w-[42vw] flex-col-reverse gap-1">
        {events.slice(-6).reverse().map((e, i) => (
          <div key={e.id} className="anim-ticker flex items-start gap-2 rounded bg-abyss-900/75 px-2.5 py-1.5 backdrop-blur-sm" style={{ opacity: 1 - i * 0.13 }}>
            <span className="hud-num mt-[1px] text-[10px] text-brass-400">{e.clock}</span>
            <span className="text-[11.5px] leading-5 text-foam-100">{e.text}</span>
          </div>
        ))}
      </div>

      {/* 底部：阶段进度 + 跳转 */}
      <div className="absolute bottom-3 left-1/2 flex w-[min(920px,92vw)] -translate-x-1/2 flex-col gap-1.5">
        <div className="flex gap-1 self-center">
          {PHASES.map((p, i) => (
            <button key={p.name} className={`btn-ghost px-2.5 py-1 text-[11px] ${hud?.phase === i ? 'active' : ''}`} onClick={() => { eng()?.jumpPhase(i); setEvents([]); }}>
              {i + 1} · {PHASE_SHORT[i]}
            </button>
          ))}
        </div>
        {hud && (
          <div className="h-[4px] overflow-hidden rounded bg-abyss-700/80">
            <div className="h-full rounded bg-gradient-to-r from-signal-500 via-brass-500 to-royal-500 transition-[width] duration-200" style={{ width: `${(hud.tPhase / hud.tDur) * 100}%` }} />
          </div>
        )}
      </div>

      {/* 阶段引言 */}
      {intro && (
        <div key={intro.phase} className="pointer-events-none absolute inset-x-0 top-[22%] flex justify-center">
          <div className="anim-fade-up panel max-w-[620px] border-brass-500/40 px-8 py-5 text-center">
            <div className="hud-num text-[11px] tracking-[0.3em] text-brass-400">{PHASES[intro.phase].date}</div>
            <h2 className="mt-1 font-serifsc text-[26px] font-black tracking-wider text-foam-100">{intro.name}</h2>
            <p className="mt-2 text-[13px] leading-6 text-foam-300">{intro.desc}</p>
          </div>
        </div>
      )}

      {/* 终章 */}
      {hud && hud.phase === 6 && hud.tPhase > 16 && (
        <div className="absolute inset-0 flex items-center justify-center bg-abyss-950/55 anim-fade-in">
          <div className="panel w-[560px] max-w-[92vw] p-7">
            <div className="text-center">
              <div className="hud-num text-[11px] tracking-[0.34em] text-brass-400">1941年5月27日 10:39 · 48°10′N 16°12′W</div>
              <h2 className="mt-2 font-serifsc text-[30px] font-black text-foam-100">俾斯麦号沉没</h2>
              <div className="brass-rule my-4" />
            </div>
            <div className="grid grid-cols-2 gap-x-6 gap-y-2.5 text-[12.5px] leading-5">
              <div><span className="text-signal-400">俾斯麦号</span><div className="text-foam-300">2,221人 · 约2,104人阵亡 · 115人获救</div></div>
              <div><span className="text-royal-400">胡德号</span><div className="text-foam-300">1,418人 · 仅3人生还</div></div>
              <div><span className="text-royal-400">威尔士亲王号</span><div className="text-foam-300">中弹7发 · 带伤撤离</div></div>
              <div><span className="text-royal-400">英军弹药</span><div className="text-foam-300">最后决战发射约2,876发炮弹</div></div>
            </div>
            <p className="mt-4 text-center text-[12px] leading-6 text-foam-500">德国大型水面舰艇的大西洋破交战就此终结，U艇成为海上破交的主力。</p>
            <div className="mt-5 flex justify-center gap-3">
              <button className="btn-brass !py-2.5 text-[13px]" onClick={() => { eng()?.restart(); setEvents([]); }}>重新推演</button>
            </div>
          </div>
        </div>
      )}

      {/* 未开始提示 */}
      {hud && !hud.playing && hud.tPhase === 0 && hud.phase === 0 && (
        <div className="absolute inset-0 flex items-center justify-center bg-abyss-950/40">
          <button className="btn-brass anim-fade-up text-[15px]" onClick={togglePlay}>▶ 开始战场推演</button>
        </div>
      )}
    </div>
  );
}
