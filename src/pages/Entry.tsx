import { useEffect, useMemo, useRef, useState } from 'react'
import type { User } from '../types'
import { avatarUrl } from '../fileStore'
import './Entry.css'

interface EntryProps {
  user: User | null
  settings?: Record<string, any>
  onEnter: () => void
}

/* 七句简报字幕（vizor-dsh-suite mission briefing 节奏，本地化为百工语境）
   s0 安全校验 → s1 身份核验 → s2 访问授权 → s3 节点上线(绑定国家) → s4 核心交接 → s5 进入集群网络 → s6 欢迎 */
interface Line {
  key: string
  zh: string
  en: string
  hold: number
  state: 'idle' | 'thinking' | 'speaking' | 'reading'
  showIdentity?: boolean   // 此句触发时显示 ID + 头像
}

const SPEED = 1
const ms = (base: number) => Math.round(base / SPEED)

export default function Entry({ user, settings, onEnter }: EntryProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const [silkReady, setSilkReady] = useState(false)
  const [step, setStep] = useState(-1)          // -1 = 预备
  const [skipped, setSkipped] = useState(false)
  const timersRef = useRef<number[]>([])
  const onEnterRef = useRef(onEnter)
  onEnterRef.current = onEnter

  const identityName = user?.name ?? '访客'
  const identityId = user?.id ?? 'BG-GUEST'
  const accessLevel = user?.role === 'admin' ? '管理员' : user ? '成员' : '访客'
  const userAvatarUrl = user?.avatar ? avatarUrl(user.avatar) : null
  const emblemOverrideUrl = settings?.emblem_override ? avatarUrl(settings.emblem_override) : null
  const boundCountry = user?.country?.trim() || '未绑定'

  /* ── 脚本：节点上线取用户绑定国家；s5 改成"进入集群网络" ── */
  const SCRIPT: Line[] = useMemo(() => ([
    { key: 's0', zh: '安全校验中',     en: 'SECURITY CHECK',           hold: 1100, state: 'thinking' },
    { key: 's1', zh: '身份核验中',     en: 'VERIFYING IDENTITY',       hold: 1100, state: 'thinking', showIdentity: true },
    { key: 's2', zh: '访问已授权',     en: 'ACCESS GRANTED',           hold: 900,  state: 'speaking' },
    { key: 's3', zh: `节点上线 · ${boundCountry}`, en: `NODE ONLINE · ${boundCountry.toUpperCase()}`, hold: 1000, state: 'reading' },
    { key: 's4', zh: '核心交接完成',   en: 'CORE HANDOVER COMPLETE',   hold: 1000, state: 'speaking' },
    { key: 's5', zh: '进入集群网络',   en: 'ENTERING CLUSTER NETWORK', hold: 1000, state: 'speaking' },
    { key: 's6', zh: '欢迎回来',       en: 'WELCOME BACK',             hold: 1400, state: 'idle', showIdentity: true },
  ]), [boundCountry])

  /* ── 1) iframe 加载完成 → 打开 silk 全部功能（HUD/动画/鼠标交互） ── */
  useEffect(() => {
    const iframe = iframeRef.current
    if (!iframe) return
    const onLoad = () => {
      try {
        const doc = iframe.contentDocument
        if (doc) {
          // 只调整底色匹配百工，**不再隐藏 silk 自带 HUD/侧边功能**
          const style = doc.createElement('style')
          style.textContent = `html, body { background: #050a08 !important; }`
          doc.head?.appendChild(style)
        }
      } catch {}
      setSilkReady(true)
      // 初始握手：深色 obsidian + HUD 打开 + 启用所有动效
      send({ grade: 'obsidian', gain: 1.5, hud: true, state: 'idle', alive: true, reading: false })
    }
    iframe.addEventListener('load', onLoad)
    return () => iframe.removeEventListener('load', onLoad)
  }, [])

  /* ── 2) 给 silk iframe 发消息的 helper ── */
  const send = (msg: Record<string, any>) => {
    try {
      iframeRef.current?.contentWindow?.postMessage({ type: 'vizor-silk', ...msg }, '*')
    } catch {}
  }

  /* ── 3) silk iframe 现在自己接收鼠标事件（pointer-events: auto），
        hover HUD / 扫描 / 拖拽 / 滚轮 / 陀螺 / 矩阵 全部 silk 内部处理。
        不再需要 root 转发。 ── */

  /* ── 4) 时间轴：按 SCRIPT 逐句播放 + 触发 silk 动效 ── */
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

    const doneT = window.setTimeout(() => {
      onEnterRef.current()
    }, ms(acc + 400))
    timers.push(doneT)

    return () => {
      timers.forEach(t => clearTimeout(t))
      timers.length = 0
    }
  }, [silkReady, skipped, SCRIPT])

  /* ── 5) SKIP ── */
  const handleSkip = () => {
    if (skipped) return
    setSkipped(true)
    timersRef.current.forEach(t => clearTimeout(t))
    timersRef.current.length = 0
    onEnterRef.current()
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleSkip()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const cur = step >= 0 ? SCRIPT[step] : null
  const showIdentity = cur?.showIdentity
  const progress = step < 0 ? 0 : ((step + 1) / SCRIPT.length) * 100

  return (
    <div className="entry-vizor-root">
      {/* ── 视觉核心：silk.html 莫比乌斯玻璃环（自带 HUD/侧边功能全部开启） ── */}
      <iframe
        ref={iframeRef}
        src="/entry-vizor.html"
        className="entry-vizor-iframe"
        title="VIZOR Silk Core"
        allow="accelerometer; autoplay"
      />

      {/* ── HUD 覆盖层：mission briefing ── */}
      <div className="entry-vizor-hud">
        {/* 顶栏 */}
        <header className="ev-top">
          <div className="ev-brand">
            <span className="ev-brand-mark" />
            <span className="ev-brand-text">BAIGONG FORUM</span>
          </div>
          <div className="ev-meta">
            <span className="ev-meta-tag">OPERATION</span>
            <span className="ev-meta-val">BAIGONG NETWORK</span>
          </div>
        </header>

        {/* 中央：用户头像 + ID（上下布局） */}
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

        {/* 中部字幕：当前句 */}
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

        {/* 底部：进度条 + SKIP */}
        <footer className="ev-bottom">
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
        </footer>

        {/* 角标 HUD 装饰 */}
        <div className="ev-corner ev-corner-tl" />
        <div className="ev-corner ev-corner-tr" />
        <div className="ev-corner ev-corner-bl" />
        <div className="ev-corner ev-corner-br" />
      </div>
    </div>
  )
}
