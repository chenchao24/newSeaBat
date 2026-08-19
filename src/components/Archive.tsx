import { SHIPS, AFTERMATH, IMG } from '../data/history';

const COMMANDERS = [
  { name: '京特·吕特晏斯', en: 'Günther Lütjens', role: '德国舰队司令 · 俾斯麦号上', fate: '随舰阵亡', side: 'de' as const },
  { name: '恩斯特·林德曼', en: 'Ernst Lindemann', role: '俾斯麦号舰长', fate: '随舰阵亡', side: 'de' as const },
  { name: '兰斯洛特·霍兰', en: 'Lancelot Holland', role: '战列巡洋舰分队司令 · 胡德号上', fate: '随舰阵亡', side: 'uk' as const },
  { name: '约翰·利奇', en: 'John Leach', role: '威尔士亲王号舰长', fate: '负伤撤离，同年12月阵亡', side: 'uk' as const },
  { name: '约翰·托维', en: 'John Tovey', role: '本土舰队司令 · 英王乔治五世号', fate: '指挥最后决战', side: 'uk' as const },
  { name: '詹姆斯·萨默维尔', en: 'James Somerville', role: 'H舰队司令 · 皇家方舟号', fate: '指挥剑鱼雷击', side: 'uk' as const },
];

const GALLERY = [
  { src: IMG.strait, cap: '丹麦海峡的黎明 — 两支舰队在冰缘与浓雾之间逼近', date: '1941.5.24 05:35' },
  { src: IMG.hood, cap: '06:00 — 胡德号弹药库殉爆，烟柱高达数百米', date: '1941.5.24 06:00' },
  { src: IMG.swordfish, cap: '暮色中的剑鱼 — 改变命运的一枚鱼雷', date: '1941.5.26 21:05' },
  { src: IMG.bismarck, cap: '波罗的海伪装状态的俾斯麦号（复原画）', date: '1941.5' },
  { src: IMG.lastbattle, cap: '最后的海战 — 燃烧的俾斯麦号与逼近的英军战列舰', date: '1941.5.27 09:30' },
];

export default function Archive() {
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-[1200px] px-5 py-8 lg:px-8">
        {/* 题记 */}
        <div className="anim-fade-up">
          <div className="hud-num text-[11px] tracking-[0.34em] text-brass-400">OPERATION RHEINÜBUNG · 档案室</div>
          <h1 className="mt-2 font-serifsc text-[34px] font-black leading-tight text-foam-100">九日追猎：从哥腾哈芬到大西洋底</h1>
          <p className="mt-3 max-w-[820px] text-[14px] leading-7 text-foam-300">
            1941年5月18日至27日，纳粹德国海军最强大的战列舰俾斯麦号执行「莱茵演习」行动，在丹麦海峡击沉皇家海军象征胡德号，
            随后遭英国本土舰队、H舰队与岸基航空兵九天围猎，最终沉没于布雷斯特以西300海里。这是战列舰时代最后的光辉与挽歌，
            也标志着水面舰艇破交战的终结。
          </p>
        </div>

        {/* 关键数字 */}
        <div className="mt-7 grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            ['22,900 m', '海峡海战首轮炮战距离'],
            ['3 分钟', '胡德号从殉爆到沉没'],
            ['31 小时', '俾斯麦号摆脱接触的时间'],
            ['2,876 发', '最后决战英军大口径炮弹'],
          ].map(([v, k]) => (
            <div key={k} className="panel px-4 py-3.5">
              <div className="hud-num text-[24px] font-semibold text-brass-300">{v}</div>
              <div className="mt-1 text-[11.5px] text-foam-500">{k}</div>
            </div>
          ))}
        </div>

        {/* 舰船档案 */}
        <div className="mt-10 flex items-end justify-between">
          <h2 className="font-serifsc text-[22px] font-bold text-brass-300">参战舰船档案</h2>
          <span className="chip">8 级舰艇</span>
        </div>
        <div className="brass-rule mt-2" />
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {SHIPS.map((s, i) => (
            <div key={s.id} className="panel anim-fade-up overflow-hidden" style={{ animationDelay: `${i * 60}ms` }}>
              {s.img && (
                <div className="relative h-[150px] overflow-hidden">
                  <img src={s.img} alt={s.name} className="h-full w-full object-cover transition-transform duration-700 hover:scale-105" loading="lazy" />
                  <div className="absolute inset-0 bg-gradient-to-t from-abyss-900 via-transparent to-transparent" />
                  <span className={`absolute left-3 top-2.5 chip ${s.side === 'de' ? 'border-signal-500/70 text-signal-400' : 'border-royal-500/70 text-royal-400'}`}>
                    {s.side === 'de' ? 'KRIEGSMARINE' : 'ROYAL NAVY'}
                  </span>
                </div>
              )}
              <div className="p-4">
                <div className="flex items-baseline gap-2.5">
                  <h3 className="font-serifsc text-[19px] font-bold text-foam-100">{s.name}</h3>
                  <span className="hud-num text-[11px] tracking-widest text-foam-500">{s.en}</span>
                </div>
                <div className="mt-0.5 text-[11.5px] text-brass-400">{s.cls} · 指挥官 {s.commander}</div>
                <p className="mt-2 text-[12.5px] leading-6 text-foam-300">{s.desc}</p>
                <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-[11.5px]">
                  <div className="flex justify-between border-b border-abyss-700 py-0.5"><span className="text-foam-500">排水量</span><span className="hud-num text-foam-100">{s.disp}</span></div>
                  <div className="flex justify-between border-b border-abyss-700 py-0.5"><span className="text-foam-500">舰长</span><span className="hud-num text-foam-100">{s.len}</span></div>
                  <div className="flex justify-between border-b border-abyss-700 py-0.5"><span className="text-foam-500">主炮</span><span className="hud-num text-foam-100">{s.guns}</span></div>
                  <div className="flex justify-between border-b border-abyss-700 py-0.5"><span className="text-foam-500">航速</span><span className="hud-num text-foam-100">{s.speed}</span></div>
                </div>
                <div className={`mt-2.5 text-[11.5px] ${s.fate.includes('沉') ? 'text-signal-400' : 'text-royal-400'}`}>▸ {s.fate}</div>
              </div>
            </div>
          ))}
        </div>

        {/* 指挥官 */}
        <h2 className="mt-10 font-serifsc text-[22px] font-bold text-brass-300">关键指挥官</h2>
        <div className="brass-rule mt-2" />
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {COMMANDERS.map((c) => (
            <div key={c.name} className="panel flex items-center gap-3.5 px-4 py-3">
              <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border font-serifsc text-[15px] font-bold ${c.side === 'de' ? 'border-signal-500/60 text-signal-400' : 'border-royal-500/60 text-royal-400'}`}>
                {c.en.split(' ').map((w) => w[0]).join('')}
              </div>
              <div>
                <div className="text-[13.5px] font-semibold text-foam-100">{c.name} <span className="hud-num text-[10px] text-foam-500">{c.en}</span></div>
                <div className="text-[11px] text-foam-500">{c.role}</div>
                <div className={`text-[11px] ${c.fate.includes('阵亡') ? 'text-signal-400' : 'text-foam-300'}`}>{c.fate}</div>
              </div>
            </div>
          ))}
        </div>

        {/* 战果 */}
        <h2 className="mt-10 font-serifsc text-[22px] font-bold text-brass-300">战果与后果</h2>
        <div className="brass-rule mt-2" />
        <div className="panel mt-5 divide-y divide-abyss-700">
          {AFTERMATH.map((a) => (
            <div key={a.k} className="flex flex-col gap-0.5 px-4 py-2.5 sm:flex-row sm:items-center sm:gap-6">
              <span className="w-[150px] shrink-0 font-serifsc text-[13.5px] font-bold text-brass-300">{a.k}</span>
              <span className="text-[12.5px] leading-6 text-foam-300">{a.v}</span>
            </div>
          ))}
        </div>

        {/* 画廊 */}
        <h2 className="mt-10 font-serifsc text-[22px] font-bold text-brass-300">战事画廊</h2>
        <div className="brass-rule mt-2" />
        <div className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {GALLERY.map((g, i) => (
            <figure key={g.src} className={`panel group overflow-hidden ${i === 0 ? 'md:col-span-2 lg:col-span-2 lg:row-span-2' : ''}`}>
              <div className={`overflow-hidden ${i === 0 ? 'h-[320px] lg:h-[420px]' : 'h-[180px]'}`}>
                <img src={g.src} alt={g.cap} loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.05]" />
              </div>
              <figcaption className="px-3.5 py-2.5">
                <div className="hud-num text-[10px] tracking-widest text-brass-400">{g.date}</div>
                <div className="mt-0.5 text-[12px] leading-5 text-foam-300">{g.cap}</div>
              </figcaption>
            </figure>
          ))}
        </div>

        <div className="mt-10 pb-8 text-center">
          <div className="brass-rule mx-auto max-w-[420px]" />
          <p className="mt-4 font-serifsc text-[13px] tracking-[0.2em] text-foam-500">
            「俾斯麦号已经不再是一艘军舰，而是一座漂浮的坟墓。」
          </p>
          <p className="hud-num mt-2 text-[10.5px] tracking-[0.3em] text-foam-500/70">DENMARK STRAIT 1941 · 交互史料演示</p>
        </div>
      </div>
    </div>
  );
}
