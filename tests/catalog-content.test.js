import { readFileSync } from 'node:fs'
import { expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { catalogs } from '../backend/directus/catalogs.mjs'
import { loadCharacters, loadCharacterDetail, loadCats, loadCharacterNames } from '../src/services/catalog-content.js'
import { loadCounts } from '../src/services/published-content.js'
import { createCharactersAppOptions } from '../src/pages/characters/main.js'
import { createCharacterDetailAppOptions } from '../src/pages/character-detail/main.js'
import { createCatsAppOptions } from '../src/pages/cats/main.js'

const baseUrl = 'http://localhost:8055'
const characters = catalogs[0].rows
const cats = catalogs[1].rows
const response = data => ({ ok: true, json: async () => ({ data }) })
const mock = data => ({ baseUrl, fetchImpl: vi.fn(async () => response(data)) })

function page(name, options) {
  const html = readFileSync('src/pages/' + name + '/index.html', 'utf8')
  const template = html.slice(html.indexOf('<div id="app">'), html.indexOf('<script type="module"'))
  return mount({ ...options, template })
}

it('maps all published catalog data in database order and keeps legacy links', async () => {
  const options = mock(characters)
  const result = await loadCharacters(options)
  expect(result.source).toBe('directus')
  expect(result.entries.map(c => c.id)).toEqual(characters.map(c => c.legacy_id))
  const url = options.fetchImpl.mock.calls[0][0]
  expect(url.searchParams.get('filter[status][_eq]')).toBe('published')
  expect(url.searchParams.get('sort')).toBe('sort,id')
  const names = await loadCharacterNames(mock([{ slug: 'new', name: '新角色' }]))
  expect(names.names).toEqual(['新角色'])
  expect((await loadCats(mock(cats))).entries.map(c => c.name)).toEqual(cats.map(c => c.name))
})

it('does not replace empty published results with archived snapshots', async () => {
  expect(await loadCharacterDetail('alde', mock([]))).toMatchObject({ source: 'directus', character: null })
  expect(await loadCharacters(mock([]))).toMatchObject({ source: 'directus', entries: [] })
  expect(await loadCats(mock([]))).toMatchObject({ source: 'directus', entries: [] })
  expect((await loadCounts(mock([{ count: '0' }]))).counts).toEqual({ 角色: 0, 猫: 0, 日记: 0, 搭档: 0, 战斗: 0 })
})

it('reads legacy details and hides unavailable alternate forms', async () => {
  for (const row of characters.filter(c => c.legacy_detail_id)) {
    const result = await loadCharacterDetail(row.legacy_detail_id, mock([row]))
    expect(result.character).toMatchObject(row.legacy_detail)
  }
  const ewan = characters.find(c => c.slug === 'ewan')
  const result = await loadCharacterDetail('ewan', mock([ewan]))
  expect(result.otherForms).toEqual([])
})

it('uses snapshots on malformed data, HTTP failures and timeouts, but respects cancellation', async () => {
  expect((await loadCharacters(mock([{ name: '缺少标识' }]))).source).toBe('fallback')
  expect((await loadCats({ baseUrl, fetchImpl: async () => ({ ok: false, status: 503 }) })).source).toBe('fallback')
  const fetchImpl = (_, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason))
  })
  expect((await loadCats({ baseUrl, fetchImpl, timeoutMs: 10 })).source).toBe('fallback')
  const controller = new AbortController()
  const request = loadCats({ baseUrl, fetchImpl, signal: controller.signal })
  controller.abort()
  await expect(request).rejects.toMatchObject({ name: 'AbortError' })
})

it('renders database names, filters and alternate forms in full page templates', async () => {
  const row = { ...characters.find(c => c.slug === 'ewan'), international_name: '测试译名' }
  const list = page('characters', createCharactersAppOptions({ loader: () => loadCharacters(mock([row])) }))
  expect(list.text()).toContain('正在加载')
  await flushPromises()
  expect(list.find('.char-card-name').text()).toBe('测试译名')
  await list.find('input.search-input').setValue('不存在的角色')
  expect(list.find('.char-list-empty').exists()).toBe(true)
  list.unmount()
  const detail = page('character-detail', createCharacterDetailAppOptions({
    id: 'ewan', loader: id => loadCharacterDetail(id, mock([row, characters.find(c => c.slug === 'ewan-as')]))
  }))
  await flushPromises()
  expect(detail.find('.char-hero-name').text()).toBe('测试译名')
  expect(detail.find('.form-link').attributes('href')).toBe('?id=ewan-as')
  expect(detail.text()).toContain('经纪人之书')
  detail.unmount()
})

it('keeps cat image coordinates after sorting and resets pagination on search', async () => {
  const rows = [...cats].reverse()
  const wrapper = page('cats', createCatsAppOptions({ loader: () => loadCats(mock(rows)) }))
  await flushPromises()
  expect(wrapper.find('.char-card-name').text()).toBe('佳音')
  expect(wrapper.find('.cat-avatar').attributes('style')).toContain('cats-5.png')
  await wrapper.findAll('.pagination-page-btn')[1].trigger('click')
  await wrapper.find('input.search-input').setValue('法路奥')
  expect(wrapper.vm.currentPage).toBe(1)
  expect(wrapper.findAll('.char-card')).toHaveLength(1)
  wrapper.unmount()
})

it('sorts all character forms before pagination and resets after filtering', async () => {
  const list = page('characters', createCharactersAppOptions({ loader: () => loadCharacters(mock(characters)) }))
  await flushPromises()
  expect(list.findAll('.char-card')).toHaveLength(12)
  await list.findAll('.pagination-nav')[1].trigger('click')
  expect(list.get('[aria-current="page"]').text()).toBe('2')
  await list.get('.sort-btn').trigger('click')
  expect(list.get('[aria-current="page"]').text()).toBe('1')
  const names = list.vm.filteredData.map(row => row.name).sort((a, b) => a.localeCompare(b, 'zh-CN'))
  expect(list.findAll('.char-card-name').map(el => el.text())).toEqual(names.slice(0, 12))
  await list.findAll('.pagination-nav')[1].trigger('click')
  await list.get('.search-input').setValue('阿尔德')
  expect(list.find('.char-card').exists()).toBe(true)
  expect(list.find('.pagination').exists()).toBe(false)
  list.unmount()
})

it('shows a visible fallback notice and usable data during an outage', async () => {
  const wrapper = page('cats', createCatsAppOptions({
    loader: () => loadCats({ baseUrl, fetchImpl: async () => { throw new Error('offline') } })
  }))
  await flushPromises()
  expect(wrapper.find('.catalog-notice').text()).toContain('内置猫咪')
  expect(wrapper.find('.char-card-name').text()).toBe('法路奥')
  wrapper.unmount()
})
