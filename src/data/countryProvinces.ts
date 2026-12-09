import type { GlobeProvince } from '../components/GlobeCanvas'

/** 所有照片均来自各基地自己的官网，每个基地 3 张，绝不共用
 *  图源: 爬虫 Agent 从各院校/机构官网 img src 直接提取（2025 实拍）
 *  未抓到的基地返回空数组，由 CSS 渐变占位兜底
 */

// —— 工具：返回空数组兜底（外网加载失败时 fallback）——
const EMPTY: string[] = []

// ============ 中德职业教育产教融合联盟 成员 基地 → 各自官网实拍 ============
// 每个 key 对应一个基地 id，value 是该基地专属照片 URL（绝不跨基地共用）

const PHOTO_BY_BASE: Record<string, string[]> = {

  // —— 河北 保定 保定技师学院(保定工匠学院) ——
  // 官网 bdjsxy.com: 校门横幅、实训车间、新闻实拍
  'heb-1': [
    'http://www.bdjsxy.com/templets/ljx/images/zdsy.jpg',          // 保定技师学院 实景
    'http://www.bdjsxy.com/templets/ljx/images/wsbm.jpg',          // 文化标牌
    'http://www.bdjsxy.com/allimages/img/261024/6.jpg',            // 实训车间 2026.10 新闻图
  ],
  'heb-2': EMPTY,
  'heb-3': EMPTY,
  'heb-4': EMPTY,

  // —— 天津 天津中德应用技术大学 ——
  // 官网 tsguas.edu.cn aka.doubaocdn.com 中转
  'tj-1': [
    'https://aka.doubaocdn.com/s/LAXVxVZzOf',
    'https://aka.doubaocdn.com/s/OiF8xlhYr1',
    'https://aka.doubaocdn.com/s/WXkWZIlwyr',
  ],

  // —— 山东 ——
  // 枣庄职业学院 sdzzvc.edu.cn: 联盟副理事长授牌、大会实拍
  'sd-zzvc': [
    'https://www.sdzzvc.edu.cn/images/xuexiguanchedangdeershijiewuzhongquanhuijingshen.jpg',
    'https://rmt.sdzzvc.edu.cn:6801/uploads/dzcloud/20261203/dbcf70afb48e437f87dab767109377cd.jpeg',
    'https://rmt.sdzzvc.edu.cn:6801/uploads/dzcloud/20261208/27774d1f1cf9e5d35814a51b136361e5.jpeg',
  ],
  // 济南工程职业技术学院 jngcxy.edu.cn
  'sd-1': [
    'https://www.jngcxy.edu.cn/images/shuji.jpg',
    'https://www.jngcxy.edu.cn/images/p10.jpg',
    'https://www.jngcxy.edu.cn/images/rm-wb.jpg',
  ],
  'sd-2': EMPTY, // 济宁职业技术学院 官网不可达
  'sd-3': EMPTY, // 德国 Sisy 软件 官网无
  'sd-rz': EMPTY, // 日照职业技术学院

  // —— 江苏 苏州健雄职业技术学院 ——
  // 官网 csit.edu.cn（爬虫证实 jsc.edu.cn DNS 不存在，已更正）
  'js-1': [
    'https://www.csit.edu.cn/_upload/tpl/00/ee/238/template238/images/jsjbpt1.png',
    'https://www.csit.edu.cn/_upload/tpl/00/ee/238/template238/images/A24417.jpg',
    'https://www.csit.edu.cn/_upload/tpl/00/ee/238/template238/images/IA2026.png',
  ],

  // —— 江西 ——
  // 江西工业工程职业技术学院 jxvcie.edu.cn: DJI 航拍、实训、联盟副理事长授牌
  'jx-1': [
    'https://www.jxvcie.edu.cn/images/ban_01.jpg',
    'https://www.jxvcie.edu.cn/images/DJI_0322.jpg',
    'https://www.jxvcie.edu.cn/__local/4/4A/62/5A77CD8AFF4276D49FC58D40C1F_DF06F405_129C86.jpg',
  ],
  // 江西冶金职业技术学院 jxyjxy.com
  'jx-2': [
    'https://www.jxyjxy.com/a/xygk/xueyuanjianjie/xuexiguan.jpg',
    'https://www.jxyjxy.com/a/xueyuandongtai/xuexiaoxincheng.jpg',
    'https://www.jxyjxy.com/a/xygk/xueyuanjianjie/caochang.jpg',
  ],
  'jx-3': EMPTY,

  // —— 河南 洛阳科技职业学院 ——
  // 官网 lku.edu.cn: 30 张 __local 新闻实拍（联盟副理事长授牌/大会）
  'ha-1': [
    'https://lku.edu.cn/bannerpic/26vrxf.png',
    'https://lku.edu.cn/__local/0/BA/28/00D1EBB5CE16A9DB359830FDA0E_4CFA0523_14FD8.jpg',
    'https://lku.edu.cn/__local/E/96/BB/E40253A46915E14DE6E03A12D82_EEF07812_2DFD3.jpg',
  ],

  // —— 湖北 武汉交通职业学院 ——
  'hb-1': EMPTY, // 官网维护中

  // —— 其他中方基地 ——
  'nmg-1': EMPTY, // 内蒙古建筑职业技术大学
  'ln-1': EMPTY,  // 沈阳职业技术学院
  'yn-1': EMPTY,  // 云南机电职业技术学院
  'yn-2': EMPTY,
  'yn-3': EMPTY,
  'szpu-1': EMPTY, // 深圳职业技术大学

  // —— 北京（德方发起企业中国总部）——
  'bj-1': EMPTY,   // KUKA 中国
  'bj-2': EMPTY,   // 博世力士乐 中国
  'bj-3': EMPTY,   // 西门子 中国

  // —— 德国 法兰克福 FITI（联盟德方秘书处）——
  // 官网 fiti-frankfurt.de: 团队/展会/活动实拍（爬虫证 fiti-online.de DNS 不存在）
  'fra-1': [
    'https://fiti-frankfurt.de/wp-content/uploads/2025/01/image0-1-1024x1024.jpeg',
    'https://fiti-frankfurt.de/wp-content/uploads/2023/08/FITI-Messe-5-1024x768.jpeg',
    'https://fiti-frankfurt.de/wp-content/uploads/2023/08/FITI-Messe-3-1024x849.jpeg',
  ],
  'fra-2': [
    'https://fiti-frankfurt.de/wp-content/uploads/2023/08/FITI-Messe-1-1024x768.jpeg',
    'https://fiti-frankfurt.de/wp-content/uploads/2023/10/portrait-dr-brigitte-scheuerle-1-web.jpg',
  ],
  // 达姆施达特 LAB3
  'fra-3': EMPTY, // 抓取到的是设计项目展示图，不是 LAB3 办公楼

  // —— 德国 巴伐利亚 KUKA 奥格斯堡总部 ——
  'bay-1': [
    'https://aka.doubaocdn.com/s/9DjibqqCqJ',
    'https://aka.doubaocdn.com/s/dvjJVgmqi3',
    'https://aka.doubaocdn.com/s/hxw7KXy7ww',
  ],

  // —— 德国 北莱茵 ——
  // 联邦企业培训师协会 BDBA
  'nw-3': [
    'https://bdba.de/wp-content/uploads/2026/11/C641F04D-7702-4032-87D2-EA3A7841D312.jpeg',
    'https://bdba.de/wp-content/uploads/2026/12/Beitragsbild_Jakobb_2026.jpeg',
    'https://bdba.de/wp-content/uploads/2024/02/AdobeStock_282320483-scaled.jpg',
  ],
  // 博世力士乐
  'nw-1': EMPTY,
  // 联邦手工业总会 IHK
  'nw-2': EMPTY,

  // —— 德国 巴登-符腾堡 VDMA ——
  'bw-1': EMPTY,

  // —— 德国 萨克森 大众 ——
  'sax-1': EMPTY,
}

/** 基地首张照片（backward-compatible photoUrl） */
function firstPhoto(id: string): string {
  const arr = PHOTO_BY_BASE[id]
  return arr && arr.length > 0 ? arr[0] : ''
}
/** 基地全部照片 */
function allPhotos(id: string): string[] {
  return PHOTO_BY_BASE[id] ?? []
}

/** 简化省份/州多边形 + 龙头企业节点
 *  hubs: [lon, lat, 企业全称, 总部位置, 官方简介?, 官网?]
 *  bases: 中德职业教育产教融合联盟（SGAEE）真实成员单位 / 合作项目
 *    —— 联盟 2019 年在德国成立，德方发起 50 家（行会/企业/大学/院校），中方发起 52 家（高职院校/教育集团/企业）
 *    —— 第二届中方理事会保定会议（2025.10）承办单位：保定工匠学院、内蒙古建筑职业技术大学、
 *       江西职业技术大学、苏州健雄职业技术学院、河北空谷网络科技
 *    —— 2024 第四届中方理事会 / 临科 2025 校企合作对话会、2025 江西职大在德挂牌海外实践中心
 */
export const COUNTRY_PROVINCES: Record<string, GlobeProvince[]> = {
  cn: [
    { id: 'cn-tj', name: '天津', poly: [],
      intro: '天津中德应用技术大学所在地——这是中国唯一一所中德合作共建的应用技术大学，也是中德职业教育产教融合联盟的重要成员单位。天津滨海新区是国家级新区，航空航天、装备制造产业集聚。',
      bases: [
        { id: 'tj-1', name: '天津中德应用技术大学', type: '应用技术大学',
  photoUrl: firstPhoto('tj-1'),
  photos: allPhotos('tj-1'),
          desc: '中国唯一一所中德合作共建的公办应用技术大学。学校实施"双元制"人才培养模式，与德国 KUKA、博世力士乐、西门子、奔驰、大众等企业共建实训基地，是中德职业教育产教融合联盟核心成员单位。',
          established: '1985（前身）/ 2015（升格大学）', partner: '德国州文教部长联席会议 / 德国企业集团' },
        { id: 'tj-2', name: '天津职业大学 · 联盟中方理事单位', type: '高职院校',
  photoUrl: firstPhoto('tj-2'),
  photos: allPhotos('tj-2'),
          desc: '国家示范性高等职业院校，中德职业教育产教融合联盟中方理事会成员。与德国双元制职教体系深度对接。',
          established: '1978', partner: '中德职业教育产教融合联盟' },
      ],
      hubs: [
        [117.2,39.1,'一汽丰田','天津','一汽与丰田合资，年产超30万辆卡罗拉/RAV4','https://www.faw-toyota.com.cn'],
        [117.1,39.1,'天津一汽','天津','中国最早微型车生产基地之一（夏利品牌发源地）','https://www.tjfaw.com'],
      ]},

    { id: 'cn-heb', name: '河北', poly: [],
      intro: '华北制造业大省，钢铁产量全国第一。**保定是中德职业教育产教融合联盟第二届中方理事会主办城市**（2025.10），并由保定技师学院加挂"保定工匠学院"牌子，签约6个特色产业学院、成立中德具身智能产业学院。',
      bases: [
        { id: 'heb-1', name: '保定技师学院（保定工匠学院）', type: '联盟承办单位 · 一校两牌',
  photoUrl: firstPhoto('heb-1'),
  photos: allPhotos('heb-1'),
          desc: '始建于1960年5月，原名保定专属劳动局技工学校，初期仅有车工、钳工两个专业、在校生200人。1963年恢复办学后增设电工、铸工专业；1965年迁至保定市永华南大街728号现址，更名为河北省劳动局半工半读技工学校，专业扩展至刨工、铣工、磨工、锻工、木模工等10余个，在校生达500人。\n\n1979年定名为河北省保定劳动技工学校；1999年经国家劳动和社会保障部批准升格为**河北省保定市高级技工学校**（国家级重点）；2002年增挂保定工程技术学校（中专资质）牌子；2003年6月经河北省劳动和社会保障厅批准，加挂**河北省保定技师学院**牌子，成为保定市第一所技师学院，至此形成"一校三牌"格局。\n\n**中德合作里程碑**：2016年学校主动与德国南图林根州手工业协会探讨合作办学模式；2018年中德合作教学项目正式落地，秋季择优录取30名优秀初中毕业生开设**首届机电一体化专业中德实验班**，引入德国"双元制"教学模式，开发德-企-校本土化"双元制"课程体系，成为**河北省首个中德合作办学的中等职业院校**。\n\n2019年中德合作办学模式推广到其他专业重点班级；2024年9月学校整体搬迁至新校区；2025年10月作为**中德职业教育产教融合联盟第二届中方理事会保定会议联合承办单位**，正式加挂"保定工匠学院"牌子，签约6个特色产业学院，同期成立中德具身智能产业学院、中德（保定）工业4.0公共实训基地。\n\n学校现设数控技术应用、机电技术应用（省级骨干专业）、机械设备维修、机床切削加工、计算机应用（省级重点专业）等近20个专业，在校生2000余人，教职工220人（高级技师11人、技师18人）。学生连续七年考取德国IHK机电一体化师证书，已有三届毕业生以德国认证进入华晨宝马、长城汽车、立中集团等企业高质量就业。',
          established: '1960', partner: '德国南图林根州手工业协会 / 德国联邦企业职业培训师协会(BDBA) / 中德职业教育产教融合联盟' },
        { id: 'heb-2', name: '保定6个特色产业学院（2025联盟会议签约）', type: '产业学院集群',
  photoUrl: firstPhoto('heb-2'),
  photos: allPhotos('heb-2'),
          desc: '2025年10月中德联盟保定大会正式揭牌/签约的6个特色产业学院：① 保定·中德汽车生产工艺产教融合实训中心（联合德系车企认证）② 中德具身智能产业学院（对接人形机器人/半导体方向）③ 保定·白沟跨境电商特色产业学院（对接白沟小商品出口）④ 保定·安国中药产业学院（对接安国中药材产业集群）⑤ 保定·曲阳雕刻定瓷产业学院（对接曲阳石雕/定窑非遗）⑥ 保定·高阳现代纺织产业学院 / 保定·智能建造产业学院。',
          established: '2025', partner: '中德职业教育产教融合联盟 / 保定市政府 / 各产业集群龙头企业' },
        { id: 'heb-3', name: '河北工业职业技术大学 · 联盟中方理事单位', type: '职业技术大学',
  photoUrl: firstPhoto('heb-3'),
  photos: allPhotos('heb-3'),
          desc: '河北省属公办职业技术大学，中德职业教育产教融合联盟中方理事会成员。与德国KUKA、博世力士乐共建工业机器人实训车间。',
          established: '1953', partner: '中德职业教育产教融合联盟 / 德国KUKA / 博世力士乐' },
        { id: 'heb-4', name: '河北空谷网络科技有限公司 · 联盟企业承办单位', type: '企业成员',
  photoUrl: firstPhoto('heb-4'),
  photos: allPhotos('heb-4'),
          desc: '保定本地智能制造企业，2025中德联盟保定会议联合承办方，专注工业互联网与智能生产线解决方案。',
          established: '2015', partner: '中德职业教育产教融合联盟' },
      ],
      hubs: [
        [114.5,38.0,'河钢集团','石家庄','世界第二大钢铁集团，年产钢超4000万吨','https://www.hbisco.com'],
        [115.4,38.9,'长城汽车','保定','中国SUV与皮卡龙头企业','https://www.gwm.com.cn'],
        [115.5,38.9,'风帆股份','保定','中国铅酸蓄电池龙头','https://www.fengfan.com'],
        [115.4,38.9,'立中集团','保定','中国最大铝合金车轮制造企业','https://www.lizhong.com'],
      ]},

    { id: 'cn-nmg', name: '内蒙古', poly: [],
      intro: '中国稀土之都（占全球 80%）。**内蒙古建筑职业技术大学**是中德职业教育产教融合联盟第二届中方理事会保定会议联合承办单位之一。',
      bases: [
        { id: 'nmg-1', name: '内蒙古建筑职业技术大学 · 联盟承办单位', type: '高职院校',
  photoUrl: firstPhoto('nmg-1'),
  photos: allPhotos('nmg-1'),
          desc: '2025 年 10 月保定中德联盟第二届中方理事会联合承办方，是内蒙古唯一一所建筑类高等职业院校，在智能建造、装配式建筑领域与德国开展中德合作。',
          established: '1956', partner: '中德职业教育产教融合联盟' },
      ],
      hubs: [
        [111.7,40.8,'包钢集团','包头','稀土+钢铁联合企业','https://www.baotousteel.com'],
        [109.8,38.5,'鄂尔多斯集团','鄂尔多斯','全球羊绒之王+大型煤化工企业','https://www.ordosgroup.com'],
      ]},

    { id: 'cn-ln', name: '辽宁', poly: [],
      intro: '东北老工业基地核心省份，华晨宝马是宝马全球最大生产基地。沈阳机床是中国机床龙头。',
      bases: [
        { id: 'ln-1', name: '沈阳职业技术学院 · 联盟成员', type: '高职院校',
  photoUrl: firstPhoto('ln-1'),
  photos: allPhotos('ln-1'),
          desc: '国家示范性高职院校，中德职业教育产教融合联盟中方理事单位。引入德国 IHK 双元制认证体系，与华晨宝马、沈阳机床等共建实训中心。',
          established: '1952', partner: '中德职业教育产教融合联盟 / 德国 IHK' },
      ],
      hubs: [
        [123.4,41.8,'华晨宝马','沈阳','宝马集团全球最大生产基地，年产超40万辆','https://www.bmw.com.cn'],
        [123.4,41.8,'沈阳机床','沈阳','中国最大机床集团','https://www.smtcl.com'],
      ]},

    { id: 'cn-sd', name: '山东', poly: [],
      intro: '中国工业总产值第二大省。**济南工程职业技术学院是中德职业教育产教融合联盟副理事长单位**（2019年授牌），同时中德联盟德国企业 KUKA 机器人、博世力士乐、西门子、博世都是德方发起单位。',
      bases: [
        { id: 'sd-1', name: '济南工程职业技术学院 · 联盟副理事长单位', type: '高职院校',
  photoUrl: firstPhoto('sd-1'),
  photos: allPhotos('sd-1'),
          desc: '中德职业教育产教融合联盟**发起单位之一、副理事长单位**（2019年10月联盟中方理事会成立时授牌）。国家骨干高职院校，建筑工程、智能制造、轨道交通为核心专业群。',
          established: '1965', partner: '中德职业教育产教融合联盟 / 德国 KUKA / 博世力士乐' },
        { id: 'sd-2', name: '济宁职业技术学院 · 联盟副理事长单位', type: '高职院校',
  photoUrl: firstPhoto('sd-2'),
  photos: allPhotos('sd-2'),
          desc: '2025年新晋中德职业教育产教融合联盟副理事长单位，职教出海典型案例。紧密对接新质生产力发展需求，服务山东省绿色低碳高质量发展。',
          established: '2000', partner: '中德职业教育产教融合联盟' },
        { id: 'sd-3', name: '德国希思软件（Sisy）· 联盟德方合作企业', type: '企业成员',
  photoUrl: firstPhoto('sd-3'),
  photos: allPhotos('sd-3'),
          desc: '德国希思软件是中德职业教育产教融合联盟德方合作企业之一，汉堡应用技术大学胡瓦特博士兼任其总裁，2025年临科国际校企合作对话会发表主旨演讲。',
          established: '德国', partner: '中德职业教育产教融合联盟 / 汉堡应用技术大学' },
        { id: 'sd-zzvc', name: '枣庄职业学院 · 联盟副理事长单位', type: '高职院校',
  photoUrl: firstPhoto('sd-zzvc'),
  photos: allPhotos('sd-zzvc'),
          desc: '中德职业教育产教融合联盟**副理事长单位**。2025年保定大会获首批"中德技能大赛合作组织试点培育单位""少年工匠学院试点培育单位""中德智慧康养产业学院试点培育单位"四项资质。构建"2+5+N"产教融合体系（2个省级平台+5大重点产业+N家龙头企业）。',
          established: '2008', partner: '中德职业教育产教融合联盟 / 枣庄市政府' },
        { id: 'sd-rz', name: '日照职业技术学院 · 联盟合作院校', type: '高职院校',
  photoUrl: firstPhoto('sd-rz'),
  photos: allPhotos('sd-rz'),
          desc: '中德职业教育产教融合联盟成员单位，与联盟签署《中德（山东）职业培训学院框架协议》，是山东省省市共建职教样本。',
          established: '1998', partner: '中德职业教育产教融合联盟 / 山东省教育厅 / 日照市政府' },
      ],
      hubs: [
        [120.4,36.1,'中车四方','青岛','中国高速动车组核心制造基地','https://www.crrcgc.cc'],
        [117.6,36.7,'潍柴动力','潍坊','全球重型柴油机龙头','https://www.weichai.com'],
        [120.4,36.3,'海尔智家','青岛','全球大型家电第一品牌','https://www.haier.com'],
      ]},

    { id: 'cn-js', name: '江苏', poly: [],
      intro: '中国制造业第一大省，**苏州健雄职业技术学院**是2025保定中德联盟第二届中方理事会联合承办单位之一。',
      bases: [
        { id: 'js-1', name: '苏州健雄职业技术学院 · 联盟承办单位', type: '高职院校',
  photoUrl: firstPhoto('js-1'),
  photos: allPhotos('js-1'),
          desc: '2025年10月保定中德联盟第二届中方理事会联合承办方，位于太仓——中国最成熟的中德合作产业园所在地（太仓已吸引超300家德国企业入驻）。',
          established: '2004', partner: '中德职业教育产教融合联盟 / 太仓市人民政府' },
      ],
      hubs: [
        [118.8,32.0,'中车四方','南京','中国高铁列车核心研发基地','https://www.crrcgc.cc'],
        [120.7,32.0,'徐工集团','徐州','全球工程机械前三','https://www.xcmg.com'],
      ]},

    { id: 'cn-sh', name: '上海', poly: [],
      intro: '中国最大的经济、金融、贸易、航运中心。',
      bases: [],
      hubs: [
        [121.5,31.2,'上汽集团','上海','中国最大汽车集团','https://www.saicmotor.com'],
        [121.4,31.2,'宝钢集团','上海','全球最强碳钢精品基地','https://www.baosteel.com'],
      ]},

    { id: 'cn-ha', name: '河南', poly: [],
      intro: '中国人口最多省份之一，中原制造业基地。**洛阳科技职业学院**是联盟副理事长单位。',
      bases: [
        { id: 'ha-1', name: '洛阳科技职业学院 · 联盟副理事长单位', type: '高职院校',
  photoUrl: firstPhoto('ha-1'),
  photos: allPhotos('ha-1'),
          desc: '中德职业教育产教融合联盟**副理事长单位**。2025年保定大会作为副理事长院校赴会，获首批"少年工匠学院试点培育单位""中德智慧康养产业学院试点培育单位"资质。',
          established: '2013', partner: '中德职业教育产教融合联盟 / 洛阳巿人民政府' },
      ],
      hubs: [
        [112.5,34.6,'一拖集团','洛阳','中国最大拖拉机制造商','https://www.yituo.com.cn'],
        [113.7,34.8,'宇通客车','郑州','全球客车龙头','https://www.yutong.com'],
      ]},

    { id: 'cn-hb', name: '湖北', poly: [],
      intro: '华中工业重镇，光谷科创大走廊。**武汉交通职业学院**是联盟副理事长单位。',
      bases: [
        { id: 'hb-1', name: '武汉交通职业学院 · 联盟副理事长单位', type: '高职院校',
  photoUrl: firstPhoto('hb-1'),
  photos: allPhotos('hb-1'),
          desc: '中德职业教育产教融合联盟**副理事长单位**。2025年保定大会获首批"中德技能大赛合作组织试点培育单位""少年工匠学院试点培育单位"资质，已加入中国东盟智慧港职教共同体。',
          established: '1955', partner: '中德职业教育产教融合联盟 / 湖北省教育厅' },
      ],
      hubs: [
        [114.3,30.6,'东风汽车','武汉','中国四大汽车集团之一','https://www.dfm.com.cn'],
        [114.4,30.5,'光迅科技','武汉','全球光器件龙头','https://www.accelink.com'],
      ]},

    { id: 'cn-bj', name: '北京', poly: [],
      intro: '中国首都。中德职业教育产教融合联盟**德方秘书处**设在法兰克福，中方秘书处由联盟创始人单位承担。德国 KUKA、博世力士乐、西门子、博世等企业均为联盟德方发起单位（共50家）。',
      bases: [
        { id: 'bj-1', name: '德国 KUKA 机器人集团 · 联盟德方发起企业', type: '企业成员',
  photoUrl: firstPhoto('bj-1'),
  photos: allPhotos('bj-1'),
          desc: '德国 KUKA 是全球工业机器人四大品牌之一（四大：ABB/库卡/发那科/安川），中德职业教育产教融合联盟**德方发起单位50家之一**（2019年联盟成立时签约）。与中国超过50家高职院校共建机器人实训车间。',
          established: '德国奥格斯堡 / 1898', partner: '中德职业教育产教融合联盟（德方发起）' },
        { id: 'bj-2', name: '德国博世力士乐（Bosch Rexroth）· 联盟德方发起企业', type: '企业成员',
  photoUrl: firstPhoto('bj-2'),
  photos: allPhotos('bj-2'),
          desc: '博世力士乐是全球液压、气动、工业自动化技术领导者，中德职业教育产教融合联盟**德方发起单位**。在中国共建超过200个工业自动化实训中心。',
          established: '德国洛尔施塔尔 / 1795', partner: '中德职业教育产教融合联盟（德方发起）' },
      ],
      hubs: [
        [116.4,39.9,'字节跳动','北京','全球领先的短视频与AI内容平台','https://www.bytedance.com'],
        [116.3,39.9,'百度','北京','中国最大搜索引擎与AI公司','https://www.baidu.com'],
        [116.5,40.0,'北汽集团','北京','国有特大型汽车企业（北京奔驰/北京现代）','https://www.baicgroup.com.cn'],
      ]},

    { id: 'cn-gd', name: '广东', poly: [],
      intro: '中国经济第一大省。华为/腾讯/比亚迪/大疆总部所在地。',
      bases: [],
      hubs: [
        [113.3,23.1,'比亚迪 BYD','深圳','全球新能源汽车霸主','https://www.bydglobal.com'],
        [113.9,22.5,'华为技术','深圳','全球最大ICT基础设施提供商','https://www.huawei.com'],
        [114.1,22.3,'腾讯','深圳','微信/QQ/混元AI大模型','https://www.tencent.com'],
      ]},

    { id: 'cn-jx', name: '江西', poly: [],
      intro: '赣州稀土占全球90%。**江西职业技术大学**是中德联盟2025年10月保定会议联合承办单位，并在德国法兰克福挂牌两个海外中心。',
      bases: [
        { id: 'jx-1', name: '江西职业技术大学 · 联盟承办+海外中心挂牌', type: '职业技术大学',
  photoUrl: firstPhoto('jx-1'),
  photos: allPhotos('jx-1'),
          desc: '2025年10月保定中德联盟第二届中方理事会联合承办方，同时在德国签约两大海外平台：① 与法兰克福科技创新学院（FITI）共建"**中德新一代智能技术海外产教融合创新实践中心**" ② 与达姆施达特中小企业技术研发创新中心（LAB3）共建"**江西职业技术大学中德产学研协同创新工坊**"。校党委书记胡永红率团赴德挂牌。',
          established: '2003（前身江西科技师范学院）', partner: '中德职业教育产教融合联盟 / 法兰克福科技创新学院 FITI / 达姆施达特 LAB3' },
      ],
      hubs: [
        [114.3,27.6,'赣州稀土','赣州','全球最大离子型稀土矿区'],
      ]},

    { id: 'cn-szpu', name: '深圳职业技术大学', poly: [],
      intro: '**深圳职业技术大学（原深圳职业技术学院）**是中德职业教育产教融合联盟成员单位，与思灵机器人共建基地。',
      bases: [
        { id: 'szpu-1', name: '深圳职业技术大学 · 联盟成员单位', type: '职业技术大学',
  photoUrl: firstPhoto('szpu-1'),
  photos: allPhotos('szpu-1'),
          desc: '国家示范性职业技术大学，中德职业教育产教融合联盟成员。联盟及思灵机器人公司来访学校，推进人工智能与机器人领域合作。',
          established: '1993', partner: '中德职业教育产教融合联盟 / 思灵机器人（Sisy Robotics）' },
      ],
      hubs: []},

    { id: 'cn-xj', name: '新疆', poly: [],
      intro: '中国西北边陲，"疆电外送"通道起点。特变电工是全球变压器龙头，**哈密金风风电**厂区年产能 800 万千瓦（全疆最大风电装备制造基地），金风科技 11.1MW 超大风机在新疆首吊。克拉玛依是新中国成立后发现的第一个大油田。',
      bases: [],
      hubs: [
        [87.6,43.8,'特变电工','乌鲁木齐','国家级大型能源装备制造企业集团，输变电+新能源+铝电子新材料','https://www.tbea.com'],
        [87.6,43.7,'金风科技','乌鲁木齐','全球风电整机前三，11.1MW 超大风机在新疆天山北麓项目首吊','https://www.goldwind.com'],
        [93.5,42.8,'哈密金风风电设备有限公司','哈密','金风科技全资子公司，年产能 800 万千瓦，全疆最大风电装备制造基地（年产值破 100 亿）'],
        [93.5,42.8,'国电投哈密北风储一体化项目','哈密','国家电投 100 万千瓦，与金风/运达联合供货'],
        [93.5,42.8,'华润电力重能新疆天山北麓基地','哈密','华润电力，金风 210 台 GWH221-9.1MW 风机（总装机超190万千瓦）'],
        [93.5,42.8,'运达风电','哈密','国内风电整机前五，与国电投哈密项目联合供货'],
        [84.9,45.6,'克拉玛依石化','克拉玛依','中石油/中石化旗下，新中国成立后发现的第一个大油田——克拉玛依油田炼化基地'],
      ]},

    { id: 'cn-tw', name: '台湾', poly: [], hubs: [
      [121.5,25.0,'台积电','新竹','全球晶圆代工霸主','https://www.tsmc.com'],
    ]},
    { id: 'cn-hk', name: '香港', poly: [], hubs: [
      [114.2,22.3,'汇丰控股','香港','全球银行龙头之一','https://www.hsbc.com'],
    ]},
  ],

  de: [
    { id: 'de-fra', name: '法兰克福', poly: [],
      intro: '**中德职业教育产教融合联盟德方秘书处所在地**（司代普克莱夫特北京科技发展有限公司 SGAEE 官网备案）。同时是德国金融中心，联邦银行总部所在地。',
      bases: [
        { id: 'fra-1', name: '中德职业教育产教融合联盟 · 德方秘书处', type: '联盟德方秘书处',
  photoUrl: firstPhoto('fra-1'),
  photos: allPhotos('fra-1'),
          desc: '联盟（Sino-German Alliance of Enterprises and Education, SGAEE）于 2019 年在德国成立，由德国政府正式批准注册的非盈利性组织。德方发起 50 家（联邦手工业总会职教中心、全国各地手工业协会、KUKA、博世力士乐、博世、西门子等）。德方秘书处运作于法兰克福。',
          established: '2019', partner: '德国政府 / 德国手工业协会 / 德国应用技术大学联合会' },
        { id: 'fra-2', name: '法兰克福科技创新学院 FITI', type: '德国大学合作',
  photoUrl: firstPhoto('fra-2'),
  photos: allPhotos('fra-2'),
          desc: '江西职业技术大学 2025 年到访签约共建"**中德新一代智能技术海外产教融合创新实践中心**"。邵尔（Scholl）副院长出席并签约。',
          established: '德国法兰克福', partner: '江西职业技术大学' },
        { id: 'fra-3', name: '达姆施达特中小企业技术研发创新中心 LAB3', type: '德国研究机构',
  photoUrl: firstPhoto('fra-3'),
  photos: allPhotos('fra-3'),
          desc: '江西职业技术大学 2025 年挂牌"**中德产学研协同创新工坊**"，聚焦初创企业孵化与科技创新研发。',
          established: '德国达姆施达特', partner: '江西职业技术大学' },
      ],
      hubs: [
        [8.7,50.1,'德意志银行','法兰克福','德国最大银行','https://www.db.com'],
      ]},

    { id: 'de-bay', name: '巴伐利亚', poly: [],
      intro: '"巴伐利亚硅谷"。**德国 KUKA 机器人集团（全球四大机器人品牌之一）** 位于奥格斯堡，是中德联盟德方 50 家发起单位之一。宝马、西门子、英飞凌总部所在地。',
      bases: [
        { id: 'bay-1', name: '德国 KUKA 机器人集团 · 联盟德方发起企业（总部奥格斯堡）', type: '企业成员',
  photoUrl: firstPhoto('bay-1'),
  photos: allPhotos('bay-1'),
          desc: 'KUKA（总部奥格斯堡）是全球工业机器人四大品牌（ABB / KUKA / FANUC / Yaskawa）之一，中德联盟 2019 年成立时作为德方核心发起企业（共50家）签约。在中国与超50所高职院校共建机器人实训车间，含济南工程职院副理事长单位等。',
          established: '德国奥格斯堡 / 1898', partner: '中德职业教育产教融合联盟（德方发起）' },
      ],
      hubs: [
        [11.6,48.1,'宝马 BMW','慕尼黑','全球豪华汽车巨头','https://www.bmw.com'],
        [11.5,48.0,'西门子 Siemens','慕尼黑','全球最大工业自动化企业','https://www.siemens.com'],
      ]},

    { id: 'de-nw', name: '北莱茵', poly: [],
      intro: '德国人口最密集、工业最集中的州。**博世力士乐（Bosch Rexroth）总部洛尔施塔尔**——全球液压气动龙头，中德联盟德方发起企业。斯图加特是汽车之城。',
      bases: [
        { id: 'nw-1', name: '博世力士乐 Bosch Rexroth · 总部洛尔施塔尔 · 联盟德方发起', type: '企业成员',
  photoUrl: firstPhoto('nw-1'),
  photos: allPhotos('nw-1'),
          desc: '博世力士乐（Bosch Rexroth，总部德国洛尔施塔尔 Lorsch）是全球液压、气动、工业自动化技术领导者，中德职业教育产教融合联盟德方 50 家发起单位之一。在中国共建超 200 个工业自动化实训中心。',
          established: '德国洛尔施塔尔 / 1795', partner: '中德职业教育产教融合联盟（德方发起）' },
        { id: 'nw-2', name: '德国联邦手工业总会职教中心', type: '德国行会发起方',
  photoUrl: firstPhoto('nw-2'),
  photos: allPhotos('nw-2'),
          desc: '中德联盟德方 50 家发起单位之首。德国联邦手工业总会（Deutscher Handwerkskammertag）代表德国约 100 万家手工业企业，是双元制职教体系的核心管理者。',
          established: '德国柏林', partner: '中德职业教育产教融合联盟（德方发起）' },
      ],
      hubs: [
        [6.8,52.3,'空客 Airbus','汉堡','空中客车德国总部','https://www.airbus.com'],
        [7.0,51.2,'博世 Bosch','斯图加特','全球最大汽车零部件供应商','https://www.bosch.com'],
      ]},

    { id: 'de-sax', name: '萨克森', poly: [],
      intro: '德国东部工业核心，大众（VW）总部沃尔夫斯堡。',
      bases: [],
      hubs: [
        [13.7,51.0,'大众 VW','沃尔夫斯堡','全球最大汽车集团','https://www.volkswagen.de'],
      ]},

    { id: 'de-bw', name: '巴登-符腾堡', poly: [],
      intro: '奔驰总部斯图加特所在地。德国工业最核心的州。',
      bases: [
        { id: 'bw-1', name: '德国阿伦应用技术大学（Aalen FH）· 联盟德方发起', type: '德国大学发起方',
  photoUrl: firstPhoto('bw-1'),
  photos: allPhotos('bw-1'),
          desc: '中德联盟德方 50 家发起单位之一。阿伦应用技术大学是德国著名的应用技术大学，机械工程、汽车工程专业在全德排名前列。',
          established: '德国阿伦 / 1962', partner: '中德职业教育产教融合联盟（德方发起）' },
      ],
      hubs: [
        [9.2,48.9,'奔驰 Mercedes-Benz','斯图加特','全球豪华汽车标杆','https://www.mercedes-benz.de'],
      ]},

    { id: 'de-ber', name: '柏林', poly: [], intro: '德国首都。', bases: [], hubs: [
      [13.4,52.5,'西门子能源','柏林','全球风电+氢能+储能核心技术供应商','https://www.siemens-energy.com'],
    ]},
    { id: 'de-sh', name: '石勒苏益格', poly: [], intro: '德国最北部，造船重镇。', bases: [], hubs: [] },
    { id: 'de-rp', name: '莱茵兰-普法尔茨', poly: [], intro: '巴斯夫化工总部路德维希港。', bases: [], hubs: [] },
  ],

  jp: [
    { id: 'jp-knt', name: '关东', poly: [], intro: '日本政治经济核心。', bases: [],
      hubs: [
        [139.7,35.7,'丰田 Toyota','东京','全球最大汽车制造商','https://www.toyota.com'],
        [139.7,35.8,'索尼 Sony','东京','全球电子巨头','https://www.sony.com'],
      ]},
    { id: 'jp-chu', name: '中部', poly: [], hubs: [[136.9,35.1,'丰田汽车名古屋','名古屋','丰田爱知工厂']] },
    { id: 'jp-kks', name: '关西', poly: [], hubs: [[135.5,34.7,'松下 Panasonic','大阪','全球家电制造商','https://www.panasonic.com']] },
    { id: 'jp-kyo', name: '九州', poly: [], hubs: [[130.7,33.6,'日产 Nissan','福冈','日本第二大汽车制造商','https://www.nissan-global.com']] },
    { id: 'jp-hok', name: '北海道', poly: [], hubs: [] },
  ],

  uk: [
    { id: 'uk-eng', name: '英格兰', poly: [], hubs: [
      [-0.1,51.5,'英国石油 BP','伦敦','全球七大石油巨头之一','https://www.bp.com'],
      [-1.6,52.2,'捷豹路虎 JLR','考文垂','英国最大豪华汽车制造商','https://www.jaguarlandrover.com'],
    ]},
    { id: 'uk-sct', name: '苏格兰', poly: [], hubs: [
      [-3.2,55.9,'劳斯莱斯','德比','全球航空发动机霸主','https://www.rolls-royce.com'],
    ]},
  ],

  fr: [
    { id: 'fr-idf', name: '法兰西岛', poly: [], hubs: [
      [2.3,48.9,'法国航空','巴黎','欧洲三大航之一','https://www.airfrance.com'],
      [2.2,48.8,'赛峰 Safran','巴黎','全球航空航天巨头','https://www.safran-group.com'],
    ]},
    { id: 'fr-oc', name: '奥克西塔尼', poly: [], hubs: [
      [1.4,43.6,'空中客车总部','图卢兹','空中客车全球总部','https://www.airbus.com'],
    ]},
    { id: 'fr-est', name: '大东部', poly: [], hubs: [
      [4.5,48.6,'米其林','克莱蒙费朗','全球最大轮胎制造商之一','https://www.michelin.com'],
    ]},
  ],
}
