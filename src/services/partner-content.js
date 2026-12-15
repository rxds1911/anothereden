import { readPublished, withSnapshot } from './published-content.js'
import { samplePartners } from '../data/samples/partner.js'
import { partnerDetails } from '../data/samples/partner-details.js'

const avatars = new Map(samplePartners.map(({ slug }) => [slug, `/partners/${slug}.png`]))

export function partnerAvatar(slug) {
  return avatars.get(slug)
}

function mapPartner(row) {
  if (!row?.slug || !row.name?.trim() || (row.status && row.status !== 'published')) {
    throw new Error('Invalid partner record')
  }
  return {
    id: row.legacy_id ?? row.slug, slug: row.slug, name: row.name,
    rarity: row.rarity, source: row.source
  }
}

export function loadPartners(options = {}) {
  return withSnapshot(async () => {
    const rows = await readPublished('partners', {
      fields: 'slug,legacy_id,name,rarity,source', sort: 'sort,id', limit: '-1'
    }, options)
    return rows && { entries: rows.map(mapPartner) }
  }, () => ({ entries: samplePartners }), options)
}

function skills(value) {
  if (value == null) return []
  if (!Array.isArray(value) || value.some(item => !item?.name)) throw new Error('Invalid partner skills')
  return value
}

export function loadPartnerDetail(id, options = {}) {
  if (!id) return Promise.resolve({ detail: null, source: 'static' })
  return withSnapshot(async () => {
    const filter = /^\d+$/.test(id) ? 'filter[legacy_id][_eq]' : 'filter[slug][_eq]'
    const rows = await readPublished('partners', { [filter]: id, limit: '1' }, options)
    if (!rows) return null
    if (!rows.length) return { detail: null }
    const row = rows[0]
    return { detail: {
      ...mapPartner(row), attribute: row.attribute, starColor: row.star_color,
      level: row.level, power: row.power, potential: row.potential, attack: row.attack,
      support: row.support, recovery: row.recovery, magicAttack: row.magic_attack,
      disruption: row.disruption, speed: row.speed, equipment: row.equipment,
      equipmentPower: row.equipment_power, autoSkills: skills(row.auto_skills),
      chargeSkills: skills(row.charge_skills), auras: skills(row.auras)
    } }
  }, () => ({ detail: partnerDetails.find(p => String(p.id) === String(id) || p.slug === id) || null }), options)
}
