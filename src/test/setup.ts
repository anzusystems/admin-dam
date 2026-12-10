import { afterAll, afterEach, beforeAll, beforeEach, chai, expect } from 'vitest'

// The app loads its messages before it starts (loadLanguageMessages) and gives its i18n to common-admin. A test did
// neither, so every text it rendered went to the console as a missing translation, the library's in English.
// Imported here, the modules would load before the test file's `vi.mock` and keep the real `vue-i18n`; in `beforeAll`
// they are the ones the test file imported, mocked or not. A test that mocks either module whole is left alone.
beforeAll(async () => {
  const commonAdmin = await import('@anzusystems/common-admin')
  if (!('AnzuSystemsCommonAdmin' in commonAdmin)) return
  const appI18n = await import('@/plugins/i18n')
  if (!('i18n' in appI18n)) return
  const { AVAILABLE_LANGUAGES, DEFAULT_LANGUAGE, i18n } = appI18n
  i18n.global.setLocaleMessage('sk', (await import('@/locales/sk')).default)
  const { createApp } = await import('vue')
  createApp({}).use(commonAdmin.AnzuSystemsCommonAdmin, {
    i18n,
    languages: { available: AVAILABLE_LANGUAGES, default: DEFAULT_LANGUAGE },
  })
})

// A test that writes to the console fails. What passing tests wrote only filled the CI log, thousands of lines of
// Vue warnings and missing translations nobody read. A test that expects a message takes it with `takeConsole`.
// What is written outside a test (a hook of the file, a promise settling between two tests) fails the file at its
// end, naming the test before it. A timer that fires while a later test runs counts for that test.
const METHODS = ['log', 'info', 'warn', 'error', 'debug'] as const
const originals = Object.fromEntries(METHODS.map((method) => [method, console[method]]))
const written: string[] = []
const outside: string[] = []
let running: string | undefined
let ended: string | undefined
// chai's, not node's `util.format`: some admins type-check the tests with the app, which has no node types.
const text = (arg: unknown) =>
  typeof arg === 'string' ? arg : arg instanceof Error ? String(arg) : chai.util.inspect(arg)
for (const method of METHODS) {
  const write = console[method]
  console[method] = (...args: unknown[]) => {
    const line = `console.${method}: ${args.map(text).join(' ')}`
    if (running !== undefined) written.push(line)
    else outside.push(ended === undefined ? `before the first test: ${line}` : `after "${ended}": ${line}`)
    write(...args)
  }
}
beforeEach(() => {
  running = expect.getState().currentTestName ?? ''
})
afterEach(() => {
  ended = running
  running = undefined
  if (written.length === 0) return
  throw new Error(`The test wrote to the console:\n${written.splice(0).join('\n')}`)
})
afterAll(() => {
  Object.assign(console, originals)
  if (outside.length === 0) return
  throw new Error(`Written to the console outside a test:\n${outside.splice(0).join('\n')}`)
})
