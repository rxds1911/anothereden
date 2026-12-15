import { readPublished, withSnapshot } from './published-content.js'
import { sampleBattles, hasBattleReward, legacyBattles } from '../data/samples/battle.js'
import { taskCategories } from '../data/config.js'

const avatars = new Map(sampleBattles.map(b => [b.slug, `/battles/${b.slug}.png`]))

export function battleAvatar(battle) {
  return avatars.get(battle.slug)
}

const fields = 'slug,game_id,name,task_category,start_condition,note,location,reward'

export function mapBattle(row) {
  if (!Number.isInteger(row?.game_id) || !row.slug || !row.name?.trim() ||
      !taskCategories.includes(row.task_category) || (row.status && row.status !== 'published')) {
    throw new Error('Invalid battle')
  }
  return {
    id: row.game_id, slug: row.slug, name: row.name, taskCategory: row.task_category,
    startCondition: row.start_condition, note: row.note, location: row.location,
    reward: row.reward, isHiddenBoss: hasBattleReward(row.reward)
  }
}

export function loadBattles(options = {}) {
  return withSnapshot(async () => {
    const rows = await readPublished('battles', { fields, limit: '-1', sort: 'sort,id' }, options)
    return rows && { entries: rows.map(mapBattle) }
  }, () => ({ entries: sampleBattles }), options)
}

export function loadBattleDetail(id, options = {}) {
  if (/^\d+$/.test(id)) {
    return Promise.resolve({ detail: legacyBattles.find(b => String(b.id) === String(id)) || null, source: 'static' })
  }
  if (!id) return Promise.resolve({ detail: null, source: 'static' })
  return withSnapshot(async () => {
    const rows = await readPublished('battles', { fields, limit: '1', 'filter[slug][_eq]': id }, options)
    if (!rows) return null
    const detail = rows.length ? mapBattle(rows[0]) : null
    return { detail: detail?.isHiddenBoss ? detail : null }
  }, () => ({ detail: sampleBattles.find(b => b.slug === id && b.isHiddenBoss) || null }), options)
}
