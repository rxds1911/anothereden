import { readFileSync } from 'node:fs'
import { flushPromises, mount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import { catalogs } from '../backend/directus/catalogs.mjs'
import { sampleBattles } from '../src/data/samples/battle.js'
import { loadBattles, loadBattleDetail, mapBattle } from '../src/services/battle-content.js'
import { createBattleAppOptions } from '../src/pages/battle/main.js'
import { createBattleDetailAppOptions } from '../src/pages/battle-detail/main.js'

const rows = catalogs.find(c => c.name === 'battles').rows
const mock = data => ({
  baseUrl: 'http://localhost:8055',
  fetchImpl: vi.fn(async () => ({ ok: true, json: async () => ({ data }) }))
})

function mountPage(page, options) {
  const html = readFileSync('src/pages/' + page + '/index.html', 'utf8')
  return mount({ ...options, template: html.slice(html.indexOf('<div id="app">'), html.indexOf('<script type="module"')) })
}

it('tracks every source screenshot once and round trips the imported fields', async () => {
  expect(rows).toHaveLength(586)
  expect(rows.filter(r => mapBattle(r).isHiddenBoss)).toHaveLength(170)
  expect(rows.filter(r => r.reward === null).map(r => r.game_id)).toEqual([152])
  const files = rows.flatMap(r => r.source_files)
  expect(files).toHaveLength(1042)
  expect(new Set(files).size).toBe(1042)
  expect(new Set(rows.map(r => r.task_category)).size).toBe(20)
  const sorted = [...files].sort()
  const options = mock(rows)
  const result = await loadBattles(options)
  expect(result.source).toBe('directus')
  expect(options.fetchImpl.mock.calls[0][0].searchParams.get('filter[status][_eq]')).toBe('published')
  expect(result.entries).toEqual(sampleBattles.map(({ sourceRow, sourceFiles, ...entry }) => {
    expect(sorted[sourceRow - 1]).toBe(sourceFiles[0])
    return entry
  }))
  expect(() => mapBattle({ ...rows[0], status: 'draft' })).toThrow()
})

it('only opens battles with rewards and falls back to local data on failure', async () => {
  const boss = rows.find(r => r.game_id === 28)
  const normal = rows.find(r => r.game_id === 27)
  expect((await loadBattleDetail(normal.slug, mock([normal]))).detail).toBeNull()
  expect((await loadBattleDetail(boss.slug, mock([]))).detail).toBeNull()
  const offline = { baseUrl: 'http://localhost:8055', fetchImpl: async () => { throw new Error('offline') } }
  expect((await loadBattles(offline)).entries).toEqual(sampleBattles)
  vi.stubGlobal('localStorage', { getItem: () => null })
  const page = mountPage('battle-detail', createBattleDetailAppOptions({
    id: boss.slug, loader: id => loadBattleDetail(id, offline)
  }))
  await flushPromises()
  expect(page.text()).toContain('内置数据')
  expect(page.get('.info-table').text()).toContain('出现地域' + boss.location)
  expect(page.get('img.char-hero-avatar').attributes('src')).toBe('/battles/battle-0028.png')
  expect(page.text()).toContain(boss.reward)
  expect(page.text()).toContain(boss.note)
  page.unmount()
  vi.unstubAllGlobals()
})

it('filters battles by category and searches additional information', async () => {
  const page = mountPage('battle', createBattleAppOptions({ loader: () => loadBattles(mock(rows)) }))
  await flushPromises()
  async function collectPages() {
    const paths = []
    let staticCount = 0
    for (let i = 1; i <= page.vm.totalPages; i++) {
      expect(page.get('[aria-current="page"]').text()).toBe(String(i))
      const images = page.findAll('img.char-card-avatar')
      expect(images).toHaveLength(Math.min(12, page.vm.filteredData.length - paths.length))
      paths.push(...images.map(img => img.attributes('src')))
      staticCount += page.findAll('.char-card.is-static img.char-card-avatar').length
      await page.findAll('.pagination-nav')[1].trigger('click')
    }
    return { paths, staticCount }
  }
  expect(page.vm.totalPages).toBe(49)
  const { paths: allPortraits, staticCount } = await collectPages()
  const descending = [...sampleBattles].sort((a, b) => b.id - a.id)
  expect(allPortraits).toEqual(descending.map(b => '/battles/' + b.slug + '.png'))
  expect(staticCount).toBe(416)
  for (const path of allPortraits) expect(readFileSync('public' + path).toString('ascii', 1, 4)).toBe('PNG')
  const toggle = page.get('button.filter-chip')
  await toggle.trigger('click')
  expect(page.vm.totalPages).toBe(15)
  const { paths: portraits, staticCount: normal } = await collectPages()
  expect(normal).toBe(0)
  expect(portraits).toEqual(descending.filter(b => b.isHiddenBoss).map(b => '/battles/' + b.slug + '.png'))
  await page.setData({ filterCategory: '主线第1部', searchQuery: '梅那斯之影' })
  expect(page.vm.currentPage).toBe(1)
  expect(page.find('.pagination').exists()).toBe(false)
  expect(page.findAll('.char-card')).toHaveLength(1)
  await toggle.trigger('click')
  expect(page.findAll('.char-card')).toHaveLength(2)
  await page.setData({ searchQuery: '特定条件' })
  expect(page.findAll('.char-card')).toHaveLength(1)
  expect(page.text()).toContain('库罗诺斯之石')
  expect(page.find('.char-card-arrow').exists()).toBe(true)
  await page.setData({ searchQuery: '月影之森' })
  expect(page.find('.char-card').exists()).toBe(true)
  expect(page.find('.char-card-arrow').exists()).toBe(false)
  page.unmount()
})
