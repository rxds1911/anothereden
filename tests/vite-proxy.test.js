import { describe, expect, it, vi } from 'vitest'
import { bilibiliTitleProxy } from '../vite.config.js'

const ENDPOINT = 'https://api.bilibili.com/x/web-interface/view'

function createResponse() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(name, value) {
      this.headers[name] = value
    },
    end(chunk) {
      this.body = chunk === undefined ? null : chunk
    },
  }
}

function createRequest(url) {
  return { url }
}

/** Installs the middleware onto a fake Vite dev server and returns the handler. */
function mountProxy(fetchImpl = vi.fn()) {
  const plugin = bilibiliTitleProxy(fetchImpl)
  let handler = null
  const server = {
    middlewares: {
      use(path, fn) {
        expect(path).toBe('/api/bilibili')
        handler = fn
      },
    },
  }

  plugin.configureServer(server)

  expect(typeof handler).toBe('function')
  return handler
}

async function invoke(handler, url) {
  const response = createResponse()
  await handler(createRequest(url), response, vi.fn())
  return response
}

describe('bilibiliTitleProxy', () => {
  it('registers a named plugin mounting the /api/bilibili middleware', () => {
    const plugin = bilibiliTitleProxy(vi.fn())

    expect(plugin.name).toBe('bilibili-title-proxy')
    expect(typeof plugin.configureServer).toBe('function')
  })

  it('rejects a request without a bvid and never calls upstream', async () => {
    const fetchImpl = vi.fn()
    const response = await invoke(mountProxy(fetchImpl), '/')

    expect(response.statusCode).toBe(400)
    expect(JSON.parse(response.body)).toEqual({ code: -1, message: 'invalid bvid' })
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it.each([
    ['lowercase prefix', '/?bvid=bv1xx411c7mD'],
    ['too short', '/?bvid=BV123'],
    ['too long', '/?bvid=BV1xx411c7mDextra'],
    ['illegal character', '/?bvid=BV1xx411c7m-'],
    ['plain nonsense', '/?bvid=not-a-bvid'],
  ])('rejects an invalid bvid (%s)', async (_label, url) => {
    const fetchImpl = vi.fn()
    const response = await invoke(mountProxy(fetchImpl), url)

    expect(response.statusCode).toBe(400)
    expect(JSON.parse(response.body).code).toBe(-1)
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('forwards a valid bvid to the bilibili view endpoint', async () => {
    const payload = { code: 0, data: { title: '另一个伊甸' } }
    const fetchImpl = vi.fn(async () => ({ json: async () => payload }))
    const response = await invoke(mountProxy(fetchImpl), '/?bvid=BV1xx411c7mD')

    expect(fetchImpl).toHaveBeenCalledTimes(1)
    const [url, init] = fetchImpl.mock.calls[0]
    expect(url).toBe(`${ENDPOINT}?bvid=BV1xx411c7mD`)
    expect(init.headers.Referer).toBe('https://www.bilibili.com/')
    expect(init.headers['User-Agent']).toContain('Mozilla/5.0')

    expect(response.statusCode).toBe(200)
    expect(JSON.parse(response.body)).toEqual(payload)
  })

  it('sets JSON content type and disables caching', async () => {
    const fetchImpl = vi.fn(async () => ({ json: async () => ({ code: 0 }) }))
    const response = await invoke(mountProxy(fetchImpl), '/?bvid=BV1xx411c7mD')

    expect(response.headers['Content-Type']).toBe('application/json; charset=utf-8')
    expect(response.headers['Cache-Control']).toBe('no-store')
  })

  it('returns 502 when upstream fetch throws', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error('network down')
    })
    const response = await invoke(mountProxy(fetchImpl), '/?bvid=BV1xx411c7mD')

    expect(response.statusCode).toBe(502)
    expect(JSON.parse(response.body)).toEqual({ code: -1, message: 'upstream fetch failed' })
  })

  it('returns 502 when upstream body is not valid JSON', async () => {
    const fetchImpl = vi.fn(async () => ({
      json: async () => {
        throw new Error('Unexpected token')
      },
    }))
    const response = await invoke(mountProxy(fetchImpl), '/?bvid=BV1xx411c7mD')

    expect(response.statusCode).toBe(502)
    expect(JSON.parse(response.body).message).toBe('upstream fetch failed')
  })

  it('trims surrounding whitespace from the bvid before validating', async () => {
    const fetchImpl = vi.fn(async () => ({ json: async () => ({ code: 0 }) }))
    const response = await invoke(mountProxy(fetchImpl), '/?bvid=%20BV1xx411c7mD%20')

    expect(response.statusCode).toBe(200)
    expect(fetchImpl.mock.calls[0][0]).toBe(`${ENDPOINT}?bvid=BV1xx411c7mD`)
  })
})
