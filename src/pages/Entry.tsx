import { useEffect, useMemo, useRef, useState } from 'react'
import type { User } from '../types'
import { avatarUrl } from '../fileStore'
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

          {/* CORE LOCATION · 全息地球 + 定位点闪烁 */}
          <section className="ev-panel ev-panel-loc">
            <div className="ev-panel-title">CORE LOCATION</div>
            <div className="ev-loc-map">
              <svg viewBox="0 0 200 200" className="ev-globe-svg">
                <defs>
                  <radialGradient id="globeGlow" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="rgba(100,255,160,0.15)" />
                    <stop offset="70%" stopColor="rgba(80,220,160,0.04)" />
                    <stop offset="100%" stopColor="transparent" />
                  </radialGradient>
                  <clipPath id="globeClip"><circle cx="100" cy="100" r="80" /></clipPath>
                </defs>
                {/* 外层光晕 */}
                <circle cx="100" cy="100" r="95" fill="url(#globeGlow)" />
                {/* 球体外框 */}
                <circle cx="100" cy="100" r="80" fill="none" stroke="rgba(100,255,160,0.6)" strokeWidth="1" />
                {/* 轨道环（倾斜） */}
                <ellipse cx="100" cy="100" rx="100" ry="20" fill="none" stroke="rgba(80,220,160,0.25)" strokeWidth="0.5" transform="rotate(-20 100 100)" />
                <ellipse cx="100" cy="100" rx="100" ry="20" fill="none" stroke="rgba(80,220,160,0.18)" strokeWidth="0.5" transform="rotate(20 100 100)" />

                {/* 经纬线（在球体 clip 内） */}
                <g clipPath="url(#globeClip)">
                  {/* 纬线（水平） */}
                  {[-60, -30, 0, 30, 60].map((lat, i) => {
                    const y = 100 - lat * 0.9
                    const ry = Math.sqrt(Math.max(0, 80 * 80 - lat * lat * 0.81))
                    return (
                      <ellipse key={`lat${i}`} cx="100" cy={y} rx={ry} ry={Math.max(1, ry * 0.18)}
                        fill="none" stroke="rgba(80,220,160,0.35)" strokeWidth="0.5" />
                    )
                  })}
                  {/* 经线（垂直，旋转动画模拟自转） */}
                  <g>
                    <animateTransform attributeName="transform" type="rotate"
                      from="0 100 100" to="360 100 100" dur="24s" repeatCount="indefinite" />
                    {[0, 30, 60, 90, 120, 150].map((lon, i) => (
                      <ellipse key={`lon${i}`} cx="100" cy="100"
                        rx={Math.abs(Math.cos(lon * Math.PI / 180)) * 80} ry="80"
                        fill="none" stroke="rgba(80,220,160,0.3)" strokeWidth="0.5"
                        transform={`rotate(${lon} 100 100)`} />
                    ))}
                    {/* 大陆轮廓（简化示意多边形） */}
                    <path d="M 70 70 L 90 65 L 110 72 L 125 70 L 140 80 L 130 90 L 115 95 L 95 92 L 80 85 Z"
                      fill="rgba(80,220,160,0.15)" stroke="rgba(100,255,160,0.4)" strokeWidth="0.6" />
                    <path d="M 60 110 L 80 105 L 100 115 L 95 130 L 75 135 L 60 125 Z"
                      fill="rgba(80,220,160,0.12)" stroke="rgba(100,255,160,0.3)" strokeWidth="0.6" />
                    <path d="M 130 120 L 145 115 L 155 125 L 145 140 L 130 135 Z"
                      fill="rgba(80,220,160,0.1)" stroke="rgba(100,255,160,0.3)" strokeWidth="0.6" />
                  </g>
                </g>

                {/* 定位点（中国位置 · 闪烁脉冲） */}
                <g transform="translate(135, 90)">
                  {/* 脉冲外圈 */}
                  <circle r="4" fill="none" stroke="#64ffa0" strokeWidth="1" opacity="0.9">
                    <animate attributeName="r" values="4;18;4" dur="2s" repeatCount="indefinite" />
                    <animate attributeName="opacity" values="0.9;0;0.9" dur="2s" repeatCount="indefinite" />
                  </circle>
                  <circle r="4" fill="none" stroke="#64ffa0" strokeWidth="0.8" opacity="0.7">
                    <animate attributeName="r" values="4;14;4" dur="2s" begin="0.6s" repeatCount="indefinite" />
                    <animate attributeName="opacity" values="0.7;0;0.7" dur="2s" begin="0.6s" repeatCount="indefinite" />
                  </circle>
                  {/* 中心点 */}
                  <circle r="3" fill="#64ffa0">
                    <animate attributeName="r" values="3;4;3" dur="1s" repeatCount="indefinite" />
                  </circle>
                  {/* 十字准星 */}
                  <line x1="-8" y1="0" x2="8" y2="0" stroke="#64ffa0" strokeWidth="0.5" opacity="0.6" />
                  <line x1="0" y1="-8" x2="0" y2="8" stroke="#64ffa0" strokeWidth="0.5" opacity="0.6" />
                  {/* 定位线（连接到标签） */}
                  <line x1="6" y1="-6" x2="20" y2="-20" stroke="#64ffa0" strokeWidth="0.5" opacity="0.5" />
                  <text x="22" y="-22" fontSize="7" fill="#64ffa0" fontFamily="monospace" letterSpacing="0.5">LOCKED</text>
                </g>

                {/* 扫描线（球面扫过） */}
                <line x1="20" y1="100" x2="180" y2="100" stroke="rgba(100,255,160,0.3)" strokeWidth="0.5">
                  <animateTransform attributeName="transform" type="rotate"
                    from="0 100 100" to="360 100 100" dur="6s" repeatCount="indefinite" />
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
              {/* 侧面人脸线框（严格按图2：朝右侧面轮廓，密集横线组成） */}
              <svg viewBox="0 0 200 240" className="ev-holo-svg">
                <defs>
                  {/* 侧面人脸轮廓（朝右，包含额头/鼻梁/鼻尖/上下唇/下巴/颈部） */}
                  <path id="faceOutline" d="
                    M 100 18
                    C 120 22, 128 38, 130 58
                    C 132 70, 138 78, 142 88
                    C 144 94, 142 98, 138 100
                    C 136 102, 134 104, 134 108
                    C 134 112, 138 114, 138 118
                    C 138 122, 132 124, 130 128
                    C 128 134, 124 140, 118 146
                    C 110 154, 100 158, 90 160
                    L 70 168
                    C 60 162, 54 152, 52 138
                    C 50 122, 52 108, 54 96
                    C 56 78, 60 60, 70 42
                    C 78 26, 90 16, 100 18 Z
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
                  { x: 132, y: 75,  label: 'EYE',    lx: 165, ly: 65 },
                  { x: 140, y: 95,  label: 'NOSE',   lx: 170, ly: 100 },
                  { x: 134, y: 115, label: 'MOUTH',  lx: 165, ly: 135 },
                  { x: 118, y: 145, label: 'CHIN',   lx: 155, ly: 170 },
                  { x: 70,  y: 50,  label: 'CRANIA', lx: 25,  ly: 40 },
                  { x: 60,  y: 120, label: 'NECK',   lx: 20,  ly: 140 },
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
              {/* 几何图形扫描（旋转的多边形） */}
              <svg viewBox="0 0 200 200" className="ev-geo-svg">
                <g transform="translate(100,100)">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <polygon key={i}
                      points="0,-60 52,-30 52,30 0,60 -52,30 -52,-30"
                      fill="none"
                      stroke={i === 0 ? '#64ffa0' : 'rgba(80,220,160,0.4)'}
                      strokeWidth={i === 0 ? 1.2 : 0.6}
                      transform={`rotate(${i * 30}) scale(${1 - i * 0.2})`}>
                      <animateTransform attributeName="transform" type="rotate"
                        values={`${i * 30} ${0} ${0};${i * 30 + 360} ${0} ${0}`}
                        dur={`${8 + i * 2}s`} repeatCount="indefinite" />
                    </polygon>
                  ))}
                  {/* 中心点 */}
                  <circle r="4" fill="#64ffa0">
                    <animate attributeName="r" values="4;6;4" dur="2s" repeatCount="indefinite" />
                  </circle>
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
