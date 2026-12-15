import { existsSync, readFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { sampleDiary } from "../../src/data/samples/diary.js"
import { mapAreas, storyEras } from "../../src/data/config.js"

const currentDir = dirname(fileURLToPath(import.meta.url))

export const COLLECTION = "diary_entries"
export const BATCH_SIZE = 20
export const DEFAULT_DOTENV_PATH = join(currentDir, ".env")

/**
 * Reads KEY=VALUE pairs from a dotenv file into an env object.
 * Existing keys win, so real environment variables always take precedence.
 */
export function loadDotEnv(filePath, env = process.env) {
  if (!existsSync(filePath)) return env
  for (const line of readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (!match || match[2].startsWith("#")) continue
    const value = match[2].replace(/^(['"])(.*)\1$/, "$2")
    if (env[match[1]] === undefined) env[match[1]] = value
  }
  return env
}

export function readConfig(env = process.env) {
  return {
    directusUrl: String(env.DIRECTUS_URL || `http://localhost:${env.DIRECTUS_PORT || 8055}`).replace(/\/+$/, ""),
    adminEmail: env.DIRECTUS_ADMIN_EMAIL || "admin@anothereden.dev",
    adminPassword: env.DIRECTUS_ADMIN_PASSWORD || "change-me-now"
  }
}

/**
 * Builds a request helper bound to a config. `fetchImpl` is injectable so the
 * HTTP layer can be tested without a running Directus instance.
 */
export function createRequest(config, fetchImpl = globalThis.fetch) {
  const baseUrl = String(config.directusUrl || "").replace(/\/+$/, "")

  return async function request(path, options = {}) {
    const response = await fetchImpl(`${baseUrl}${path}`, {
      method: options.method || "GET",
      headers: {
        Accept: "application/json",
        ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
        ...(options.body === undefined ? {} : { "Content-Type": "application/json" })
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body)
    })

    const text = await response.text()
    let payload = null
    if (text) {
      try {
        payload = JSON.parse(text)
      } catch {
        payload = { raw: text }
      }
    }

    if (!response.ok) {
      const message = payload && payload.errors && payload.errors[0] && payload.errors[0].message
        ? payload.errors[0].message
        : `HTTP ${response.status}`
      const error = new Error(`${options.method || "GET"} ${path}: ${message}`)
      error.status = response.status
      error.payload = payload
      throw error
    }

    return payload
  }
}

/** Maps a bundled diary entry onto its Directus row shape. */
export function databaseRecord(entry) {
  return {
    status: "published",
    slug: entry.slug,
    narrative: entry.name,
    location: entry.location,
    area: entry.area || null,
    era: entry.era,
    sort: entry.sort,
    source_row: entry.sourceRow
  }
}

/** True when any mapped field holds a different value than what Directus already stores. */
export function isDifferent(existing, next) {
  return Object.entries(next).some(([key, value]) => existing[key] !== value)
}

/**
 * Computes the minimal write set for a sync run. Entries missing from the
 * source workbook are never deleted; they are simply left untouched so they
 * can be archived or reviewed by hand.
 */
export function planSync(entries, existingEntries) {
  const existingBySlug = new Map(existingEntries.map((entry) => [entry.slug, entry]))
  const creates = []
  const updates = []
  let unchanged = 0

  for (const entry of entries) {
    const next = databaseRecord(entry)
    const existing = existingBySlug.get(entry.slug)
    if (!existing) {
      creates.push(next)
    } else if (isDifferent(existing, next)) {
      updates.push({ id: existing.id, ...next })
    } else {
      unchanged += 1
    }
  }

  return { creates, updates, unchanged }
}

export async function login(request, config) {
  const response = await request("/auth/login", {
    method: "POST",
    body: { email: config.adminEmail, password: config.adminPassword }
  })
  const token = response && response.data && response.data.access_token
  if (!token) throw new Error("Directus login did not return an access token")
  return token
}

export async function ensureCollection(request, token, log = console.log) {
  try {
    await request(`/collections/${COLLECTION}`, { token })
    return
  } catch (error) {
    if (![403, 404].includes(error.status)) throw error
  }

  await request("/collections", {
    method: "POST",
    token,
    body: {
      collection: COLLECTION,
      meta: {
        icon: "menu_book",
        note: "猫咪日记：叙述、地点与时代",
        display_template: "{{narrative}}",
        accountability: "all",
        sort_field: "sort"
      },
      schema: { name: COLLECTION }
    }
  })
  log(`Created collection: ${COLLECTION}`)
}

export function fieldDefinition(field, type, meta = {}, schema = {}) {
  return {
    field,
    type,
    meta: { interface: "input", width: "full", ...meta },
    schema: { is_nullable: true, ...schema }
  }
}

/** Field definitions for diary_entries. Exported so tests can assert on the schema contract. */
export function buildFieldDefinitions() {
  const eraChoices = storyEras.map((value) => ({ text: value, value }))
  const areaChoices = mapAreas.map((value) => ({ text: value, value }))

  return [
    fieldDefinition("status", "string", {
      interface: "select-dropdown",
      options: {
        choices: [
          { text: "已发布", value: "published" },
          { text: "草稿", value: "draft" },
          { text: "已归档", value: "archived" }
        ]
      },
      width: "half"
    }, { default_value: "published", is_nullable: false }),
    fieldDefinition("slug", "string", { width: "half" }, { is_nullable: false, is_unique: true }),
    fieldDefinition("narrative", "text", { interface: "input-multiline", width: "full" }, { is_nullable: false }),
    fieldDefinition("location", "string", { width: "half" }, { is_nullable: false }),
    fieldDefinition("area", "string", {
      interface: "select-dropdown",
      options: { choices: areaChoices },
      note: "导入时使用 Excel D 列，缺失时可在后台补充",
      width: "half"
    }, { is_nullable: true }),
    fieldDefinition("era", "string", {
      interface: "select-dropdown",
      options: { choices: eraChoices },
      width: "half"
    }, { is_nullable: false }),
    fieldDefinition("sort", "integer", { width: "half" }, { default_value: 0, is_nullable: false }),
    fieldDefinition("source_row", "integer", {
      note: "来源 Excel 中的行号，用于追溯和重新导入",
      width: "half"
    }, { is_nullable: true })
  ]
}

export async function ensureFields(request, token, log = console.log) {
  for (const definition of buildFieldDefinitions()) {
    try {
      await request(`/fields/${COLLECTION}/${definition.field}`, { token })
    } catch (error) {
      if (![403, 404].includes(error.status)) throw error
      await request(`/fields/${COLLECTION}`, {
        method: "POST",
        token,
        body: definition
      })
      log(`Created field: ${COLLECTION}.${definition.field}`)
    }
  }
}

export async function ensurePublicReadPermission(request, token, log = console.log) {
  const policyQuery = new URLSearchParams({
    "filter[name][_eq]": "$t:public_label",
    limit: "1"
  })
  let publicPolicyId = null
  try {
    const policies = await request(`/policies?${policyQuery}`, { token })
    publicPolicyId = policies && Array.isArray(policies.data) && policies.data[0]
      ? policies.data[0].id
      : null
  } catch (error) {
    if (![403, 404].includes(error.status)) throw error
  }

  const query = new URLSearchParams({
    ...(publicPolicyId
      ? { "filter[policy][_eq]": publicPolicyId }
      : { "filter[role][_null]": "true" }),
    "filter[collection][_eq]": COLLECTION,
    "filter[action][_eq]": "read",
    limit: "1"
  })
  const existing = await request(`/permissions?${query}`, { token })
  if (existing && Array.isArray(existing.data) && existing.data.length) return

  await request("/permissions", {
    method: "POST",
    token,
    body: {
      ...(publicPolicyId ? { policy: publicPolicyId } : { role: null }),
      collection: COLLECTION,
      action: "read",
      permissions: {
        status: { _eq: "published" }
      },
      validation: {},
      presets: null,
      fields: ["*"]
    }
  })
  log("Enabled public read access for diary entries")
}

export async function syncEntries(request, token, entries = sampleDiary, log = console.log) {
  const existingResponse = await request(
    `/items/${COLLECTION}?limit=-1&fields=id,status,slug,narrative,location,area,era,sort,source_row`,
    { token }
  )
  const existingEntries = Array.isArray(existingResponse.data) ? existingResponse.data : []
  const { creates, updates, unchanged } = planSync(entries, existingEntries)

  for (let index = 0; index < creates.length; index += BATCH_SIZE) {
    await request(`/items/${COLLECTION}`, {
      method: "POST",
      token,
      body: creates.slice(index, index + BATCH_SIZE)
    })
  }

  for (let index = 0; index < updates.length; index += BATCH_SIZE) {
    await request(`/items/${COLLECTION}`, {
      method: "PATCH",
      token,
      body: updates.slice(index, index + BATCH_SIZE)
    })
  }

  log(`Diary sync complete: ${creates.length} created, ${updates.length} updated, ${unchanged} unchanged`)
  log("Records removed from the source workbook are kept in Directus so they can be archived or reviewed manually.")
  return { creates, updates, unchanged }
}

export async function main(options = {}) {
  const {
    env = process.env,
    fetchImpl = globalThis.fetch,
    entries = sampleDiary,
    log = console.log
  } = options

  loadDotEnv(DEFAULT_DOTENV_PATH, env)
  const config = readConfig(env)
  const request = createRequest(config, fetchImpl)

  log(`Connecting to Directus at ${config.directusUrl}`)
  const token = await login(request, config)
  if (options.catalogs || options.partners || options.battles) {
    const { syncCatalogs, catalogs } = await import("./catalogs.mjs")
    const collection = options.battles ? 'battles' : options.partners ? 'partners' : null
    return syncCatalogs(request, token, log, collection ? catalogs.filter(c => c.name === collection) : catalogs)
  }
  await ensureCollection(request, token, log)
  await ensureFields(request, token, log)
  await ensurePublicReadPermission(request, token, log)
  await syncEntries(request, token, entries, log)
  log(`Admin: ${config.directusUrl}/admin`)
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : ""
if (invokedPath && resolve(fileURLToPath(import.meta.url)) === invokedPath) {
  main({ catalogs: process.argv.includes("--catalogs"), partners: process.argv.includes("--partners"), battles: process.argv.includes("--battles") }).catch((error) => {
    console.error(error.message)
    if (error.status) console.error(`HTTP status: ${error.status}`)
    process.exitCode = 1
  })
}
