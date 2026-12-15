import { describe, expect, it } from 'vitest'
import { catalogs, planCatalog, validateCatalog } from '../backend/directus/catalogs.mjs'

describe('Directus catalog import', () => {
  it('retains all character forms, original details and cat images', () => {
    catalogs.forEach(validateCatalog)
    const [characters, cats] = catalogs
    expect(characters.rows).toHaveLength(325)
    expect(characters.rows.filter(row => row.legacy_detail)).toHaveLength(5)
    expect(characters.rows.find(row => row.slug === 'ashtear')).toMatchObject({
      cn_name: '阿苏提雅', encounter_type: '剧情'
    })
    expect(cats.rows).toHaveLength(203)
    expect(cats.rows.at(-1)).toMatchObject({
      name: '佳音', avatar_sheet: '/cats/cats-5.png', avatar_column: 2, avatar_row: 5
    })
  })

  it.each(catalogs)('respects edits and publication state for $name', ({ rows }) => {
    const { creates } = planCatalog(rows, [])
    expect(creates).toHaveLength(rows.length)
    expect(planCatalog(rows, creates)).toEqual({ creates: [], updates: [], conflicts: [] })
    const saved = { ...creates[0], id: 8, status: 'archived' }
    const changed = [{ ...rows[0], name: '新名称' }]
    const { updates } = planCatalog(changed, [saved])
    expect(updates[0]).toMatchObject({ id: 8, name: '新名称' })
    expect(updates[0]).not.toHaveProperty('status')
    expect(planCatalog(changed, [{ ...saved, name: '手动编辑' }])).toEqual({
      creates: [], updates: [], conflicts: [saved.slug]
    })
  })
})
