import { useEffect, useRef } from 'react'
import type { User } from '../types'
import { avatarUrl } from '../fileStore'
import './Entry.css'

interface EntryProps {
  user: User | null
  settings?: Record<string, any>
  onEnter: () => void
}

interface Step {
  badge: string
  progress: number
  zh: string
  en: string
  log: string
  logEn: string
  hold: number
  action?: 'grant' | 'confirm'
  btnZh?: string
  btnEn?: string
  assembleLogo?: boolean
  hex?: boolean
  reticle?: boolean
}

/* 五步脚本：与参考片语义一致，文案已本地化到百工语境 */
const STEPS: Step[] = [
  {
    badge: 'REQUEST', progress: 0.28,
    zh: '需要访问许可', en: 'REQUESTING ACCESS PERMISSION',
    log: '等待访问许可', logEn: 'WAITING FOR PERMISSION',
    hold: 1000, action: 'grant', btnZh: '授予访问权限', btnEn: 'GRANT ACCESS',
  },
  {
    badge: 'CONFIRM', progress: 0.46,
    zh: '身份资料确认中', en: 'VERIFYING IDENTITY PROFILE',
    log: '核验身份档案', logEn: 'VERIFYING IDENTITY RECORD',
    hold: 1100, action: 'confirm', btnZh: '确认身份', btnEn: 'CONFIRM IDENTITY',
  },
  {
    badge: 'PROFILE', progress: 0.6,
    zh: '档案读取完毕', en: 'PROFILE FULLY RETRIEVED',
    log: '档案读取完毕', logEn: 'PROFILE RETRIEVED',
    hold: 1200, assembleLogo: true,
  },
  {
    badge: 'ACCESS', progress: 0.76,
    zh: '接收访问需求', en: 'RECEIVING ACCESS REQUIREMENTS',
    log: '加载社区数据', logEn: 'LOADING COMMUNITY DATA',
    hold: 1200, hex: true,
  },
  {
    badge: 'VERIFY', progress: 0.92,
    zh: '核验通过', en: 'ACCESS VERIFIED',
    log: '核验通过', logEn: 'VERIFICATION PASSED',
    hold: 1600, reticle: true,
  },
]

const SPEED = 1
const ms = (base: number) => Math.round(base / SPEED)

/* ── 齿轮图标 ─────────────────────────────────────────────────────────
   黑金风格：中心圆 + 8 齿 + 4 辐条 + 外圈环。颜色 currentColor 由 CSS 控制。
   若管理员在后台上传了自定义齿轮图 (settings.emblem_override = "file:<id>")，
   自动以圆形裁切的 <img> 渲染替代 SVG。 */
function GearIcon({
  className,
  overrideUrl,
  title,
}: {
  className?: string
  overrideUrl?: string | null
  title?: string
}) {
  if (overrideUrl) {
    return (
      <img
        className={className}
        src={overrideUrl}
        alt={title || '站点标志'}
        title={title}
        style={{ objectFit: 'cover', borderRadius: '50%', display: 'block' }}
      />
    )
  }
  return (
    <svg className={className} viewBox="0 0 100 100" aria-hidden="true">
      <g fill="currentColor">
        {/* 外圈环 */}
        <circle cx="50" cy="50" r="38" fill="none" stroke="currentColor" strokeWidth="3" />
        {/* 8 齿 */}
        {Array.from({ length: 8 }).map((_, i) => {
          const a = (i / 8) * 2 * Math.PI - Math.PI / 2
          const x1 = 50 + Math.cos(a) * 42
          const y1 = 50 + Math.sin(a) * 42
          return <rect key={i} x={x1 - 3} y={y1 - 3} width="6" height="16" transform={`rotate(${(i / 8) * 360} ${x1} ${y1 - 8})`} />
        })}
        {/* 辐条 */}
        <rect x="48.5" y="14" width="3" height="72" />
        <rect x="14" y="48.5" width="72" height="3" />
        {/* 中心圆 */}
        <circle cx="50" cy="50" r="12" fill="none" stroke="currentColor" strokeWidth="2.5" />
        <circle cx="50" cy="50" r="4" />
      </g>
    </svg>
  )
}

/* ── 用户头像 / 灰色人型占位 ──────────────────────────────────────── */
function AvatarOrPlaceholder({
  avatar,
  className,
  title,
}: {
  avatar?: string
  className?: string
  title?: string
}) {
  const src = avatarUrl(avatar)
  if (src) {
    return (
      <img
        className={className}
        src={src}
        alt={title || '用户头像'}
        title={title}
        style={{ objectFit: 'cover', borderRadius: '50%', display: 'block' }}
      />
    )
  }
  // 灰色人型占位：圆头 + 肩膀 + 躯干，黑金主题下协调
  return (
    <svg className={className} viewBox="0 0 100 100" aria-hidden="true">
      <g fill="#6a6864">
        <circle cx="50" cy="36" r="14" />
        <path d="M20 88 C20 66, 36 58, 50 58 C64 58, 80 66, 80 88 Z" />
      </g>
      <circle cx="50" cy="50" r="46" fill="none" stroke="#3a3a36" strokeWidth="2" />
    </svg>
  )
}

export default function Entry({ user, settings, onEnter }: EntryProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  /* onEnter 由 App 以 inline 箭头传入，引用每次渲染都变；用 ref 稳定它，
     避免 effect 依赖变化导致动画反复重启。 */
  const onEnterRef = useRef(onEnter)
  onEnterRef.current = onEnter

  const identityName = user?.name ?? '访客'
  const identityId = user?.id ?? 'BG-GUEST'
  const accessLevel = user?.role === 'admin' ? '管理员' : user ? '成员' : '访客'
  const emblemOverrideUrl = settings?.emblem_override ? avatarUrl(settings.emblem_override) : null

  /* ── 音频层：开场音效 + 中文配音 ──
     1) 开场立即：sub-bass 扫频 → cyber blip → 三连哔（纯合成）
     2) STEP 0 (REQUEST) 时读："欢迎访问 baigong forum"
     3) STEP 2 (PROFILE/档案读取完毕) 时读："欢迎你，工程师"
     浏览器自动播放策略：必须等用户交互后才能 start AudioContext/speak，
     所以首次 pointerdown/keydown 时强制解锁一次。 */
  useEffect(() => {
    let _ac: AudioContext | null = null
    let started = false

    const ensureUnlocked = () => {
      try {
        const AC = (window as any).AudioContext || (window as any).webkitAudioContext
        if (!AC) return
        if (!_ac) { _ac = new AC() }
        void (_ac as AudioContext).resume()
      } catch {}
      // 同时 resume ambient 的 AudioContext（如果已启动）
      try {
        const ambientAC = (ambient as any)?.ac as AudioContext | undefined
        if (ambientAC && ambientAC.state === 'suspended') void ambientAC.resume()
      } catch {}
      try {
        if ('speechSynthesis' in window) {
          window.speechSynthesis.cancel()
          const u = new SpeechSynthesisUtterance(''); u.volume = 0
          window.speechSynthesis.speak(u)
        }
      } catch {}
    }

    const playSfx = () => {
      if (started) return
      started = true
      let ac: AudioContext
      try {
        const AC = (window as any).AudioContext || (window as any).webkitAudioContext
        if (!AC) return
        ac = new AC()
        _ac = ac
        void ac.resume()
      } catch { return }

      const master = ac.createGain()
      master.gain.value = 0.0001
      master.connect(ac.destination)
      const now = ac.currentTime

      // 1) 低沉 sub-bass 扫频
      const osc = ac.createOscillator()
      const oscGain = ac.createGain()
      const lp = ac.createBiquadFilter()
      osc.type = 'sawtooth'
      osc.frequency.setValueAtTime(44, now)
      osc.frequency.exponentialRampToValueAtTime(14, now + 0.32)
      oscGain.gain.setValueAtTime(0.0001, now)
      oscGain.gain.exponentialRampToValueAtTime(0.22, now + 0.05)
      oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36)
      lp.type = 'lowpass'; lp.frequency.value = 200
      osc.connect(lp).connect(oscGain).connect(master)
      osc.start(now); osc.stop(now + 0.4)

      // 2) cyber blip
      const blip = ac.createOscillator()
      const blipG = ac.createGain()
      blip.type = 'square'
      blip.frequency.setValueAtTime(740, now + 0.42)
      blip.frequency.exponentialRampToValueAtTime(1980, now + 0.58)
      blipG.gain.setValueAtTime(0.0001, now + 0.42)
      blipG.gain.exponentialRampToValueAtTime(0.08, now + 0.46)
      blipG.gain.exponentialRampToValueAtTime(0.0001, now + 0.66)
      blip.connect(blipG).connect(master)
      blip.start(now + 0.42); blip.stop(now + 0.68)

      // 3) 三连短哔
      for (let i = 0; i < 3; i++) {
        const t = now + 0.72 + i * 0.10
        const tick = ac.createOscillator()
        const tickG = ac.createGain()
        tick.type = 'triangle'
        tick.frequency.setValueAtTime(1320, t)
        tickG.gain.setValueAtTime(0.0001, t)
        tickG.gain.exponentialRampToValueAtTime(0.16, t + 0.008)
        tickG.gain.exponentialRampToValueAtTime(0.0001, t + 0.06)
        tick.connect(tickG).connect(master)
        tick.start(t); tick.stop(t + 0.07)
      }

      master.gain.setValueAtTime(0.0001, now)
      master.gain.exponentialRampToValueAtTime(0.8, now + 0.06)
      setTimeout(() => {
        try { master.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.6) } catch {}
      }, 5500)
    }

    const unlock = () => {
      ensureUnlocked()
      playSfx()
    }
    void unlock  // 保留作为 ensureUnlocked + playSfx 的合并入口，方便未来扩展

    playSfx()
    const w = window as any
    const onDown1 = () => { ensureUnlocked(); playSfx(); w.removeEventListener('pointerdown', onDown1); w.removeEventListener('keydown', onDown2) }
    const onDown2 = () => { ensureUnlocked(); playSfx(); w.removeEventListener('pointerdown', onDown1); w.removeEventListener('keydown', onDown2) }
    w.addEventListener('pointerdown', onDown1)
    w.addEventListener('keydown', onDown2)

    w.__entrySpeak = (text: string) => {
      try {
        ensureUnlocked()
        // ── 1) speechSynthesis 读内容 ──
        try { window.speechSynthesis?.cancel() } catch {}
        const u = new SpeechSynthesisUtterance(text)
        u.lang = 'zh-CN'
        u.pitch = 0.90; u.rate = 0.92; u.volume = 1
        const voices = window.speechSynthesis?.getVoices?.() ?? []
        const zhMale = voices.find(v => /zh(-|_)?CN/i.test(v.lang) && /male|yunjian|huihui|kangkang|doubao/i.test(v.name + v.voiceURI))
        const zhAny  = voices.find(v => /zh(-|_)?CN/i.test(v.lang))
        u.voice = zhMale || zhAny || null
        window.speechSynthesis?.speak(u)

        // ── 2) 叠加说话期间的 boost（click 序列 + 电流 pulse + AM 增强）──
        triggerSpeakBoost(text.length * 120 + 800)
      } catch {}
    }

    /* ═══════════════════════════════════════════════════════════════
       持续 ambient cyber 音层（组件挂载即启动，永不间断直到卸载）
       + 说话期间临时 boost（click 序列 + 加强电流感）
       ═══════════════════════════════════════════════════════════════ */
    let ambient: { ac: AudioContext; master: GainNode; noiseG: GainNode; amG: GainNode; stop: () => void } | null = null

    const startAmbient = () => {
      try {
        if (ambient) return
        const AC = (window as any).AudioContext || (window as any).webkitAudioContext
        if (!AC) return
        const ac: AudioContext = new AC()
        void ac.resume()
        const now = ac.currentTime

        const master = ac.createGain()
        master.gain.setValueAtTime(0.0001, now)
        master.gain.exponentialRampToValueAtTime(0.35, now + 0.4)  // 渐入 0.4s
        master.connect(ac.destination)

        // A) 50Hz 方波电流 hum（变压器嗡鸣，持续循环）
        const hum = ac.createOscillator(); hum.type = 'square'; hum.frequency.value = 50
        const humG = ac.createGain(); humG.gain.value = 0.035
        hum.connect(humG).connect(master); hum.start(now)

        // B) pink noise 机械摩擦底噪（循环播放）
        const bufLen = 3 * ac.sampleRate
        const noiseBuf = ac.createBuffer(1, bufLen, ac.sampleRate)
        const nd = noiseBuf.getChannelData(0)
        let lastOut = 0
        for (let i = 0; i < bufLen; i++) {
          const white = Math.random() * 2 - 1
          lastOut = (lastOut + 0.02 * white) / 1.02
          nd[i] = lastOut * 3.5
        }
        const noise = ac.createBufferSource(); noise.buffer = noiseBuf; noise.loop = true
        const noiseLP = ac.createBiquadFilter(); noiseLP.type = 'lowpass'; noiseLP.frequency.value = 3800
        const noiseG = ac.createGain(); noiseG.gain.value = 0.022
        noise.connect(noiseLP).connect(noiseG).connect(master); noise.start(now)

        // C) 持续 AM 颤音（17Hz 机械感，永不停止）
        const am = ac.createOscillator(); am.type = 'sine'; am.frequency.value = 17
        const amG = ac.createGain(); amG.gain.value = 0.010
        am.connect(amG).connect(noiseG.gain)
        am.start(now)

        ambient = {
          ac, master, noiseG, amG,
          stop: () => {
            try { master.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.6) } catch {}
            setTimeout(() => {
              try { hum.stop(); noise.stop(); am.stop() } catch {}
              try { ac.close() } catch {}
            }, 700)
          }
        }
      } catch { /* 静默失败 */ }
    }

    const triggerSpeakBoost = (durMs: number) => {
      try {
        if (!ambient) { startAmbient(); if (!ambient) return }
        const { ac, master, noiseG, amG } = ambient
        const now = ac.currentTime
        const durSec = durMs / 1000

        // 1) master 临时从 0.35 提升到 0.7（说话时效果层更明显）
        master.gain.cancelScheduledValues(now)
        master.gain.setValueAtTime(master.gain.value, now)
        master.gain.linearRampToValueAtTime(0.70, now + 0.05)
        master.gain.setValueAtTime(0.70, now + durSec - 0.3)
        master.gain.linearRampToValueAtTime(0.35, now + durSec + 0.1)

        // 2) AM 从 17Hz 加强到 22Hz（更紧张）
        amG.gain.setValueAtTime(0.010, now)
        amG.gain.linearRampToValueAtTime(0.020, now + 0.1)
        amG.gain.setValueAtTime(0.020, now + durSec - 0.3)
        amG.gain.linearRampToValueAtTime(0.010, now + durSec + 0.1)

        // 3) 高频 click 序列（继电器咔哒，说话期间出现）
        const clickOsc = ac.createOscillator(); clickOsc.type = 'square'; clickOsc.frequency.value = 3200
        const clickG = ac.createGain(); clickG.gain.value = 0
        clickOsc.connect(clickG).connect(master); clickOsc.start(now)
        let t = now + 0.06
        const clicks = Math.min(40, Math.floor(durSec / 0.25))
        for (let i = 0; i < clicks; i++) {
          const jitter = (Math.random() - 0.5) * 0.05
          clickG.gain.setValueAtTime(0.0001, t + jitter)
          clickG.gain.exponentialRampToValueAtTime(0.12, t + jitter + 0.005)
          clickG.gain.exponentialRampToValueAtTime(0.0001, t + jitter + 0.022)
          t += 0.25
        }
        clickOsc.stop(now + durSec + 0.2)

        // 4) 电流 pulse（从低频扫到高频，营造紧张感）
        const pulse = ac.createOscillator(); pulse.type = 'sine'
        pulse.frequency.setValueAtTime(0.5, now)
        pulse.frequency.exponentialRampToValueAtTime(4.0, now + durSec)
        const pulseG = ac.createGain(); pulseG.gain.value = 0.018
        pulse.connect(pulseG).connect(noiseG.gain)
        pulse.start(now); pulse.stop(now + durSec + 0.2)

        // 5) 轻微电压跌落感（sub-bass click 一次）
        const kick = ac.createOscillator(); kick.type = 'sawtooth'
        kick.frequency.setValueAtTime(60, now)
        kick.frequency.exponentialRampToValueAtTime(16, now + 0.12)
        const kickG = ac.createGain(); kickG.gain.setValueAtTime(0.14, now)
        kickG.gain.exponentialRampToValueAtTime(0.0001, now + 0.18)
        kick.connect(kickG).connect(master)
        kick.start(now); kick.stop(now + 0.2)
      } catch { /* 静默失败 */ }
    }

    // 立即启动持续 ambient（组件挂载就有声音，永不间断）
    startAmbient()

    return () => {
      w.removeEventListener('pointerdown', onDown1)
      w.removeEventListener('keydown', onDown2)
      try { window.speechSynthesis?.cancel() } catch {}
      try { ambient?.stop() } catch {}
      try { _ac?.close() } catch {}
      delete w.__entrySpeak
    }
  }, [])

  useEffect(() => {
    if (!rootRef.current) return
    const root = rootRef.current

    const $ = <T extends HTMLElement = HTMLElement>(sel: string): T =>
      root.querySelector<T>(sel) as T

    const ui = {
      root,
      black: $('.dsu-black'),
      blackInner: $('.dsu-black-inner'),
      blackEn: $('.dsu-black-en'),
      sweep: $('.dsu-sweep'),
      wash: $('.dsu-wash'),
      plate: $('.dsu-plate'),
      watermark: $('.dsu-watermark'),
      brand: $('.dsu-brand'),
      foot: $('.dsu-foot'),
      stepcount: $('.dsu-stepcount'),
      idline: $('.dsu-idline'),
      frame: $('.dsu-frame'),
      slats: $('.dsu-slats'),
      meta: $('.dsu-meta'),
      meta2: $('.dsu-meta-2'),
      vignette: $('.dsu-vignette'),
      skip: $('.dsu-skip'),
      bar: $('.dsu-progress i'),
      subZh: $('.dsu-sub-zh'),
      subEn2: $('.dsu-sub-en2'),
      status: $('.dsu-status'),
      statusZh: $('.dsu-status-zh'),
      subEn: $('.dsu-sub-en'),
      caret: $('.dsu-caret'),
      rule: $('.dsu-rule'),
      logo: $('.dsu-logo'),
      dots: $('.dsu-dots'),
      reticle: $('.dsu-reticle'),
      hex: $('.dsu-hex'),
      btn: $('.dsu-btn'),
      btnZh: $('.dsu-btn-zh'),
      btnEn: $('.dsu-btn-en'),
      card: $('.dsu-card'),
      action: $('.dsu-action'),
      hint: $('.dsu-hint'),
      center: $('.dsu-center'),
      welcome: $('.dsu-welcome'),
      w1: $('.dsu-w1'),
      w2: $('.dsu-w2'),
      w4: $('.dsu-w4'),
      bloom: $('.dsu-bloom'),
      streak: $('.dsu-streak'),
      flash: $('.dsu-flash'),
      scanline: $('.dsu-scanline'),
    }

    /* ── 动态生成：环形准星 SVG（移植原片弧/点计算，缺口留在正下方）── */
    ;(function buildReticle() {
      const ns = 'http://www.w3.org/2000/svg'
      const svg = document.createElementNS(ns, 'svg')
      svg.setAttribute('viewBox', '0 0 400 400')
      const arc = (cx: number, cy: number, r: number, a0: number, a1: number, cls: string, cap?: string) => {
        const rad = (d: number) => ((d - 90) * Math.PI) / 180
        const x0 = cx + r * Math.cos(rad(a0)), y0 = cy + r * Math.sin(rad(a0))
        const x1 = cx + r * Math.cos(rad(a1)), y1 = cy + r * Math.sin(rad(a1))
        const large = a1 - a0 > 180 ? 1 : 0
        const p = document.createElementNS(ns, 'path')
        p.setAttribute('d', `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`)
        p.setAttribute('class', cls)
        if (cap) p.setAttribute('stroke-linecap', cap)
        return { node: p, x: x1, y: y1, x0, y0 }
      }
      const gA = document.createElementNS(ns, 'g'); gA.setAttribute('class', 'dsu-ret-rot-a')
      const a = arc(200, 200, 150, 215, 505, 'dsu-ring-a', 'round'); gA.appendChild(a.node)
      const da = document.createElementNS(ns, 'circle'); da.setAttribute('class', 'dsu-dot-a')
      da.setAttribute('cx', a.x.toFixed(2)); da.setAttribute('cy', a.y.toFixed(2)); da.setAttribute('r', '7'); gA.appendChild(da)
      svg.appendChild(gA)
      const gB = document.createElementNS(ns, 'g'); gB.setAttribute('class', 'dsu-ret-rot-b')
      const b = arc(200, 200, 104, 200, 490, 'dsu-ring-b', 'round'); gB.appendChild(b.node)
      const db = document.createElementNS(ns, 'circle'); db.setAttribute('class', 'dsu-dot-b')
      db.setAttribute('cx', b.x0.toFixed(2)); db.setAttribute('cy', b.y0.toFixed(2)); db.setAttribute('r', '4'); gB.appendChild(db)
      svg.appendChild(gB)
      const gC = document.createElementNS(ns, 'g')
      gC.appendChild(arc(200, 200, 62, 118, 242, 'dsu-bracket', 'round').node)
      gC.appendChild(arc(200, 200, 62, 298, 62, 'dsu-bracket', 'round').node)
      svg.appendChild(gC)
      const pts = [[152, 132], [252, 268], [278, 150]]
      for (const [px, py] of pts) {
        const c = document.createElementNS(ns, 'circle'); c.setAttribute('class', 'dsu-dot-o')
        c.setAttribute('cx', String(px)); c.setAttribute('cy', String(py)); c.setAttribute('r', '2.8'); svg.appendChild(c)
      }
      ui.reticle.appendChild(svg)
    })()

    /* 水印方块群 */
    ;(function buildWatermark() {
      const boxes: [number, number, number, number][] = [
        [0.60, 0.02, 0.16, 0.96], [0.78, 0.02, 0.16, 0.96], [0.96, 0.02, 0.16, 0.96],
        [0.05, 0.02, 0.10, 0.5],
      ]
      for (const b of boxes) {
        const n = document.createElement('div'); n.className = 'dsu-wm'
        n.style.left = b[0] * 100 + '%'; n.style.top = b[1] * 100 + '%'
        n.style.width = b[2] * 100 + '%'; n.style.height = b[3] * 100 + '%'
        ui.watermark.appendChild(n)
      }
    })()

    /* 六格阶段柱 */
    for (let i = 0; i < STEPS.length + 1; i++) {
      const s = document.createElement('i'); s.className = 'dsu-slat'; ui.slats.appendChild(s)
    }

    /* ── 时间线引擎 ── */
    const timers: number[] = []
    const waiters: Array<() => void> = []
    let skipped = false
    let finished = false
    let cancelled = false
    let hexTimer: number | null = null
    let clockTimer: number | null = null
    let stallTimer: number | null = null

    // 长按 Space/Enter 3 秒 → 跳过整个动画
    let holdStart = 0
    let holdTimer: number | null = null
    const holdKeys = new Set(['Enter', ' ', 'Spacebar'])
    const onHoldDown = (e: KeyboardEvent) => {
      if (!holdKeys.has(e.key) || e.repeat) return
      e.preventDefault()
      holdStart = performance.now()
      holdTimer = window.setTimeout(() => {
        if (!finished && !cancelled && holdStart) {
          skipped = true
          finished = true
          cancelled = true
          releaseAll()
          // 直接进入主界面，跳过后续动画
          try { onEnterRef.current() } catch {}
        }
      }, 3000)
    }
    const onHoldUp = (e: KeyboardEvent) => {
      if (!holdKeys.has(e.key)) return
      holdStart = 0
      if (holdTimer) { clearTimeout(holdTimer); holdTimer = null }
    }
    document.addEventListener('keydown', onHoldDown)
    document.addEventListener('keyup', onHoldUp)

    const disarmStall = () => { if (stallTimer) { clearTimeout(stallTimer); stallTimer = null } }
    const armStall = () => {
      disarmStall()
      stallTimer = window.setTimeout(() => { if (!finished && !cancelled) finish() }, 9000)
    }

    function wait(base: number) {
      return new Promise<void>(resolve => {
        if (skipped || cancelled) return resolve()
        let done = false
        const fin = () => {
          if (done) return
          done = true
          const i = waiters.indexOf(fin); if (i >= 0) waiters.splice(i, 1)
          resolve()
        }
        const t = window.setTimeout(fin, Math.max(0, ms(base)))
        timers.push(t); waiters.push(fin)
      })
    }

    function waitAction() {
      return new Promise<void>(resolve => {
        if (skipped || cancelled) return resolve()
        disarmStall()
        let done = false
        const fin = () => {
          if (done) return
          done = true
          cleanup()
          armStall()
          resolve()
        }
        const onKey = (e: KeyboardEvent) => {
          if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') { e.preventDefault(); fin() }
        }
        const onClick = (e: Event) => { e.preventDefault(); fin() }
        function cleanup() {
          ui.btn.removeEventListener('click', onClick)
          ui.action.removeEventListener('click', onClick)
          document.removeEventListener('keydown', onKey)
          const i = waiters.indexOf(fin); if (i >= 0) waiters.splice(i, 1)
        }
        ui.btn.addEventListener('click', onClick)
        ui.action.addEventListener('click', onClick)
        document.addEventListener('keydown', onKey)
        waiters.push(fin)
      })
    }

    function releaseAll() {
      for (const t of timers) clearTimeout(t)
      timers.length = 0
      const list = waiters.slice(); waiters.length = 0
      for (const w of list) { try { w() } catch { /* noop */ } }
    }

    const setProgress = (p: number) => {
      ui.bar.style.width = Math.round(Math.max(0, Math.min(1, p)) * 100) + '%'
    }
    const setSlats = (active: number) => {
      const items = ui.slats.children
      for (let i = 0; i < items.length; i++) {
        const idx = i + 1
        items[i].classList.toggle('dsu-on', idx === active)
        items[i].classList.toggle('dsu-past', idx < active)
      }
    }
    const sweep = () => {
      ui.scanline.classList.remove('dsu-go')
      void ui.scanline.offsetWidth
      ui.scanline.classList.add('dsu-go')
    }
    const paintClock = () => {
      const d = new Date()
      const pad = (n: number) => (n < 10 ? '0' : '') + n
      ui.meta2.textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
    }
    const setSubtitle = (zh: string, en: string) => {
      ui.subZh.classList.remove('dsu-in')
      ui.subEn2.classList.remove('dsu-in')
      window.setTimeout(() => {
        ui.subZh.textContent = zh
        ui.subEn2.textContent = en
        ui.subZh.classList.add('dsu-in')
        if (en) ui.subEn2.classList.add('dsu-in')
      }, ms(140))
    }
    const setStepCount = (i: number, code: string) => {
      const total = STEPS.length + 1
      ui.stepcount.textContent = `[ ${String(i).padStart(2, '0')} / ${String(total).padStart(2, '0')} ] ${code}`
    }

    function startHex() {
      const lines = 12
      const line = () => {
        let s = ''
        for (let i = 0; i < 26; i++) {
          s += '0123456789ABCDEF'.charAt(Math.floor(Math.random() * 16))
          if (i % 2 === 1) s += ' '
        }
        return s
      }
      const paint = () => {
        const out: string[] = []
        for (let i = 0; i < lines; i++) out.push(line())
        ui.hex.innerHTML = out.join('<br>')
      }
      paint()
      ui.hex.classList.add('dsu-in')
      hexTimer = window.setInterval(paint, 110)
    }
    function stopHex() {
      if (hexTimer) { clearInterval(hexTimer); hexTimer = null }
      ui.hex.classList.remove('dsu-in')
    }

    function typeIn(host: HTMLElement, text: string, stagger: number) {
      host.textContent = ''
      const frag = document.createDocumentFragment()
      let n = 0
      for (let i = 0; i < text.length; i++) {
        const ch = text.charAt(i)
        if (ch === ' ') { frag.appendChild(document.createTextNode('\u00a0')); continue }
        const s = document.createElement('span'); s.className = 'dsu-ch'; s.textContent = ch
        s.style.transitionDelay = Math.round(n * stagger) + 'ms'
        frag.appendChild(s); n++
      }
      host.appendChild(frag)
    }

    function assembleLogo() {
      ui.logo.classList.add('dsu-in')
      ui.dots.hidden = false
      const path = ui.logo.querySelector('path') as SVGPathElement | null
      if (path && typeof path.getTotalLength === 'function') {
        try {
          const len = path.getTotalLength()
          path.style.fill = 'none'
          path.style.stroke = 'currentColor'
          path.style.strokeWidth = '1.4'
          path.style.strokeDasharray = String(len)
          path.style.strokeDashoffset = String(len)
          path.animate(
            [{ strokeDashoffset: len }, { strokeDashoffset: 0 }],
            { duration: ms(1400), easing: 'cubic-bezier(.55,.06,.24,1)', fill: 'forwards' },
          )
          window.setTimeout(() => {
            path.style.transition = 'fill 420ms ease, stroke-width 420ms ease'
            path.style.fill = ''
            path.style.strokeWidth = '0'
          }, ms(1450))
        } catch { /* Web Animations 不可用时直接落墨 */ }
      }
      return wait(300)
    }

    function showAction(step: Step) {
      ui.btnZh.textContent = step.btnZh ?? ''
      ui.btnEn.textContent = step.btnEn ?? ''
      ui.card.hidden = step.action !== 'confirm'
      ui.hint.innerHTML = '按 <kbd>Enter</kbd> / <kbd>Space</kbd>，或点击按钮继续'
      ui.action.classList.add('dsu-in')
      ui.btn.classList.add('dsu-pulse')
    }
    function hideAction() {
      ui.action.classList.remove('dsu-in')
      ui.btn.classList.remove('dsu-pulse')
    }

    /* 尊重"减少动态效果"：直接走一遍最短揭幕 */
    const reduceMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    function finish() {
      if (finished) return
      finished = true
      disarmStall()
      releaseAll()
      stopHex()
      if (clockTimer) { clearInterval(clockTimer); clockTimer = null }
      document.removeEventListener('keydown', onSkipKey)
      ui.skip.removeEventListener('click', onSkipClick)
      if (!cancelled) onEnterRef.current()
    }

    function skipToEnd() {
      if (finished || cancelled) return
      skipped = true
      releaseAll()
      root.classList.add('dsu-handoff')
      window.setTimeout(finish, 520)
    }
    const onSkipClick = () => skipToEnd()
    const onSkipKey = (e: KeyboardEvent) => { if (e.key === 'Escape') skipToEnd() }

    ui.skip.addEventListener('click', onSkipClick)
    document.addEventListener('keydown', onSkipKey)
    paintClock()
    clockTimer = window.setInterval(paintClock, 1000)

    if (reduceMotion) {
      ui.plate.style.opacity = '1'
      ui.black.style.display = 'none'
      ui.skip.classList.add('dsu-in')
      window.setTimeout(() => { root.classList.add('dsu-handoff'); window.setTimeout(finish, 500) }, 300)
      return () => { cancelled = true; releaseAll(); disarmStall(); if (clockTimer) clearInterval(clockTimer) }
    }

    /* ── 主序列 ── */
    armStall()
    Promise.resolve()
      .then(() => wait(820))
      .then(() => { ui.blackInner.classList.add('dsu-in'); return wait(240) })
      .then(() => { ui.blackEn.classList.add('dsu-tighten'); return wait(880) })
      .then(() => { ui.sweep.classList.add('dsu-go'); return wait(760) })
      /* 过曝洗白 */
      .then(() => {
        ui.blackInner.classList.add('dsu-out')
        ui.wash.style.transition = `opacity ${ms(220)}ms linear`
        ui.wash.style.opacity = '1'
        return wait(260)
      })
      .then(() => {
        ui.plate.style.transition = `opacity ${ms(900)}ms ease`
        ui.plate.style.opacity = '1'
        ui.watermark.style.transition = `opacity ${ms(1100)}ms ease`
        ui.watermark.style.opacity = '1'
        ui.wash.style.transition = `opacity ${ms(720)}ms cubic-bezier(.2,.9,.2,1)`
        ui.wash.style.opacity = '0'
        ui.black.style.transition = `opacity ${ms(720)}ms ease`
        ui.black.style.opacity = '0'
        return wait(760)
      })
      /* 第二幕：品牌块 / 页脚 / 进度条 */
      .then(() => {
        ui.brand.classList.add('dsu-in')
        ui.foot.classList.add('dsu-in')
        ui.stepcount.classList.add('dsu-in')
        ui.idline.classList.add('dsu-in')
        ui.frame.classList.add('dsu-in')
        ui.slats.classList.add('dsu-in')
        ui.meta.classList.add('dsu-in')
        ui.vignette.classList.add('dsu-in')
        setProgress(0.12); setStepCount(0, 'BOOT'); setSlats(0)
        setSubtitle('系统自检中…', 'SYSTEM SELF-CHECK')
        ui.skip.classList.add('dsu-in')
        return wait(700)
      })
      .then(() => { ui.black.style.display = 'none'; sweep() })
      .then(stepLoop)
      .then(finale)
      .catch(() => { try { finish() } catch { /* noop */ } })

    function stepLoop() {
      let chain = Promise.resolve()
      STEPS.forEach((step, i) => {
        chain = chain.then(() => {
          if (finished || cancelled) return
          armStall()
          const n = i + 1
          if (i >= 2) ui.idline.classList.remove('dsu-in')
          setStepCount(n, step.badge); setSlats(n); setProgress(step.progress)
          setSubtitle(step.log, step.logEn)
          ui.status.classList.add('dsu-zhline')
          ui.status.classList.remove('dsu-in'); ui.subEn.classList.remove('dsu-in')
          void ui.status.offsetWidth
          typeIn(ui.statusZh, step.zh, 46)
          typeIn(ui.subEn, step.en, 13)
          ui.caret.classList.toggle('dsu-on', !!step.action)
          requestAnimationFrame(() => {
            if (finished) return
            ui.status.classList.add('dsu-in'); ui.subEn.classList.add('dsu-in')
          })
          ui.rule.classList.add('dsu-in')
          if (step.assembleLogo) assembleLogo()
          if (step.reticle) {
            ui.logo.classList.remove('dsu-in'); ui.dots.hidden = true
            ui.reticle.classList.add('dsu-in'); sweep()
          }
          if (step.hex) startHex()

          /* ── 中文配音触发 ── */
          const speak = (window as any).__entrySpeak
          if (speak) {
            if (i === 0) speak('欢迎访问，baigong forum')        // 按回车前（REQUEST）
            if (i === 2) speak('欢迎你，工程师')                 // 档案读取完毕（PROFILE）
          }

          const holdFor = () => wait(Math.max(0, ms(step.hold)))
          if (step.action === 'grant' || step.action === 'confirm') {
            showAction(step)
            return wait(520).then(waitAction).then(() => { hideAction(); ui.caret.classList.remove('dsu-on'); return wait(ms(320)) })
          }
          if (step.hex) return holdFor().then(() => { stopHex() })
          return holdFor()
        })
      })
      return chain
    }

    function finale() {
      if (finished || cancelled) return Promise.resolve()
      armStall()
      setStepCount(6, 'WELCOME'); setSlats(6); setProgress(1)
      setSubtitle('身份验证完成，网络已建立', 'IDENTITY VERIFIED · NETWORK ESTABLISHED')
      ui.status.classList.remove('dsu-in'); ui.subEn.classList.remove('dsu-in')
      ui.rule.classList.remove('dsu-in'); ui.reticle.classList.remove('dsu-in')
      stopHex()
      ui.center.classList.add('dsu-off'); ui.dots.hidden = true
      return wait(360)
        .then(() => { ui.welcome.classList.add('dsu-in'); ui.idline.classList.remove('dsu-in'); return wait(420) })
        .then(() => {
          const targets = [ui.w1, ui.w2, ui.w4]
          targets.forEach(t => { t.classList.add('dsu-glitch'); t.setAttribute('data-text', t.textContent ?? '') })
          void ui.welcome.offsetWidth
          targets.forEach(t => t.classList.add('dsu-on'))
          return wait(640)
        })
        .then(() => { root.classList.add('dsu-peak'); ui.bloom.classList.add('dsu-go'); ui.streak.classList.add('dsu-go'); return wait(430) })
        .then(() => { ui.flash.style.transition = `opacity ${ms(70)}ms linear`; ui.flash.style.opacity = '0.72'; return wait(90) })
        .then(() => { ui.flash.style.transition = `opacity ${ms(340)}ms cubic-bezier(0.4,0,0.2,1)`; ui.flash.style.opacity = '0'; return wait(320) })
        .then(() => { root.classList.add('dsu-handoff'); return wait(780) })
        .then(() => { finish() })
    }

    return () => {
      cancelled = true
      releaseAll()
      disarmStall()
      stopHex()
      if (clockTimer) clearInterval(clockTimer)
      document.removeEventListener('keydown', onSkipKey)
      document.removeEventListener('keydown', onHoldDown)
      document.removeEventListener('keyup', onHoldUp)
      if (holdTimer) { clearTimeout(holdTimer); holdTimer = null }
      ui.skip.removeEventListener('click', onSkipClick)
    }
  }, [])

  return (
    <div id="dsh-startup-root" ref={rootRef}>
      <div className="dsu-plate" />
      <div className="dsu-watermark" />
      <div className="dsu-grain" />
      <div className="dsu-vignette" />

      <div className="dsu-frame">
        <i className="dsu-corner dsu-c-tl" />
        <i className="dsu-corner dsu-c-tr" />
        <i className="dsu-corner dsu-c-bl" />
        <i className="dsu-corner dsu-c-br" />
        <div className="dsu-scanline" />
      </div>

      <div className="dsu-brand">
        <div className="dsu-brand-1">百工</div>
        <div className="dsu-brand-2">BAIGONG FORUM</div>
        <div className="dsu-brand-3"><b>v</b>0.1</div>
      </div>

      <div className="dsu-meta">
        <span className="dsu-meta-1">REV 0.1.0 · BAIGONG FORUM</span>
        <span className="dsu-meta-2">--:--:--</span>
      </div>

      <div className="dsu-slats" />
      <div className="dsu-idline">· ID CONFIRMED : {identityId}</div>

      <div className="dsu-center">
        <div className="dsu-status">
          <span className="dsu-status-zh" />
          <span className="dsu-caret" />
        </div>
        <div className="dsu-sub-en" />
        <div className="dsu-rule" />
        <div className="dsu-logo">
          <AvatarOrPlaceholder avatar={user?.avatar} className="dsu-logo-avatar" title={identityName} />
          <div className="dsu-logolabel">B A I G O N G</div>
        </div>
        <div className="dsu-dots" />
      </div>

      <div className="dsu-hex" />
      <div className="dsu-reticle" />

      <div className="dsu-action">
        <div className="dsu-card" hidden>
          <div className="dsu-card-row"><span>身份名称</span><b className="dsu-zhname">{identityName}</b></div>
          <div className="dsu-card-row"><span>身份编号</span><b>{identityId}</b></div>
          <div className="dsu-card-row"><span>权限等级</span><b>{accessLevel}</b></div>
        </div>
        <button type="button" className="dsu-btn">
          <span className="dsu-btn-zh" />
          <span className="dsu-btn-en" />
        </button>
        <div className="dsu-hint" />
      </div>

      <div className="dsu-subtitle">
        <div className="dsu-sub-zh" />
        <div className="dsu-sub-en2" />
      </div>

      <div className="dsu-progress"><i /></div>
      <div className="dsu-stepcount" />
      <div className="dsu-foot"><i />BAIGONG FORUM</div>
      <button type="button" className="dsu-skip">SKIP · ESC</button>

      <div className="dsu-wash" />
      <div className="dsu-bloom" />
      <div className="dsu-streak" />
      <div className="dsu-flash" />

      <div className="dsu-welcome">
        <div className="dsu-w1">WELCOME TO</div>
        <div className="dsu-w2">
          <GearIcon className="dsu-w2-logo" overrideUrl={emblemOverrideUrl} />
        </div>
        <div className="dsu-w3">
          <span>B A I G O N G · F O R U M</span>
        </div>
        <div className="dsu-w4">欢迎 {identityName} 访问</div>
      </div>

      <div className="dsu-black">
        <div className="dsu-black-inner">
          <GearIcon className="dsu-emblem" overrideUrl={emblemOverrideUrl} />
          <div className="dsu-black-zh">百工</div>
          <div className="dsu-black-en">BAIGONG</div>
          <div className="dsu-black-sub">GLOBAL ENTERPRISE FORUM</div>
        </div>
        <div className="dsu-sweep" />
      </div>
    </div>
  )
}
