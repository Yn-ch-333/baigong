import { useEffect, useMemo, useRef, useState } from 'react'
import type { User } from '../types'
import { avatarUrl } from '../fileStore'
import { WORLD_MAP_PATH } from '../data/worldPath'
import './Entry.css'

interface EntryProps {
  user: User | null
  settings?: Record<string, any>
  onEnter: () => void
}

/* 七句简报字幕 */
interface Line {
  key: string
  zh: string
  en: string
  hold: number
  state: 'idle' | 'thinking' | 'speaking' | 'reading'
  showIdentity?: boolean
}

const SPEED = 1
const ms = (base: number) => Math.round(base / SPEED)

export default function Entry({ user, settings, onEnter }: EntryProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const [silkReady, setSilkReady] = useState(false)
  const [step, setStep] = useState(-1)
  const [skipped, setSkipped] = useState(false)
  const [clock, setClock] = useState('--:--:--:--')
  const timersRef = useRef<number[]>([])
  const onEnterRef = useRef(onEnter)
  onEnterRef.current = onEnter

  const identityName = user?.name ?? '访客'
  const identityId = user?.id ?? 'BG-GUEST'
  const accessLevel = user?.role === 'admin' ? '管理员' : user ? '成员' : '访客'
  const userAvatarUrl = user?.avatar ? avatarUrl(user.avatar) : null
  const emblemOverrideUrl = settings?.emblem_override ? avatarUrl(settings.emblem_override) : null
  const boundCountry = user?.country?.trim() || '未绑定'

  const SCRIPT: Line[] = useMemo(() => ([
    { key: 's0', zh: '安全校验中',     en: 'SECURITY CHECK',           hold: 1100, state: 'thinking' },
    { key: 's1', zh: '身份核验中',     en: 'VERIFYING IDENTITY',       hold: 1100, state: 'thinking', showIdentity: true },
    { key: 's2', zh: '访问已授权',     en: 'ACCESS GRANTED',           hold: 900,  state: 'speaking' },
    { key: 's3', zh: `节点上线 · ${boundCountry}`, en: `NODE ONLINE · ${boundCountry.toUpperCase()}`, hold: 1000, state: 'reading' },
    { key: 's4', zh: '核心交接完成',   en: 'CORE HANDOVER COMPLETE',   hold: 1000, state: 'speaking' },
    { key: 's5', zh: '进入集群网络',   en: 'ENTERING CLUSTER NETWORK', hold: 1000, state: 'speaking' },
    { key: 's6', zh: '欢迎回来',       en: 'WELCOME BACK',             hold: 1400, state: 'idle', showIdentity: true },
  ]), [boundCountry])

  /* ── 时钟（左下角 22:39:36:02 风格） ── */
  useEffect(() => {
    const update = () => {
      const d = new Date()
      const p = (n: number) => String(n).padStart(2, '0')
      setClock(`${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}:${p(Math.floor(d.getMilliseconds() / 10))}`)
    }
    update()
    const iv = setInterval(update, 47)
    return () => clearInterval(iv)
  }, [])

  /* ── iframe 加载完成 → 设置背景色（silk.html 源文件已删除所有 demo UI：
        提示文字 / 底部工具栏 / 机器人 / 模拟数据，无需再隐藏） ── */
  useEffect(() => {
    const iframe = iframeRef.current
    if (!iframe) return
    const onLoad = () => {
      try {
        const doc = iframe.contentDocument
        if (doc) {
          const style = doc.createElement('style')
          style.textContent = `html, body { background: #050a08 !important; }`
          doc.head?.appendChild(style)
        }
      } catch {}
      setSilkReady(true)
      send({ grade: 'obsidian', gain: 1.5, hud: false, state: 'idle', alive: true })
    }
    iframe.addEventListener('load', onLoad)
    return () => iframe.removeEventListener('load', onLoad)
  }, [])

  const send = (msg: Record<string, any>) => {
    try {
      iframeRef.current?.contentWindow?.postMessage({ type: 'vizor-silk', ...msg }, '*')
    } catch {}
  }

  /* ── 时间轴 ── */
  useEffect(() => {
    if (!silkReady || skipped) return
    const timers = timersRef.current
    let acc = 300

    SCRIPT.forEach((line, i) => {
      const t = window.setTimeout(() => {
        setStep(i)
        send({ state: line.state, gain: line.state === 'speaking' ? 2.4 : line.state === 'thinking' ? 2.0 : 1.6 })
        if (line.key === 's2') send({ impulse: true })
        if (line.key === 's4') send({ scan: true })
        if (line.key === 's5') send({ burst: true })
        if (line.key === 's6') send({ explode: true, gain: 2.0 })
      }, ms(acc))
      timers.push(t)
      acc += line.hold
    })

    const doneT = window.setTimeout(() => { onEnterRef.current() }, ms(acc + 400))
    timers.push(doneT)

    return () => {
      timers.forEach(t => clearTimeout(t))
      timers.length = 0
    }
  }, [silkReady, skipped, SCRIPT])

  const handleSkip = () => {
    if (skipped) return
    setSkipped(true)
    timersRef.current.forEach(t => clearTimeout(t))
    timersRef.current.length = 0
    onEnterRef.current()
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') handleSkip() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const cur = step >= 0 ? SCRIPT[step] : null
  const showIdentity = cur?.showIdentity
  const progress = step < 0 ? 0 : ((step + 1) / SCRIPT.length) * 100

  return (
    <div className="entry-vizor-root">
      {/* ── silk 视觉核心（背景层，只占中央） ── */}
      <iframe
        ref={iframeRef}
        src="/entry-vizor.html"
        className="entry-vizor-iframe"
        title="VIZOR Silk Core"
        allow="accelerometer; autoplay"
      />

      {/* ── HUD 覆盖层：5 列 Grid（左栏 / 左2 / 中央字幕 / 右2 / 右栏） ── */}
      <div className="entry-vizor-hud">

        {/* ═══ 顶栏（跨 5 列） ═══ */}
        <header className="ev-top">
          <div className="ev-brand">
            <span className="ev-brand-mark" />
            <span className="ev-brand-text">VIZOR</span>
            <span className="ev-brand-divider">/</span>
            <span className="ev-brand-sub">BAIGONG FORUM</span>
          </div>
          <div className="ev-top-mid">
            <div className="ev-mid-line">OPERATOR: {identityName.toUpperCase()}</div>
            <div className="ev-mid-line">MISSION TYPE: AGENT BRIEFING</div>
          </div>
          <div className="ev-top-right">
            <div className="ev-cap-level">CAPABILITY LEVEL · 05</div>
            <div className="ev-verify-badge">
              <span className="ev-verify-arrow">◀</span>
              <span className="ev-verify-text">IDENTITY VERIFIED</span>
              <span className="ev-verify-arrow">▶</span>
            </div>
          </div>
        </header>

        {/* ═══ 左侧栏（第 1 列） ═══ */}
        <aside className="ev-col ev-col-l1">
          {/* CORE PROFILE · 带认证动画 */}
          <section className="ev-panel ev-panel-profile">
            <div className="ev-panel-title">CORE PROFILE</div>
            <div className={`ev-profile-avatar ${step >= 1 ? 'is-verified' : 'is-scanning'}`}>
              {/* 认证扫描环：s1 起转圈扫，s2 起变绿稳定 */}
              <svg className="ev-profile-ring" viewBox="0 0 100 100" aria-hidden="true">
                <circle cx="50" cy="50" r="46" fill="none" stroke="rgba(80,220,160,0.15)" strokeWidth="1" />
                {/* 旋转扫描弧（s1 核验时） */}
                {step === 1 && (
                  <>
                    <circle cx="50" cy="50" r="46" fill="none"
                      stroke="#64ffa0" strokeWidth="2"
                      strokeDasharray="30 260" strokeLinecap="round">
                      <animateTransform attributeName="transform" type="rotate"
                        from="0 50 50" to="360 50 50" dur="1.2s" repeatCount="indefinite" />
                    </circle>
                    <circle cx="50" cy="50" r="46" fill="none"
                      stroke="rgba(100,255,160,0.4)" strokeWidth="1"
                      strokeDasharray="80 210" strokeLinecap="round">
                      <animateTransform attributeName="transform" type="rotate"
                        from="360 50 50" to="0 50 50" dur="2s" repeatCount="indefinite" />
                    </circle>
                  </>
                )}
                {/* 认证完成环（s2 起） */}
                {step >= 2 && (
                  <circle cx="50" cy="50" r="46" fill="none"
                    stroke="#64ffa0" strokeWidth="2"
                    strokeDasharray="289" strokeDashoffset="289"
                    strokeLinecap="round"
                    transform="rotate(-90 50 50)">
                    <animate attributeName="stroke-dashoffset" from="289" to="0" dur="0.8s" fill="freeze" />
                  </circle>
                )}
                {/* 四角扫描括号（仅扫描时显示） */}
                {step === 1 && (
                  <g stroke="#64ffa0" strokeWidth="1.5" fill="none">
                    <path d="M 8 20 L 8 8 L 20 8" />
                    <path d="M 80 8 L 92 8 L 92 20" />
                    <path d="M 92 80 L 92 92 L 80 92" />
                    <path d="M 20 92 L 8 92 L 8 80" />
                  </g>
                )}
              </svg>
              {userAvatarUrl ? (
                <img src={userAvatarUrl} alt={identityName} />
              ) : emblemOverrideUrl ? (
                <img src={emblemOverrideUrl} alt="emblem" />
              ) : (
                <svg viewBox="0 0 100 100" aria-hidden="true">
                  <g fill="rgba(80,220,160,0.45)">
                    <circle cx="50" cy="36" r="14" />
                    <path d="M20 88 C20 66, 36 58, 50 58 C64 58, 80 66, 80 88 Z" />
                  </g>
                </svg>
              )}
              {/* 扫描线（扫过头像） */}
              {step === 1 && <span className="ev-profile-scanline" />}
              {/* 认证通过角标 */}
              {step >= 2 && <span className="ev-profile-check">✓</span>}
            </div>
            <div className="ev-profile-status">
              {step < 1 && <span className="ev-status-idle">STANDBY</span>}
              {step === 1 && <span className="ev-status-scan">SCANNING…</span>}
              {step >= 2 && <span className="ev-status-ok">VERIFIED</span>}
            </div>
            <div className="ev-profile-rows">
              <div className="ev-row"><span className="ev-k">ID</span><span className="ev-v">{identityId}</span></div>
              <div className="ev-row"><span className="ev-k">NAME</span><span className="ev-v">{identityName}</span></div>
              <div className="ev-row"><span className="ev-k">LEVEL</span><span className="ev-v">{accessLevel}</span></div>
              <div className="ev-row"><span className="ev-k">NODE</span><span className="ev-v">{boundCountry}</span></div>
            </div>
          </section>

          {/* CORE LOCATION · 真实世界地图（Natural Earth 数据） + 定位点闪烁 */}
          <section className="ev-panel ev-panel-loc">
            <div className="ev-panel-title">CORE LOCATION</div>
            <div className="ev-loc-map">
              <svg viewBox="0 0 1000 500" className="ev-world-svg" preserveAspectRatio="xMidYMid meet">
                <defs>
                  <radialGradient id="mapGlow" cx="78%" cy="30%" r="40%">
                    <stop offset="0%" stopColor="rgba(100,255,160,0.15)" />
                    <stop offset="100%" stopColor="transparent" />
                  </radialGradient>
                </defs>
                {/* 背景网格 */}
                {Array.from({ length: 11 }).map((_, i) => (
                  <line key={`gh${i}`} x1="0" y1={i * 50} x2="1000" y2={i * 50}
                    stroke="rgba(80,220,160,0.06)" strokeWidth="0.5" />
                ))}
                {Array.from({ length: 19 }).map((_, i) => (
                  <line key={`gv${i}`} x1={i * 55.5} y1="0" x2={i * 55.5} y2="500"
                    stroke="rgba(80,220,160,0.06)" strokeWidth="0.5" />
                ))}
                {/* 真实世界地图（285 国大陆轮廓） */}
                <path d={WORLD_MAP_PATH}
                  fill="rgba(80,220,160,0.12)"
                  stroke="rgba(100,255,160,0.55)"
                  strokeWidth="0.6" />
                {/* 中国定位点（经度 104°E 纬度 35°N → SVG 789, 153） */}
                <g transform="translate(789, 153)">
                  {/* 光晕 */}
                  <circle r="30" fill="url(#mapGlow)" />
                  {/* 双脉冲圈 */}
                  <circle r="4" fill="none" stroke="#64ffa0" strokeWidth="1.5" opacity="0.9">
                    <animate attributeName="r" values="4;24;4" dur="2s" repeatCount="indefinite" />
                    <animate attributeName="opacity" values="0.9;0;0.9" dur="2s" repeatCount="indefinite" />
                  </circle>
                  <circle r="4" fill="none" stroke="#64ffa0" strokeWidth="1" opacity="0.7">
                    <animate attributeName="r" values="4;18;4" dur="2s" begin="0.7s" repeatCount="indefinite" />
                    <animate attributeName="opacity" values="0.7;0;0.7" dur="2s" begin="0.7s" repeatCount="indefinite" />
                  </circle>
                  {/* 中心点 */}
                  <circle r="4" fill="#64ffa0">
                    <animate attributeName="r" values="4;6;4" dur="1.2s" repeatCount="indefinite" />
                  </circle>
                  {/* 十字准星 */}
                  <line x1="-10" y1="0" x2="10" y2="0" stroke="#64ffa0" strokeWidth="0.8" opacity="0.7" />
                  <line x1="0" y1="-10" x2="0" y2="10" stroke="#64ffa0" strokeWidth="0.8" opacity="0.7" />
                  {/* 定位线 + 标签 */}
                  <line x1="8" y1="-8" x2="40" y2="-40" stroke="#64ffa0" strokeWidth="0.6" opacity="0.6" />
                  <text x="44" y="-42" fontSize="12" fill="#64ffa0" fontFamily="monospace" letterSpacing="1">CN · LOCKED</text>
                </g>
                {/* 扫描线（从左到右扫过） */}
                <line x1="0" y1="0" x2="0" y2="500" stroke="rgba(100,255,160,0.4)" strokeWidth="1">
                  <animate attributeName="x1" values="0;1000;0" dur="8s" repeatCount="indefinite" />
                  <animate attributeName="x2" values="0;1000;0" dur="8s" repeatCount="indefinite" />
                </line>
              </svg>
            </div>
            <div className="ev-loc-label">{boundCountry.toUpperCase()}</div>
            <div className="ev-loc-sub">NODE · LOCAL DESKTOP</div>
          </section>

          {/* AVAILABLE INTEL */}
          <section className="ev-panel ev-panel-intel">
            <div className="ev-panel-title">AVAILABLE INTEL</div>
            <div className="ev-intel-text">
              <div>KNOWN AS: "{identityName.toUpperCase()}"</div>
              <div>CLEARANCE: LEVEL 5</div>
              <div>LANGUAGE: CHINESE / ENGLISH</div>
              <div>LAST SEEN: {new Date().toISOString().slice(0, 10)}</div>
            </div>
          </section>

          {/* STANDBY */}
          <section className="ev-panel ev-panel-standby">
            <div className="ev-panel-title">STANDBY</div>
            <div className="ev-standby-text">LAST KNOWN ACTIVITY</div>
            <div className="ev-standby-voice">VOICE COMMAND</div>
            <div className="ev-voice-bars">
              {Array.from({ length: 12 }).map((_, i) => (
                <span key={i} className="ev-voice-bar" style={{ animationDelay: `${i * 80}ms` }} />
              ))}
            </div>
          </section>
        </aside>

        {/* ═══ 左 2 栏（第 2 列）— HOLOGRAPHIC CORE ═══ */}
        <aside className="ev-col ev-col-l2">
          <section className="ev-panel ev-panel-holo">
            {/* 顶部标题栏：FACE ID // DEPTH SCAN + REC */}
            <div className="ev-face-header">
              <span className="ev-face-title">FACE ID // DEPTH SCAN</span>
              <span className="ev-face-rec">
                <span className="ev-face-rec-dot" />REC
              </span>
            </div>
            <div className="ev-holo-frame">
              {/* ── 面具（黑框内 · 缓慢自转）── */}
              <div className="ev-mask-stage">
                <div className="ev-mask-rotator">
                  <svg viewBox="0 0 200 240" className="ev-mask-svg">
                    <defs>
                      <linearGradient id="maskFace" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#0e2b20" />
                        <stop offset="45%" stopColor="#1d5340" />
                        <stop offset="100%" stopColor="#07160f" />
                      </linearGradient>
                      <linearGradient id="maskEdge" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#5effb0" stopOpacity="0.9" />
                        <stop offset="50%" stopColor="#9dffcd" stopOpacity="1" />
                        <stop offset="100%" stopColor="#2e8f66" stopOpacity="0.75" />
                      </linearGradient>
                      <radialGradient id="maskGlow" cx="50%" cy="42%" r="55%">
                        <stop offset="0%" stopColor="#64ffa0" stopOpacity="0.28" />
                        <stop offset="100%" stopColor="#64ffa0" stopOpacity="0" />
                      </radialGradient>
                    </defs>

                    {/* 面部基础（面具轮廓：额头—颧骨—下颌—下巴） */}
                    <path
                      d="M 100 18
                         C 130 18 152 34 156 62
                         C 159 82 158 100 154 118
                         C 150 138 140 158 126 172
                         C 117 182 108 188 100 190
                         C 92 188 83 182 74 172
                         C 60 158 50 138 46 118
                         C 42 100 41 82 44 62
                         C 48 34 70 18 100 18 Z"
                      fill="url(#maskFace)"
                      stroke="url(#maskEdge)"
                      strokeWidth="1.6"
                    />

                    {/* 额部装饰线 */}
                    <path d="M 62 52 Q 100 40 138 52" fill="none" stroke="#5effb0" strokeWidth="0.8" opacity="0.75" />
                    <path d="M 56 66 Q 100 54 144 66" fill="none" stroke="#5effb0" strokeWidth="0.6" opacity="0.5" />

                    {/* 眼部（面具开孔 · 杏仁形） */}
                    <path d="M 58 92 Q 78 80 96 92 Q 78 104 58 92 Z"
                      fill="#02100a" stroke="#7dffba" strokeWidth="1.1" />
                    <path d="M 142 92 Q 122 80 104 92 Q 122 104 142 92 Z"
                      fill="#02100a" stroke="#7dffba" strokeWidth="1.1" />
                    {/* 眼孔内微光 */}
                    <ellipse cx="77" cy="92" rx="7" ry="3.6" fill="#64ffa0" opacity="0.35" />
                    <ellipse cx="123" cy="92" rx="7" ry="3.6" fill="#64ffa0" opacity="0.35" />

                    {/* 鼻梁棱线 */}
                    <path d="M 100 96 L 94 132 L 100 140 L 106 132 Z"
                      fill="none" stroke="#5effb0" strokeWidth="1" opacity="0.85" />
                    {/* 鼻孔 */}
                    <ellipse cx="94" cy="142" rx="4" ry="2.6" fill="#02100a" stroke="#4fd895" strokeWidth="0.6" />
                    <ellipse cx="106" cy="142" rx="4" ry="2.6" fill="#02100a" stroke="#4fd895" strokeWidth="0.6" />

                    {/* 嘴部格栅（面具通气口） */}
                    <rect x="82" y="156" width="36" height="16" rx="2"
                      fill="#02100a" stroke="#7dffba" strokeWidth="0.9" />
                    {[0, 1, 2, 3].map(i => (
                      <line key={i} x1={84 + i * 9} y1="158" x2={84 + i * 9} y2="170"
                        stroke="#4fd895" strokeWidth="0.7" opacity="0.8" />
                    ))}

                    {/* 中线（对称轴高光） */}
                    <line x1="100" y1="24" x2="100" y2="186" stroke="#9dffcd" strokeWidth="0.4" opacity="0.28" />

                    {/* 面具边缘铆钉 */}
                    {[
                      [52, 74], [148, 74], [48, 106], [152, 106], [58, 140], [142, 140], [78, 176], [122, 176],
                    ].map(([cx, cy], i) => (
                      <circle key={i} cx={cx} cy={cy} r="1.9"
                        fill="#0a2418" stroke="#7dffba" strokeWidth="0.7" opacity="0.9" />
                    ))}

                    {/* 侧边连接件（耳部） */}
                    <path d="M 44 78 Q 36 92 44 108" fill="none" stroke="#5effb0" strokeWidth="1.2" opacity="0.8" />
                    <path d="M 156 78 Q 164 92 156 108" fill="none" stroke="#5effb0" strokeWidth="1.2" opacity="0.8" />

                    {/* 内部辉光 */}
                    <ellipse cx="100" cy="105" rx="70" ry="86" fill="url(#maskGlow)" pointerEvents="none" />
                  </svg>
                </div>
              </div>
              {/* 水平扫描细纹理 */}
              <div className="ev-face-scanlines" />
              {/* 网格 */}
              <div className="ev-face-grid" />
              {/* 扫描带（上下移动）*/}
              <div className="ev-face-scanbar" />
              {/* 人脸检测框 + 关键点（核验阶段显示）*/}
              {step >= 1 && (
                <div className="ev-face-detect">
                  <span className="ev-detect-corner tl" />
                  <span className="ev-detect-corner tr" />
                  <span className="ev-detect-corner bl" />
                  <span className="ev-detect-corner br" />
                  <span className="ev-detect-label">FACE DETECTED</span>
                  {/* 关键点：左眼/右眼/鼻/嘴 */}
                  <span className="ev-detect-pt" style={{ left: '36%', top: '35%' }} />
                  <span className="ev-detect-pt" style={{ left: '62%', top: '35%' }} />
                  <span className="ev-detect-pt" style={{ left: '49%', top: '50%' }} />
                  <span className="ev-detect-pt" style={{ left: '47%', top: '62%' }} />
                </div>
              )}
              {/* 暗角 */}
              <div className="ev-face-vignette" />
              {/* 已废弃的线稿（保留结构占位，不渲染） */}
              <svg viewBox="0 0 200 240" className="ev-holo-svg ev-holo-svg-legacy" style={{ display: 'none' }}>
                <defs>
                  {/* 真实侧面人脸轮廓（朝右，基于解剖学比例：
                      头顶/后脑/额头/眉毛/眼窝/鼻梁/鼻尖/鼻底/人中/上下唇/唇下凹/下巴/颈部） */}
                  <path id="faceOutline" d="
                    M 100 20
                    C 115 20, 125 30, 128 45
                    C 130 55, 130 62, 128 68
                    L 126 72
                    C 128 75, 132 78, 136 82
                    L 142 88
                    C 145 92, 146 95, 144 98
                    L 138 102
                    C 136 104, 134 106, 134 108
                    L 132 110
                    C 134 112, 136 114, 136 116
                    C 136 118, 134 120, 132 122
                    L 130 124
                    C 132 126, 134 128, 134 130
                    C 134 133, 130 136, 126 138
                    L 122 142
                    C 118 148, 112 152, 105 156
                    L 92 162
                    C 85 166, 78 166, 72 160
                    L 62 152
                    C 56 146, 52 138, 50 128
                    C 48 118, 48 108, 50 96
                    C 52 82, 56 68, 62 54
                    C 68 40, 78 28, 88 22
                    C 92 20, 96 20, 100 20 Z
                  " />
                  <clipPath id="faceClip"><use href="#faceOutline" /></clipPath>
                  <linearGradient id="faceGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#64ffa0" stopOpacity="0.95" />
                    <stop offset="50%" stopColor="#50dca0" stopOpacity="0.85" />
                    <stop offset="100%" stopColor="#3e9b6e" stopOpacity="0.6" />
                  </linearGradient>
                </defs>

                {/* 人脸轮廓描边 */}
                <use href="#faceOutline" fill="none" stroke="rgba(100,255,160,0.5)" strokeWidth="0.6" />

                {/* 密集横线（在轮廓内）· 模拟 3D 深度扫描 */}
                <g clipPath="url(#faceClip)">
                  {Array.from({ length: 80 }).map((_, i) => {
                    const y = 14 + i * 2
                    // 扫描线波动：让每条横线长度略有不同，形成立体感
                    const opacity = 0.4 + Math.sin(i * 0.3) * 0.3 + 0.2
                    return (
                      <line key={i}
                        x1="40" y1={y} x2="160" y2={y}
                        stroke="url(#faceGrad)" strokeWidth="0.7"
                        opacity={opacity} />
                    )
                  })}
                  {/* 竖向扫描参考线（增强立体感） */}
                  {[70, 90, 110, 130].map((x, i) => (
                    <line key={`v${i}`} x1={x} y1="10" x2={x} y2="180"
                      stroke="rgba(100,255,160,0.15)" strokeWidth="0.3" />
                  ))}
                </g>

                {/* 数据标记点（红线连接小方块到人脸关键位置） */}
                {[
                  { x: 130, y: 70,  label: 'EYE',    lx: 170, ly: 60 },
                  { x: 142, y: 92,  label: 'NOSE',   lx: 175, ly: 95 },
                  { x: 134, y: 116, label: 'MOUTH',  lx: 170, ly: 130 },
                  { x: 122, y: 142, label: 'CHIN',   lx: 160, ly: 165 },
                  { x: 72,  y: 45,  label: 'CRANIA', lx: 25,  ly: 35 },
                  { x: 58,  y: 130, label: 'NECK',   lx: 20,  ly: 150 },
                ].map((p, i) => (
                  <g key={i}>
                    {/* 连接线 */}
                    <line x1={p.x} y1={p.y} x2={p.lx} y2={p.ly}
                      stroke="rgba(100,255,160,0.5)" strokeWidth="0.4" />
                    {/* 人脸关键点（小方块） */}
                    <rect x={p.x - 1.5} y={p.y - 1.5} width="3" height="3"
                      fill="#64ffa0" opacity="0.9">
                      <animate attributeName="opacity" values="0.5;1;0.5" dur={`${1.5 + i * 0.2}s`} repeatCount="indefinite" />
                    </rect>
                    {/* 外侧标记（小方块 + 文字） */}
                    <rect x={p.lx - 2} y={p.ly - 2} width="4" height="4"
                      fill="none" stroke="#64ffa0" strokeWidth="0.5" />
                    <text x={p.lx + (p.lx > 100 ? 5 : -5)} y={p.ly + 2}
                      fontSize="5" fill="rgba(100,255,160,0.7)"
                      fontFamily="monospace"
                      textAnchor={p.lx > 100 ? 'start' : 'end'}
                      letterSpacing="0.5">{p.label}</text>
                  </g>
                ))}

                {/* 左侧垂直刻度条 */}
                <g stroke="rgba(100,255,160,0.4)" strokeWidth="0.4">
                  {Array.from({ length: 17 }).map((_, i) => {
                    const y = 20 + i * 10
                    const len = i % 4 === 0 ? 6 : 3
                    return <line key={i} x1="8" y1={y} x2={8 + len} y2={y} />
                  })}
                </g>
                <text x="5" y="20" fontSize="5" fill="rgba(100,255,160,0.5)" fontFamily="monospace" textAnchor="end">160</text>
                <text x="5" y="100" fontSize="5" fill="rgba(100,255,160,0.5)" fontFamily="monospace" textAnchor="end">080</text>
                <text x="5" y="180" fontSize="5" fill="rgba(100,255,160,0.5)" fontFamily="monospace" textAnchor="end">000</text>

                {/* 右侧垂直刻度条 */}
                <g stroke="rgba(100,255,160,0.4)" strokeWidth="0.4">
                  {Array.from({ length: 17 }).map((_, i) => {
                    const y = 20 + i * 10
                    const len = i % 4 === 0 ? 6 : 3
                    return <line key={i} x1={192 - len} y1={y} x2="192" y2={y} />
                  })}
                </g>

                {/* 识别扫描线（从上到下扫过人脸） */}
                {step >= 1 && (
                  <g>
                    <line x1="30" y1="0" x2="170" y2="0" stroke="#64ffa0" strokeWidth="1.5" opacity="0.9">
                      <animate attributeName="y1" values="0;240;0" dur="3s" repeatCount="indefinite" />
                      <animate attributeName="y2" values="0;240;0" dur="3s" repeatCount="indefinite" />
                    </line>
                    {/* 扫描线下方渐变光晕 */}
                    <rect x="30" y="0" width="140" height="20" fill="url(#faceGrad)" opacity="0.3">
                      <animate attributeName="y" values="-20;220;-20" dur="3s" repeatCount="indefinite" />
                    </rect>
                  </g>
                )}
              </svg>

              {/* 角落坐标 */}
              <span className="ev-holo-corner ev-holo-corner-tl">YPR 0/0/0</span>
              <span className="ev-holo-corner ev-holo-corner-br">SCAN ACTIVE</span>
            </div>
            {/* 底部：MATCH % + 时间戳 */}
            <div className="ev-face-footer">
              <span className="ev-face-match">
                MATCH <span className="ev-face-match-val">{step >= 2 ? '99.4' : step >= 1 ? '87.2' : '00.0'}%</span>
              </span>
              <span className="ev-face-time">{clock}</span>
            </div>
            <div className="ev-holo-tag">DEEPSEEK</div>
          </section>
        </aside>

        {/* ═══ 中央列（第 3 列）— silk 玻璃环 + 用户身份 + 字幕 ═══ */}
        <main className="ev-col ev-col-center">
          {/* 用户身份（上下布局：头像 + ID + name + level） */}
          <div className={`ev-identity ${showIdentity ? 'ev-identity-show' : ''}`}>
            <div className="ev-avatar-ring">
              {userAvatarUrl ? (
                <img src={userAvatarUrl} alt={identityName} className="ev-avatar-img" />
              ) : emblemOverrideUrl ? (
                <img src={emblemOverrideUrl} alt="站点标志" className="ev-avatar-img" />
              ) : (
                <svg viewBox="0 0 100 100" className="ev-avatar-svg" aria-hidden="true">
                  <g fill="rgba(80,220,160,0.45)">
                    <circle cx="50" cy="36" r="14" />
                    <path d="M20 88 C20 66, 36 58, 50 58 C64 58, 80 66, 80 88 Z" />
                  </g>
                  <circle cx="50" cy="50" r="46" fill="none" stroke="rgba(80,220,160,0.4)" strokeWidth="1.5" />
                </svg>
              )}
              <span className="ev-avatar-pulse" />
            </div>
            <div className="ev-identity-text">
              <div className="ev-identity-id">{identityId}</div>
              <div className="ev-identity-name">{identityName}</div>
              <div className="ev-identity-level">ACCESS LEVEL · {accessLevel}</div>
            </div>
          </div>

          {/* 字幕（在 silk 下方） */}
          <div className="ev-caption-wrap">
            {cur && (
              <div key={cur.key} className="ev-caption">
                <span className="ev-caption-tag">{cur.key.toUpperCase()}</span>
                <span className="ev-caption-zh">{cur.zh}</span>
                <span className="ev-caption-en">{cur.en}</span>
                {cur.key === 's6' && (
                  <span className="ev-caption-name">{identityName}</span>
                )}
              </div>
            )}
          </div>

          {/* 底部进度条 + SKIP（在中央列底部） */}
          <div className="ev-center-bottom">
            <div className="ev-progress">
              <div className="ev-progress-track">
                <div className="ev-progress-bar" style={{ width: `${progress}%` }} />
              </div>
              <div className="ev-progress-meta">
                <span className="ev-progress-step">
                  {step < 0 ? 'INIT' : `${String(step + 1).padStart(2, '0')} / ${String(SCRIPT.length).padStart(2, '0')}`}
                </span>
                <span className="ev-progress-pct">{Math.round(progress)}%</span>
              </div>
            </div>
            <button className="ev-skip" onClick={handleSkip} type="button">
              SKIP <span className="ev-skip-hint">ESC</span>
            </button>
          </div>
        </main>

        {/* ═══ 右 2 栏（第 4 列）— GEOMETRY FRAME / KEYCHAIN ═══ */}
        <aside className="ev-col ev-col-r2">
          <section className="ev-panel ev-panel-geo">
            <div className="ev-panel-title">GEOMETRY FRAME</div>
            <div className="ev-geo-frame">
              {/* 老式履带拖拉机工程图纸线稿（白色线条 · 黑底） */}
              <svg viewBox="0 0 320 205" className="ev-geo-svg" preserveAspectRatio="xMidYMid meet">
                <g stroke="#e6f7ea" fill="none" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round">
                  {/* ── 履带总成 ── */}
                  <path d="M 36 150 L 286 150 Q 298 150 298 162 L 298 170 Q 298 186 282 186 L 48 186 Q 32 186 32 170 L 32 162 Q 32 150 36 150 Z" />
                  {/* 履带齿（底部） */}
                  {Array.from({ length: 26 }).map((_, i) => (
                    <line key={`t${i}`} x1={44 + i * 9.4} y1="186" x2={44 + i * 9.4} y2="191" strokeWidth="0.8" />
                  ))}
                  {/* 履带横向纹 */}
                  {[156, 161, 179].map((y, i) => (
                    <line key={`tr${i}`} x1="36" y1={y} x2="294" y2={y} strokeWidth="0.5" opacity="0.6" />
                  ))}

                  {/* 驱动轮（后） */}
                  <circle cx="60" cy="168" r="17" />
                  <circle cx="60" cy="168" r="11" />
                  <circle cx="60" cy="168" r="4.5" />
                  {Array.from({ length: 6 }).map((_, i) => {
                    const a = (i * Math.PI * 2) / 6
                    return <line key={`sp${i}`} x1={60 + Math.cos(a) * 5} y1={168 + Math.sin(a) * 5}
                      x2={60 + Math.cos(a) * 10} y2={168 + Math.sin(a) * 10} strokeWidth="0.7" />
                  })}
                  {/* 导向轮（前） */}
                  <circle cx="272" cy="168" r="14" />
                  <circle cx="272" cy="168" r="7" />
                  <circle cx="272" cy="168" r="3" />
                  {/* 负重轮 ×5 */}
                  {[98, 128, 158, 188, 218].map((cx, i) => (
                    <g key={`rw${i}`}>
                      <circle cx={cx} cy="174" r="10.5" />
                      <circle cx={cx} cy="174" r="4" />
                      <line x1={cx - 4} y1="174" x2={cx + 4} y2="174" strokeWidth="0.7" />
                      <line x1={cx} y1="170" x2={cx} y2="178" strokeWidth="0.7" />
                    </g>
                  ))}
                  {/* 悬挂弹簧 */}
                  {[113, 143, 173, 203].map((cx, i) => (
                    <path key={`spg${i}`} d={`M ${cx} 158 L ${cx} 168`} strokeWidth="0.6" opacity="0.7" />
                  ))}

                  {/* ── 车架 ── */}
                  <path d="M 34 150 L 300 150 L 300 136 L 34 136 Z" />
                  <line x1="34" y1="143" x2="300" y2="143" strokeWidth="0.5" opacity="0.5" />

                  {/* ── 发动机舱（车头）── */}
                  <rect x="42" y="64" width="108" height="72" rx="3" />
                  {/* 散热格栅 */}
                  <rect x="56" y="88" width="80" height="34" rx="2" strokeWidth="0.8" />
                  {Array.from({ length: 6 }).map((_, c) =>
                    Array.from({ length: 3 }).map((_, r) => (
                      <rect key={`g${c}-${r}`} x={59 + c * 13} y={92 + r * 10} width="9" height="7"
                        strokeWidth="0.55" opacity="0.85" />
                    ))
                  )}
                  {/* 车灯 */}
                  <circle cx="52" cy="76" r="4.5" />
                  <circle cx="52" cy="76" r="1.6" fill="#e6f7ea" />
                  {/* 前罩斜边 */}
                  <path d="M 42 64 L 34 78 L 34 120" strokeWidth="0.8" />

                  {/* ── 排气管 ── */}
                  <rect x="106" y="30" width="7" height="34" />
                  <ellipse cx="109.5" cy="29" rx="5" ry="2.4" />
                  {/* 烟囱 */}
                  <rect x="80" y="38" width="6" height="26" />
                  <ellipse cx="83" cy="37" rx="4.2" ry="2" />

                  {/* ── 驾驶室 ── */}
                  <path d="M 150 136 L 150 46 Q 150 40 158 40 L 266 40 Q 274 40 274 46 L 274 136 Z" />
                  {/* 车顶线 */}
                  <line x1="150" y1="46" x2="274" y2="46" strokeWidth="0.7" opacity="0.7" />
                  {/* 前窗 */}
                  <rect x="160" y="56" width="44" height="46" rx="2" />
                  {/* 后窗 */}
                  <rect x="212" y="56" width="46" height="46" rx="2" />
                  {/* 窗框分隔 */}
                  <line x1="204" y1="46" x2="204" y2="136" strokeWidth="0.7" />
                  {/* 车门扶手 */}
                  <line x1="186" y1="110" x2="200" y2="110" strokeWidth="0.8" />
                  {/* 车顶把手 */}
                  <path d="M 196 40 L 196 36 L 220 36 L 220 40" strokeWidth="0.7" />

                  {/* ── 牵引装置 ── */}
                  <path d="M 300 140 L 310 140 L 312 146 L 306 150 L 300 148" strokeWidth="0.8" />
                  <circle cx="308" cy="144" r="1.8" strokeWidth="0.7" />

                  {/* ── 标注引出线 ── */}
                  <line x1="274" y1="66" x2="296" y2="56" strokeWidth="0.5" opacity="0.75" />
                  <line x1="296" y1="56" x2="316" y2="56" strokeWidth="0.5" opacity="0.75" />
                  <line x1="150" y1="118" x2="120" y2="128" strokeWidth="0.5" opacity="0.55" />
                  <line x1="120" y1="128" x2="96" y2="128" strokeWidth="0.5" opacity="0.55" />
                  <line x1="292" y1="176" x2="306" y2="186" strokeWidth="0.5" opacity="0.7" />
                  <line x1="306" y1="186" x2="318" y2="186" strokeWidth="0.5" opacity="0.7" />

                  {/* ── 底部尺寸线 ── */}
                  <line x1="32" y1="197" x2="298" y2="197" strokeWidth="0.5" opacity="0.7" />
                  <line x1="32" y1="193" x2="32" y2="201" strokeWidth="0.5" opacity="0.7" />
                  <line x1="298" y1="193" x2="298" y2="201" strokeWidth="0.5" opacity="0.7" />

                  {/* ── 地面剖面 ── */}
                  <line x1="10" y1="202" x2="312" y2="202" strokeWidth="0.6" opacity="0.8" />
                  {Array.from({ length: 30 }).map((_, i) => (
                    <line key={`gr${i}`} x1={12 + i * 10} y1="202" x2={4 + i * 10} y2="209"
                      strokeWidth="0.45" opacity="0.55" />
                  ))}
                </g>

                {/* 文字标注（白色） */}
                <g fill="#e6f7ea" fontFamily="monospace" fontSize="4.6" letterSpacing="0.4">
                  <text x="297" y="54">CABIN ASSY.</text>
                  <text x="99" y="127">ENGINE BLOCK</text>
                  <text x="307" y="184">TRACK LINK</text>
                  <text x="158" y="196">L = 2650 mm</text>
                </g>
              </svg>
            </div>
            <div className="ev-geo-tag">MATCH 99.7%</div>
          </section>

          <section className="ev-panel ev-panel-intel-r">
            <div className="ev-panel-title">AVAILABLE INTEL</div>
            <div className="ev-intel-rows">
              <div className="ev-row"><span className="ev-k">SESSION</span><span className="ev-v">FREE-TIER</span></div>
              <div className="ev-row"><span className="ev-k">STORAGE</span><span className="ev-v">LOCAL</span></div>
              <div className="ev-row"><span className="ev-k">LAST SYNC</span><span className="ev-v">{new Date().toISOString().slice(0, 10)}</span></div>
            </div>
            <div className="ev-intel-bars">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="ev-intel-bar-row">
                  <span className="ev-intel-bar-label">{['PAGE', 'CACHE', 'VOICE', 'NODE', 'SYNC'][i]}</span>
                  <div className="ev-intel-bar-track">
                    <div className="ev-intel-bar-fill" style={{ width: `${[99.4, 88.7, 76.2, 95.1, 82.3][i]}%` }} />
                  </div>
                  <span className="ev-intel-bar-val">{[99.4, 88.7, 76.2, 95.1, 82.3][i]}%</span>
                </div>
              ))}
            </div>
          </section>

          <section className="ev-panel ev-panel-key">
            <div className="ev-panel-title">KEYCHAIN</div>
            <div className="ev-key-icon">🔐</div>
            <div className="ev-key-text">LOCAL VAULT</div>
            <div className="ev-key-text2">AES-256 SEALED</div>
          </section>
        </aside>

        {/* ═══ 右侧栏（第 5 列）— OPTICAL FEEDS ═══ */}
        <aside className="ev-col ev-col-r1">
          <section className="ev-panel ev-panel-feeds">
            <div className="ev-panel-title">OPTICAL FEEDS</div>
            <div className="ev-feeds-sub">ALL AVAILABLE INTEL</div>
            <div className="ev-feeds-sub2">VIZOR MODULE FEEDS · STRICTLY CONFIDENTIAL</div>
          </section>

          {/* NEURAL LINK */}
          <section className="ev-panel ev-panel-neural">
            <div className="ev-panel-title-sm">NEURAL LINK</div>
            <div className="ev-neural-graph">
              <svg viewBox="0 0 180 60">
                {Array.from({ length: 24 }).map((_, i) => {
                  const x = i * 7.5 + 5
                  const h = 10 + Math.sin(i * 0.6) * 20 + Math.random() * 5
                  return (
                    <line key={i} x1={x} y1="55" x2={x} y2={55 - h}
                      stroke="rgba(80,220,160,0.7)" strokeWidth="1.5">
                      <animate attributeName="y2" values={`${55 - h};${55 - h * 0.4};${55 - h}`}
                        dur={`${1 + i * 0.05}s`} repeatCount="indefinite" />
                    </line>
                  )
                })}
              </svg>
            </div>
            <div className="ev-neural-meta">SYNCED · 24 CHANNELS</div>
          </section>

          {/* TOOL REGISTRY */}
          <section className="ev-panel ev-panel-tools">
            <div className="ev-panel-title-sm">TOOL REGISTRY</div>
            <div className="ev-tools-list">
              {['voice.channel', 'image.render', 'web.fetch', 'memory.store', 'tool.registry', 'agent.coop', 'sys.diag'].map((t, i) => (
                <div key={i} className="ev-tool-row">
                  <span className="ev-tool-name">{t}</span>
                  <span className="ev-tool-status">OK</span>
                </div>
              ))}
            </div>
            <div className="ev-tools-meta">24 LOADED</div>
          </section>

          {/* MEMORY VAULT */}
          <section className="ev-panel ev-panel-memory">
            <div className="ev-panel-title-sm">MEMORY VAULT</div>
            <div className="ev-memory-rows">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="ev-memory-row">
                  <span className="ev-memory-addr">0x{(0xA000 + i * 0x100).toString(16).toUpperCase()}</span>
                  <span className="ev-memory-data">{Array.from({ length: 8 }).map(() => Math.floor(Math.random() * 16).toString(16).toUpperCase()).join(' ')}</span>
                </div>
              ))}
            </div>
          </section>

          {/* VOICE CHANNEL */}
          <section className="ev-panel ev-panel-voice">
            <div className="ev-panel-title-sm">VOICE CHANNEL</div>
            <div className="ev-voice-wave">
              <svg viewBox="0 0 180 50">
                <path
                  d={Array.from({ length: 60 }).map((_, i) => {
                    const x = i * 3
                    const y = 25 + Math.sin(i * 0.3) * 12 * Math.sin(i * 0.05)
                    return `${i === 0 ? 'M' : 'L'} ${x} ${y}`
                  }).join(' ')}
                  fill="none" stroke="#64ffa0" strokeWidth="1.2">
                  <animate attributeName="stroke-opacity" values="0.5;1;0.5" dur="1.8s" repeatCount="indefinite" />
                </path>
              </svg>
            </div>
            <div className="ev-voice-meta">48 kHz · STEREO</div>
          </section>
        </aside>

        {/* ═══ 底部时钟（左下角） ═══ */}
        <div className="ev-clock">{clock}</div>

        {/* ═══ 角标 HUD 装饰 ═══ */}
        <div className="ev-corner ev-corner-tl" />
        <div className="ev-corner ev-corner-tr" />
        <div className="ev-corner ev-corner-bl" />
        <div className="ev-corner ev-corner-br" />
      </div>
    </div>
  )
}
