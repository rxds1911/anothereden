// 全局可配置项
// 角色筛选
export const elementOptions = ['火', '水', '风', '地', '无', '阴', '雷', '晶']
export const formOptions = ['NS', 'AS', 'ES', 'AC', 'AC AS']
export const lightShadowOptions = ['天', '冥']
export const partnerStatLabels = {
  power: '战斗力',
  attack: '攻击',
  support: '支援',
  recovery: '回复',
  magicAttack: '魔攻',
  disruption: '妨害',
  speed: '速度'
}

export const partnerRarities = ['3星', '4星', '5星']
export const partnerAttributes = ['攻击', '魔攻', '支援', '妨害', '回复']
export const catGenders = ['雄性', '雌性', '不明']
export const catPersonalities = ['胆小鬼', '乖巧', '有洁癖', '爱撒娇', '爱睡懒觉', '顽皮', '贪吃鬼', '悠闲']
export const genderOptions = ['男性', '女性', '不明']
export const encounterTypes = ['剧情', '梦见']

// 战斗任务分类
export const hiddenBossFilterLabel = '仅看隐王'
export const taskCategories = ['主线第1部', '主线第1.5部', '主线第2部前篇', '主线第2部中篇', '主线第2部后篇转', '主线第2部后篇结', '主线第3部前篇', '主线第3部中篇', '主线第3部后篇', '主线第3部最终篇', '外传', '外典', '群像', '外史', '断章', '邂逅', '开眼', '觉醒', '角色任务', '其他']

// 武器类型（角色页 / 武器页共用）
export const weaponTypes = ['杖', '剑', '刀', '斧', '枪', '弓', '拳', '锤']

// 角色个性（游戏内筛选顺序；武器与属性由独立筛选管理）
export const personalityGroups = [
  {
    key: 'affiliations',
    label: '阵营与地点',
    options: [
      '东方', '巳之国', '辰之国', '吕之国', '西方', '北方',
      '米格兰斯王宫', 'IDA学园', '龙宫', '弗利列斯', '巴路奥其', 'KMS公司',
      'COA', '炼狱界', '普贤一刀流', '时间帝国', '阿卡迪亚', '失落实验室',
      '时之皇子', '心之怪盗团', '新梦想过激团', '新时空超限流派', '悖理梦想团领袖', '未来革命家'
    ]
  },
  {
    key: 'preferences',
    label: '兴趣偏好',
    options: [
      '喜欢起绰号', '午睡', '喜爱阅读', '喜欢小狗', '喜欢猫咪', '讨厌猫咪',
      '喜欢黑尾鸥', '喜欢甜点', '喜欢力水', '大胃王', '怕生'
    ]
  },
  {
    key: 'races',
    label: '种族与形态',
    options: ['精灵', '魔兽', '合成人类', '稻草人', '矮人', '鱼人', '妖怪', '泰坦', '龙']
  },
  {
    key: 'appearance',
    label: '外观与装备',
    options: ['眼镜', '蒙面', '兜帽', '盾', '手枪', '装备', '魔剑']
  },
  {
    key: 'activities',
    label: '活动与作品',
    options: [
      '采集', '采矿', '美食', '艺术品', '生物', '时空幻境',
      '时之伤痕的圆舞', '协奏联技', '启途旅人', 'KOF', 'FFIX', '宿命'
    ]
  },
  {
    key: 'roles',
    label: '职业与身份',
    options: [
      '铁匠铺', '神职人员', '科学家', '吟游诗人', '屠龙者', '樵夫',
      '王族', '军人', '忍者', '炼金术师', '炼金工房'
    ]
  },
  {
    key: 'traits',
    label: '能力与特征',
    options: [
      '料理', '灵媒体质', '复仇者', '骑乘', '精灵对话', '动物对话',
      '顺风耳', '机械', '诅咒', '失忆', '封印', '葬仪', '法外之人',
      '万能的支配者', '格斗技'
    ]
  },
  {
    key: 'special',
    label: '主角与特殊个性',
    options: ['主角', '天之指引', '冥之诱惑', '竹马之友', '恋爱烦恼', '大地棱晶', '星']
  }
]

export const personalityOptions = personalityGroups.flatMap((group) => group.options)

// 防具页类型
export const armorTypes = ['手环', '项链', '戒指']

// 灵晶页类型
export const grastaTypes = ['攻击', '生命', '支援', '特殊']

// 时代（地图页 / 日记页共用）
export const storyEras = ['现代', '未来', '古代', '次元夹缝', '虚时层']

// 地图页区域
export const mapAreas = ['席尔贝利亚大陆', '米古尼娜大陆', '嘉路雷亚大陆', '幻象界', '冥峡界', '蚀时领域', '石华人世界', '猫人世界', '机人世界']

// 地图页分类
export const mapCategories = ['城镇·村庄', '野外·迷宫', '异时层']

// 书架页书籍分类
export const bookTypes = ['主线剧情第1部', '主线剧情第1.5部', '主线剧情第2部', '主线剧情第3部', '外传/协奏', '外典', '群像', '伙伴', '豪杰']

// 迷宫页类型
export const dungeonTypes = ['主线', '外典', '外传', '断章', '协奏', '群像', '外史', '封域', '异境']

// 活动页类型
export const eventTypes = ['主线', '外典', '外传', '断章', '协奏', '群像', '外史', '邂逅']

// 专武页誓约
export const vowOptions = ['4人以下队伍', '20回合以内', '15回合以内', '10回合以内', '水属性3人以上', '杖武器3人以上']

// 名称显示模式（角色 / 地图等板块按术语表切换默认显示名）
export const nameDisplayModes = [
  { key: 'internationalName', label: '国际服译名' },
  { key: 'cnName', label: '国服译名' },
  { key: 'jpName', label: '日文名' }
]
export const defaultNameDisplayMode = 'internationalName'

// 通用列表分页数量
export const listPageSize = 12
