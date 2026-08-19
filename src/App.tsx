import { useState } from 'react';
import StrategicMap from './components/StrategicMap';
import BattleView from './components/BattleView';
import Archive from './components/Archive';
import { IMG } from './data/history';

type Mode = 'intro' | 'map' | 'battle' | 'archive';

const TABS: { id: Mode; label: string; en: string }[] = [
  { id: 'map', label: '战略态势图', en: 'OPERATIONS MAP' },
  { id: 'battle', label: '战场推演', en: 'BATTLE SIMULATION' },
  { id: 'archive', label: '史料档案', en: 'ARCHIVE' },
];

export default function App() {
  const [mode, setMode] = useState<Mode>('intro');

  if (mode === 'intro') {
    return (
      <div className="relative h-full overflow-hidden bg-abyss-950">
        <div className="anim-slow-drift absolute inset-0">
          <img src={IMG.strait} alt="" className="h-full w-full object-cover" />
        </div>
        <div className="absolute inset-0 bg-gradient-to-r from-abyss-950 via-abyss-950/72 to-abyss-950/30" />
        <div className="absolute inset-0 bg-gradient-to-t from-abyss-950 via-transparent to-abyss-950/60" />

        <div className="relative z-10 flex h-full flex-col">
          <header className="flex items-center justify-between px-8 py-5">
            <div className="hud-num text-[10.5px] tracking-[0.4em] text-brass-400">OPERATION RHEINÜBUNG · 1941</div>
            <div className="hud-num text-[10.5px] tracking-[0.3em] text-foam-500">67°55′N 31°30′W — 48°10′N 16°12′W</div>
          </header>

          <main className="flex flex-1 flex-col justify-center px-8 lg:px-16">
            <div className="anim-fade-up max-w-[760px]" style={{ animationDelay: '120ms' }}>
              <div className="flex items-center gap-3">
                <span className="inline-block h-px w-14 bg-brass-500" />
                <span className="font-display text-[12px] font-semibold tracking-[0.42em] text-brass-300">THE BATTLE OF THE DENMARK STRAIT</span>
              </div>
              <h1 className="mt-4 font-serifsc text-[54px] font-black leading-[1.08] text-foam-100 text-shadow-deep lg:text-[72px]">
                俾斯麦号的覆灭
              </h1>
              <p className="mt-3 font-serifsc text-[19px] font-bold tracking-[0.14em] text-brass-300 text-shadow-deep">
                丹麦海峡海战 · 击沉胡德 · 九日追猎
              </p>
              <p className="mt-5 max-w-[600px] text-[14px] leading-7 text-foam-300 text-shadow-deep">
                1941年5月24日清晨，丹麦海峡的浓雾中响起炮声——胡德号在3分钟内化为火柱，
                俾斯麦号一战成名。此后的九天，皇家海军倾尽全力追猎这艘德国最强战列舰，
                直至她倾覆于大西洋的波涛之下。
              </p>
            </div>

            <div className="anim-fade-up mt-9 flex flex-wrap gap-4" style={{ animationDelay: '320ms' }}>
              <button
                onClick={() => setMode('map')}
                className="group relative w-[300px] overflow-hidden rounded border border-brass-500/40 bg-abyss-900/80 p-5 text-left backdrop-blur-sm transition-all duration-300 hover:-translate-y-1 hover:border-brass-400 hover:shadow-[0_16px_44px_rgba(0,0,0,.5)]"
              >
                <div className="hud-num text-[10px] tracking-[0.3em] text-royal-400">PART I · OPERATIONS MAP</div>
                <div className="mt-1.5 font-serifsc text-[21px] font-bold text-foam-100">战略态势图</div>
                <div className="mt-1.5 text-[12px] leading-5 text-foam-500">
                  精确海图上的「莱茵演习」全程：出击航线、丹麦海峡炮战、31小时失联、剑鱼雷击与最后决战的推演回放。
                </div>
                <div className="mt-3 flex items-center gap-2 text-[12px] text-brass-300">
                  进入海图 <span className="transition-transform duration-300 group-hover:translate-x-1.5">→</span>
                </div>
              </button>

              <button
                onClick={() => setMode('battle')}
                className="group relative w-[300px] overflow-hidden rounded border border-signal-500/40 bg-abyss-900/80 p-5 text-left backdrop-blur-sm transition-all duration-300 hover:-translate-y-1 hover:border-signal-400 hover:shadow-[0_16px_44px_rgba(0,0,0,.5)]"
              >
                <div className="hud-num text-[10px] tracking-[0.3em] text-signal-400">PART II · 3D SIMULATION</div>
                <div className="mt-1.5 font-serifsc text-[21px] font-bold text-foam-100">战场推演</div>
                <div className="mt-1.5 text-[12px] leading-5 text-foam-500">
                  1:1等比例三维海战：七幕推演涵盖炮战、胡德殉爆、剑鱼雷击与俾斯麦号的最终沉没。
                </div>
                <div className="mt-3 flex items-center gap-2 text-[12px] text-brass-300">
                  进入战场 <span className="transition-transform duration-300 group-hover:translate-x-1.5">→</span>
                </div>
              </button>

              <button
                onClick={() => setMode('archive')}
                className="group relative w-[300px] overflow-hidden rounded border border-foam-500/30 bg-abyss-900/80 p-5 text-left backdrop-blur-sm transition-all duration-300 hover:-translate-y-1 hover:border-foam-300 hover:shadow-[0_16px_44px_rgba(0,0,0,.5)]"
              >
                <div className="hud-num text-[10px] tracking-[0.3em] text-foam-500">APPENDIX · ARCHIVE</div>
                <div className="mt-1.5 font-serifsc text-[21px] font-bold text-foam-100">史料档案</div>
                <div className="mt-1.5 text-[12px] leading-5 text-foam-500">
                  八级参战舰艇技术档案、关键指挥官、战果统计与战事画廊。
                </div>
                <div className="mt-3 flex items-center gap-2 text-[12px] text-brass-300">
                  查阅档案 <span className="transition-transform duration-300 group-hover:translate-x-1.5">→</span>
                </div>
              </button>
            </div>
          </main>

          <footer className="anim-fade-up flex flex-wrap items-center gap-x-10 gap-y-2 border-t border-brass-500/20 px-8 py-4 lg:px-16" style={{ animationDelay: '520ms' }}>
            {[
              ['1,415', '胡德号阵亡'],
              ['2,104', '俾斯麦号阵亡'],
              ['22,900 m', '首轮炮战距离'],
              ['9 昼夜', '追猎全程'],
            ].map(([v, k]) => (
              <div key={k} className="flex items-baseline gap-2.5">
                <span className="hud-num text-[19px] font-semibold text-brass-300">{v}</span>
                <span className="text-[11px] text-foam-500">{k}</span>
              </div>
            ))}
            <span className="ml-auto hud-num text-[10px] tracking-[0.24em] text-foam-500/70">THREE.JS · WEBGL2 实时渲染</span>
          </footer>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col bg-abyss-950">
      <header className="flex h-[54px] shrink-0 items-center gap-5 border-b border-brass-500/20 bg-abyss-900/90 px-4 lg:px-6">
        <button onClick={() => setMode('intro')} className="group flex items-center gap-3">
          <svg width="26" height="26" viewBox="0 0 26 26" className="text-brass-400 transition-transform duration-500 group-hover:rotate-45">
            <circle cx="13" cy="13" r="11" fill="none" stroke="currentColor" strokeWidth="1.4" />
            <path d="M13 3.5 L15.4 13 L13 22.5 L10.6 13 Z" fill="currentColor" />
            <path d="M3.5 13 L13 10.6 L22.5 13 L13 15.4 Z" fill="currentColor" opacity="0.55" />
          </svg>
          <div className="text-left leading-tight">
            <div className="font-serifsc text-[15px] font-bold text-foam-100">俾斯麦号的覆灭</div>
            <div className="hud-num text-[9px] tracking-[0.3em] text-brass-400">DENMARK STRAIT 1941</div>
          </div>
        </button>

        <nav className="ml-4 flex items-center gap-1.5">
          {TABS.map((t) => (
            <button key={t.id} className={`btn-ghost flex items-baseline gap-2 ${mode === t.id ? 'active' : ''}`} onClick={() => setMode(t.id)}>
              <span className="text-[13px]">{t.label}</span>
              <span className="hud-num hidden text-[8.5px] tracking-[0.2em] text-foam-500 lg:inline">{t.en}</span>
            </button>
          ))}
        </nav>

        <div className="ml-auto hidden items-center gap-2 md:flex">
          <span className="chip">1941.5.18 — 5.27</span>
          <span className="chip border-signal-500/50 text-signal-400">KM BISMARCK</span>
          <span className="chip border-royal-500/50 text-royal-400">RN HOME FLEET</span>
        </div>
      </header>

      <main className="min-h-0 flex-1">
        {mode === 'map' && <StrategicMap />}
        {mode === 'battle' && <BattleView />}
        {mode === 'archive' && <Archive />}
      </main>
    </div>
  );
}
