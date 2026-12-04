import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createFakeDam } from '@/test/support/fakeDam'
import type { FakeDam } from '@/test/support/fakeDam'
import { setWindowWidth, startUploadUi, stopUploadUi } from '@/test/support/uploadUi'

/*
 * Most people do not know the asset list has a filter on the left, so a search from the top bar opens it.
 * Below md (840 px) the filter is an overlay that would cover the results, so there it stays closed.
 * Real search field; fake server.
 */

let server: FakeDam

vi.mock('@/shared/apiClients/damClient', () => ({ damClient: () => server.client }))

const SEARCH = /^\/adm\/v1\/asset\/licence(\/1)?(\/search)?$/

beforeEach(() => {
  server = createFakeDam()
  server.on('GET', SEARCH, () => ({ status: 200, data: { data: [], hasNextPage: false } }))
})

afterEach(() => {
  stopUploadUi()
})

const searchFromTopBar = async () => {
  const ui = await startUploadUi({ server })
  const toolbar = await ui.mount(() => import('@/domains/coreDam/asset/components/toolbar/AssetToolbarSearch.vue'))
  const { sidebarLeft } = (await import('@/domains/system/composables/useMainWrapper')).useMainWrapper()
  toolbar.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }))
  await vi.advanceTimersByTimeAsync(100)
  return { sidebarLeft, searches: server.sent('GET', SEARCH).length }
}

describe('A search from the top bar of the asset list', () => {
  it('opens the filter beside the list', async () => {
    const { sidebarLeft, searches } = await searchFromTopBar()

    expect(searches).toBe(1)
    expect(sidebarLeft.value).toBe(true)
  })

  it('leaves the filter closed on a phone', async () => {
    setWindowWidth(400)
    const { sidebarLeft, searches } = await searchFromTopBar()

    expect(searches).toBe(1)
    expect(sidebarLeft.value).toBe(false)
  })
})
