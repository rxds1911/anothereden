import { getDirectusUrl } from './diary-content.js'

export async function readPublished(collection, params, options = {}) {
  const base = (options.baseUrl ?? getDirectusUrl(options.env)).trim().replace(/\/+$/, '')
  if (!base) return null
  const url = new URL(base + '/items/' + collection)
  url.search = new URLSearchParams({ ...params, 'filter[status][_eq]': 'published' })
  const signal = AbortSignal.timeout(options.timeoutMs ?? 8000)
  const response = await (options.fetchImpl ?? fetch)(url, {
    signal: options.signal ? AbortSignal.any([options.signal, signal]) : signal
  })
  if (!response.ok) throw new Error('Directus HTTP ' + response.status)
  const { data } = await response.json()
  if (!Array.isArray(data)) throw new Error('Invalid Directus response')
  return data
}

export async function withSnapshot(read, snapshot, options) {
  try {
    const result = await read()
    if (result !== null) return { ...result, source: 'directus' }
    return { ...snapshot(), source: 'static' }
  } catch (error) {
    if (options.signal?.aborted || error.name === 'AbortError') throw error
    return { ...snapshot(), source: 'fallback', fallbackReason: error.message }
  }
}

export async function loadCounts(options = {}) {
  const collections = { '角色': 'characters', '猫': 'cats', '日记': 'diary_entries', '搭档': 'partners', '战斗': 'battles' }
  const counts = {}
  const failures = []
  await Promise.all(Object.entries(collections).map(async ([label, collection]) => {
    try {
      const data = await readPublished(collection, { 'aggregate[count]': '*' }, options)
      if (!data) return
      if (!/^\d+$/.test(data[0]?.count)) throw new Error('Invalid count')
      counts[label] = Number(data[0].count)
    } catch (error) {
      if (options.signal?.aborted) return
      failures.push(label)
    }
  }))
  return { counts, failures }
}
