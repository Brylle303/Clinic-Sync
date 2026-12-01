import '@testing-library/jest-dom'
import { vi, beforeEach } from 'vitest'

// Default env so any module reading import.meta.env doesn't crash.
process.env.VITE_SUPABASE_URL = process.env.VITE_SUPABASE_URL || 'https://test.supabase.co'
process.env.VITE_SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY || 'test-anon-key'

beforeEach(() => {
  vi.clearAllMocks()
  try { sessionStorage.clear(); localStorage.clear() } catch { /* ignore */ }
})
