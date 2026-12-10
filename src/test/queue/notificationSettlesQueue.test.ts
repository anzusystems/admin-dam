import type { AssetDetailItemDto, DamAssetTypeType, UploadQueueItem } from '@anzusystems/common-admin'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import sk from '@/locales/sk'
import { reportApiErrors } from '@/test/support/apiErrors'
import {
  assetDetail,
  assetFile,
  createFakeDam,
  queueRow,
  seedDamConfig,
  seedQueue,
  stubFileReader,
} from '@/test/support/fakeDam'
import type { FakeDam } from '@/test/support/fakeDam'

/*
 * The fake server always holds what the notification says.
 * A case reads the same whether the row is written from the event or from the asset read after it.
 */

let server: FakeDam
const listeners: Array<(event: { name: string; data: unknown }) => void> = []

vi.mock('@/shared/apiClients/damClient', () => ({ damClient: () => server.client }))
vi.mock('@anzusystems/common-admin', async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  initDamNotifications: () => ({ openConnection: () => undefined }),
  useDamNotifications: () => ({
    addDamNotificationListener: (listener: (event: { name: string; data: unknown }) => void) => {
      listeners.push(listener)

      return () => undefined
    },
  }),
}))
vi.mock('@/domains/coreDam/asset/composables/currentExtSystem', () => ({
  useCurrentAssetLicence: () => ({
    currentAssetLicenceId: { value: 1 },
    uploadAllowed: { value: true },
    listLicenceIds: { value: [1] },
  }),
  useCurrentExtSystem: () => ({ currentExtSystemId: { value: 1 } }),
}))
vi.mock('@/domains/coreDam/asset/composables/externalProviders', () => ({
  useExternalProviders: () => ({ activeExternalProvider: { value: null } }),
}))
vi.mock('@/domains/coreDam/author/composables/cachedAuthors', () => ({
  useCachedAuthors: () => ({ addToCachedAuthors: vi.fn(), fetchCachedAuthors: vi.fn() }),
}))
vi.mock('@/domains/coreDam/keyword/composables/cachedKeywords', () => ({
  useCachedKeywords: () => ({ addToCachedKeywords: vi.fn(), fetchCachedKeywords: vi.fn() }),
}))

const GLOBAL = 'global'
const SLOTS = 'slots'
const EDIT = 'edit'
const AFTER_EVENT = 5_000
const A_LONG_TIME = 30 * 60_000

const load = async () => {
  vi.resetModules()
  setActivePinia(createPinia())
  // The fresh modules hold a fresh i18n, without the messages the test setup loaded.
  ;(await import('@/plugins/i18n')).i18n.global.setLocaleMessage('sk', sk)
  const { envConfig } = await import('@/shared/EnvConfigService')
  envConfig.uploadStatusFallback = true
  const library = await import('@anzusystems/common-admin')
  const apiErrors = reportApiErrors(library)
  seedDamConfig(library.useDamConfigStore())
  const { initAppNotificationListeners } = await import('@/domains/system/composables/appNotificationListeners')
  initAppNotificationListeners()
  const { useUploadQueuesStore } = await import('@/domains/coreDam/asset/store/uploadQueuesStore')
  const { useAssetDetailStore } = await import('@/domains/coreDam/asset/store/assetDetailStore')

  return { store: useUploadQueuesStore(), detailStore: useAssetDetailStore(), apiErrors }
}

const notify = async (name: string, data: Record<string, unknown>) => {
  listeners.forEach((listener) => listener({ name, data }))
  await vi.advanceTimersByTimeAsync(AFTER_EVENT)
}

const processed = (fileId = 'file-1') => notify('asset_file_processed', { asset: 'asset-1', id: fileId })
const metadata = () => notify('asset_metadata_processed', { asset: 'asset-1' })
const failed = (failReason: string, fileId = 'file-1') =>
  notify('asset_file_failed', { asset: 'asset-1', id: fileId, failReason })
const duplicate = (assetType: string, fileId = 'file-1') =>
  notify('asset_file_duplicate', { asset: 'asset-1', id: fileId, originAssetFile: 'file-origin', assetType })

const draft = (mainFile: unknown, assetType = 'image') =>
  assetDetail('asset-1', { attributes: { assetType, assetStatus: 'draft' }, mainFile })
const failedFile = (failReason: string) => {
  const file = assetFile('file-1', 'failed', { asset: 'asset-1' })
  file.fileAttributes.failReason = failReason

  return file
}

const NO_ERROR = { hasError: false, message: '', assetFileFailReason: 'none' }
const PREVIEW = { url: 'https://dam.test/file-1/detail.jpg', width: 800, height: 450 }

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers()
  stubFileReader()
  listeners.length = 0
  server = createFakeDam()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('a notification that the file is processed', () => {
  it('settles the upload row and brings it what the asset says, the form staying off until its metadata', async () => {
    const { store } = await load()
    const [row] = seedQueue(store, GLOBAL, [
      queueRow({
        status: 'processing',
        error: { hasError: true, message: sk.system.uploadErrors.processingTooLong, assetFileFailReason: 'unknown' },
      }),
    ])
    server.asset(assetDetail('asset-1', { mainFileSingleUse: true }))

    await processed()

    expect(row.status).toBe('uploaded')
    // The reason stays with the error because some rows print it instead of the message.
    expect(row.error).toEqual(NO_ERROR)
    expect(row.assetStatus).toBe('with_file')
    expect(row.imagePreview).toEqual(PREVIEW)
    expect(row.mainFileSingleUse).toBe(true)
    expect(row.canEditMetadata).toBe(false)
    expect(row.keywords).toEqual([])
    expect([store.getQueueProcessedCount(GLOBAL), store.getQueueTotalCount(GLOBAL)]).toEqual([1, 1])
  })

  // A slot answers to its own file. The main file of the asset is another file with another picture.
  it('settles a slot upload without the preview and the switch of the main file', async () => {
    const { store } = await load()
    const [slot, other] = seedQueue(store, SLOTS, [
      queueRow({ type: 'slotFile', status: 'processing', fileId: 'file-2', slotName: 'extra' }),
      queueRow({ type: 'slotFile', status: 'processing', fileId: 'file-3', slotName: 'bonus' }),
    ])
    server.asset(assetDetail('asset-1', { mainFileSingleUse: true }))

    await processed('file-2')

    expect([slot.status, slot.assetStatus]).toEqual(['uploaded', 'with_file'])
    expect(slot.imagePreview).toBeUndefined()
    expect(slot.mainFileSingleUse).toBeNull()
    expect(slot.canEditMetadata).toBe(false)
    expect(other.status).toBe('processing')
  })

  it('does not put the row back to processing when it comes before the answer to the finish request', async () => {
    const { store } = await load()
    const [row] = seedQueue(store, GLOBAL, [
      queueRow({
        status: 'waiting',
        assetId: null,
        fileId: null,
        file: new File(['abc'], 'photo.jpg', { type: 'image/jpeg' }),
      }),
    ])
    server.asset(assetDetail('asset-1'))
    server.on('PATCH', /\/image\/file-1\/uploaded$/, async () => {
      listeners.forEach((listener) =>
        listener({ name: 'asset_file_processed', data: { asset: 'asset-1', id: 'file-1' } })
      )
      await Promise.resolve()

      return { status: 200, data: {} }
    })

    store.processUpload(GLOBAL)
    await vi.advanceTimersByTimeAsync(0)

    // Asked right after the finish request answers, before any poll could settle the row a second time.
    // `Processing` written over it would wait for a notification that has already arrived.
    expect(row.status).toBe('uploaded')
    expect(row.error).toEqual(NO_ERROR)
    await vi.advanceTimersByTimeAsync(AFTER_EVENT)
    expect(row.status).toBe('uploaded')
    const readsAfterTheEvent = server.assetReads('asset-1')

    await vi.advanceTimersByTimeAsync(A_LONG_TIME)

    expect(server.assetReads('asset-1')).toBe(readsAfterTheEvent)
    expect(row.status).toBe('uploaded')
  })

  it('ends the asking about a row that waited for it', async () => {
    const { store } = await load()
    const [row] = seedQueue(store, GLOBAL, [
      queueRow({
        status: 'waiting',
        assetId: null,
        fileId: null,
        file: new File(['abc'], 'photo.jpg', { type: 'image/jpeg' }),
      }),
    ])
    store.processUpload(GLOBAL)
    await vi.advanceTimersByTimeAsync(0)
    expect(row.status).toBe('processing')
    server.asset(assetDetail('asset-1', { mainFile: assetFile('file-1', 'stored', { asset: 'asset-1' }) }))
    await metadata()
    expect([row.status, row.canEditMetadata]).toEqual(['processing', true])
    expect(server.assetReads('asset-1')).toBeGreaterThan(0)

    server.asset(assetDetail('asset-1'))
    await processed()
    expect([row.status, row.canEditMetadata]).toEqual(['uploaded', true])
    const readsToSettle = server.assetReads('asset-1')

    await vi.advanceTimersByTimeAsync(A_LONG_TIME)

    expect(server.assetReads('asset-1')).toBe(readsToSettle)
  })

  it('gives a mass-edit row whose file had failed its status and its form back when the file is processed after all, with what was typed', async () => {
    const { store } = await load()
    const [picked] = seedQueue(store, EDIT, [
      queueRow({ type: 'asset', status: 'uploaded', canEditMetadata: true, keywords: ['typed'] }),
    ])
    server.asset(draft(failedFile('invalid_mime_type')))
    await failed('invalid_mime_type')
    expect([picked.status, picked.error.assetFileFailReason]).toEqual(['failed', 'invalid_mime_type'])

    server.asset(assetDetail('asset-1'))
    await processed()

    expect([picked.status, picked.canEditMetadata]).toEqual(['uploaded', true])
    expect(picked.error).toEqual(NO_ERROR)
    expect(picked.keywords).toEqual(['typed'])
    expect(picked.assetStatus).toBe('with_file')
  })
})

describe('a mass-edit row whose file was still being processed when its batch answered', () => {
  it('goes back to the text about its metadata, not to an empty form, when its failed file is processed after all', async () => {
    const { store } = await load()
    server.asset(
      assetDetail('asset-1', {
        flags: { described: false },
        mainFile: assetFile('file-1', 'stored', { asset: 'asset-1' }),
      })
    )
    await store.addByAssets(EDIT, [
      {
        id: 'asset-1',
        attributes: { assetType: 'image', assetStatus: 'draft' },
        texts: { displayTitle: 'picked' },
        mainFile: { id: 'file-1', links: {} },
        mainFileSingleUse: null,
      },
    ] as never)
    await vi.advanceTimersByTimeAsync(0)
    const [picked] = store.getQueueItems(EDIT)
    expect([picked.status, picked.error.message]).toEqual(['failed', sk.system.uploadErrors.assetFileStillProcessing])
    server.asset(draft(failedFile('invalid_mime_type')))
    await failed('invalid_mime_type')

    server.asset(assetDetail('asset-1'))
    await processed()

    // Not in the bulk save: an empty form would be saved over the metadata of the asset.
    expect([picked.status, picked.canEditMetadata, picked.keywords]).toEqual(['failed', false, []])
    expect(picked.error).toEqual({
      hasError: true,
      message: sk.system.uploadErrors.metadataUnavailable,
      assetFileFailReason: 'none',
    })
  })
})

describe('a mass-edit row of a duplicate whose file had failed', () => {
  it('is given its status back when the file is processed after all, and stays without a form', async () => {
    const { store } = await load()
    const [picked] = seedQueue(store, EDIT, [queueRow({ type: 'asset', status: 'uploaded', isDuplicate: true })])
    server.asset(draft(failedFile('invalid_mime_type')))
    await failed('invalid_mime_type')
    expect(picked.status).toBe('failed')

    server.asset(assetDetail('asset-1'))
    await processed()

    expect([picked.status, picked.canEditMetadata]).toEqual(['uploaded', false])
    expect(picked.error).toEqual(NO_ERROR)
  })
})

describe('a notification that the file failed', () => {
  it('fails the row with its reason in place of whatever the row said before', async () => {
    const { store } = await load()
    const [row] = seedQueue(store, GLOBAL, [
      queueRow({
        status: 'processing',
        canEditMetadata: true,
        error: { hasError: true, message: sk.system.uploadErrors.processingTooLong, assetFileFailReason: 'none' },
      }),
    ])
    server.asset(draft(failedFile('invalid_size')))

    await failed('invalid_size')

    expect(row.status).toBe('failed')
    // The row prints the message over the reason, and the old message is not why it failed.
    expect(row.error).toEqual({ hasError: true, message: '', assetFileFailReason: 'invalid_size' })
    expect(row.canEditMetadata).toBe(false)
    expect([store.getQueueProcessedCount(GLOBAL), store.getQueueTotalCount(GLOBAL)]).toEqual([1, 1])
  })

  it('fails a row that had been settled as uploaded', async () => {
    const { store } = await load()
    const [row] = seedQueue(store, GLOBAL, [
      queueRow({ status: 'uploaded', assetStatus: 'with_file', canEditMetadata: true, keywords: ['typed'] }),
    ])
    server.asset(draft(failedFile('unknown')))

    await failed('unknown')

    expect([row.status, row.canEditMetadata]).toEqual(['failed', false])
    expect(row.error).toEqual({ hasError: true, message: '', assetFileFailReason: 'unknown' })
    expect(row.keywords).toEqual(['typed'])
  })

  it('is what is wrong with the row from then on, not the metadata that could not be read before it', async () => {
    const { store, apiErrors } = await load()
    const [row] = seedQueue(store, GLOBAL, [queueRow({ status: 'processing' })])
    server.assetBy('asset-1', () => {
      throw new Error('the asset service is down')
    })
    await metadata()
    await vi.advanceTimersByTimeAsync(60_000)
    expect([server.assetReads('asset-1'), apiErrors()]).toEqual([3, ['/adm/v1/asset/asset-1']])
    expect([row.canEditMetadata, row.error.message]).toEqual([false, sk.system.uploadErrors.metadataFailed])

    server.asset(draft(failedFile('invalid_checksum')))
    await failed('invalid_checksum')
    expect(row.error).toEqual({ hasError: true, message: '', assetFileFailReason: 'invalid_checksum' })

    await metadata()

    expect([row.status, row.canEditMetadata]).toEqual(['failed', false])
    expect(row.keywords).toEqual([])
    expect(row.error).toEqual({ hasError: true, message: '', assetFileFailReason: 'invalid_checksum' })
  })

  it('starts the upload that waited for the place of the failed one', async () => {
    const { store } = await load()
    // Own ids: the server numbers the upload it starts from one, and a row is looked up by its ids.
    const [, , waiting] = seedQueue(store, GLOBAL, [
      queueRow({ status: 'uploading', assetId: 'asset-8', fileId: 'file-8' }),
      queueRow({ status: 'uploading', assetId: 'asset-9', fileId: 'file-9' }),
      queueRow({
        status: 'waiting',
        assetId: null,
        fileId: null,
        file: new File(['abc'], 'photo.jpg', { type: 'image/jpeg' }),
      }),
    ])
    const file = assetFile('file-8', 'failed', { asset: 'asset-8' })
    file.fileAttributes.failReason = 'unknown'
    server.asset(assetDetail('asset-8', { attributes: { assetType: 'image', assetStatus: 'draft' }, mainFile: file }))

    await notify('asset_file_failed', { asset: 'asset-8', id: 'file-8', failReason: 'unknown' })

    expect(server.sent('POST', /\/image\/licence\/1$/)).toHaveLength(1)
    expect(waiting.status).toBe('processing')
  })
})

describe('a notification that the file is a duplicate', () => {
  const types: DamAssetTypeType[] = ['image', 'audio', 'video', 'document']

  it.each(types)('settles the %s row read-only and links it to the original', async (assetType) => {
    const { store } = await load()
    const [row] = seedQueue(store, GLOBAL, [
      queueRow({
        status: 'processing',
        assetType,
        canEditMetadata: true,
        error: { hasError: true, message: sk.system.uploadErrors.processingTooLong, assetFileFailReason: 'none' },
      }),
    ])
    server.asset(
      draft(assetFile('file-1', 'duplicate', { asset: 'asset-1', originAssetFile: 'file-origin' }), assetType)
    )
    server.file(
      assetType,
      assetFile('file-origin', 'processed', {
        asset: 'asset-original',
        flags: { singleUse: true, internal: false, overrideInternal: false },
      })
    )

    await duplicate(assetType)

    expect([row.status, row.isDuplicate, row.canEditMetadata]).toEqual(['uploaded', true, false])
    expect(row.error).toEqual(NO_ERROR)
    expect(server.sent('GET', /\/file-origin$/).map((request) => request.url)).toEqual([
      `/adm/v1/${assetType}/file-origin`,
    ])
    expect([row.assetId, row.duplicateAssetId, row.fileId]).toEqual(['asset-1', 'asset-original', 'file-origin'])
    expect(row.mainFileSingleUse).toBe(true)
    expect(row.imagePreview).toEqual({ url: 'https://dam.test/file-origin/detail.jpg', width: 800, height: 450 })
    expect([store.getQueueProcessedCount(GLOBAL), store.getQueueTotalCount(GLOBAL)]).toEqual([1, 1])
  })

  it('stays read-only when its metadata notification comes after it', async () => {
    const { store } = await load()
    const [row] = seedQueue(store, GLOBAL, [queueRow({ status: 'processing' })])
    server.asset(draft(assetFile('file-1', 'duplicate', { asset: 'asset-1', originAssetFile: 'file-origin' })))
    server.file('image', assetFile('file-origin', 'processed', { asset: 'asset-original' }))

    await duplicate('image')
    await metadata()

    expect([row.status, row.isDuplicate, row.canEditMetadata]).toEqual(['uploaded', true, false])
    expect(row.keywords).toEqual([])
  })

  it('does not reach a mass-edit row that has no file id', async () => {
    const { store } = await load()
    const [picked] = seedQueue(store, EDIT, [
      queueRow({ type: 'asset', status: 'uploaded', fileId: null, canEditMetadata: true, keywords: ['typed'] }),
    ])
    server.asset(draft(assetFile('file-9', 'duplicate', { asset: 'asset-1', originAssetFile: 'file-origin' })))
    server.file('image', assetFile('file-origin', 'processed', { asset: 'asset-original' }))

    await duplicate('image', 'file-9')

    expect([picked.status, picked.isDuplicate, picked.canEditMetadata]).toEqual(['uploaded', false, true])
    expect([picked.fileId, picked.duplicateAssetId]).toEqual([null, null])
  })
})

describe('a notification that the metadata is processed', () => {
  // The server reads the metadata off the first chunk, so the notification arrives while the file is still sending.
  it('gives the row its metadata and its form, and leaves its status alone', async () => {
    const { store } = await load()
    const [row] = seedQueue(store, GLOBAL, [queueRow({ status: 'uploading' })])
    server.asset({
      ...draft(assetFile('file-1', 'uploading')),
      mainFileSingleUse: true,
      metadata: {
        customData: { title: 'from the server' },
        authorSuggestions: { 'New Author': {}, 'Known Author': ['author-a', 'author-b'] },
        keywordSuggestions: { 'new keyword': {} },
      },
    })

    await metadata()

    expect(row.status).toBe('uploading')
    expect(row.canEditMetadata).toBe(true)
    expect(row.keywords).toEqual(['keyword-server'])
    expect(row.authors).toEqual(['author-server'])
    expect(row.customData).toEqual({ title: 'from the server' })
    expect(row.mainFileSingleUse).toBe(true)
    expect(row.authorConflicts).toEqual(['author-a', 'author-b'])
    expect([...store.queues[GLOBAL].suggestions.newAuthorNames]).toEqual(['New Author'])
    expect([...store.queues[GLOBAL].suggestions.newKeywordNames]).toEqual(['new keyword'])
    expect(row.error).toEqual(NO_ERROR)
  })

  it('leaves the switch to the user once the row has its form, whatever the file notification brings', async () => {
    const { store } = await load()
    const [row] = seedQueue(store, GLOBAL, [queueRow({ status: 'uploading' })])
    server.asset(assetDetail('asset-1', { mainFileSingleUse: false }))
    await metadata()
    row.mainFileSingleUse = true
    row.customData = { title: 'typed' }

    await processed()
    await metadata()

    expect([row.status, row.canEditMetadata]).toEqual(['uploaded', true])
    expect(row.mainFileSingleUse).toBe(true)
    expect(row.customData).toEqual({ title: 'typed' })
  })

  it('reaches the row after all when it could not be read the first time', async () => {
    const { store, apiErrors } = await load()
    const [row] = seedQueue(store, GLOBAL, [queueRow({ status: 'uploaded', assetStatus: 'with_file' })])
    server.assetBy('asset-1', () => {
      throw new Error('the asset service is down')
    })
    await metadata()
    expect([row.status, row.canEditMetadata, apiErrors()]).toEqual(['uploaded', false, ['/adm/v1/asset/asset-1']])

    server.asset(assetDetail('asset-1'))
    await metadata()

    expect([row.status, row.canEditMetadata]).toEqual(['uploaded', true])
    expect(row.error).toEqual(NO_ERROR)
    expect(row.customData).toEqual({ title: 'from the server' })
  })

  describe('for an asset created empty and given its first file through a slot', () => {
    const emptyAsset = (id: string) => assetDetail(id, { mainFile: null }) as unknown as AssetDetailItemDto

    /*
     * The page that draws the detail reads the asset itself, as for any main file the server has finished.
     * The file is not written into the detail here, under a form read before it.
     */
    it('tells the page of the open detail of that asset, which reads it, and gives the slot row nothing', async () => {
      const { store, detailStore } = await load()
      const [slot] = seedQueue(store, SLOTS, [
        queueRow({ type: 'slotFile', status: 'uploading', fileId: 'file-1', slotName: 'default' }),
      ])
      detailStore.asset = emptyAsset('asset-1')
      const pageTold = vi.fn()
      detailStore.tellPageBy(pageTold)
      server.asset(assetDetail('asset-1'))

      await metadata()

      expect([pageTold.mock.calls.length, detailStore.asset?.mainFile]).toEqual([1, null])
      expect([slot.status, slot.canEditMetadata, slot.keywords]).toEqual(['uploading', false, []])
    })

    it('leaves the detail of another asset alone', async () => {
      const { store, detailStore } = await load()
      seedQueue(store, SLOTS, [queueRow({ type: 'slotFile', status: 'uploading', slotName: 'default' })])
      detailStore.asset = emptyAsset('asset-2')
      const pageTold = vi.fn()
      detailStore.tellPageBy(pageTold)
      server.asset(assetDetail('asset-1'))

      await metadata()

      expect([pageTold.mock.calls.length, detailStore.asset?.mainFile]).toEqual([0, null])
    })

    it('leaves a main file the detail already has', async () => {
      const { store, detailStore } = await load()
      seedQueue(store, SLOTS, [
        queueRow({ type: 'slotFile', status: 'uploading', fileId: 'file-2', slotName: 'extra' }),
      ])
      detailStore.asset = assetDetail('asset-1', {
        mainFile: assetFile('file-kept'),
      }) as unknown as AssetDetailItemDto
      const pageTold = vi.fn()
      detailStore.tellPageBy(pageTold)
      server.asset(assetDetail('asset-1'))

      await metadata()

      // Not written into the detail. Its page is told, as for any file of an undescribed
      // asset the server processed, because processing may have filled in the metadata.
      expect([pageTold.mock.calls.length, detailStore.asset?.mainFile?.id]).toEqual([1, 'file-kept'])
    })

    it('tells the page of the open detail when the queue holds no slot upload of the asset as well', async () => {
      const { store, detailStore } = await load()
      seedQueue(store, GLOBAL, [queueRow({ status: 'uploading' })])
      detailStore.asset = emptyAsset('asset-1')
      const pageTold = vi.fn()
      detailStore.tellPageBy(pageTold)
      server.asset(assetDetail('asset-1'))

      await metadata()

      expect([pageTold.mock.calls.length, detailStore.asset?.mainFile]).toEqual([1, null])
    })
  })
})

describe('one asset in two queues', () => {
  const inBoth = (store: Awaited<ReturnType<typeof load>>['store'], picked: Partial<UploadQueueItem> = {}) => {
    const [upload] = seedQueue(store, GLOBAL, [queueRow({ status: 'processing' })])
    const [massEdit] = seedQueue(store, EDIT, [
      queueRow({
        type: 'asset',
        status: 'uploaded',
        fileId: null,
        canEditMetadata: true,
        keywords: ['typed'],
        mainFileSingleUse: false,
        ...picked,
      }),
    ])

    return { upload, massEdit }
  }

  it('is settled in the upload queue and only brought up to date in the mass-edit one', async () => {
    const { store } = await load()
    const { upload, massEdit } = inBoth(store, { status: 'loading' })
    server.asset(assetDetail('asset-1', { mainFileSingleUse: true }))

    await processed()

    expect([upload.status, upload.assetStatus]).toEqual(['uploaded', 'with_file'])
    expect(massEdit.status).toBe('loading')

    massEdit.status = 'uploaded'
    await processed()

    expect([massEdit.status, massEdit.assetStatus]).toEqual(['uploaded', 'with_file'])
    expect(massEdit.imagePreview).toEqual(PREVIEW)
    expect(massEdit.mainFileSingleUse).toBe(false)
    expect(massEdit.keywords).toEqual(['typed'])
  })

  it('fails in the upload queue only, while the mass-edit row has no file id', async () => {
    const { store } = await load()
    const { upload, massEdit } = inBoth(store)
    server.asset(draft(failedFile('unknown')))

    await failed('unknown')

    expect(upload.status).toBe('failed')
    expect([massEdit.status, massEdit.canEditMetadata, massEdit.error.hasError]).toEqual(['uploaded', true, false])
  })

  it('fails in both when the mass-edit row holds that very file', async () => {
    const { store } = await load()
    const { upload, massEdit } = inBoth(store, { fileId: 'file-1' })
    server.asset(draft(failedFile('unknown')))

    await failed('unknown')

    expect([upload.status, massEdit.status]).toEqual(['failed', 'failed'])
    expect(massEdit.canEditMetadata).toBe(false)
  })

  it('is given its metadata in the upload queue, the mass-edit row keeping what was typed', async () => {
    const { store } = await load()
    const { upload, massEdit } = inBoth(store)
    server.asset(assetDetail('asset-1'))

    await metadata()

    expect([upload.canEditMetadata, upload.keywords]).toEqual([true, ['keyword-server']])
    expect([massEdit.canEditMetadata, massEdit.keywords]).toEqual([true, ['typed']])
    expect(store.queues[EDIT].suggestions.newAuthorNames.size).toBe(0)
  })
})

describe('a mass-edit row its batch load left out', () => {
  const leftOut = async (store: Awaited<ReturnType<typeof load>>['store']) => {
    await store.addByAssets(EDIT, [
      {
        id: 'asset-1',
        attributes: { assetType: 'image', assetStatus: 'with_file' },
        texts: { displayTitle: 'picked' },
        mainFile: { id: 'file-1', links: {} },
        mainFileSingleUse: null,
      },
    ] as never)
    await vi.advanceTimersByTimeAsync(0)
    const [picked] = store.getQueueItems(EDIT)
    expect([picked.status, picked.error.message]).toEqual(['failed', sk.system.uploadErrors.metadataUnavailable])

    return picked
  }

  it('gets its metadata and its form from the metadata notification, and loses the text about them', async () => {
    const { store } = await load()
    const picked = await leftOut(store)
    server.asset(assetDetail('asset-1'))

    await metadata()

    expect([picked.canEditMetadata, picked.keywords]).toEqual([true, ['keyword-server']])
    expect([picked.error.hasError, picked.error.message]).toEqual([false, ''])
    expect(picked.status).toBe('uploaded')
  })

  it('keeps the text about its metadata when a notification says its file is processed', async () => {
    const { store } = await load()
    const picked = await leftOut(store)
    server.asset(assetDetail('asset-1'))

    await processed()

    expect([picked.status, picked.canEditMetadata, picked.assetStatus]).toEqual(['failed', false, 'with_file'])
    expect([picked.error.hasError, picked.error.message]).toEqual([true, sk.system.uploadErrors.metadataUnavailable])
  })

  it('is not given them once its file has failed', async () => {
    const { store } = await load()
    const picked = await leftOut(store)
    server.asset(draft(failedFile('invalid_mime_type')))
    await failed('invalid_mime_type')
    expect(picked.error).toEqual({ hasError: true, message: '', assetFileFailReason: 'invalid_mime_type' })

    await metadata()

    expect([picked.status, picked.canEditMetadata, picked.keywords]).toEqual(['failed', false, []])
    expect(picked.error).toEqual({ hasError: true, message: '', assetFileFailReason: 'invalid_mime_type' })
  })

  // Not an empty form: the bulk save would send it over the metadata of the asset.
  it('goes back to the text about its metadata when its failed file is processed after all, and the metadata notification still brings them', async () => {
    const { store } = await load()
    const picked = await leftOut(store)
    server.asset(draft(failedFile('invalid_mime_type')))
    await failed('invalid_mime_type')

    server.asset(assetDetail('asset-1'))
    await processed()

    expect([picked.status, picked.canEditMetadata, picked.keywords]).toEqual(['failed', false, []])
    expect(picked.error).toEqual({
      hasError: true,
      message: sk.system.uploadErrors.metadataUnavailable,
      assetFileFailReason: 'none',
    })

    await metadata()

    expect([picked.status, picked.canEditMetadata, picked.keywords]).toEqual(['uploaded', true, ['keyword-server']])
    expect(picked.error).toEqual(NO_ERROR)
  })
})

describe('two queues that upload at once', () => {
  it('each send two files at a time', async () => {
    const { store } = await load()
    const waiting = (over: Partial<UploadQueueItem> = {}) =>
      queueRow({
        status: 'waiting',
        assetId: null,
        fileId: null,
        file: new File(['abc'], 'photo.jpg', { type: 'image/jpeg' }),
        ...over,
      })
    const uploads = seedQueue(store, GLOBAL, [waiting(), waiting(), waiting()])
    const slots = seedQueue(store, SLOTS, [
      waiting({ type: 'slotFile', assetId: 'asset-9', slotName: 'a' }),
      waiting({ type: 'slotFile', assetId: 'asset-9', slotName: 'b' }),
      waiting({ type: 'slotFile', assetId: 'asset-9', slotName: 'c' }),
    ])
    // The chunks never answer, so whatever has started stays uploading.
    server.on('POST', /\/chunk$/, () => new Promise(() => undefined))

    store.processUpload(GLOBAL)
    store.processUpload(SLOTS)
    await vi.advanceTimersByTimeAsync(0)

    expect(uploads.map((row) => row.status)).toEqual(['uploading', 'uploading', 'waiting'])
    expect(slots.map((row) => row.status)).toEqual(['uploading', 'uploading', 'waiting'])
    expect(server.sent('POST', /\/image\/licence\/1$/)).toHaveLength(2)
    expect(server.sent('POST', /\/image\/asset\/asset-9\/slot-name\/[abc]$/)).toHaveLength(2)
  })
})

describe('a notification the queues have no use for', () => {
  const ignored = ['asset_file_copied', 'asset_file_uploaded', 'asset_file_deleted', 'asset_deleted', 'no_such_event']

  it.each(ignored)('changes nothing and asks the server nothing: %s', async (name) => {
    const { store } = await load()
    const [row] = seedQueue(store, GLOBAL, [queueRow({ status: 'processing' })])
    const before = JSON.stringify(row)
    server.asset(assetDetail('asset-1'))

    await notify(name, { asset: 'asset-1', id: 'file-1' })

    expect(JSON.stringify(row)).toBe(before)
    expect(server.requests).toEqual([])
  })

  it('changes nothing when it names another asset', async () => {
    const { store } = await load()
    const [row] = seedQueue(store, GLOBAL, [queueRow({ status: 'processing' })])
    const before = JSON.stringify(row)
    server.asset(assetDetail('asset-2', { mainFile: assetFile('file-2', 'processed', { asset: 'asset-2' }) }))

    await notify('asset_file_processed', { asset: 'asset-2', id: 'file-2' })
    await notify('asset_metadata_processed', { asset: 'asset-2' })
    await notify('asset_file_failed', { asset: 'asset-2', id: 'file-2', failReason: 'unknown' })

    expect(JSON.stringify(row)).toBe(before)
  })
})
