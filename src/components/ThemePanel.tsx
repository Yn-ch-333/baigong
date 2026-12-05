import { useRef, useState } from 'react'
import type { ThemeColors } from '../types'
import { uploadFile, updateSettings } from '../api'
import { fileUrl } from '../fileStore'
import './ThemePanel.css'

interface ThemePanelProps {
  theme: ThemeColors
  onChange: (theme: ThemeColors) => void
  onReset: () => void
  /** 当前站点已配置的开机动画图标（file:<id> 格式） */
  emblemOverride?: string
  /** 当管理员成功上传 / 清除开机动画图标后触发，用于刷新全局 settings 状态 */
  onSettingsChange?: () => void
}

const labels: Record<keyof Omit<ThemeColors, 'bgImage' | 'bgVideo' | 'overlayImage'>, string> = {
  bg: '背景色',
  bgPanel: '面板色',
  fg: '主文字',
  brass: '黄铜强调',
  green: '工业绿',
  red: '警示红',
}

function removeWhiteBackground(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = img.naturalWidth
      canvas.height = img.naturalHeight
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        URL.revokeObjectURL(url)
        resolve(url)
        return
      }
      ctx.drawImage(img, 0, 0)
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
      const data = imageData.data
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i]
        const g = data[i + 1]
        const b = data[i + 2]
        if (r > 245 && g > 245 && b > 245) {
          data[i + 3] = 0
        } else if (r > 200 && g > 200 && b > 200) {
          const max = Math.max(r, g, b)
          data[i + 3] = Math.round(255 * (255 - max) / 55)
        }
      }
      ctx.putImageData(imageData, 0, 0)
      URL.revokeObjectURL(url)
      resolve(canvas.toDataURL('image/png'))
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('图片加载失败'))
    }
    img.src = url
  })
}

export default function ThemePanel({ theme, onChange, onReset, emblemOverride, onSettingsChange }: ThemePanelProps) {
  const bgInputRef = useRef<HTMLInputElement>(null)
  const overlayInputRef = useRef<HTMLInputElement>(null)
  const videoInputRef = useRef<HTMLInputElement>(null)
  const emblemInputRef = useRef<HTMLInputElement>(null)

  const [emblemBusy, setEmblemBusy] = useState(false)
  const [emblemError, setEmblemError] = useState<string>('')
  // 本地上传后先用本地 blob URL 预览，等 onSettingsChange 触发重渲染后再切回 fileUrl
  const [emblemLocalPreview, setEmblemLocalPreview] = useState<string>('')

  const emblemPreviewUrl = emblemLocalPreview || (emblemOverride ? fileUrl(emblemOverride.slice(5)) : '')

  const handleChange = (key: keyof ThemeColors, value: string) => {
    onChange({ ...theme, [key]: value })
  }

  const handleFile = async (key: 'bgImage' | 'bgVideo' | 'overlayImage', file?: File | null) => {
    if (!file) return
    let url: string
    if (key === 'overlayImage') {
      url = await removeWhiteBackground(file)
    } else {
      url = URL.createObjectURL(file)
    }
    const next: ThemeColors = { ...theme, [key]: url }
    if (key === 'bgImage') delete next.bgVideo
    if (key === 'bgVideo') delete next.bgImage
    onChange(next)
  }

  const clearMedia = (key: 'bgImage' | 'bgVideo' | 'overlayImage') => {
    const next = { ...theme }
    delete next[key]
    onChange(next)
  }

  // ── 开机动画图标上传 ──────────────────────────────────────────────
  const handleEmblemUpload = async (file?: File | null) => {
    if (!file) return
    setEmblemError('')
    setEmblemBusy(true)
    try {
      if (!file.type.startsWith('image/')) {
        throw new Error('请选择图片文件')
      }
      if (file.size > 5 * 1024 * 1024) {
        throw new Error('图片不得超过 5MB')
      }
      const previewUrl = URL.createObjectURL(file)
      setEmblemLocalPreview(previewUrl)
      const att = await uploadFile(file)
      await updateSettings({ emblem_override: `file:${att.id}` })
      onSettingsChange?.()
    } catch (e: any) {
      setEmblemError(e?.message || '上传失败')
    } finally {
      setEmblemBusy(false)
    }
  }

  const handleEmblemClear = async () => {
    setEmblemError('')
    setEmblemBusy(true)
    try {
      await updateSettings({ emblem_override: '' })
      setEmblemLocalPreview('')
      onSettingsChange?.()
    } catch (e: any) {
      setEmblemError(e?.message || '清除失败')
    } finally {
      setEmblemBusy(false)
    }
  }

  return (
    <div className="theme-panel">
      <div className="theme-section">
        <div className="theme-section-title">配色</div>
        <div className="theme-rows">
          {(Object.keys(labels) as (keyof Omit<ThemeColors, 'bgImage' | 'bgVideo' | 'overlayImage'>)[]).map(key => (
            <label key={key} className="theme-row">
              <span className="theme-label">{labels[key]}</span>
              <input
                type="color"
                className="theme-color-input"
                value={theme[key]}
                onChange={e => handleChange(key, e.target.value)}
              />
              <span className="theme-hex">{theme[key]}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="theme-section">
        <div className="theme-section-title">背景层（管理员可更换图片或视频）</div>
        <div className="theme-media-row">
          <input
            ref={bgInputRef}
            type="file"
            accept="image/*"
            className="theme-file-input"
            onChange={e => handleFile('bgImage', e.target.files?.[0])}
          />
          <button
            className="theme-media-btn"
            onClick={() => bgInputRef.current?.click()}
          >
            {theme.bgImage ? '更换背景图' : '上传背景图'}
          </button>
          <button
            className="theme-media-btn secondary"
            onClick={() => videoInputRef.current?.click()}
          >
            {theme.bgVideo ? '更换视频' : '上传视频'}
          </button>
          <input
            ref={videoInputRef}
            type="file"
            accept="video/*"
            className="theme-file-input"
            onChange={e => handleFile('bgVideo', e.target.files?.[0])}
          />
          {(theme.bgImage || theme.bgVideo) && (
            <button className="theme-media-btn danger" onClick={() => clearMedia(theme.bgVideo ? 'bgVideo' : 'bgImage')}>
              清除
            </button>
          )}
        </div>
        {(theme.bgImage || theme.bgVideo) && (
          <div className="theme-media-preview">
            {theme.bgVideo ? (
              <video src={theme.bgVideo} muted loop className="theme-preview-media" />
            ) : (
              <img src={theme.bgImage} alt="背景预览" className="theme-preview-media" />
            )}
          </div>
        )}
      </div>

      <div className="theme-section">
        <div className="theme-section-title">中心叠加层（抠去白色区域，管理员可更换）</div>
        <div className="theme-media-row">
          <input
            ref={overlayInputRef}
            type="file"
            accept="image/*"
            className="theme-file-input"
            onChange={e => handleFile('overlayImage', e.target.files?.[0])}
          />
          <button
            className="theme-media-btn"
            onClick={() => overlayInputRef.current?.click()}
          >
            {theme.overlayImage ? '更换叠加图' : '上传叠加图'}
          </button>
          {theme.overlayImage && (
            <button className="theme-media-btn danger" onClick={() => clearMedia('overlayImage')}>
              清除
            </button>
          )}
        </div>
        {theme.overlayImage && (
          <div className="theme-media-preview overlay-preview">
            <img src={theme.overlayImage} alt="叠加层预览" className="theme-preview-media" />
          </div>
        )}
      </div>

      {/* ── 新增：开机动画图标 ──────────────────────────────────────── */}
      <div className="theme-section">
        <div className="theme-section-title">开机动画图标（管理员可更换，替换默认齿轮）</div>
        <div className="theme-media-row">
          <input
            ref={emblemInputRef}
            type="file"
            accept="image/*"
            className="theme-file-input"
            onChange={e => handleEmblemUpload(e.target.files?.[0])}
          />
          <button
            className="theme-media-btn"
            onClick={() => emblemInputRef.current?.click()}
            disabled={emblemBusy}
          >
            {emblemBusy ? '上传中…' : emblemOverride ? '更换图标' : '上传图标'}
          </button>
          {(emblemOverride || emblemLocalPreview) && (
            <button className="theme-media-btn danger" onClick={handleEmblemClear} disabled={emblemBusy}>
              清除
            </button>
          )}
        </div>
        {emblemError && (
          <div className="theme-field-error">{emblemError}</div>
        )}
        {emblemPreviewUrl && (
          <div className="theme-media-preview emblem-preview">
            <img src={emblemPreviewUrl} alt="开机动画图标预览" className="theme-preview-media" />
          </div>
        )}
      </div>

      <div className="theme-actions">
        <button
          className="btn-primary"
          onClick={async () => {
            onReset()
            // 恢复默认配色的同时，也清掉自定义开机动画图标（回到默认 SVG 齿轮）
            if (emblemOverride) await handleEmblemClear()
          }}
        >恢复默认</button>
      </div>
    </div>
  )
}
