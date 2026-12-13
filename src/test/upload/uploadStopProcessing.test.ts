import type { UploadQueueItem } from '@anzusystems/common-admin'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createFakeDam, queueRow, stubFileReader } from '@/test/support/fakeDam'
import type { FakeDam, FakeDamAnswer, FakeDamRequest } from '@/test/support/fakeDam'
import { buttonsNamed, eventually, startUploadUi, stopUploadUi } from '@/test/support/uploadUi'

/*
 * #88055: the stop question of the upload overlay says that files the DAM finishes anyway are still finished.
 * Here with real runs: an upload whose finish request is sent, and an import from an external provider in flight.
 * The rows set by hand are in `overlaySave.test.ts`.
 */

let server: FakeDam

vi.mock('@/shared/apiClients/damClient', () => ({ damClient: () => server.client }))

const QUEUE = 'global'
const QUESTION = 'Do you want to stop the upload?'
const STILL_FINISHED = 'Files that are already processing are still finished by the DAM.'

const mountOverlay = async (rows: UploadQueueItem[]) => {
  const ui = await startUploadUi({ server, queues: { [QUEUE]: rows } })
  const { useAssetFooterUploadView } = await import('@/domains/coreDam/asset/composables/assetFooterUpload')
  useAssetFooterUploadView().setFullUpload()
  const overlay = await ui.mount(
    () => import('@/domains/coreDam/asset/components/footer/AssetFooterUploadOverlayFull.vue')
  )
  const toolbar = overlay.querySelector<HTMLElement>('.v-toolbar')!

  return { ...ui, rows: ui.rows[QUEUE], close: () => buttonsNamed(toolbar, 'Close')[0] }
}

const waitingFile = () =>
  queueRow({
    status: 'waiting',
    assetId: null,
    fileId: null,
    file: new File([new Uint8Array(2000)], 'photo.jpg', { type: 'image/jpeg' }),
  })

const question = () => document.body.querySelector('.v-dialog')?.textContent ?? ''

const ask = async (close: () => HTMLElement) => {
  close().click()
  await vi.advanceTimersByTimeAsync(0)
}

// The finish request gets no answer, so the row stays where the request left it.
const holdFinish = () => {
  const finishes: FakeDamRequest[] = []
  server.on('PATCH', /\/uploaded$/, (request) => {
    finishes.push(request)

    return new Promise<FakeDamAnswer>(() => undefined)
  })

  return finishes
}

beforeEach(() => {
  server = createFakeDam()
  server.on('GET', /^\/adm\/v1\/(keyword|author)\/ext-system\/1\/search$/, () => ({ status: 200, data: { data: [] } }))
  server.on('GET', /^\/adm\/v1\/asset\/licence\/search$/, () => ({
    status: 200,
    data: { data: [], hasNextPage: false },
  }))
})

afterEach(() => {
  stopUploadUi()
})

describe('the stop question of the upload overlay, during a real upload', () => {
  it('says that files already processing are still finished once the finish request of a file is sent', async () => {
    stubFileReader()
    const finishes = holdFinish()
    const { close, store, rows } = await mountOverlay([waitingFile()])
    store.processUpload(QUEUE)
    await eventually(() => expect(finishes).toHaveLength(1))
    expect([rows[0].status, rows[0].finishSent]).toEqual(['uploading', true])

    await ask(close)

    expect(question()).toContain(QUESTION)
    expect(question()).toContain(STILL_FINISHED)
  })

  it('adds it to a question already open when the finish request goes out', async () => {
    stubFileReader()
    let hold = true
    const held: Array<() => void> = []
    server.on('POST', /\/chunk$/, () => {
      if (!hold) return { status: 201, data: {} }

      return new Promise<FakeDamAnswer>((resolve) => held.push(() => resolve({ status: 201, data: {} })))
    })
    const finishes = holdFinish()
    const { close, store, rows } = await mountOverlay([waitingFile()])
    store.processUpload(QUEUE)
    await eventually(() => expect(held).toHaveLength(1))

    await ask(close)
    expect(question()).toContain(QUESTION)
    expect(question()).not.toContain(STILL_FINISHED)

    hold = false
    held.forEach((release) => release())
    await eventually(() => expect(finishes).toHaveLength(1))
    await vi.advanceTimersByTimeAsync(0)

    expect([rows[0].status, rows[0].finishSent]).toEqual(['uploading', true])
    expect(question()).toContain(STILL_FINISHED)
  })

  it('says it while an import from an external provider is sent, which a stop cannot stop', async () => {
    const imports: FakeDamRequest[] = []
    server.on('POST', /\/external-provider$/, (request) => {
      imports.push(request)

      return new Promise<FakeDamAnswer>(() => undefined)
    })
    const { close, store, rows } = await mountOverlay([
      queueRow({
        type: 'externalProviderAsset',
        status: 'waiting',
        assetId: null,
        fileId: null,
        externalProviderAssetId: 'ext-1',
        externalProviderName: 'provider',
      }),
    ])
    store.processUpload(QUEUE)
    await eventually(() => expect(imports).toHaveLength(1))
    expect(rows[0].status).toBe('uploading')

    await ask(close)

    expect(question()).toContain(QUESTION)
    expect(question()).toContain(STILL_FINISHED)
  })
})
