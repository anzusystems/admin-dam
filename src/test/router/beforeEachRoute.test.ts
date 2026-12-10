import { RELOAD_VETO_GRACE } from '@anzusystems/common-admin'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { START_LOCATION } from 'vue-router'

const loadDamPubConfig = vi.fn(async (): Promise<unknown> => undefined)
const checkAbility = vi.fn(async (): Promise<unknown> => undefined)
const createAppInitialize = vi.fn(async (): Promise<unknown> => true)
const initialized = ref({ damPubConfig: false })
const accessDeniedExtSystemId = ref<number | undefined>(undefined)
let appInitialized = false
let hasAuthCookie = true

let newVersion = false
let uploading = false
// The library's own check, reduced to what the guard decides on: a new version and the admin's postponement.
const checkForNewVersion = vi.fn((options?: { postponeWhile?: () => boolean }) => {
  if (!newVersion || options?.postponeWhile?.()) return false
  return true
})

vi.mock('@anzusystems/common-admin', async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  checkForNewVersion: (options?: { postponeWhile?: () => boolean }) => checkForNewVersion(options),
  useDamConfigState: () => ({ loadDamPubConfig }),
  useDamConfigStore: () => ({ initialized }),
}))
vi.mock('@/domains/coreDam/asset/composables/uploadsRunning', () => ({ uploadsRunning: () => uploading }))
vi.mock('@/domains/system/composables/appInitialize', () => ({
  createAppInitialize: () => createAppInitialize(),
  useAppInitialize: () => ({
    isAppInitialized: () => appInitialized,
    hasAppAuthCookie: () => hasAuthCookie,
    accessDeniedExtSystemId,
  }),
}))
vi.mock('@/router/checkAbility', () => ({ checkAbility: () => checkAbility() }))
vi.mock('@/loadLanguageMessages', () => ({
  initLanguageMessagesLoaded: { value: true },
  initLoadLanguageMessages: vi.fn(),
}))
vi.mock('@/shared/apiClients/damClient', () => ({ damClient: vi.fn() }))
const openAppPath = vi.fn()
vi.mock('@/router/errorPage', async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  openAppPath: (...args: unknown[]) => openAppPath(...args),
}))

const protectedRoute = {
  path: '/assets',
  fullPath: '/assets?licence=2#type=image&text=a%26b',
  query: { licence: '2' },
  meta: { requiresAuth: true },
} as never
const publicRoute = { path: '/login', meta: { requiresAuth: false } } as never
const errorRoute = { path: '/error', query: {}, meta: { requiresAuth: false } } as never
const errorRouteFor = (redirect: string) => ({ ...(errorRoute as object), query: { redirect } }) as never
const failedAt = { path: '/error', query: { redirect: '/assets?licence=2#type=image&text=a%26b' } }

const fromNowhere = { path: '/', name: undefined, meta: {} } as never

const load = async () => {
  vi.resetModules()

  return await import('@/router/beforeEachRoute')
}

beforeEach(() => {
  vi.clearAllMocks()
  loadDamPubConfig.mockResolvedValue(undefined)
  checkAbility.mockResolvedValue(undefined)
  initialized.value = { damPubConfig: false }
  accessDeniedExtSystemId.value = undefined
  appInitialized = false
  hasAuthCookie = true
  newVersion = false
  uploading = false
})

describe('the route guard', () => {
  it('checks the route permissions once the application is running', async () => {
    const { beforeEachRoute } = await load()
    initialized.value = { damPubConfig: true }
    appInitialized = true
    checkAbility.mockResolvedValue('/unauthorized')

    expect(await beforeEachRoute(protectedRoute, fromNowhere)).toBe('/unauthorized')
    expect(checkAbility).toHaveBeenCalledTimes(1)
  })

  // With the address that failed to open: a retry used to land on the home page and drop the filter.
  it('sends a start-up that cannot read the configuration to the error page', async () => {
    const { beforeEachRoute } = await load()
    const failure = new Error('502')
    loadDamPubConfig.mockRejectedValue(failure)
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)

    expect(await beforeEachRoute(protectedRoute, fromNowhere)).toEqual(failedAt)
    expect(consoleError.mock.calls).toEqual([['beforeEachRoute: public configuration failed to load', failure]])
    consoleError.mockRestore()
  })

  it('gives the error page of a failed start-up the address that failed to open', async () => {
    const { beforeEachRoute } = await load()
    initialized.value = { damPubConfig: true }
    createAppInitialize.mockResolvedValueOnce('/error')

    expect(await beforeEachRoute(protectedRoute, fromNowhere)).toEqual(failedAt)
  })

  // A retry of the same link is refused again: the error page goes to the home page, as before.
  it('gives the error page no address when the start-up was refused the ext system', async () => {
    const { beforeEachRoute } = await load()
    initialized.value = { damPubConfig: true }
    createAppInitialize.mockImplementationOnce(async () => {
      accessDeniedExtSystemId.value = 3
      return '/error'
    })

    expect(await beforeEachRoute(protectedRoute, fromNowhere)).toBe('/error')
  })

  it('leaves every other answer of the start-up alone', async () => {
    const { beforeEachRoute } = await load()
    initialized.value = { damPubConfig: true }
    createAppInitialize.mockResolvedValueOnce('/unauthorized')

    expect(await beforeEachRoute(protectedRoute, fromNowhere)).toBe('/unauthorized')
  })

  it('still refuses a forbidden route when the configuration fails under a running application', async () => {
    const { beforeEachRoute } = await load()
    appInitialized = true
    const failure = new Error('502')
    loadDamPubConfig.mockRejectedValue(failure)
    checkAbility.mockResolvedValue('/unauthorized')
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)

    // Answering the navigation here would skip the guard below on one failed configuration load.
    expect(await beforeEachRoute(protectedRoute, fromNowhere)).toBe('/unauthorized')
    expect(checkAbility).toHaveBeenCalledTimes(1)
    expect(consoleError.mock.calls).toEqual([['beforeEachRoute: public configuration failed to load', failure]])
    consoleError.mockRestore()
  })

  it('does not throw a running application away over one failed load', async () => {
    const { beforeEachRoute } = await load()
    appInitialized = true
    const failure = new Error('502')
    loadDamPubConfig.mockRejectedValue(failure)
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)

    // The error page recovers with a full reload, which would drop the upload queue.
    expect(await beforeEachRoute(protectedRoute, fromNowhere)).toBeUndefined()
    expect(checkAbility).toHaveBeenCalledTimes(1)
    expect(consoleError.mock.calls).toEqual([['beforeEachRoute: public configuration failed to load', failure]])
    consoleError.mockRestore()
  })

  it('lets the error page itself through', async () => {
    const { beforeEachRoute } = await load()
    loadDamPubConfig.mockRejectedValue(new Error('502'))

    // Redirecting to the page the user is already on is a loop the router never leaves.
    expect(await beforeEachRoute(errorRoute, fromNowhere)).toBeUndefined()
  })

  // A load that hangs used to be waited for twice, once for the page and once more for the redirect to the error page.
  it('does not load the configuration again on the way to the error page a failed load sent the user to', async () => {
    const { beforeEachRoute } = await load()
    const failure = new Error('timeout')
    loadDamPubConfig.mockRejectedValue(failure)
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)

    expect(await beforeEachRoute(protectedRoute, fromNowhere)).toEqual(failedAt)
    expect(await beforeEachRoute({ ...failedAt, meta: { requiresAuth: false } } as never, fromNowhere)).toBeUndefined()
    expect(loadDamPubConfig).toHaveBeenCalledTimes(1)
    expect(consoleError.mock.calls).toEqual([['beforeEachRoute: public configuration failed to load', failure]])
    consoleError.mockRestore()
  })

  // Its retry opens the failed page as a document, which loads the configuration itself.
  it('lets a reload of the error page retry without loading the configuration first', async () => {
    const { beforeEachRoute } = await load()
    const target = '/assets?licence=2#type=image&text=a%26b'

    expect(await beforeEachRoute(errorRouteFor(target), START_LOCATION)).toBe(false)
    expect(openAppPath).toHaveBeenCalledWith(target, { replace: true })
    expect(loadDamPubConfig).not.toHaveBeenCalled()
  })

  it('runs the start-up again when the error page is reloaded', async () => {
    const { beforeEachRoute } = await load()
    initialized.value = { damPubConfig: true }

    expect(await beforeEachRoute(errorRoute, START_LOCATION)).toEqual({ path: '/' })
  })

  // Loaded as a document: a router redirect would re-encode the hash, and `%26` in a filter would become `&`.
  it('opens the page that failed to open when the error page is reloaded', async () => {
    const { beforeEachRoute } = await load()
    initialized.value = { damPubConfig: true }
    const target = '/assets?licence=2#type=image&text=a%26b'

    expect(await beforeEachRoute(errorRouteFor(target), START_LOCATION)).toBe(false)
    expect(openAppPath).toHaveBeenCalledWith(target, { replace: true })
  })

  it.each(['//example.com/x', '/\\example.com', '/\t/example.com', 'https://example.com', 'assets'])(
    'does not leave the application for %s',
    async (target) => {
      const { beforeEachRoute } = await load()
      initialized.value = { damPubConfig: true }

      expect(await beforeEachRoute(errorRouteFor(target), START_LOCATION)).toEqual({ path: '/' })
      expect(openAppPath).not.toHaveBeenCalled()
    }
  )

  it('keeps the error page when the start-up that just failed sent the user there', async () => {
    const { beforeEachRoute } = await load()
    initialized.value = { damPubConfig: true }

    expect(
      await beforeEachRoute({ ...(errorRoute as object), redirectedFrom: protectedRoute } as never, START_LOCATION)
    ).toBeUndefined()
  })

  it('leaves a public route alone', async () => {
    const { beforeEachRoute } = await load()
    initialized.value = { damPubConfig: true }

    expect(await beforeEachRoute(publicRoute, fromNowhere)).toBeUndefined()
    expect(checkAbility).not.toHaveBeenCalled()
    expect(createAppInitialize).not.toHaveBeenCalled()
  })

  it('starts the application up when it has a cookie but has not run yet', async () => {
    const { beforeEachRoute } = await load()
    initialized.value = { damPubConfig: true }

    await beforeEachRoute(protectedRoute, fromNowhere)

    expect(createAppInitialize).toHaveBeenCalledTimes(1)
  })

  // The reload to a new version killed a running upload (#87746). The page opens, and the system bar keeps its link.
  it('opens the page without reloading to a new version while a file is being uploaded', async () => {
    const { beforeEachRoute } = await load()
    initialized.value = { damPubConfig: true }
    appInitialized = true
    newVersion = true
    uploading = true

    expect(await beforeEachRoute(protectedRoute, fromNowhere)).toBeUndefined()
    expect(checkAbility).toHaveBeenCalledTimes(1)
  })

  it('holds the navigation for the reload to a new version once no file is being uploaded', async () => {
    vi.useFakeTimers()
    try {
      const { beforeEachRoute } = await load()
      initialized.value = { damPubConfig: true }
      appInitialized = true
      newVersion = true

      const answer = beforeEachRoute(protectedRoute, fromNowhere)
      await vi.advanceTimersByTimeAsync(RELOAD_VETO_GRACE)

      expect(await answer).toBe(false)
      expect(checkAbility).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('sends a visitor with no cookie to sign in', async () => {
    const { beforeEachRoute } = await load()
    initialized.value = { damPubConfig: true }
    hasAuthCookie = false

    expect(await beforeEachRoute(protectedRoute, fromNowhere)).toBe('/login')
  })
})
