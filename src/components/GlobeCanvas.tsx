import { useEffect, useRef } from 'react'
import type { MapCountryPath } from '../data/worldMapPaths'

export interface GlobeCountry {
  id: string
  mapName: string
  name: string
  /** 英文/拉丁名，用于展开后标题显示 */
  nameEn?: string
  /** 国旗 emoji */
  flag?: string
  lat: number
  lon: number
  hideLabel?: boolean
}

interface GlobeCanvasProps {
  countries: GlobeCountry[]
  paths: MapCountryPath[]
  links: [string, string][]
  selectedId: string | null
  hoverId: string | null
  onSelect: (id: string) => void
  onHover: (id: string | null) => void
  /** 选中某个国家后，切换到该国的玻璃质感平面地图模式 */
  expandedId: string | null
  onCloseExpand: () => void
  /** 国家省份简化多边形（4-8 点近似框）及省份数据 */
  provinces?: Record<string, GlobeProvince[]>
  /** 省份 hover 回调（给父组件渲染 DOM 企业卡片） */
  onHoverProvince?: (province: GlobeProvince | null) => void
  /** 企业 hub 点击回调（展示企业简介） */
  onHubClick?: (hub: GlobeHub) => void
}

/** 单个龙头企业节点 */
export interface GlobeHub {
  lon: number
  lat: number
  name: string
  hq: string
  desc?: string
  website?: string
  provinceId?: string
  provinceName?: string
}

/** 中德（或中外）合作基地 */
export interface CooperationBase {
  id: string
  name: string
  nameEn?: string
  /** 基地类型：职业院校 / 产业园区 / 企业孵化中心 / 技术中心 / ... */
  type: string
  /** 基地展示照片（单张 URL，向后兼容） */
  photoUrl: string
  /** 基地展示照片数组（多张实拍：校门/实训车间/特色场景） */
  photos?: string[]
  /** 基地简介 */
  desc: string
  /** 成立/挂牌时间 */
  established?: string
  /** 德方 / 外方合作机构 */
  partner?: string
}

/** 省份数据：简化多边形 + 龙头企业 + 省份介绍 + 合作基地 */
export interface GlobeProvince {
  id: string
  name: string
  /** 英文/德文州名，用于匹配 GeoJSON feature.name
   *  （阿里云 DataV GeoAtlas / GADM 都是用英文/当地语言名） */
  nameEn?: string
  /** 简化多边形顶点：[lon, lat][] */
  poly: [number, number][]
  /** 省份内龙头企业：[lon, lat, 企业名称, 总部位置, 简介?, 官网?] */
  hubs: [number, number, string, string, string?, string?][]
  /** 省份文字介绍 */
  intro?: string
  /** 省内中德合作基地列表 */
  bases?: CooperationBase[]
}

const DEG = Math.PI / 180
/** 透视参数：球面 z 方向缩放系数与焦距（以半径 R 为单位） */
const PERSP_K = 0.34
const FOCAL = 3.2
/** A = F / (k·R)，用于透视反解的闭式求根 */
const PERSP_A = FOCAL / PERSP_K
const PERSP_A2 = PERSP_A * PERSP_A
/** 透视相机的可见地平线：z 小于该值的点已转到背面（非简单 z>0） */
const HORIZON_Z = 1 / PERSP_A
/** 标签文本宽度缓存，避免每帧重复 measureText */
const LABEL_WIDTHS = new Map<string, number>()
/** 抽稀阈值（单位向量距离平方，约 0.33°），在保证轮廓清晰的前提下压缩点数 */
const MIN_STEP_SQ = 3.2e-5

interface Ring {
  /** 单位向量 xyz */
  v: Float32Array
  /** 经纬度对 */
  ll: Float32Array
  n: number
}

interface ParsedPaths {
  all: Ring[]
  byName: Map<string, Ring[]>
}

let cacheKey: MapCountryPath[] | null = null
let cached: ParsedPaths | null = null

/* ---------------------------- 路径解析 ---------------------------- */

function parsePaths(paths: MapCountryPath[]): ParsedPaths {
  if (cacheKey === paths && cached) return cached

  const all: Ring[] = []
  const byName = new Map<string, Ring[]>()

  for (const item of paths) {
    const tokens = item.d.match(/[MLZmlz]|-?\d*\.?\d+/g)
    if (!tokens) continue

    const rings: Ring[] = []
    let vbuf: number[] = []
    let lbuf: number[] = []
    let hasPrev = false
    let prevX = 0
    let prevY = 0
    let prevZ = 0
    let cmd: 'M' | 'L' = 'M'
    let rel = false
    let curX = 0
    let curY = 0

    const flush = () => {
      if (vbuf.length >= 9) {
        const ring: Ring = {
          v: new Float32Array(vbuf),
          ll: new Float32Array(lbuf),
          n: vbuf.length / 3,
        }
        rings.push(ring)
        all.push(ring)
      }
      vbuf = []
      lbuf = []
      hasPrev = false
    }

    const pushPoint = (x: number, y: number) => {
      const lon = (x / 1000) * 360 - 180
      const lat = 90 - (y / 500) * 180
      const phi = lat * DEG
      const lam = lon * DEG
      const vx = Math.cos(phi) * Math.sin(lam)
      const vy = Math.sin(phi)
      const vz = Math.cos(phi) * Math.cos(lam)
      if (hasPrev) {
        const dx = vx - prevX
        const dy = vy - prevY
        const dz = vz - prevZ
        if (dx * dx + dy * dy + dz * dz < MIN_STEP_SQ) return
      }
      hasPrev = true
      prevX = vx
      prevY = vy
      prevZ = vz
      vbuf.push(vx, vy, vz)
      lbuf.push(lon, lat)
    }

    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i]
      if (/^[MLZmlz]$/.test(t)) {
        if (t === 'Z' || t === 'z') {
          flush()
          cmd = 'M'
          rel = false
          continue
        }
        if (t === 'M' || t === 'm') {
          flush()
          cmd = 'M'
        } else {
          cmd = 'L'
        }
        rel = t === t.toLowerCase()
        continue
      }
      const rawX = parseFloat(t)
      const rawY = parseFloat(tokens[i + 1] ?? '0')
      i++
      const x = rel ? curX + rawX : rawX
      const y = rel ? curY + rawY : rawY
      curX = x
      curY = y
      if (cmd === 'M') {
        pushPoint(x, y)
        cmd = 'L'
      } else {
        pushPoint(x, y)
      }
    }
    flush()

    if (rings.length) {
      const bucket = byName.get(item.name) ?? []
      bucket.push(...rings)
      byName.set(item.name, bucket)
    }
  }

  cacheKey = paths
  cached = { all, byName }
  return cached
}

/* ---------------------------- GeoJSON 解析（省份/州真实边界） ---------------------------- */

function parseGeoJSON(
  geojson: any,
  idField = 'name'
): Map<string, { name: string; rings: Ring[] }> {
  const out = new Map<string, { name: string; rings: Ring[] }>()
  if (!geojson || !geojson.features) return out
  const toFloat32 = (coords: number[][]) => {
    const v: number[] = []
    const ll: number[] = []
    for (const [lon, lat] of coords) {
      if (!isFinite(lon) || !isFinite(lat)) continue
      const phi = lat * DEG
      const lam = lon * DEG
      v.push(Math.cos(phi) * Math.sin(lam), Math.sin(phi), Math.cos(phi) * Math.cos(lam))
      ll.push(lon, lat)
    }
    if (v.length < 9) return null
    return { v: new Float32Array(v), ll: new Float32Array(ll), n: v.length / 3 }
  }
  for (const f of geojson.features) {
    const name =
      (f.properties?.[idField] as string) ||
      (f.properties?.NAME_1 as string) ||
      (f.properties?.name as string) ||
      (f.properties?.NL_NAME_1 as string) ||
      ''
    if (!name || !f.geometry) continue
    const rings: Ring[] = []
    if (f.geometry.type === 'Polygon') {
      for (const ringCoords of f.geometry.coordinates as number[][][]) {
        const r = toFloat32(ringCoords)
        if (r) rings.push(r)
      }
    } else if (f.geometry.type === 'MultiPolygon') {
      for (const poly of f.geometry.coordinates as number[][][][]) {
        for (const ringCoords of poly) {
          const r = toFloat32(ringCoords)
          if (r) rings.push(r)
        }
      }
    }
    // 归一化名称：去掉省/市/自治区/特别行政区后缀
    const key = name.replace(/(省|市|自治区|特别行政区|直辖市|地区)$/u, '').trim()
    if (rings.length) out.set(key, { name, rings })
  }
  return out
}

/* ---------------------------- 六边形 poly 生成（供无真实 GeoJSON 的省/州使用） ---------------------------- */
function deg2rad(d: number) { return d * Math.PI / 180 }
function lonLatToVec(lon: number, lat: number): Float32Array {
  const clat = Math.cos(deg2rad(lat))
  return new Float32Array([clat * Math.cos(deg2rad(lon)), clat * Math.sin(deg2rad(lon)), Math.sin(deg2rad(lat))])
}

/** 省级简化多边形构建（仅当 GlobeProvince.poly 有值时使用）
 *  不再生成六边形——没有真实 GeoJSON 或简化 poly 的省直接不渲染
 *  宁缺毋滥，不画抽象几何形状冒充真实边界 */
function buildProvHex(p: GlobeProvince): Ring | null {
  if (p.poly && p.poly.length >= 3) {
    const ll = new Float32Array(p.poly.length * 2)
    const v = new Float32Array(p.poly.length * 3)
    for (let i = 0; i < p.poly.length; i++) {
      ll[i * 2] = p.poly[i][0]; ll[i * 2 + 1] = p.poly[i][1]
      const vec = lonLatToVec(p.poly[i][0], p.poly[i][1])
      v[i * 3] = vec[0]; v[i * 3 + 1] = vec[1]; v[i * 3 + 2] = vec[2]
    }
    return { ll, v, n: p.poly.length }
  }
  // ❌ 不再生成自动六边形——没有真实边界就是没边界
  return null
}

/* ---------------------------- GeoJSON name → GlobeProvince.id 映射 ----------------------------
 * GeoJSON feature.name（阿里云 DataV 用中文，GADM 用当地语言英文名）
 * GlobeProvince.id 格式为 `{国家代码}-{省州代码}`（如 de-bay, cn-heb）
 * 必须手动映射，否则 matchProv 返回临时对象 id='bayern'，和基地 provinceId='de-bay' 永远匹配不上 */
const GEOJSON_NAME_TO_PROV_ID: Record<string, string> = {
  // —— 德国 16 州（GeoJSON 用当地语言名）——
  'baden-württemberg': 'de-bw', 'baden-wurttemberg': 'de-bw', 'bayern': 'de-bay', 'berlin': 'de-ber',
  'brandenburg': 'de-bra', 'bremen': 'de-bre', 'hamburg': 'de-ham', 'hessen': 'de-hes',
  'mecklenburg-vorpommern': 'de-mlvp', 'niedersachsen': 'de-ls', 'nordrhein-westfalen': 'de-nw',
  'rheinland-pfalz': 'de-rlp', 'saarland': 'de-sar', 'sachsen': 'de-sax', 'sachsen-anhalt': 'de-sa',
  'schleswig-holstein': 'de-sh', 'thüringen': 'de-thur', 'thuringen': 'de-thur',

  // —— 美国 50 州 ——
  'california': 'us-ca', 'texas': 'us-tx', 'new york': 'us-ny', 'florida': 'us-fl',
  'illinois': 'us-il', 'pennsylvania': 'us-pa', 'ohio': 'us-oh', 'georgia': 'us-ga',
  'north carolina': 'us-nc', 'michigan': 'us-mi', 'new jersey': 'us-nj', 'virginia': 'us-va',
  'washington': 'us-wa', 'arizona': 'us-az', 'massachusetts': 'us-ma', 'tennessee': 'us-tn',
  'indiana': 'us-in', 'missouri': 'us-mo', 'maryland': 'us-md', 'wisconsin': 'us-wi',

  // —— 日本 ——
  'tokyo': 'jp-tokyo', 'osaka': 'jp-osaka', 'aichi': 'jp-aichi', 'hokkaido': 'jp-hokkaido',
  'fukuoka': 'jp-fukuoka', 'hyogo': 'jp-hyogo', 'kanagawa': 'jp-kanagawa', 'saitama': 'jp-saitama',

  // —— 英国 ——
  'england': 'uk-eng', 'scotland': 'uk-sct', 'wales': 'uk-wls', 'northern ireland': 'uk-ni',
  'greater london': 'uk-london',

  // —— 法国 ——
  'ile-de-france': 'fr-idf', 'provence-alpes-côte d\'azur': 'fr-paca',
  'normandie': 'fr-norm', 'bretagne': 'fr-bret', 'grand est': 'fr-ge', 'occitanie': 'fr-oc',

  // —— 中国（阿里云 DataV GeoAtlas 用中文）——
  '北京市': 'cn-bj', '天津市': 'cn-tj', '河北省': 'cn-heb', '山西省': 'cn-sx',
  '内蒙古自治区': 'cn-nmg', '辽宁省': 'cn-ln', '吉林省': 'cn-jl', '黑龙江省': 'cn-hlj',
  '上海市': 'cn-sh', '江苏省': 'cn-js', '浙江省': 'cn-zj', '安徽省': 'cn-ah',
  '福建省': 'cn-fj', '江西省': 'cn-jx', '山东省': 'cn-sd', '河南省': 'cn-ha',
  '湖北省': 'cn-hb', '湖南省': 'cn-hn', '广东省': 'cn-gd', '广西壮族自治区': 'cn-gx',
  '海南省': 'cn-hn2', '重庆市': 'cn-cq', '四川省': 'cn-sc', '贵州省': 'cn-gz',
  '云南省': 'cn-yn', '西藏自治区': 'cn-xz', '陕西省': 'cn-sn', '甘肃省': 'cn-gs',
  '青海省': 'cn-qh', '宁夏回族自治区': 'cn-nx', '新疆维吾尔自治区': 'cn-xj',
  '台湾省': 'cn-tw', '香港特别行政区': 'cn-hk', '澳门特别行政区': 'cn-mo',
}

/** 从 GeoJSON feature.name 匹配到 countryProvinces 里的 GlobeProvince
 *  优先级：手动映射表 > GlobeProvince.id === key > GlobeProvince.nameEn === key
 *          > GlobeProvince.name === fullName > normName(GlobeProvince.name) === key
 *  找不到时返回 null（不再构造临时对象，避免 id 格式不匹配） */
function matchProvById(
  key: string, fullName: string, provinces: GlobeProvince[]
): GlobeProvince | null {
  const mapped = GEOJSON_NAME_TO_PROV_ID[key]
  if (mapped) {
    const found = provinces.find(p => p.id === mapped)
    if (found) return found
  }
  let p = provinces.find(pp => pp.id === key)
  if (p) return p
  p = provinces.find(pp => pp.nameEn && (pp.nameEn.toLowerCase() === key || pp.nameEn.toLowerCase() === fullName.toLowerCase()))
  if (p) return p
  p = provinces.find(pp => pp.name === fullName)
  if (p) return p
  const normName = (n: string) => n.replace(/(省|市|自治区|特别行政区|直辖市|地区|州)$/u, '').trim()
  p = provinces.find(pp => normName(pp.name).toLowerCase() === key.toLowerCase())
  if (p) return p
  return null
}

/* ---------------------------- 国家 GeoJSON 省份数据 URL 映射 ---------------------------- */

// GeoJSON 落地 public/geo/ 目录，Vite 打包进 dist 根路径，相对路径 fetch 无 CORS 问题
const COUNTRY_GEOJSON_URLS: Record<string, string> = {
  'China':       '/geo/china.geojson',
  'Germany':     '/geo/germany.geojson',
  'Deutschland': '/geo/germany.geojson',
  'USA':         '/geo/usa.geojson',
  'United States':'/geo/usa.geojson',
  'Japan':       '/geo/japan.geojson',
  'Nihon':       '/geo/japan.geojson',
  'UK':          '/geo/uk.geojson',
  'United Kingdom':'/geo/uk.geojson',
  'France':      '/geo/france.geojson',
}

function getCountryGeoURL(mapName: string, nameEn?: string): string | null {
  return COUNTRY_GEOJSON_URLS[mapName] || (nameEn ? COUNTRY_GEOJSON_URLS[nameEn] : null)
}

/* ---------------------------- 经纬网 ---------------------------- */

function buildGraticule(): Ring[] {
  const rings: Ring[] = []
  const vec = (lat: number, lon: number) => {
    const phi = lat * DEG
    const lam = lon * DEG
    return [Math.cos(phi) * Math.sin(lam), Math.sin(phi), Math.cos(phi) * Math.cos(lam)] as const
  }
  // 经线
  for (let lon = -180; lon < 180; lon += 30) {
    const v: number[] = []
    const ll: number[] = []
    for (let lat = -90; lat <= 90; lat += 3) {
      const [x, y, z] = vec(lat, lon)
      v.push(x, y, z)
      ll.push(lon, lat)
    }
    rings.push({ v: new Float32Array(v), ll: new Float32Array(ll), n: v.length / 3 })
  }
  // 纬线
  for (let lat = -60; lat <= 60; lat += 30) {
    const v: number[] = []
    const ll: number[] = []
    for (let lon = -180; lon <= 180; lon += 3) {
      const [x, y, z] = vec(lat, lon)
      v.push(x, y, z)
      ll.push(lon, lat)
    }
    rings.push({ v: new Float32Array(v), ll: new Float32Array(ll), n: v.length / 3 })
  }
  return rings
}

const GRATICULE = buildGraticule()

/* ---------------------------- 组件 ---------------------------- */

export default function GlobeCanvas({
  countries,
  paths,
  links,
  selectedId,
  hoverId,
  onSelect,
  onHover,
  expandedId,
  onCloseExpand,
  provinces,
  onHoverProvince,
  onHubClick,
}: GlobeCanvasProps) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  // 真实省份/州 GeoJSON 缓存：国家 id → Map<省份名, {name, rings}>
  const provinceGeoCache = useRef<Map<string, Map<string, { name: string; rings: Ring[] }>>>(new Map())
  // 当前选中国家的省份 rings（实时更新供 drawCountry 使用）
  const activeProvinceRings = useRef<Map<string, { name: string; rings: Ring[] }> | null>(null)

  // 供动画循环读取的最新 props
  const live = useRef({
    countries, links, selectedId, hoverId, onSelect, onHover,
    expandedId, onCloseExpand, provinces, onHoverProvince, onHubClick,
  })
  live.current = {
    countries, links, selectedId, hoverId, onSelect, onHover,
    expandedId, onCloseExpand, provinces, onHoverProvince, onHubClick,
  }

  // 当 expandedId 切换国家时，fetch 该国家的真实省份 GeoJSON
  useEffect(() => {
    const exp = expandedId
    if (!exp) { activeProvinceRings.current = null; return }
    const country = countries.find(c => c.id === exp)
    if (!country) return
    const cached = provinceGeoCache.current.get(exp)
    if (cached) { activeProvinceRings.current = cached; return }
    const url = getCountryGeoURL(country.mapName, country.nameEn)
    if (!url) { activeProvinceRings.current = null; return }

    let cancelled = false
    fetch(url)
      .then(r => r.json())
      .then(gj => {
        if (cancelled) return
        const parsed = parseGeoJSON(gj)
        provinceGeoCache.current.set(exp, parsed)
        activeProvinceRings.current = parsed
      })
      .catch(() => { /* fetch 失败 fallback 到简化 poly */ })
    return () => { cancelled = true }
  }, [expandedId])

  useEffect(() => {
    const wrap = wrapRef.current
    const canvas = canvasRef.current
    if (!wrap || !canvas) return

    const ctx0 = canvas.getContext('2d')
    if (!ctx0) return
    const ctx: CanvasRenderingContext2D = ctx0

    const parsed = parsePaths(paths)
    const nodeVec = new Map<string, [number, number, number]>()
    for (const c of countries) {
      const phi = c.lat * DEG
      const lam = c.lon * DEG
      nodeVec.set(c.id, [Math.cos(phi) * Math.sin(lam), Math.sin(phi), Math.cos(phi) * Math.cos(lam)])
    }

    let width = 0
    let height = 0
    let dpr = 1
    let baseR = 1
    let zoom = 1
    let yaw = -105 * DEG
    let pitch = 26 * DEG
    let velYaw = 0
    let velPitch = 0
    let dragging = false
    let moved = false
    let lastPX = 0
    let lastPY = 0
    let raf = 0

    const resize = () => {
      const rect = wrap.getBoundingClientRect()
      width = Math.max(1, rect.width)
      height = Math.max(1, rect.height)
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      baseR = Math.min(width * 0.46, height * 0.44)
    }

    const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)

    /* ---------- 投影 ---------- */

    let cosY = 1
    let sinY = 0
    let cosX = 1
    let sinX = 0
    let cx = 0
    let cy = 0
    let R = 1
    /** 透视焦距，随半径缩放 */
    let perspF = 1
    let lastInteract = 0

    const syncCamera = () => {
      cosY = Math.cos(yaw)
      sinY = Math.sin(yaw)
      cosX = Math.cos(pitch)
      sinX = Math.sin(pitch)
      cx = width / 2
      cy = height / 2
      R = baseR * zoom
      perspF = R * 3.2
    }

    /** 返回 [屏幕x, 屏幕y, 是否正面] */
    const project = (vx: number, vy: number, vz: number): [number, number, boolean] => {
      const x1 = vx * cosY + vz * sinY
      const z1 = -vx * sinY + vz * cosY
      const y2 = vy * cosX - z1 * sinX
      const z2 = vy * sinX + z1 * cosX
      const persp = perspF / (perspF - z2 * R * 0.34)
      return [cx + x1 * R * persp, cy - y2 * R * persp, z2 > HORIZON_Z]
    }

    /* ---------- 命中检测 ---------- */

    const inPolygon = (lon: number, lat: number, ll: Float32Array): boolean => {
      let inside = false
      const n = ll.length / 2
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const xi = ll[i * 2]
        const yi = ll[i * 2 + 1]
        const xj = ll[j * 2]
        const yj = ll[j * 2 + 1]
        if (yi > lat !== yj > lat) {
          const t = (lat - yi) / (yj - yi)
          if (lon < xi + t * (xj - xi)) inside = !inside
        }
      }
      return inside
    }

    const hitTest = (mx: number, my: number): string | null => {
      const u = (mx - cx) / R
      const v = -(my - cy) / R
      const q = u * u + v * v
      // 透视下球体轮廓略大于 R：z≈0.1 处的投影半径最大
      const qMax = 1 / (1 - (PERSP_K / FOCAL) ** 2)
      if (q > qMax) return null
      // 透视反解：s = F / (F - P·R·z2)，令 t = 1/s，
      // 由 x1²+y2²+z2²=1 得 (A²+q)t² - 2A²t + (A²-1) = 0，
      // 判别式 A²(1-q)+q；取较小根（离相机最近的正面交点）
      const disc = Math.sqrt(Math.max(0, PERSP_A2 * (1 - q) + q))
      const t = (PERSP_A2 - disc) / (PERSP_A2 + q)
      const z2v = PERSP_A * (1 - t)
      const x1 = u * t
      const y2v = v * t
      const wy = y2v * cosX + z2v * sinX
      const z1 = -y2v * sinX + z2v * cosX
      const wx = x1 * cosY - z1 * sinY
      const wz = x1 * sinY + z1 * cosY
      const lat = Math.asin(clamp(wy, -1, 1)) / DEG
      const lon = Math.atan2(wx, wz) / DEG

      for (const c of live.current.countries) {
        const rings = parsed.byName.get(c.mapName)
        if (!rings) continue
        for (const ring of rings) {
          for (const shift of [0, 360, -360]) {
            if (inPolygon(lon + shift, lat, ring.ll)) return c.id
          }
        }
      }
      // 兜底：靠近节点也算命中
      let best: string | null = null
      let bestD = 15
      for (const c of live.current.countries) {
        const v = nodeVec.get(c.id)
        if (!v) continue
        const [sx, sy, vis] = project(v[0], v[1], v[2])
        if (!vis) continue
        const d = Math.hypot(sx - mx, sy - my)
        if (d < bestD) {
          bestD = d
          best = c.id
        }
      }
      return best
    }

    /* ---------- 绘制 ---------- */

    const drawRings = (
      rings: Ring[],
      front: boolean,
      strokeStyle: string,
      lineWidth: number,
      opts?: { dash?: number[]; fill?: string; glow?: number },
    ) => {
      ctx.save()
      ctx.lineJoin = 'round'
      ctx.lineCap = 'round'
      ctx.lineWidth = lineWidth
      ctx.strokeStyle = strokeStyle
      ctx.setLineDash(opts?.dash ?? [])
      if (opts?.glow) {
        ctx.shadowColor = strokeStyle
        ctx.shadowBlur = opts.glow
      }
      for (const ring of rings) {
        ctx.beginPath()
        let pen = false
        let hidden = false
        const v = ring.v
        for (let i = 0; i < ring.n; i++) {
          const [sx, sy, vis] = project(v[i * 3], v[i * 3 + 1], v[i * 3 + 2])
          if (vis !== front) {
            pen = false
            hidden = true
            continue
          }
          if (pen) ctx.lineTo(sx, sy)
          else {
            ctx.moveTo(sx, sy)
            pen = true
          }
        }
        ctx.stroke()
        if (front && !hidden && opts?.fill) {
          ctx.fillStyle = opts.fill
          ctx.fill()
        }
      }
      ctx.restore()
    }

    const drawGlobe = (time: number, hover: string | null) => {
      syncCamera()
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)

      const pulse = 0.5 + 0.5 * Math.sin(time / 900)

      // 球体底色
      const body = ctx.createRadialGradient(cx, cy, R * 0.1, cx, cy, R)
      body.addColorStop(0, 'rgba(10, 34, 27, 0.72)')
      body.addColorStop(0.72, 'rgba(6, 22, 18, 0.62)')
      body.addColorStop(1, 'rgba(4, 14, 12, 0.18)')
      ctx.beginPath()
      ctx.arc(cx, cy, R, 0, Math.PI * 2)
      ctx.fillStyle = body
      ctx.fill()

      // 球面光照：左上方受光、右下方阴影，强化立体感
      ctx.save()
      ctx.beginPath()
      ctx.arc(cx, cy, R, 0, Math.PI * 2)
      ctx.clip()
      const lit = ctx.createRadialGradient(
        cx - R * 0.34, cy - R * 0.38, R * 0.04,
        cx - R * 0.08, cy - R * 0.1, R * 1.22,
      )
      lit.addColorStop(0, 'rgba(190, 255, 232, 0.16)')
      lit.addColorStop(0.42, 'rgba(120, 220, 190, 0.05)')
      lit.addColorStop(0.76, 'rgba(0, 0, 0, 0.10)')
      lit.addColorStop(1, 'rgba(0, 0, 0, 0.36)')
      ctx.fillStyle = lit
      ctx.fillRect(cx - R, cy - R, R * 2, R * 2)
      ctx.restore()

      // 外圈光晕
      const halo = ctx.createRadialGradient(cx, cy, R * 0.94, cx, cy, R * 1.14)
      halo.addColorStop(0, `rgba(84, 235, 190, ${0.16 + pulse * 0.08})`)
      halo.addColorStop(1, 'rgba(84, 235, 190, 0)')
      ctx.beginPath()
      ctx.arc(cx, cy, R * 1.14, 0, Math.PI * 2)
      ctx.fillStyle = halo
      ctx.fill()

      // 背面经纬网（玻璃感）
      drawRings(GRATICULE, false, 'rgba(72, 176, 148, 0.13)', 0.8)

      // 背面国土轮廓
      drawRings(parsed.all, false, 'rgba(64, 158, 132, 0.16)', 0.7)

      // 正面经纬网
      drawRings(GRATICULE, true, 'rgba(96, 220, 186, 0.17)', 0.8)

      // 正面国土填充 + 边界
      drawRings(parsed.all, true, 'rgba(124, 246, 205, 0.78)', 1.05, {
        fill: 'rgba(24, 120, 92, 0.16)',
      })

      // 高亮国家
      const sel = live.current.selectedId
      const selRings = sel ? parsed.byName.get(live.current.countries.find(c => c.id === sel)?.mapName ?? '') : undefined
      if (selRings) {
        drawRings(selRings, true, 'rgba(240, 208, 126, 0.95)', 1.9, {
          fill: 'rgba(201, 169, 97, 0.28)',
          glow: 16,
        })
      }
      if (hover && hover !== sel) {
        const hovRings = parsed.byName.get(live.current.countries.find(c => c.id === hover)?.mapName ?? '')
        if (hovRings) {
          drawRings(hovRings, true, 'rgba(160, 255, 216, 0.95)', 1.7, {
            fill: 'rgba(120, 255, 205, 0.16)',
            glow: 12,
          })
        }
      }

      // 网络连线（大圆插值）
      ctx.save()
      ctx.setLineDash([3, 5])
      ctx.strokeStyle = 'rgba(110, 232, 200, 0.22)'
      ctx.lineWidth = 0.9
      for (const [a, b] of live.current.links) {
        const va = nodeVec.get(a)
        const vb = nodeVec.get(b)
        if (!va || !vb) continue
        ctx.beginPath()
        let pen = false
        for (let t = 0; t <= 28; t++) {
          const k = t / 28
          let x = va[0] * (1 - k) + vb[0] * k
          let y = va[1] * (1 - k) + vb[1] * k
          let z = va[2] * (1 - k) + vb[2] * k
          const len = Math.hypot(x, y, z) || 1
          x /= len
          y /= len
          z /= len
          const [sx, sy, vis] = project(x, y, z)
          if (!vis) {
            pen = false
            continue
          }
          if (pen) ctx.lineTo(sx, sy)
          else {
            ctx.moveTo(sx, sy)
            pen = true
          }
        }
        ctx.stroke()
      }
      ctx.restore()

      // 节点 + 标签
      const labels: {
        x: number
        y: number
        name: string
        alpha: number
        sel: boolean
        hov: boolean
        hide: boolean
        order: number
      }[] = []
      for (const c of live.current.countries) {
        const v = nodeVec.get(c.id)
        if (!v) continue
        const [sx, sy, vis] = project(v[0], v[1], v[2])
        if (!vis) continue
        // 靠近边缘时淡出，避免贴边突兀
        const depth = Math.max(0, Math.min(1, ((sx - cx) ** 2 + (sy - cy) ** 2) / (R * R)))
        const alpha = 1 - depth * 0.55
        const isSel = c.id === sel
        const isHov = hover === c.id
        ctx.beginPath()
        ctx.arc(sx, sy, isSel ? 4.6 : 2.6, 0, Math.PI * 2)
        ctx.fillStyle = isSel
          ? `rgba(245, 214, 132, ${alpha})`
          : isHov
            ? `rgba(170, 255, 220, ${alpha})`
            : `rgba(126, 240, 205, ${alpha * 0.9})`
        ctx.fill()
        if (isSel || isHov) {
          ctx.beginPath()
          ctx.arc(sx, sy, (isSel ? 9 : 7) + pulse * 2.5, 0, Math.PI * 2)
          ctx.strokeStyle = isSel ? 'rgba(245, 214, 132, 0.55)' : 'rgba(170, 255, 220, 0.45)'
          ctx.lineWidth = 1
          ctx.stroke()
        }
        labels.push({
          x: sx + 8,
          y: sy - 6,
          name: c.name,
          alpha,
          sel: isSel,
          hov: isHov,
          hide: !!c.hideLabel,
          order: labels.length,
        })
      }

      // 标签避让：选中 / 悬停优先，其余按数据顺序，重叠的跳过
      if (R > 150) {
        ctx.font = '600 11px "JetBrains Mono", Consolas, monospace'
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        const placed: { x0: number; y0: number; x1: number; y1: number }[] = []
        const ordered = labels.slice().sort((a, b) => {
          const pa = a.sel ? 2 : a.hov ? 1 : 0
          const pb = b.sel ? 2 : b.hov ? 1 : 0
          return pb - pa || a.order - b.order
        })
        for (const l of ordered) {
          if (l.hide && !l.sel && !l.hov) continue
          let w = LABEL_WIDTHS.get(l.name)
          if (w === undefined) {
            w = ctx.measureText(l.name).width
            LABEL_WIDTHS.set(l.name, w)
          }
          const x0 = l.x
          const y0 = l.y - 7
          const x1 = l.x + w
          const y1 = l.y + 7
          if (
            placed.some(
              r => x0 < r.x1 + 3 && x1 > r.x0 - 3 && y0 < r.y1 + 2 && y1 > r.y0 - 2
            )
          ) {
            continue
          }
          placed.push({ x0, y0, x1, y1 })
          ctx.fillStyle = l.sel
            ? `rgba(248, 222, 150, ${l.alpha})`
            : `rgba(176, 238, 214, ${l.alpha * 0.82})`
          ctx.fillText(l.name, l.x, l.y)
        }
      }

      // 扫描带（全息感）
      ctx.save()
      ctx.beginPath()
      ctx.arc(cx, cy, R, 0, Math.PI * 2)
      ctx.clip()
      const bandY = cy + Math.sin(time / 1400) * R * 0.85
      const band = ctx.createLinearGradient(0, bandY - 26, 0, bandY + 26)
      band.addColorStop(0, 'rgba(120, 255, 210, 0)')
      band.addColorStop(0.5, 'rgba(120, 255, 210, 0.055)')
      band.addColorStop(1, 'rgba(120, 255, 210, 0)')
      ctx.fillStyle = band
      ctx.fillRect(cx - R, bandY - 26, R * 2, 52)
      ctx.restore()

      // 球体边缘 + 旋转虚线环
      ctx.beginPath()
      ctx.arc(cx, cy, R, 0, Math.PI * 2)
      ctx.strokeStyle = `rgba(110, 245, 205, ${0.32 + pulse * 0.12})`
      ctx.lineWidth = 1.1
      ctx.stroke()

      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate(time / 2200)
      ctx.beginPath()
      ctx.arc(0, 0, R * 1.07, 0, Math.PI * 2)
      ctx.setLineDash([12, 16])
      ctx.strokeStyle = 'rgba(106, 226, 194, 0.22)'
      ctx.lineWidth = 1
      ctx.stroke()
      ctx.restore()

      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate(-time / 3200)
      ctx.beginPath()
      ctx.arc(0, 0, R * 1.13, 0, Math.PI * 2)
      ctx.setLineDash([4, 26])
      ctx.strokeStyle = 'rgba(201, 169, 97, 0.20)'
      ctx.lineWidth = 1.2
      ctx.stroke()
      ctx.restore()
    }

    /* ---------- 国家玻璃平面视图（赛博绿发光立体风） ---------- */

    let countryZoom = 1
    let countryPanX = 0
    let countryPanY = 0
    let hoverProvinceId: string | null = null
    let hoverHubId: string | null = null  // 当前 hover 的企业 hub
    let countryCloseRect = { x: 0, y: 0, w: 0, h: 0 }
    let hubSeed = 0  // 每帧用同一随机高度

    /** 等距圆柱投影：lon/lat → 平面 x/y（以国家中心为原点） */
    const projectFlat = (lon: number, lat: number, clat: number, clon: number, scale: number) => {
      return [(lon - clon) * DEG * scale, -(lat - clat) * DEG * scale]
    }

    /** 画多边形的 3D 立体厚度底（模拟从地面立起来的厚度） */
    const drawPolyThickness = (poly: [number, number][], clat: number, clon: number, scale: number, cx: number, cy: number, depth = 12) => {
      if (poly.length < 3) return
      // 背面阴影层（最暗的底层）
      ctx.save()
      ctx.beginPath()
      for (let i = 0; i < poly.length; i++) {
        const [lon, lat] = poly[i]
        const [px, py] = projectFlat(lon, lat, clat, clon, scale)
        if (i === 0) ctx.moveTo(cx + px + depth, cy + py + depth)
        else ctx.lineTo(cx + px + depth, cy + py + depth)
      }
      ctx.closePath()
      ctx.fillStyle = 'rgba(5, 15, 10, 0.95)'
      ctx.fill()
      // 中间层（侧面渐变）
      ctx.beginPath()
      for (let i = 0; i < poly.length; i++) {
        const [lon, lat] = poly[i]
        const [px, py] = projectFlat(lon, lat, clat, clon, scale)
        if (i === 0) ctx.moveTo(cx + px + depth * 0.4, cy + py + depth * 0.4)
        else ctx.lineTo(cx + px + depth * 0.4, cy + py + depth * 0.4)
      }
      ctx.closePath()
      const mGrad = ctx.createLinearGradient(cx, cy, cx + depth, cy + depth)
      mGrad.addColorStop(0, 'rgba(30, 100, 55, 0.9)')
      mGrad.addColorStop(0.5, 'rgba(15, 55, 30, 0.9)')
      mGrad.addColorStop(1, 'rgba(5, 20, 12, 0.95)')
      ctx.fillStyle = mGrad
      ctx.fill()
      ctx.restore()
    }

    function drawCountry(_time: number) {
      const exp = live.current.expandedId
      if (!exp) return
      const country = live.current.countries.find(c => c.id === exp)
      if (!country) return
      const rings = parsed.byName.get(country.mapName) ?? []
      const provinces = live.current.provinces?.[exp] ?? []

      // ── 高分屏适配：先 setTransform 缩放坐标系，再清屏 ──
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)

      const cx0 = width / 2 + countryPanX
      const cy0 = height / 2 + countryPanY

      // ── 用国家真实边界 bbox 算缩放（这样地图就能摆正，center=真实地理中心） ──
      let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity
      for (const ring of rings) {
        for (let i = 0; i < ring.n; i++) {
          const llx = ring.ll[i * 2]
          const lly = ring.ll[i * 2 + 1]
          if (llx < minLon) minLon = llx; if (llx > maxLon) maxLon = llx
          if (lly < minLat) minLat = lly; if (lly > maxLat) maxLat = lly
        }
      }
      if (!isFinite(minLon)) { minLon = country.lon - 12; maxLon = country.lon + 12; minLat = country.lat - 8; maxLat = country.lat + 8 }

      // 摆正：国家地理中心 = (min+max)/2，不再用 country.lon/lat 偏移
      const centerLon = (minLon + maxLon) / 2
      const centerLat = (minLat + maxLat) / 2

      const spanLon = Math.max(1, maxLon - minLon)
      const spanLat = Math.max(1, maxLat - minLat)
      const fitScale = Math.min(width * 0.72 / (spanLon * DEG), height * 0.72 / (spanLat * DEG)) * countryZoom

      // ── 背景：深蓝灰（对齐图一，不是深绿） + 暗角 ──
      ctx.fillStyle = '#0c1419'
      ctx.fillRect(0, 0, width, height)
      const vignette = ctx.createRadialGradient(width / 2, height / 2, height * 0.25, width / 2, height / 2, height * 0.9)
      vignette.addColorStop(0, 'rgba(0, 0, 0, 0)')
      vignette.addColorStop(1, 'rgba(0, 0, 0, 0.85)')
      ctx.fillStyle = vignette
      ctx.fillRect(0, 0, width, height)

      // ── 世界地图背景参照（周边国家淡灰色轮廓，对齐图一） ──
      // 把所有 ring 用 centerLon/centerLat 平移 → 画暗色世界地图，跳过当前国家自己的 rings
      ctx.save()
      for (const ring of parsed.all) {
        // 判断是不是当前国家的 ring（通过 ll 坐标重叠判断太复杂，换做法：跳过包含在当前国家 bbox 内的）
        // 简单做法：跳过面积和当前国家接近的所有 ring
        let insideCur = true
        for (let i = 0; i < ring.n && insideCur; i++) {
          const llx = ring.ll[i * 2]
          const lly = ring.ll[i * 2 + 1]
          // 当前国家 bbox 外还有不少点 → 不是当前国家
          if (llx < minLon - 2 || llx > maxLon + 2 || lly < minLat - 2 || lly > maxLat + 2) insideCur = false
        }
        if (insideCur) continue // 跳过当前国家的 ring

        ctx.beginPath()
        for (let i = 0; i < ring.n; i++) {
          const lon = ring.ll[i * 2]
          const lat = ring.ll[i * 2 + 1]
          const [px, py] = projectFlat(lon, lat, centerLat, centerLon, fitScale)
          if (i === 0) ctx.moveTo(cx0 + px, cy0 + py)
          else ctx.lineTo(cx0 + px, cy0 + py)
        }
        ctx.closePath()
        ctx.fillStyle = 'rgba(35, 48, 56, 0.55)'
        ctx.fill()
        ctx.strokeStyle = 'rgba(70, 95, 108, 0.45)'
        ctx.lineWidth = 0.7
        ctx.stroke()
      }
      ctx.restore()

      // ── 3D 立体底座（向屏幕下方偏移 30px，暗黑绿填充 + 侧面渐变） ──
      for (const ring of rings) {
        const pts: [number, number][] = []
        for (let i = 0; i < ring.n; i++) pts.push([ring.ll[i * 2], ring.ll[i * 2 + 1]])
        drawPolyThickness(pts, centerLat, centerLon, fitScale, cx0, cy0, 30)
      }

      // ── 国家主体顶（亮绿色整体填充，在底座之上） ──
      ctx.save()
      for (const ring of rings) {
        ctx.beginPath()
        for (let i = 0; i < ring.n; i++) {
          const lon = ring.ll[i * 2]
          const lat = ring.ll[i * 2 + 1]
          const [px, py] = projectFlat(lon, lat, centerLat, centerLon, fitScale)
          if (i === 0) ctx.moveTo(cx0 + px, cy0 + py)
          else ctx.lineTo(cx0 + px, cy0 + py)
        }
        ctx.closePath()
        ctx.fillStyle = 'rgba(42, 195, 115, 0.25)'
        ctx.fill()
      }
      ctx.restore()

      // ── 省份数据准备（优先真实 GeoJSON rings，fallback 到简化 poly 或自动六边形） ──
      const realProvinces = activeProvinceRings.current
      const normName = (n: string) => n.replace(/(省|市|自治区|特别行政区|直辖市|地区|州)$/u, '').trim()
      const findRings = (p: GlobeProvince): Ring[] | null => {
        if (!realProvinces) return null
        // 1. 先用 GEOJSON_NAME_TO_PROV_ID 反向找（GlobeProvince.id → GeoJSON name key）
        //    GeoJSON 存 key 时用了 GEOJSON name（bayern），这里查反向：
        //    遍历 GEOJSON_NAME_TO_PROV_ID 找哪个 key 映射到 p.id
        for (const [geoName, gpId] of Object.entries(GEOJSON_NAME_TO_PROV_ID)) {
          if (gpId === p.id) {
            const hit = realProvinces.get(geoName)
            if (hit) return hit.rings
          }
        }
        // 2. 直接用 GlobeProvince.nameEn（如果有，比如 Bayern）
        if (p.nameEn) {
          const hit = realProvinces.get(p.nameEn.toLowerCase()) || realProvinces.get(p.nameEn)
          if (hit) return hit.rings
        }
        // 3. normName 后查（中文省名）
        const k = normName(p.name)
        const hit2 = realProvinces.get(k) || realProvinces.get(p.name)
        return hit2?.rings ?? null
      }
      type ProvDraw = { id: string; name: string; rings: Ring[]; hubs: GlobeProvince['hubs'] }
      const drawList: ProvDraw[] = provinces.map(p => {
        const real = findRings(p)
        if (real && real.length > 0) return { id: p.id, name: p.name, rings: real, hubs: p.hubs ?? [] }
        const hex = buildProvHex(p)
        return { id: p.id, name: p.name, rings: hex ? [hex] : [], hubs: p.hubs ?? [] }
      })
      if (realProvinces) {
        const provNames = new Set(drawList.map(d => normName(d.name)))
        for (const [key, val] of realProvinces) {
          // 先尝试匹配到 GlobeProvince（用 GEOJSON_NAME_TO_PROV_ID 映射）
          const gpid = GEOJSON_NAME_TO_PROV_ID[key]
          const existingByGpId = gpid ? drawList.find(d => d.id === gpid) : null
          const existingByName = provNames.has(key)
          if (existingByGpId && existingByGpId.rings.length === 0) {
            // GlobeProvince 有 id 但没 real GeoJSON rings → 补上
            existingByGpId.rings = val.rings
          } else if (existingByName) {
            // 已有同名的 → 跳过
          } else {
            // 完全新的（GeoJSON 有但 GlobeProvince 里没有）→ 用映射 id push 或 key 作为 fallback
            const pushId = gpid ?? key
            const foundProv = gpid ? provinces.find(p => p.id === gpid) : null
            drawList.push({ id: pushId, name: val.name, rings: val.rings, hubs: foundProv?.hubs ?? [] })
          }
        }
      }

      // ── 省份填充（半透明亮绿）+ hover 立体突起 ──
      for (const pd of drawList) {
        if (!pd.rings || pd.rings.length === 0) continue
        const isHover = hoverProvinceId === pd.id
        ctx.save()
        if (isHover) {
          for (const ring of pd.rings) {
            const pts: [number, number][] = []
            for (let i = 0; i < ring.n; i++) pts.push([ring.ll[i * 2], ring.ll[i * 2 + 1]])
            drawPolyThickness(pts, centerLat, centerLon, fitScale, cx0, cy0, 22)  // 突起 14→22
          }
        }
        for (const ring of pd.rings) {
          ctx.beginPath()
          for (let i = 0; i < ring.n; i++) {
            const lon = ring.ll[i * 2]
            const lat = ring.ll[i * 2 + 1]
            const [px, py] = projectFlat(lon, lat, centerLat, centerLon, fitScale)
            if (i === 0) ctx.moveTo(cx0 + px, cy0 + py)
            else ctx.lineTo(cx0 + px, cy0 + py)
          }
          ctx.closePath()
          if (isHover) {
            ctx.fillStyle = 'rgba(100, 255, 170, 0.58)'   // 更亮
            ctx.shadowColor = 'rgba(100, 255, 160, 0.95)'
            ctx.shadowBlur = 36                            // 20→36
          } else {
            ctx.fillStyle = 'rgba(55, 210, 130, 0.28)'
            ctx.shadowBlur = 0
          }
          ctx.fill()
          ctx.shadowBlur = 0
          ctx.strokeStyle = isHover ? 'rgba(220, 255, 230, 1)' : 'rgba(110, 230, 160, 0.65)'
          ctx.lineWidth = isHover ? 1.5 : 0.8
          ctx.stroke()
        }
        ctx.restore()
      }

      // ── 国家轮廓发光描边（图一最亮的绿色外发光） ──
      ctx.save()
      ctx.shadowColor = 'rgba(80, 255, 150, 0.9)'
      ctx.shadowBlur = 22
      for (const ring of rings) {
        ctx.beginPath()
        for (let i = 0; i < ring.n; i++) {
          const lon = ring.ll[i * 2]
          const lat = ring.ll[i * 2 + 1]
          const [px, py] = projectFlat(lon, lat, centerLat, centerLon, fitScale)
          if (i === 0) ctx.moveTo(cx0 + px, cy0 + py)
          else ctx.lineTo(cx0 + px, cy0 + py)
        }
        ctx.closePath()
        ctx.strokeStyle = 'rgba(220, 255, 235, 0.95)'
        ctx.lineWidth = 2.2
        ctx.stroke()
      }
      ctx.shadowBlur = 0
      ctx.restore()

      // ── 龙头企业：简洁发光圆点 + 企业名/总部标签（低调，不挡地图） ──
      hubSeed++
      for (const pd of drawList) {
        if (!pd.hubs?.length) continue
        for (let hi = 0; hi < pd.hubs.length; hi++) {
          const hub = pd.hubs[hi]
          const [lon, lat] = hub
          const [px, py] = projectFlat(lon, lat, centerLat, centerLon, fitScale)
          const x = cx0 + px
          const y = cy0 + py
          // 发光圆点（hover 时放大 + 更亮）
          const isHoverDot = hoverHubId === `${pd.id}-${hi}`
          const r = isHoverDot ? 5.2 : 3.2
          ctx.save()
          ctx.shadowColor = isHoverDot ? 'rgba(220, 255, 235, 1)' : 'rgba(80, 255, 150, 0.9)'
          ctx.shadowBlur = isHoverDot ? 16 : 8
          ctx.beginPath()
          ctx.arc(x, y, r, 0, Math.PI * 2)
          ctx.fillStyle = isHoverDot ? 'rgba(250, 255, 252, 1)' : 'rgba(230, 255, 240, 1)'
          ctx.fill()
          ctx.shadowBlur = 0
          ctx.restore()
        }
      }

      // 标题
      ctx.font = '700 20px "JetBrains Mono", Consolas, monospace'
      ctx.fillStyle = 'rgba(200, 255, 220, 0.95)'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'top'
      ctx.shadowColor = 'rgba(80, 255, 150, 0.5)'
      ctx.shadowBlur = 8
      const title = `${country.flag ?? ''} ${country.name}${country.nameEn ? ' · ' + country.nameEn : ''}`
      ctx.fillText(title, width / 2, 24)
      ctx.shadowBlur = 0

      // ✕ 关闭按钮
      const closeSize = 36
      const cx1 = width - closeSize - 18
      const cy1 = 18
      countryCloseRect = { x: cx1, y: cy1, w: closeSize, h: closeSize }
      ctx.fillStyle = 'rgba(60, 200, 120, 0.12)'
      ctx.strokeStyle = 'rgba(120, 255, 170, 0.6)'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.roundRect(cx1, cy1, closeSize, closeSize, 8)
      ctx.fill()
      ctx.stroke()
      ctx.strokeStyle = 'rgba(180, 255, 210, 0.95)'
      ctx.lineWidth = 2
      const cx2 = cx1 + closeSize / 2
      const cy2 = cy1 + closeSize / 2
      ctx.beginPath()
      ctx.moveTo(cx2 - 9, cy2 - 9); ctx.lineTo(cx2 + 9, cy2 + 9)
      ctx.moveTo(cx2 + 9, cy2 - 9); ctx.lineTo(cx2 - 9, cy2 + 9)
      ctx.stroke()
    }

    /* ---------- 动画循环 ---------- */

    let hoverCache: string | null = live.current.hoverId
    let lastTime = 0

    const frame = (time: number) => {
      const dt = lastTime ? Math.min(64, time - lastTime) : 16
      lastTime = time
      const expanded = live.current.expandedId
      if (!expanded) {
        // 球面模式：旋转惯性 + 闲置自转
        if (!dragging) {
          yaw += velYaw
          pitch += velPitch
          velYaw *= 0.9
          velPitch *= 0.9
          if (Math.abs(velYaw) < 1e-5) velYaw = 0
          if (Math.abs(velPitch) < 1e-5) velPitch = 0
          if (time - lastInteract > 2200) yaw += dt * 0.000032
        }
        pitch = clamp(pitch, -78 * DEG, 78 * DEG)
        drawGlobe(time, hoverCache)
      } else {
        // 平面玻璃模式：pan/zoom 惯性
        if (!dragging) {
          countryPanX += velYaw
          countryPanY += velPitch
          velYaw *= 0.9
          velPitch *= 0.9
          if (Math.abs(velYaw) < 0.02) velYaw = 0
          if (Math.abs(velPitch) < 0.02) velPitch = 0
        }
        drawCountry(time)
      }
      raf = requestAnimationFrame(frame)
    }

    /* ---------- 交互 ---------- */

    const rectOf = () => canvas.getBoundingClientRect()

    const hitTestProvince = (mx: number, my: number): GlobeProvince | null => {
      const exp = live.current.expandedId
      if (!exp) return null
      const country = live.current.countries.find(c => c.id === exp)
      if (!country) return null
      const provinces = live.current.provinces?.[exp] ?? []
      const cx0 = width / 2 + countryPanX
      const cy0 = height / 2 + countryPanY
      let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity
      const rings = parsed.byName.get(country.mapName) ?? []
      for (const ring of rings) {
        for (let i = 0; i < ring.n; i++) {
          const llx = ring.ll[i * 2]
          const lly = ring.ll[i * 2 + 1]
          if (llx < minLon) minLon = llx; if (llx > maxLon) maxLon = llx
          if (lly < minLat) minLat = lly; if (lly > maxLat) maxLat = lly
        }
      }
      if (!isFinite(minLon)) { minLon = country.lon - 12; maxLon = country.lon + 12; minLat = country.lat - 8; maxLat = country.lat + 8 }
      const centerLon = (minLon + maxLon) / 2
      const centerLat = (minLat + maxLat) / 2
      const spanLon = Math.max(1, maxLon - minLon)
      const spanLat = Math.max(1, maxLat - minLat)
      const fitScale = Math.min(width * 0.72 / (spanLon * DEG), height * 0.72 / (spanLat * DEG)) * countryZoom
      const realProvinces = activeProvinceRings.current
      const pointInRing = (ring: Ring): boolean => {
        let inside = false
        for (let j = 0, k = ring.n - 1; j < ring.n; k = j++) {
          const lon0 = ring.ll[k * 2], lat0 = ring.ll[k * 2 + 1]
          const lon1 = ring.ll[j * 2], lat1 = ring.ll[j * 2 + 1]
          const [x0, y0] = projectFlat(lon0, lat0, centerLat, centerLon, fitScale)
          const [x1, y1] = projectFlat(lon1, lat1, centerLat, centerLon, fitScale)
          const xi = mx - cx0, yi = my - cy0
          const intersect = ((y0 > yi) !== (y1 > yi)) &&
            (xi < ((x1 - x0) * (yi - y0)) / (y1 - y0 + 1e-9) + x0)
          if (intersect) inside = !inside
        }
        return inside
      }
      // 优先用真实 GeoJSON rings（倒序，后画的在上层）
      if (realProvinces && realProvinces.size > 0) {
        const entries = Array.from(realProvinces.entries())
        for (let i = entries.length - 1; i >= 0; i--) {
          const [key, val] = entries[i]
          // MultiPolygon：只要有一个 outer ring 包含点就算命中
          let hit = false
          let isInner = false
          for (const ring of val.rings) {
            const inRing = pointInRing(ring)
            if (isInner) hit = hit && !inRing
            else if (inRing) hit = true
            isInner = true
          }
          if (hit) {
            return matchProvById(key, val.name, provinces)
          }
        }
      }
      // fallback：简化 poly / 自动六边形（无真实 GeoJSON 的省也能交互）
      for (let i = provinces.length - 1; i >= 0; i--) {
        const p = provinces[i]
        const ring = buildProvHex(p)
        if (!ring) continue
        let inside = false
        for (let j = 0, k = ring.n - 1; j < ring.n; k = j++) {
          const lon0 = ring.ll[k * 2], lat0 = ring.ll[k * 2 + 1]
          const lon1 = ring.ll[j * 2], lat1 = ring.ll[j * 2 + 1]
          const [x0, y0] = projectFlat(lon0, lat0, centerLat, centerLon, fitScale)
          const [x1, y1] = projectFlat(lon1, lat1, centerLat, centerLon, fitScale)
          const xi = mx - cx0, yi = my - cy0
          const intersect = ((y0 > yi) !== (y1 > yi)) &&
            (xi < ((x1 - x0) * (yi - y0)) / (y1 - y0 + 1e-9) + x0)
          if (intersect) inside = !inside
        }
        if (inside) return p
      }
      return null
    }

    const updateHover = (mx: number, my: number) => {
      if (live.current.expandedId) {
        const prov = hitTestProvince(mx, my)
        if (prov?.id !== hoverProvinceId) {
          hoverProvinceId = prov?.id ?? null
          live.current.onHoverProvince?.(prov ?? null)
        }
        // 同时检测 hub（企业圆点）hover
        let newHubId: string | null = null
        const exp = live.current.expandedId
        const country = live.current.countries.find(c => c.id === exp)
        if (country) {
          const cx0 = width / 2 + countryPanX
          const cy0 = height / 2 + countryPanY
          let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity
          const rings = parsed.byName.get(country.mapName) ?? []
          for (const ring of rings) {
            for (let i = 0; i < ring.n; i++) {
              const llx = ring.ll[i * 2], lly = ring.ll[i * 2 + 1]
              if (llx < minLon) minLon = llx; if (llx > maxLon) maxLon = llx
              if (lly < minLat) minLat = lly; if (lly > maxLat) maxLat = lly
            }
          }
          if (isFinite(minLon)) {
            const centerLon = (minLon + maxLon) / 2, centerLat = (minLat + maxLat) / 2
            const spanLon = Math.max(1, maxLon - minLon), spanLat = Math.max(1, maxLat - minLat)
            const fitScale = Math.min(width * 0.72 / (spanLon * DEG), height * 0.72 / (spanLat * DEG)) * countryZoom
            const provList = live.current.provinces?.[exp] ?? []
            const realProvinces = activeProvinceRings.current
            const normName = (n: string) => n.replace(/(省|市|自治区|特别行政区|直辖市|地区|州)$/u, '').trim()
            const drawList: GlobeProvince[] = provList.map(p => ({ ...p, hubs: p.hubs ?? [] }))
            if (realProvinces) {
              const provNames = new Set(drawList.map(d => normName(d.name)))
              for (const [key, val] of realProvinces) {
                if (!provNames.has(key)) drawList.push({ id: key, name: val.name, poly: [], hubs: [] })
              }
            }
            for (let pi = drawList.length - 1; pi >= 0 && !newHubId; pi--) {
              const pd = drawList[pi]
              if (!pd.hubs?.length) continue
              for (let hi = 0; hi < pd.hubs.length; hi++) {
                const [hLon, hLat] = pd.hubs[hi]
                const [px, py] = projectFlat(hLon, hLat, centerLat, centerLon, fitScale)
                const hx = cx0 + px, hy = cy0 + py
                const dx = mx - hx, dy = my - hy
                if (dx * dx + dy * dy <= 16 * 16) { newHubId = `${pd.id}-${hi}`; break }
              }
            }
          }
        }
        if (newHubId !== hoverHubId) hoverHubId = newHubId
        canvas.style.cursor = newHubId || prov ? 'pointer' : 'grab'
        return
      }
      const id = hitTest(mx, my)
      if (id !== hoverCache) {
        hoverCache = id
        live.current.onHover(id)
      }
      canvas.style.cursor = id ? 'pointer' : 'grab'
    }

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.button !== 2) return
      if (e.button === 2) e.preventDefault()
      const rect = rectOf()
      const mx = e.clientX - rect.left
      const my = e.clientY - rect.top
      // expanded 模式：点击 ✕ 关闭按钮区域立即关闭
      if (live.current.expandedId) {
        const cr = countryCloseRect
        if (mx >= cr.x && mx <= cr.x + cr.w && my >= cr.y && my <= cr.y + cr.h) {
          live.current.onCloseExpand()
          return
        }
        // 点击 hub（龙头企业圆点）→ 触发 onHubClick
        const exp = live.current.expandedId
        const country = live.current.countries.find(c => c.id === exp)
        if (country && live.current.onHubClick) {
          const cx0 = width / 2 + countryPanX
          const cy0 = height / 2 + countryPanY
          let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity
          const rings = parsed.byName.get(country.mapName) ?? []
          for (const ring of rings) {
            for (let i = 0; i < ring.n; i++) {
              const llx = ring.ll[i * 2], lly = ring.ll[i * 2 + 1]
              if (llx < minLon) minLon = llx; if (llx > maxLon) maxLon = llx
              if (lly < minLat) minLat = lly; if (lly > maxLat) maxLat = lly
            }
          }
          if (isFinite(minLon)) {
            const centerLon = (minLon + maxLon) / 2
            const centerLat = (minLat + maxLat) / 2
            const spanLon = Math.max(1, maxLon - minLon)
            const spanLat = Math.max(1, maxLat - minLat)
            const fitScale = Math.min(width * 0.72 / (spanLon * DEG), height * 0.72 / (spanLat * DEG)) * countryZoom
            const provList = live.current.provinces?.[exp] ?? []
            const realProvinces = activeProvinceRings.current
            const normName = (n: string) => n.replace(/(省|市|自治区|特别行政区|直辖市|地区|州)$/u, '').trim()
            const drawList: GlobeProvince[] = provList.map(p => ({
              ...p,
              hubs: p.hubs ?? [],
            }))
            if (realProvinces) {
              const provNames = new Set(drawList.map(d => normName(d.name)))
              for (const [key, val] of realProvinces) {
                if (!provNames.has(key)) {
                  drawList.push({ id: key, name: val.name, poly: [], hubs: [] })
                }
              }
            }
            // 倒序，后画的在上层先检测
            for (let pi = drawList.length - 1; pi >= 0; pi--) {
              const pd = drawList[pi]
              if (!pd.hubs?.length) continue
              for (let hi = 0; hi < pd.hubs.length; hi++) {
                const hub = pd.hubs[hi]
                const [hLon, hLat, hName, hHQ, hDesc] = hub
                const [px, py] = projectFlat(hLon, hLat, centerLat, centerLon, fitScale)
                const hx = cx0 + px, hy = cy0 + py
                const dx = mx - hx, dy = my - hy
                // 点击半径 16px（比圆点大）
                if (dx * dx + dy * dy <= 16 * 16) {
                  live.current.onHubClick({
                    lon: hLon, lat: hLat, name: hName, hq: hHQ, desc: hDesc,
                    provinceId: pd.id, provinceName: pd.name,
                  })
                  return
                }
              }
            }
          }
        }
      }
      dragging = true
      moved = false
      lastInteract = performance.now()
      lastPX = e.clientX
      lastPY = e.clientY
      velYaw = 0
      velPitch = 0
      canvas.setPointerCapture(e.pointerId)
      canvas.style.cursor = 'grabbing'
    }

    const onPointerMove = (e: PointerEvent) => {
      const rect = rectOf()
      const mx = e.clientX - rect.left
      const my = e.clientY - rect.top
      if (dragging) {
        lastInteract = performance.now()
        const dx = e.clientX - lastPX
        const dy = e.clientY - lastPY
        lastPX = e.clientX
        lastPY = e.clientY
        if (Math.abs(dx) + Math.abs(dy) > 2) moved = true
        if (live.current.expandedId) {
          // 平面 pan：直接加像素偏移
          countryPanX += dx
          countryPanY += dy
          velYaw = dx * 0.35
          velPitch = dy * 0.35
        } else {
          const k = 0.0052
          yaw += dx * k
          pitch += dy * k
          velYaw = dx * k * 0.5
          velPitch = dy * k * 0.5
        }
      } else {
        updateHover(mx, my)
      }
    }

    const onPointerUp = (e: PointerEvent) => {
      if (!dragging) return
      dragging = false
      canvas.style.cursor = 'grab'
      const rect = rectOf()
      const mx = e.clientX - rect.left
      const my = e.clientY - rect.top
      if (!moved) {
        lastInteract = performance.now()
        if (!live.current.expandedId) {
          const id = hitTest(mx, my)
          if (id) live.current.onSelect(id)
        }
      }
      updateHover(mx, my)
    }

    const onPointerLeave = () => {
      if (live.current.expandedId) {
        if (hoverProvinceId !== null) {
          hoverProvinceId = null
          live.current.onHoverProvince?.(null)
        }
        return
      }
      if (hoverCache !== null) {
        hoverCache = null
        live.current.onHover(null)
      }
    }

    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      lastInteract = performance.now()
      if (live.current.expandedId) {
        const next = countryZoom * Math.exp(-e.deltaY * 0.0012)
        countryZoom = clamp(next, 0.5, 10)
      } else {
        const next = zoom * Math.exp(-e.deltaY * 0.0012)
        zoom = clamp(next, 0.5, 10)
      }
    }

    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(wrap)

    canvas.addEventListener('pointerdown', onPointerDown)
    canvas.addEventListener('pointermove', onPointerMove)
    canvas.addEventListener('pointerup', onPointerUp)
    canvas.addEventListener('pointerleave', onPointerLeave)
    canvas.addEventListener('wheel', onWheel, { passive: false })
    canvas.style.cursor = 'grab'

    raf = requestAnimationFrame(frame)

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointerleave', onPointerLeave)
      canvas.removeEventListener('wheel', onWheel)
    }
  }, [paths])

  return (
    <div className="wm-globe-wrap" ref={wrapRef}>
      <canvas className="wm-globe" ref={canvasRef} role="img" aria-label="全球工业技术交流网络 3D 全息地球" />
      <div className="wm-globe-hint">左键/右键拖动旋转 · 滚轮缩放（0.5–10×） · 点击国家查看</div>
    </div>
  )
}
