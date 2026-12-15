import { readFileSync } from 'node:fs'
import { mount, flushPromises } from '@vue/test-utils'
import { it, expect, vi } from 'vitest'
import { catalogs } from '../backend/directus/catalogs.mjs'
import { partnerDetails } from '../src/data/samples/partner-details.js'
import { loadPartnerDetail, loadPartners } from '../src/services/partner-content.js'
import { createPartnerAppOptions } from '../src/pages/partner/main.js'
import { createPartnerDetailAppOptions } from '../src/pages/partner-detail/main.js'

const rows = catalogs.find(c => c.name === 'partners').rows
const mock = data => ({
  baseUrl: 'http://localhost:8055',
  fetchImpl: vi.fn(async () => ({ ok: true, json: async () => ({ data }) }))
})

function mountPage(page, options) {
  const html = readFileSync('src/pages/' + page + '/index.html', 'utf8')
  return mount({ ...options, template: html.slice(html.indexOf('<div id="app">'), html.indexOf('<script type="module"')) })
}

it('tracks all 64 screenshots and preserves all partner details through Directus', async () => {
  const files = rows.flatMap(row => row.source_files.filter(file => !file.includes('/')))
  expect(files).toHaveLength(64)
  expect(new Set(files).size).toBe(64)
  expect(files).toEqual([...files].sort())
  for (const [index, row] of rows.entries()) {
    expect(row.source_files[0]).toBe(files[row.source_row - 1])
    const result = await loadPartnerDetail(row.legacy_id, mock([row]))
    const { sourceRow, sourceFiles, ...detail } = partnerDetails[index]
    expect(result.detail).toEqual(detail)
  }
})

it('matches unequipped stats and skill bonuses from the seven corrected screenshots', () => {
  const corrected = rows.filter(row => row.source_files.at(-1).startsWith('搭档更正.7z/'))
  expect(new Set(corrected.map(row => row.source_files.at(-1))).size).toBe(7)
  for (const row of corrected) {
    expect(row).toMatchObject({ equipment: null, equipment_power: 0, power: row.potential })
  }
  expect(corrected.map(r => [r.legacy_id, r.power, r.attack, r.support, r.recovery,
    r.magic_attack, r.disruption, r.speed, r.auto_skills[0].note])).toEqual([
    [1,4431,103,232,361,159,232,159,"HP回复量154%UP"],
    [2,4431,189,135,135,135,441,265,"减益效果量104%UP"],
    [3,4431,361,232,116,116,159,306,"最多10回合/5倍"],
    [4,4431,103,232,361,159,232,159,null],
    [5,4431,189,135,135,135,441,265,"减益效果量104%UP"],
    [18,2452,229,150,75,75,104,196,"增益效果量31%UP"],
    [19,2452,123,88,88,88,276,170,"减益效果量60%UP"]
  ])
})

it('searches all three forms and displays the original detail template', async () => {
  const list = mountPage('partner', createPartnerAppOptions({ loader: () => loadPartners(mock(rows)) }))
  await flushPromises()
  expect(list.findAll('.char-card')).toHaveLength(12)
  const portraits = () => list.findAll('img.char-card-avatar').map(img => img.attributes('src'))
  const paths = portraits()
  await list.findAll('.pagination-nav')[1].trigger('click')
  paths.push(...portraits())
  expect(paths).toEqual(rows.map(row => `/partners/${row.slug}.png`))
  expect(new Set(paths.map(path => readFileSync('public' + path, 'base64'))).size).toBe(24)
  await list.find('.search-input').setValue('莱利斯')
  expect(list.findAll('.char-card')).toHaveLength(3)
  expect(list.find('.pagination').exists()).toBe(false)
  list.unmount()
  const detail = mountPage('partner-detail', createPartnerDetailAppOptions({
    id: '1', loader: id => loadPartnerDetail(id, mock([rows[0]]))
  }))
  await flushPromises()
  expect(detail.findAll('.info-table tr').slice(-7).map(row =>
    row.findAll('td').map(cell => cell.text())
  )).toEqual([
    ['战斗力', '4431'], ['攻击', '103'], ['支援', '232'], ['回复', '361'],
    ['魔攻', '159'], ['妨害', '232'], ['速度', '159']
  ])
  expect(detail.text()).toContain('反叛闪光')
  expect(detail.text()).toContain('幻化再生')
  expect(detail.text()).toContain('大气逆转')
  detail.unmount()
})

it('distinguishes missing records from an outage and only requests published rows', async () => {
  const options = mock([])
  expect(await loadPartnerDetail('1', options)).toMatchObject({ source: 'directus', detail: null })
  expect(options.fetchImpl.mock.calls[0][0].searchParams.get('filter[status][_eq]')).toBe('published')
  const offline = { baseUrl: options.baseUrl, fetchImpl: async () => { throw new Error('offline') } }
  const page = mountPage('partner-detail', createPartnerDetailAppOptions({
    id: '18', loader: id => loadPartnerDetail(id, offline)
  }))
  await flushPromises()
  expect(page.findAll('.info-table .info-value').slice(-7).map(cell => cell.text()))
    .toEqual(['2452', '229', '150', '75', '75', '104', '196'])
  page.unmount()
  expect((await loadPartners(offline)).entries).toHaveLength(24)
  expect(await loadPartnerDetail('24', offline)).toMatchObject({ source: 'fallback', detail: { name: '乌克丽丽大人' } })
})
