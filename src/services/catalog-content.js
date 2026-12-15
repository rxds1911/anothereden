import { readPublished, withSnapshot } from './published-content.js'
import { characterNames, sampleCharacters, otherCharacterForms, tierCharacters } from '../data/samples/characters.js'
import { sampleCats } from '../data/samples/cats.js'

export { tierCharacters as characterSnapshot, sampleCats as catSnapshot }

const listFields = 'slug,legacy_id,name,international_name,cn_name,jp_name,english_name,source_name,alias,form,weapon,elements,personality,light_shadow,gender,encounter_type,avatar,title,roles'
const listQuery = { limit: '-1', sort: 'sort,id' }

function verifyRow(row) {
  if (!row || !row.slug || typeof row.name !== 'string' || !row.name.trim() ||
      (row.status && row.status !== 'published')) throw new Error('Invalid catalog record')
}

function strings(value) {
  if (value == null) return []
  if (!Array.isArray(value) || value.some(v => typeof v !== 'string')) throw new Error('Invalid list')
  return value
}

export function mapCharacterRow(row) {
  verifyRow(row)
  const elements = strings(row.elements)
  if (row.skills != null && !Array.isArray(row.skills)) throw new Error('Invalid skills')
  for (const key of ['tenmei', 'starSkills', 'awaken']) {
    const values = row.star_guide_abilities?.[key]
    if (values != null && !Array.isArray(values)) throw new Error('Invalid abilities')
  }
  return {
    id: row.legacy_id || row.slug, slug: row.slug, name: row.name,
    translations: {
      internationalName: row.international_name, cnName: row.cn_name,
      jpName: row.jp_name, alias: row.alias
    },
    englishName: row.english_name, sourceName: row.source_name,
    elements, element: elements.join('/'), form: row.form, weapon: row.weapon,
    personality: strings(row.personality), lightShadow: row.light_shadow,
    gender: row.gender, encounterType: row.encounter_type, avatar: row.avatar,
    title: row.title, roles: strings(row.roles), armor: row.armor,
    tierBase: row.tier_base, tierSA: row.tier_sa, starGuide: row.star_guide,
    styleChangeTome: row.style_change_tome, classTomes: row.class_tomes,
    tomeDrop: row.tome_drop, skills: row.skills ?? [], starGuideAbilities: row.star_guide_abilities,
    art: { fiveStar: row.art_five_star, fourStar: row.art_four_star }
  }
}

function characterAvatars(rows) {
  const avatars = new Map()
  for (const row of rows) {
    if (row.avatar && (!avatars.has(row.name) || row.form === 'NS')) {
      avatars.set(row.name, row.avatar)
    }
  }
  return avatars
}

export function loadCharacterNames(options = {}) {
  return withSnapshot(async () => {
    const rows = await readPublished('characters', { ...listQuery, fields: 'name,slug,avatar,form' }, options)
    if (!rows) return null
    rows.forEach(verifyRow)
    return { names: [...new Set(rows.map(row => row.name))], avatars: characterAvatars(rows) }
  }, () => ({ names: characterNames, avatars: characterAvatars(tierCharacters) }), options)
}

export function loadCharacters(options = {}) {
  return withSnapshot(async () => {
    const rows = await readPublished('characters', { ...listQuery, fields: listFields }, options)
    return rows && { entries: rows.map(mapCharacterRow) }
  }, () => ({ entries: tierCharacters }), options)
}

export function findCharacterById(id) {
  return sampleCharacters.find(c => c.id === id) || null
}

function relatedForms(id, current, rows) {
  const links = new Map()
  const legacy = current.legacy_detail_id
  if (legacy && current.legacy_detail?.form && legacy !== current.legacy_id) {
    if (id === legacy) return [{ id: current.legacy_id || current.slug, form: current.form }]
    links.set(legacy, current.legacy_detail.form)
  }
  const targets = new Set((current.versions || []).map(v => v.slug))
  for (const row of rows) {
    if (row.slug === current.slug) continue
    if (targets.has(row.slug) || row.versions?.some(v => v.slug === current.slug)) {
      links.set(row.legacy_id || row.slug, row.form)
    }
  }
  return Array.from(links, ([id, form]) => ({ id, form }))
}

export function loadCharacterDetail(id, options = {}) {
  const missing = { character: null, otherForms: [] }
  if (!id) return Promise.resolve({ ...missing, source: 'static' })
  return withSnapshot(async () => {
    const filter = Object.fromEntries(['slug', 'legacy_id', 'legacy_detail_id'].map((key, index) =>
      ['filter[_or][' + index + '][' + key + '][_eq]', id]))
    const rows = await readPublished('characters', { ...filter, limit: '1' }, options)
    if (!rows) return null
    if (!rows.length) return missing
    const row = rows[0]
    const character = mapCharacterRow(row)
    if (id === row.legacy_detail_id && row.legacy_detail) {
      // Original links retain their own form, skills and stats.
      const original = row.legacy_detail
      if (original.id !== id || typeof original.element !== 'string' || !Array.isArray(original.skills)) {
        throw new Error('Invalid legacy detail')
      }
      Object.assign(character, original)
    } else {
      character.id = id
    }
    const forms = await readPublished('characters', {
      ...listQuery, fields: 'slug,legacy_id,form,versions'
    }, options)
    return { character, otherForms: relatedForms(id, row, forms) }
  }, () => ({ character: findCharacterById(id), otherForms: otherCharacterForms(id) }), options)
}

export function mapCatRow(row) {
  verifyRow(row)
  return {
    id: row.legacy_id ?? row.slug, slug: row.slug, name: row.name,
    home: row.home, gender: row.gender, personality: row.personality,
    avatarSheet: row.avatar_sheet, avatarColumn: row.avatar_column, avatarRow: row.avatar_row
  }
}

export function loadCats(options = {}) {
  return withSnapshot(async () => {
    const rows = await readPublished('cats', {
      ...listQuery, fields: 'slug,legacy_id,name,home,gender,personality,avatar_sheet,avatar_column,avatar_row'
    }, options)
    return rows && { entries: rows.map(mapCatRow) }
  }, () => ({ entries: sampleCats }), options)
}
