import { vi } from 'vitest'

// Build a chainable, thenable mock for a Supabase query.
// `result` is what the awaited chain resolves to: { data, error }.
export function createChain(result = { data: null, error: null }) {
  const chain = {}
  const promise = Promise.resolve(result)
  chain.then = promise.then.bind(promise)
  chain.catch = promise.catch.bind(promise)
  chain.finally = promise.finally.bind(promise)
  const methods = ['select', 'insert', 'update', 'delete', 'eq', 'order', 'single', 'limit', 'match']
  for (const m of methods) {
    chain[m] = vi.fn(() => chain)
  }
  return chain
}

// Convenience: configure a mocked supabase client's `from` to return
// a chain resolving to the given result for every table.
export function mockFrom(supabase, result) {
  supabase.from.mockImplementation(() => createChain(result))
}

// Configure `from` to return different results per table name.
export function mockFromTables(supabase, tableResults) {
  supabase.from.mockImplementation((table) => createChain(tableResults[table] ?? { data: [], error: null }))
}

// Smart mock: tracks the first CRUD verb on each chain so that
// insert().select().single() resolves to the insert result, etc.
export function createSmartSupabase(initial = {}) {
  const tables = {}
  function getTable(name) {
    if (!tables[name]) {
      tables[name] = {
        select: { data: null, error: null },
        insert: { data: null, error: null },
        update: { data: null, error: null },
        delete: { data: null, error: null },
        ...(initial[name] || {}),
      }
    }
    return tables[name]
  }

  const from = vi.fn((table) => {
    const state = getTable(table)
    let op = 'select'
    let opSet = false
    const chain = {}
    const crud = (verb) => vi.fn(() => {
      if (!opSet) { op = verb; opSet = true }
      return chain
    })
    chain.select = crud('select')
    chain.insert = crud('insert')
    chain.update = crud('update')
    chain.delete = crud('delete')
    for (const m of ['eq', 'order', 'single', 'limit', 'match', 'neq']) {
      chain[m] = vi.fn(() => chain)
    }
    const resolve = () => state[op]
    chain.then = (onFulfilled, onRejected) => Promise.resolve(resolve()).then(onFulfilled, onRejected)
    chain.catch = (onRejected) => Promise.resolve(resolve()).catch(onRejected)
    chain.finally = (cb) => Promise.resolve(resolve()).finally(cb)
    return chain
  })

  const realtimeChannel = { on: vi.fn(() => realtimeChannel), subscribe: vi.fn(() => realtimeChannel) }

  return {
    supabase: { from, channel: vi.fn(() => realtimeChannel), removeChannel: vi.fn() },
    tables,
    setResult(table, verb, result) {
      getTable(table)[verb] = result
    },
  }
}
