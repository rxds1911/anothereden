import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import { tierCharacters, sampleCharacters } from '../../src/data/samples/characters.js'
import { sampleCharacterGlossary } from '../../src/data/samples/glossary.js'
import { partnerDetails } from '../../src/data/samples/partner-details.js'
import { sampleBattles } from '../../src/data/samples/battle.js'
import { partnerAttributes, partnerRarities, taskCategories } from '../../src/data/config.js'
import { sampleCats } from '../../src/data/samples/cats.js'
import { catGenders, catPersonalities, weaponTypes, genderOptions, formOptions, encounterTypes, lightShadowOptions } from '../../src/data/config.js'

function field(field, label, type = 'string', choices = null, schema = {}) {
  const meta = {
    translations: [{ language: 'zh-CN', translation: label }],
    width: 'half', interface: 'input'
  }
  if (choices) {
    meta.interface = 'select-dropdown'
    meta.options = { choices: choices.map(value => typeof value === 'string' ? { text: value, value } : value) }
  }
  if (type === 'json') Object.assign(meta, { interface: 'input-code', options: { language: 'json' }, width: 'full' })
  if (type === 'text') Object.assign(meta, { interface: 'input-multiline', width: 'full' })
  if (field === 'source_hash') meta.hidden = true
  return { field, type, meta, schema: { is_nullable: true, ...schema } }
}

const common = [
  field('status', '状态', 'string', [
    { text: '草稿', value: 'draft' }, { text: '已发布', value: 'published' }, { text: '已归档', value: 'archived' }
  ], { default_value: 'draft', is_nullable: false }),
  field('slug', '稳定标识', 'string', null, { is_unique: true, is_nullable: false }),
  field('name', '名称', 'string', null, { is_nullable: false }),
  field('sort', '排序', 'integer'),
  field('source_file', '来源文件'), field('source_row', '来源序号', 'integer'),
  field('source_hash', '导入校验值')
]

const characterFields = [
  field('legacy_id', '页面编号'), field('form', '形态', 'string', formOptions),
  field('international_name', '国际服译名'), field('cn_name', '国服译名'), field('jp_name', '日文名'),
  field('english_name', '英文名'), field('source_name', '来源译名'), field('alias', '别称'),
  field('weapon', '武器', 'string', weaponTypes), field('armor', '防具'),
  field('elements', '属性', 'json'), field('light_shadow', '天冥', 'string', lightShadowOptions),
  field('gender', '性别', 'string', genderOptions), field('encounter_type', '相遇方式', 'string', encounterTypes),
  field('personality', '个性', 'json'), field('roles', '定位', 'json'),
  field('title', '头衔'), field('tier_base', '基础评级'), field('tier_sa', '星导评级'),
  field('star_guide', '星导觉醒'), field('style_change_tome', '转职材料'),
  field('class_tomes', '职业书与掉落', 'json'), field('tome_drop', '职业书掉落说明', 'text'),
  field('avatar', '头像路径'), field('art_five_star', '五星立绘路径'), field('art_four_star', '四星立绘路径'),
  field('versions', '关联形态', 'json'), field('skills', '技能', 'json'),
  field('star_guide_abilities', '天冥奖励与星导能力', 'json'),
  field('legacy_detail_id', '原详情编号'), field('legacy_detail', '原版详情存档', 'json')
]

const catFields = [
  field('legacy_id', '图鉴编号', 'integer'), field('home', '住处'),
  field('gender', '性别', 'string', catGenders), field('personality', '性格', 'string', catPersonalities),
  field('avatar_sheet', '头像图集路径'), field('avatar_column', '头像列号（从零开始）', 'integer'),
  field('avatar_row', '头像行号（从零开始）', 'integer')
]

const originalIds = { aldo: 'alde', akane: 'qian', amy: 'aimi', riica: 'lika', sevyn: 'saiwen' }
function characterRecord(c, index) {
  const glossary = sampleCharacterGlossary.find(g => [g.internationalName, g.cnName, g.jpName].includes(c.name))
  const legacy = sampleCharacters.find(item => item.id === originalIds[c.slug])
  return {
    slug: c.slug, name: c.name, sort: c.sort, legacy_id: c.id,
    source_file: 'tier-characters.json', source_row: index + 1,
    international_name: glossary?.internationalName || null, cn_name: glossary?.cnName || null,
    jp_name: glossary?.jpName || null, alias: glossary?.alias || null,
    english_name: c.englishName, source_name: c.sourceName || null,
    form: c.form, weapon: c.weapon, armor: c.armor, elements: c.elements, light_shadow: c.lightShadow,
    gender: c.gender, encounter_type: c.encounterType, personality: c.personality, roles: c.roles,
    title: c.title, tier_base: c.tierBase, tier_sa: c.tierSA || null, star_guide: c.starGuide,
    style_change_tome: c.styleChangeTome || null, class_tomes: c.classTomes, tome_drop: c.tomeDrop,
    avatar: c.avatar, art_five_star: c.art.fiveStar, art_four_star: c.art.fourStar || null,
    versions: c.versions, skills: c.skills, star_guide_abilities: c.starGuideAbilities || null,
    legacy_detail_id: legacy?.id || null, legacy_detail: legacy || null
  }
}

function catRecord(c, index) {
  const cell = c.id - 1
  return {
    slug: 'cat-' + String(c.id).padStart(3, '0'), name: c.name, sort: index + 1,
    source_file: c.sourceFile, source_row: index + 1, legacy_id: c.id,
    home: c.home, gender: c.gender, personality: c.personality,
    avatar_sheet: '/cats/cats-' + Math.floor(cell / 35) + '.png',
    avatar_column: cell % 5, avatar_row: Math.floor(cell % 35 / 5)
  }
}

const partnerStats = {
  level: '等级', power: '战斗力', potential: '潜在力', attack: '攻击', support: '支援',
  recovery: '回复', magic_attack: '魔攻', disruption: '妨害', speed: '速度', equipment_power: '武装力'
}
const partnerFields = [
  field('legacy_id', '图鉴编号', 'integer'), field('rarity', '稀有度', 'string', partnerRarities),
  field('star_color', '星标颜色'), field('attribute', '得意属性', 'string', partnerAttributes),
  field('source', '入手方法'), field('equipment', '装备'),
  ...Object.entries(partnerStats).map(([key, label]) => field(key, label, 'integer')),
  field('auto_skills', '自动技能', 'json'), field('charge_skills', '充能技能', 'json'),
  field('auras', '光环', 'json'), field('source_files', '来源截图', 'json')
]

function partnerRecord(p, index) {
  return {
    slug: p.slug, name: p.name, legacy_id: p.id, sort: index + 1,
    source_file: '搭档.7z', source_row: p.sourceRow, source_files: p.sourceFiles,
    rarity: p.rarity, star_color: p.starColor, attribute: p.attribute, source: p.source,
    level: p.level, power: p.power, potential: p.potential, attack: p.attack, support: p.support,
    recovery: p.recovery, magic_attack: p.magicAttack, disruption: p.disruption, speed: p.speed,
    equipment: p.equipment, equipment_power: p.equipmentPower,
    auto_skills: p.autoSkills, charge_skills: p.chargeSkills, auras: p.auras
  }
}

const battleFields = [
  field('game_id', '战斗编号', 'integer', null, { is_unique: true }),
  field('task_category', '任务分类', 'string', taskCategories),
  field('start_condition', '开始条件', 'text'),
  field('note', '追加情报', 'text'),
  field('location', '出现地域', 'text'),
  field('reward', '勋章报酬（有报酬即隐王）', 'text'),
  field('source_files', '来源截图', 'json')
]

function battleRecord(b, index) {
  return {
    slug: b.slug, game_id: b.id, sort: index + 1, name: b.name,
    source_file: '战斗.7z/' + b.taskCategory + '.7z', source_row: b.sourceRow,
    source_files: b.sourceFiles, task_category: b.taskCategory,
    start_condition: b.startCondition, note: b.note, location: b.location, reward: b.reward
  }
}

export const catalogs = [
  { name: 'characters', label: '角色', icon: 'groups', fields: characterFields, rows: tierCharacters.map(characterRecord) },
  { name: 'cats', label: '猫', icon: 'pets', fields: catFields, rows: sampleCats.map(catRecord) },
  { name: 'partners', label: '搭档', icon: 'diversity_3', fields: partnerFields, rows: partnerDetails.map(partnerRecord) },
  { name: 'battles', label: '战斗', icon: 'sports_martial_arts', fields: battleFields, rows: sampleBattles.map(battleRecord) }
]

function digest(row) {
  return createHash('sha256').update(JSON.stringify(row, (_, value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]])) : value
  )).digest('hex')
}

export function planCatalog(rows, existing) {
  const bySlug = new Map(existing.map(r => [r.slug, r]))
  const creates = [], updates = [], conflicts = []
  for (const row of rows) {
    const current = bySlug.get(row.slug)
    const source_hash = digest(row)
    if (!current) creates.push({ ...row, source_hash, status: 'published' })
    else if (current.source_hash !== source_hash) {
      const saved = Object.fromEntries(Object.keys(row).map(k => [k, current[k]]))
      if (digest(saved) !== current.source_hash) conflicts.push(row.slug)
      else updates.push({ id: current.id, ...row, source_hash })
    }
  }
  return { creates, updates, conflicts }
}

export function validateCatalog({ rows, fields }) {
  const slugs = new Set(rows.map(r => r.slug))
  if (!rows.length || slugs.size !== rows.length) throw new Error('Empty catalog or duplicate slugs')
  for (const row of rows) {
    if (!row.name || !row.slug || row.versions?.some(v => !slugs.has(v.slug))) throw new Error('Invalid row: ' + row.slug)
    for (const def of fields) {
      const value = row[def.field]
      const choices = def.meta.options?.choices
      if (value === undefined || (value !== null && choices && !choices.some(c => c.value === value))) {
        throw new Error(row.slug + ': invalid ' + def.field)
      }
    }
    for (const path of [row.avatar, row.art_five_star, row.art_four_star, row.avatar_sheet].filter(Boolean)) {
      if (!existsSync(new URL('../../public' + path, import.meta.url))) throw new Error('Missing asset: ' + path)
    }
  }
}

async function prepare(request, token, catalog, policy) {
  const { name, fields, icon, label } = catalog
  const definitions = [...common, ...fields]
  const collections = (await request('/collections?fields=collection', { token })).data
  if (!collections.some(c => c.collection === name)) {
    await request('/collections', { token, method: 'POST', body: {
      collection: name, schema: { name }, fields: definitions,
      meta: {
        icon, sort_field: 'sort', accountability: 'all',
        display_template: name === 'characters' ? '{{name}} · {{form}}' : '{{name}}',
        translations: [{ language: 'zh-CN', translation: label }],
        archive_field: 'status', archive_value: 'archived', unarchive_value: 'draft'
      }
    } })
  }
  const saved = (await request('/fields/' + name, { token })).data
  for (const def of definitions) {
    const match = saved.find(f => f.field === def.field)
    if (!match || match.type !== def.type) throw new Error('Unexpected schema: ' + name + '.' + def.field)
  }
  const query = new URLSearchParams({ 'filter[policy][_eq]': policy, 'filter[collection][_eq]': name })
  const permissions = (await request('/permissions?' + query, { token })).data
  const rule = { status: { _eq: 'published' } }
  const visible = ['id', ...definitions.map(d => d.field).filter(f => f !== 'source_hash')]
  if (!permissions.length) {
    await request('/permissions', { token, method: 'POST', body: {
      policy, collection: name, action: 'read', fields: visible, permissions: rule
    } })
  } else if (permissions.length !== 1 || permissions[0].action !== 'read' ||
    !isDeepStrictEqual(permissions[0].permissions, rule)) {
    throw new Error('Review existing public permissions: ' + name)
  }
}

export async function syncCatalogs(request, token, log = console.log, selected = catalogs) {
  const policies = (await request('/policies?fields=id,name', { token })).data
  const policy = policies.find(p => p.name === '$t:public_label')?.id
  if (!policy) throw new Error('Public policy not found')
  for (const catalog of selected) {
    validateCatalog(catalog)
    await prepare(request, token, catalog, policy)
    const path = '/items/' + catalog.name
    const read = async () => (await request(path + '?limit=-1&sort=sort', { token })).data
    const { creates, updates, conflicts } = planCatalog(catalog.rows, await read())
    const writes = [...creates, ...updates]
    for (const [method, batch] of [['POST', creates], ['PATCH', updates]]) {
      for (let i = 0; i < batch.length; i += 20) {
        await request(path + '?fields=id', { token, method, body: batch.slice(i, i + 20) })
      }
    }
    const stored = new Map((await read()).map(row => [row.slug, row]))
    for (const row of writes) {
      const actual = stored.get(row.slug)
      for (const [key, value] of Object.entries(row)) {
        if (!isDeepStrictEqual(actual?.[key], value)) throw new Error('Mismatch: ' + row.slug + '.' + key)
      }
    }
    const published = (await request(path + '?fields=id,slug,status&limit=-1')).data
    if (published.some(row => row.status !== 'published')) throw new Error('Unexpected public record')
    for (const row of catalog.rows) {
      if (!stored.has(row.slug) || published.some(p => p.slug === row.slug) !== (stored.get(row.slug).status === 'published')) {
        throw new Error('Unexpected visibility: ' + row.slug)
      }
    }
    log(catalog.name + ': ' + creates.length + ' created, ' + updates.length + ' updated, ' + published.length + ' public')
    if (conflicts.length) throw new Error('Preserved manual edits: ' + conflicts.join(', '))
  }
}
