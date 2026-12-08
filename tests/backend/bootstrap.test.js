import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  BATCH_SIZE,
  COLLECTION,
  buildFieldDefinitions,
  createRequest,
  databaseRecord,
  ensureCollection,
  ensureFields,
  ensurePublicReadPermission,
  fieldDefinition,
  isDifferent,
  loadDotEnv,
  login,
  main,
  planSync,
  readConfig,
  syncEntries,
} from '../../backend/directus/bootstrap.mjs'
import { mapAreas, storyEras } from '../../src/data/config.js'

const temporaryDirectories = []

function createTemporaryDirectory() {
  const directory = mkdtempSync(join(tmpdir(), 'anothereden-bootstrap-test-'))
  temporaryDirectories.push(directory)
  return directory
}

function jsonResponse(payload, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(payload),
  }
}

function rawResponse(text, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => text,
  }
}

function silentLog() {
  return vi.fn()
}

afterEach(() => {
  vi.restoreAllMocks()
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true })
  }
})

describe('loadDotEnv', () => {
  it('parses key-value pairs and strips surrounding quotes', () => {
    const directory = createTemporaryDirectory()
    const filePath = join(directory, '.env')
    writeFileSync(
      filePath,
      [
        'DIRECTUS_PORT=8055',
        'DIRECTUS_ADMIN_EMAIL="admin@example.com"',
        "DIRECTUS_ADMIN_PASSWORD='secret-value'",
        '',
        '# a comment line',
        'DIRECTUS_URL=http://localhost:8055',
      ].join('\n'),
      'utf8'
    )

    const env = loadDotEnv(filePath, {})

    expect(env.DIRECTUS_PORT).toBe('8055')
    expect(env.DIRECTUS_ADMIN_EMAIL).toBe('admin@example.com')
    expect(env.DIRECTUS_ADMIN_PASSWORD).toBe('secret-value')
    expect(env.DIRECTUS_URL).toBe('http://localhost:8055')
  })

  it('never overwrites variables that already carry a value', () => {
    const directory = createTemporaryDirectory()
    const filePath = join(directory, '.env')
    writeFileSync(filePath, 'SHARED_KEY=from-file\nFRESH_KEY=from-file\n', 'utf8')

    const env = loadDotEnv(filePath, { SHARED_KEY: 'from-process' })

    expect(env.SHARED_KEY).toBe('from-process')
    expect(env.FRESH_KEY).toBe('from-file')
  })

  it('returns the env untouched when the file is missing', () => {
    const directory = createTemporaryDirectory()
    const env = loadDotEnv(join(directory, 'does-not-exist.env'), { KEEP: 'yes' })

    expect(env).toEqual({ KEEP: 'yes' })
  })

  it('ignores comment values and malformed lines', () => {
    const directory = createTemporaryDirectory()
    const filePath = join(directory, '.env')
    writeFileSync(filePath, ['COMMENTED=#not-a-value', 'no-equals-sign', 'lowercase_key=x'].join('\n'), 'utf8')

    const env = loadDotEnv(filePath, {})

    expect(env.COMMENTED).toBeUndefined()
    expect(env.lowercase_key).toBeUndefined()
    expect(Object.keys(env)).toHaveLength(0)
  })
})

describe('readConfig', () => {
  it('applies documented defaults when nothing is configured', () => {
    const config = readConfig({})

    expect(config.directusUrl).toBe('http://localhost:8055')
    expect(config.adminEmail).toBe('admin@anothereden.dev')
    expect(config.adminPassword).toBe('change-me-now')
  })

  it('honours DIRECTUS_URL and strips trailing slashes', () => {
    const config = readConfig({ DIRECTUS_URL: 'https://cms.example.com///' })

    expect(config.directusUrl).toBe('https://cms.example.com')
  })

  it('builds the URL from DIRECTUS_PORT when DIRECTUS_URL is absent', () => {
    expect(readConfig({ DIRECTUS_PORT: '9000' }).directusUrl).toBe('http://localhost:9000')
  })
})

describe('databaseRecord', () => {
  it('maps every bundled field onto its snake_case column', () => {
    const record = databaseRecord({
      id: 7,
      slug: 'cat-diary-007',
      name: '岩浆啵啵啵地不断沸腾',
      location: '纳达拉火山 火山口前',
      area: '米古尼娜大陆',
      era: '古代',
      sort: 7,
      sourceRow: 8,
    })

    expect(record).toEqual({
      status: 'published',
      slug: 'cat-diary-007',
      narrative: '岩浆啵啵啵地不断沸腾',
      location: '纳达拉火山 火山口前',
      area: '米古尼娜大陆',
      era: '古代',
      sort: 7,
      source_row: 8,
    })
  })

  it('forces status to published regardless of the source entry', () => {
    const record = databaseRecord({ slug: 'x', name: 'y', location: 'z', era: '古代', sort: 1, sourceRow: 2 })

    expect(record.status).toBe('published')
  })

  it('normalises a missing area to null instead of undefined', () => {
    const record = databaseRecord({ slug: 'x', name: 'y', location: 'z', era: '古代', sort: 1, sourceRow: 2 })

    expect(record.area).toBeNull()
  })

  it('keeps a falsey but present area value out of the column', () => {
    const record = databaseRecord({ slug: 'x', name: 'y', location: 'z', area: '', era: '古代', sort: 1, sourceRow: 2 })

    expect(record.area).toBeNull()
  })
})

describe('isDifferent', () => {
  it('reports no change when every mapped column matches', () => {
    const existing = {
      status: 'published',
      slug: 'cat-diary-001',
      narrative: 'a',
      location: 'b',
      area: null,
      era: '古代',
      sort: 1,
      source_row: 2,
    }

    expect(isDifferent(existing, { ...existing })).toBe(false)
  })

  it('detects a single differing column', () => {
    const existing = { slug: 'cat-diary-001', narrative: 'old', sort: 1 }

    expect(isDifferent(existing, { slug: 'cat-diary-001', narrative: 'new', sort: 1 })).toBe(true)
  })

  it('treats null and undefined as different, which is why area is normalised upstream', () => {
    const existing = { area: null }

    expect(isDifferent(existing, { area: undefined })).toBe(true)
    expect(isDifferent(existing, { area: null })).toBe(false)
  })
})

describe('planSync', () => {
  const entry = {
    id: 1,
    slug: 'cat-diary-001',
    name: '不愧是火之村落',
    location: '火之村 拉多路',
    era: '古代',
    sort: 1,
    sourceRow: 2,
  }

  it('creates everything on a first run against an empty collection', () => {
    const result = planSync([entry], [])

    expect(result.creates).toHaveLength(1)
    expect(result.updates).toHaveLength(0)
    expect(result.unchanged).toBe(0)
  })

  it('is a no-op when Directus already stores identical rows', () => {
    const existing = [{ id: 99, ...databaseRecord(entry) }]
    const result = planSync([entry], existing)

    expect(result.creates).toHaveLength(0)
    expect(result.updates).toHaveLength(0)
    expect(result.unchanged).toBe(1)
  })

  it('updates only the rows whose content actually changed', () => {
    const stale = { id: 99, ...databaseRecord(entry), narrative: '旧文案' }
    const result = planSync([entry], [stale])

    expect(result.creates).toHaveLength(0)
    expect(result.updates).toHaveLength(1)
    expect(result.updates[0].id).toBe(99)
    expect(result.updates[0].narrative).toBe('不愧是火之村落')
  })

  it('keeps rows that disappeared from the source instead of deleting them', () => {
    const orphan = { id: 500, ...databaseRecord({ ...entry, slug: 'cat-diary-500' }) }
    const result = planSync([entry], [orphan])

    expect(result.creates).toHaveLength(1)
    expect(result.updates).toHaveLength(0)
    expect(result.unchanged).toBe(0)
  })

  it('handles a mixed run in one pass', () => {
    const unchangedEntry = { ...entry, slug: 'cat-diary-002', name: 'same' }
    const changedEntry = { ...entry, slug: 'cat-diary-003', name: 'new text' }
    const freshEntry = { ...entry, slug: 'cat-diary-004', name: 'fresh' }

    const existing = [
      { id: 1, ...databaseRecord(unchangedEntry) },
      { id: 2, ...databaseRecord({ ...changedEntry, name: 'old text' }) },
      { id: 3, ...databaseRecord({ ...entry, slug: 'cat-diary-999' }) },
    ]

    const result = planSync([unchangedEntry, changedEntry, freshEntry], existing)

    expect(result.unchanged).toBe(1)
    expect(result.updates).toHaveLength(1)
    expect(result.updates[0].id).toBe(2)
    expect(result.creates).toHaveLength(1)
    expect(result.creates[0].slug).toBe('cat-diary-004')
  })

  it('never emits an id for rows it is about to create', () => {
    const result = planSync([entry], [])

    expect(result.creates[0]).not.toHaveProperty('id')
  })

  it('produces nothing at all for an empty source', () => {
    const result = planSync([], [{ id: 1, ...databaseRecord(entry) }])

    expect(result.creates).toHaveLength(0)
    expect(result.updates).toHaveLength(0)
    expect(result.unchanged).toBe(0)
  })
})

describe('createRequest', () => {
  it('sends the token as a bearer header and parses JSON', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ data: [{ id: 1 }] }))
    const request = createRequest({ directusUrl: 'http://localhost:8055' }, fetchImpl)

    const payload = await request('/items/x', { token: 'abc123' })

    expect(payload).toEqual({ data: [{ id: 1 }] })
    const [url, init] = fetchImpl.mock.calls[0]
    expect(url).toBe('http://localhost:8055/items/x')
    expect(init.headers.Authorization).toBe('Bearer abc123')
    expect(init.headers['Content-Type']).toBeUndefined()
    expect(init.method).toBe('GET')
  })

  it('serialises the body and sets the JSON content type', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ ok: true }))
    const request = createRequest({ directusUrl: 'http://localhost:8055/' }, fetchImpl)

    await request('/items/x', { method: 'POST', body: { slug: 'a' } })

    const [url, init] = fetchImpl.mock.calls[0]
    expect(url).toBe('http://localhost:8055/items/x')
    expect(init.method).toBe('POST')
    expect(init.headers['Content-Type']).toBe('application/json')
    expect(JSON.parse(init.body)).toEqual({ slug: 'a' })
  })

  it('falls back to a raw payload when the response is not JSON', async () => {
    const fetchImpl = vi.fn(async () => rawResponse('not json at all', 200))
    const request = createRequest({ directusUrl: 'http://localhost:8055' }, fetchImpl)

    await expect(request('/x')).resolves.toEqual({ raw: 'not json at all' })
  })

  it('returns null for an empty body', async () => {
    const fetchImpl = vi.fn(async () => rawResponse('', 204))
    const request = createRequest({ directusUrl: 'http://localhost:8055' }, fetchImpl)

    await expect(request('/x', { method: 'DELETE' })).resolves.toBeNull()
  })

  it('surfaces the first Directus error message with its status', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ errors: [{ message: 'You don\'t have permission' }] }, 403)
    )
    const request = createRequest({ directusUrl: 'http://localhost:8055' }, fetchImpl)

    await expect(request('/permissions', { method: 'POST' })).rejects.toMatchObject({
      message: 'POST /permissions: You don\'t have permission',
      status: 403,
    })
  })

  it('falls back to the HTTP status when the error payload carries no message', async () => {
    const fetchImpl = vi.fn(async () => rawResponse('boom', 500))
    const request = createRequest({ directusUrl: 'http://localhost:8055' }, fetchImpl)

    await expect(request('/x')).rejects.toMatchObject({
      message: 'GET /x: HTTP 500',
      status: 500,
    })
  })
})

describe('login', () => {
  const config = { adminEmail: 'admin@anothereden.dev', adminPassword: 'pw' }

  it('returns the access token', async () => {
    const request = vi.fn(async () => ({ data: { access_token: 'token-1' } }))

    await expect(login(request, config)).resolves.toBe('token-1')
    expect(request).toHaveBeenCalledWith('/auth/login', {
      method: 'POST',
      body: { email: 'admin@anothereden.dev', password: 'pw' },
    })
  })

  it('fails loudly when Directus returns no token', async () => {
    const request = vi.fn(async () => ({ data: {} }))

    await expect(login(request, config)).rejects.toThrow('did not return an access token')
  })
})

describe('ensureCollection', () => {
  it('does nothing when the collection already exists', async () => {
    const request = vi.fn(async () => ({ data: {} }))

    await ensureCollection(request, 'token', silentLog())

    expect(request).toHaveBeenCalledTimes(1)
    expect(request.mock.calls[0][0]).toBe(`/collections/${COLLECTION}`)
  })

  it('creates the collection after a 404', async () => {
    const notFound = Object.assign(new Error('not found'), { status: 404 })
    const request = vi.fn(async () => {
      if (request.mock.calls.length === 1) throw notFound
      return { data: {} }
    })
    const log = silentLog()

    await ensureCollection(request, 'token', log)

    expect(request).toHaveBeenCalledTimes(2)
    expect(request.mock.calls[1][0]).toBe('/collections')
    expect(request.mock.calls[1][1].method).toBe('POST')
    expect(request.mock.calls[1][1].body.collection).toBe(COLLECTION)
    expect(log).toHaveBeenCalledWith(`Created collection: ${COLLECTION}`)
  })

  it('rethrows unexpected errors such as a 500', async () => {
    const serverError = Object.assign(new Error('boom'), { status: 500 })
    const request = vi.fn(async () => {
      throw serverError
    })

    await expect(ensureCollection(request, 'token', silentLog())).rejects.toThrow('boom')
  })
})

describe('fieldDefinition / buildFieldDefinitions', () => {
  it('merges defaults with the supplied meta and schema', () => {
    const definition = fieldDefinition('slug', 'string', { width: 'half' }, { is_unique: true })

    expect(definition.meta).toMatchObject({ interface: 'input', width: 'half' })
    expect(definition.schema).toMatchObject({ is_nullable: true, is_unique: true })
  })

  it('defines every column the sync writes to', () => {
    const names = buildFieldDefinitions().map((definition) => definition.field)

    expect(names).toEqual([
      'status',
      'slug',
      'narrative',
      'location',
      'area',
      'era',
      'sort',
      'source_row',
    ])
  })

  it('keeps slug unique and required while allowing a null area', () => {
    const definitions = buildFieldDefinitions()
    const slug = definitions.find((definition) => definition.field === 'slug')
    const area = definitions.find((definition) => definition.field === 'area')

    expect(slug.schema).toMatchObject({ is_nullable: false, is_unique: true })
    expect(area.schema.is_nullable).toBe(true)
  })

  it('drives era and area choices from the shared config', () => {
    const definitions = buildFieldDefinitions()
    const era = definitions.find((definition) => definition.field === 'era')
    const area = definitions.find((definition) => definition.field === 'area')

    expect(era.meta.options.choices.map((choice) => choice.value)).toEqual(storyEras)
    expect(area.meta.options.choices.map((choice) => choice.value)).toEqual(mapAreas)
  })
})

describe('ensureFields', () => {
  it('creates only the field that is missing and skips the rest', async () => {
    const missingField = `/fields/${COLLECTION}/slug`
    const request = vi.fn(async (path, options = {}) => {
      if (options.method === 'POST') return { data: {} }
      if (path === missingField) throw Object.assign(new Error('not found'), { status: 404 })
      return { data: {} }
    })
    const log = silentLog()

    await ensureFields(request, 'token', log)

    const creations = request.mock.calls.filter(([, options]) => options && options.method === 'POST')
    expect(creations).toHaveLength(1)
    expect(creations[0][1].body.field).toBe('slug')
    expect(creations[0][0]).toBe(`/fields/${COLLECTION}`)
    expect(log).toHaveBeenCalledWith(`Created field: ${COLLECTION}.slug`)
  })

  it('stops on an error that is neither 403 nor 404', async () => {
    const request = vi.fn(async () => {
      throw Object.assign(new Error('server down'), { status: 500 })
    })

    await expect(ensureFields(request, 'token', silentLog())).rejects.toThrow('server down')
  })
})

describe('ensurePublicReadPermission', () => {
  it('does nothing when a read permission already exists', async () => {
    const request = vi.fn(async (path) => {
      if (path.startsWith('/policies')) return { data: [{ id: 'policy-1' }] }
      if (path.startsWith('/permissions?')) return { data: [{ id: 9 }] }
      throw new Error(`unexpected request: ${path}`)
    })

    await ensurePublicReadPermission(request, 'token', silentLog())

    const posts = request.mock.calls.filter(([, options]) => options && options.method === 'POST')
    expect(posts).toHaveLength(0)
  })

  it('creates a read permission restricted to published rows', async () => {
    const request = vi.fn(async (path) => {
      if (path.startsWith('/policies')) return { data: [{ id: 'policy-1' }] }
      if (path.startsWith('/permissions?')) return { data: [] }
      return { data: {} }
    })
    const log = silentLog()

    await ensurePublicReadPermission(request, 'token', log)

    const creation = request.mock.calls.find(([, options]) => options && options.method === 'POST')
    expect(creation[0]).toBe('/permissions')
    expect(creation[1].body).toMatchObject({
      policy: 'policy-1',
      collection: COLLECTION,
      action: 'read',
      permissions: { status: { _eq: 'published' } },
      fields: ['*'],
    })
    expect(log).toHaveBeenCalledWith('Enabled public read access for diary entries')
  })

  it('falls back to a null role when the public policy cannot be resolved', async () => {
    const request = vi.fn(async (path) => {
      if (path.startsWith('/policies')) throw Object.assign(new Error('nope'), { status: 403 })
      if (path.startsWith('/permissions?')) return { data: [] }
      return { data: {} }
    })

    await ensurePublicReadPermission(request, 'token', silentLog())

    const permissionsQuery = request.mock.calls.find(([path]) => path.startsWith('/permissions?'))[0]
    expect(permissionsQuery).toContain('filter%5Brole%5D%5B_null%5D=true')

    const creation = request.mock.calls.find(([, options]) => options && options.method === 'POST')
    expect(creation[1].body.role).toBeNull()
    expect(creation[1].body.policy).toBeUndefined()
  })
})

describe('syncEntries', () => {
  it('batches creates in chunks of BATCH_SIZE', async () => {
    const entries = Array.from({ length: 45 }, (_, index) => ({
      id: index + 1,
      slug: `cat-diary-${String(index + 1).padStart(3, '0')}`,
      name: `entry ${index + 1}`,
      location: 'somewhere',
      era: '古代',
      sort: index + 1,
      sourceRow: index + 2,
    }))

    const request = vi.fn(async (path) => {
      if (path.startsWith(`/items/${COLLECTION}?`)) return { data: [] }
      return { data: {} }
    })

    const result = await syncEntries(request, 'token', entries, silentLog())

    const posts = request.mock.calls.filter(([, options]) => options && options.method === 'POST')
    expect(posts).toHaveLength(Math.ceil(45 / BATCH_SIZE))
    expect(posts.map(([, options]) => options.body.length)).toEqual([20, 20, 5])
    expect(result.creates).toHaveLength(45)
  })

  it('batches updates and keeps their ids', async () => {
    const entries = Array.from({ length: 25 }, (_, index) => ({
      slug: `cat-diary-${String(index + 1).padStart(3, '0')}`,
      name: `fresh ${index + 1}`,
      location: 'somewhere',
      era: '古代',
      sort: index + 1,
      sourceRow: index + 2,
    }))

    const existing = entries.map((entry, index) => ({
      id: index + 100,
      ...databaseRecord({ ...entry, name: `stale ${index + 1}` }),
    }))

    const request = vi.fn(async (path) => {
      if (path.startsWith(`/items/${COLLECTION}?`)) return { data: existing }
      return { data: {} }
    })

    const result = await syncEntries(request, 'token', entries, silentLog())

    const patches = request.mock.calls.filter(([, options]) => options && options.method === 'PATCH')
    expect(patches).toHaveLength(2)
    expect(patches.map(([, options]) => options.body.length)).toEqual([20, 5])
    expect(patches[0][1].body[0].id).toBe(100)
    expect(result.updates).toHaveLength(25)
    expect(result.creates).toHaveLength(0)
  })

  it('issues no write calls when everything already matches', async () => {
    const entries = [
      { slug: 'cat-diary-001', name: 'a', location: 'b', era: '古代', sort: 1, sourceRow: 2 },
    ]
    const request = vi.fn(async (path) => {
      if (path.startsWith(`/items/${COLLECTION}?`)) {
        return { data: [{ id: 1, ...databaseRecord(entries[0]) }] }
      }
      return { data: {} }
    })

    const result = await syncEntries(request, 'token', entries, silentLog())

    const writes = request.mock.calls.filter(([, options]) => options && options.method)
    expect(writes).toHaveLength(0)
    expect(result.unchanged).toBe(1)
  })

  it('treats a malformed list response as an empty collection', async () => {
    const entries = [
      { slug: 'cat-diary-001', name: 'a', location: 'b', era: '古代', sort: 1, sourceRow: 2 },
    ]
    const request = vi.fn(async (path) => {
      if (path.startsWith(`/items/${COLLECTION}?`)) return { data: null }
      return { data: {} }
    })

    const result = await syncEntries(request, 'token', entries, silentLog())

    expect(result.creates).toHaveLength(1)
  })

  it('reports the run summary', async () => {
    const entries = [
      { slug: 'cat-diary-001', name: 'a', location: 'b', era: '古代', sort: 1, sourceRow: 2 },
    ]
    const request = vi.fn(async (path) => {
      if (path.startsWith(`/items/${COLLECTION}?`)) return { data: [] }
      return { data: {} }
    })
    const log = silentLog()

    await syncEntries(request, 'token', entries, log)

    expect(log).toHaveBeenCalledWith('Diary sync complete: 1 created, 0 updated, 0 unchanged')
  })
})

describe('main', () => {
  const entry = {
    id: 1,
    slug: 'cat-diary-001',
    name: '不愧是火之村落',
    location: '火之村 拉多路',
    era: '古代',
    sort: 1,
    sourceRow: 2,
  }

  /** Builds a fake fetch that answers every endpoint main() touches. */
  function createFakeDirectus(overrides = {}) {
    const calls = []
    const fetchImpl = vi.fn(async (url, init = {}) => {
      const parsed = new URL(url)
      const path = `${parsed.pathname}${parsed.search}`
      calls.push({ path, method: init.method || 'GET', body: init.body })

      if (path === '/auth/login') return jsonResponse({ data: { access_token: 'token-1' } })
      if (path.startsWith(`/collections/${COLLECTION}`)) return jsonResponse({ data: {} })
      if (path.startsWith(`/fields/${COLLECTION}/`)) return jsonResponse({ data: {} })
      if (path.startsWith('/policies')) return jsonResponse({ data: [{ id: 'policy-1' }] })
      if (path.startsWith('/permissions?')) return jsonResponse({ data: [{ id: 1 }] })
      if (path.startsWith(`/items/${COLLECTION}?`)) return jsonResponse({ data: overrides.existingItems ?? [] })
      return jsonResponse({ data: {} })
    })

    return { fetchImpl, calls }
  }

  it('walks the full bootstrap sequence and reports where the admin lives', async () => {
    const { fetchImpl, calls } = createFakeDirectus()
    const log = silentLog()

    await main({ env: { DIRECTUS_URL: 'http://localhost:8055' }, fetchImpl, entries: [entry], log })

    expect(calls[0].path).toBe('/auth/login')
    expect(calls[0].method).toBe('POST')
    expect(log).toHaveBeenCalledWith('Connecting to Directus at http://localhost:8055')
    expect(log).toHaveBeenCalledWith('Diary sync complete: 1 created, 0 updated, 0 unchanged')
    expect(log).toHaveBeenCalledWith('Admin: http://localhost:8055/admin')
  })

  it('authenticates with the configured credentials', async () => {
    const { fetchImpl, calls } = createFakeDirectus()

    await main({
      env: {
        DIRECTUS_URL: 'http://localhost:8055',
        DIRECTUS_ADMIN_EMAIL: 'ops@example.com',
        DIRECTUS_ADMIN_PASSWORD: 'pw-123',
      },
      fetchImpl,
      entries: [entry],
      log: silentLog(),
    })

    expect(JSON.parse(calls[0].body)).toEqual({ email: 'ops@example.com', password: 'pw-123' })
  })

  it('leaves an already-synced collection untouched', async () => {
    const { fetchImpl } = createFakeDirectus({
      existingItems: [{ id: 42, ...databaseRecord(entry) }],
    })
    const log = silentLog()

    await main({ env: { DIRECTUS_URL: 'http://localhost:8055' }, fetchImpl, entries: [entry], log })

    expect(log).toHaveBeenCalledWith('Diary sync complete: 0 created, 0 updated, 1 unchanged')
  })

  it('propagates a login failure instead of writing anything', async () => {
    const fetchImpl = vi.fn(async (url) => {
      if (new URL(url).pathname === '/auth/login') {
        return jsonResponse({ errors: [{ message: 'Invalid credentials' }] }, 401)
      }
      return jsonResponse({ data: {} })
    })

    await expect(
      main({ env: { DIRECTUS_URL: 'http://localhost:8055' }, fetchImpl, entries: [entry], log: silentLog() })
    ).rejects.toThrow('Invalid credentials')
  })
})
