import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'

import placeholder16x9 from '@/assets/image/placeholder16x9.jpg'
import { assetDetail, assetFile, createFakeDam } from '@/test/support/fakeDam'
import type { FakeDam } from '@/test/support/fakeDam'
import { eventually, startUploadUi, stopUploadUi } from '@/test/support/uploadUi'

/*
 * #88055: imageadmin cannot draw the 1920 px wide detail of a picture over about 34 widths tall, over the JPEG limit of
 * 65 500 px (20×2000 px gave a 500). Every picture admin-dam builds from the detail link asks for a picture over four
 * widths tall 600 px high instead, through the library.
 */

let server: FakeDam

vi.mock('@/shared/apiClients/damClient', () => ({ damClient: () => server.client }))

const FILE = 'image-1'
const DETAIL = `https://imageadmin.test/image/w1920-h0-c0/${FILE}.jpg`
const BOUND_BY_HEIGHT = `https://imageadmin.test/image/w0-h600-c0/${FILE}.jpg`
const ANIMATED = `https://imageadmin.test/image/w1920-h0-c0/${FILE}.gif`

const imageFile = (width: number, height: number, links: Record<string, unknown> = {}) => ({
  ...assetFile(FILE, 'processed'),
  _resourceName: 'imageFile',
  imageAttributes: { width, height, ratioWidth: width, ratioHeight: height, mostDominantColor: '#cccccc' },
  links: {
    image_detail: {
      url: DETAIL,
      width: 1920,
      height: Math.round((1920 * height) / width),
      requestedWidth: 1920,
      requestedHeight: 0,
      title: 'detail',
      type: 'image',
    },
    ...links,
  },
})

// A file the DAM gives no detail link: still processing, or failed.
const withoutDetail = () => ({ ...imageFile(1600, 900), links: {} })

const NO_PICTURE = { url: '', width: 356, height: 200, bgColor: '#ccc' }

const PICTURES: Array<[string, number, number, string]> = [
  ['a picture over four widths tall, 20×2000 px, 600 px high', 20, 2000, BOUND_BY_HEIGHT],
  ['a landscape photo as the DAM gives it', 1600, 900, DETAIL],
]

/** Anything watched is in view at once, so a picture gets its address. */
class InView {
  private readonly seen: IntersectionObserverCallback

  constructor(seen: IntersectionObserverCallback) {
    this.seen = seen
  }

  observe(target: Element) {
    queueMicrotask(() => this.seen([{ isIntersecting: true, target } as IntersectionObserverEntry], this as never))
  }

  unobserve() {}

  disconnect() {}
}

const pictureIn = (within: ParentNode) => within.querySelector('.v-img__img')?.getAttribute('src') ?? ''

beforeEach(() => {
  server = createFakeDam()
  vi.stubGlobal('IntersectionObserver', InView)
})

afterEach(() => {
  stopUploadUi()
})

describe('the image of an image file field', () => {
  it.each(PICTURES)('shows %s', async (_what, width, height, shown) => {
    server.on('GET', new RegExp(`^/adm/v1/image/${FILE}$`), () => ({ status: 200, data: imageFile(width, height) }))
    const ui = await startUploadUi({ server })
    const field = await ui.mount(() => import('@/domains/coreDam/asset/components/ImageFile.vue'), {
      modelValue: FILE,
    })

    await eventually(() => expect(pictureIn(field)).toBe(shown))
  })

  it('shows the placeholder for a file without a detail link', async () => {
    server.on('GET', new RegExp(`^/adm/v1/image/${FILE}$`), () => ({ status: 200, data: withoutDetail() }))
    const ui = await startUploadUi({ server })
    const field = await ui.mount(() => import('@/domains/coreDam/asset/components/ImageFile.vue'), {
      modelValue: FILE,
    })

    await eventually(() => expect(server.sent('GET')).toHaveLength(1))
    await eventually(() => expect(pictureIn(field)).toBe(placeholder16x9))
  })
})

describe('the image of an image preview card', () => {
  it.each(PICTURES)('shows %s', async (_what, width, height, shown) => {
    server.on('GET', new RegExp(`^/adm/v1/image/${FILE}$`), () => ({ status: 200, data: imageFile(width, height) }))
    const ui = await startUploadUi({ server })
    const card = await ui.mount(() => import('@/domains/coreDam/asset/components/ImagePreview.vue'), {
      modelValue: { imageFile: FILE, position: 0 },
      licence: 1,
    })

    await eventually(() => expect(pictureIn(card)).toBe(shown))
  })

  it('shows the placeholder for a file without a detail link', async () => {
    server.on('GET', new RegExp(`^/adm/v1/image/${FILE}$`), () => ({ status: 200, data: withoutDetail() }))
    const ui = await startUploadUi({ server })
    const card = await ui.mount(() => import('@/domains/coreDam/asset/components/ImagePreview.vue'), {
      modelValue: { imageFile: FILE, position: 0 },
      licence: 1,
    })

    await eventually(() => expect(server.sent('GET')).toHaveLength(1))
    await eventually(() => expect(pictureIn(card)).toBe(placeholder16x9))
  })
})

type ImageFileOnServer = ReturnType<typeof imageFile> | ReturnType<typeof withoutDetail>

const asset = (file: ImageFileOnServer) => assetDetail('asset-1', { mainFile: file })

describe('the picture of the asset detail pages', () => {
  const imageOf = async (file: ImageFileOnServer) => {
    await startUploadUi({ server })
    const { useAssetDetailStore } = await import('@/domains/coreDam/asset/store/assetDetailStore')
    const { useAssetDetailActions } =
      await import('@/domains/coreDam/asset/components/detail/composables/assetDetailActions')
    useAssetDetailStore().setAsset(asset(file) as never)

    return useAssetDetailActions().imageProperties.value
  }

  it.each(PICTURES)('is %s', async (_what, width, height, shown) => {
    expect((await imageOf(imageFile(width, height))).url).toBe(shown)
  })

  it('is still the animated picture of an animated image over four widths tall', async () => {
    const animated = { url: ANIMATED, width: 20, height: 2000, requestedWidth: 0, requestedHeight: 0 }

    expect((await imageOf(imageFile(20, 2000, { image_animated: animated }))).url).toBe(ANIMATED)
  })

  it('is none, with the default size, for a file without a detail link', async () => {
    expect(await imageOf(withoutDetail())).toEqual(NO_PICTURE)
  })
})

describe('the picture of the asset detail dialog', () => {
  const dialogPicture = async (file: ImageFileOnServer) => {
    const ui = await startUploadUi({ server })
    const { useAssetDetailStore } = await import('@/domains/coreDam/asset/store/assetDetailStore')
    const store = useAssetDetailStore()
    await ui.mount(() => import('@/domains/coreDam/asset/components/detail/components/AssetDetailDialog.vue'))
    store.setAsset(asset(file) as never)
    store.showDetail()
    store.hideLoader()
    await nextTick()

    return eventually(() => {
      const dialog = document.body.querySelector<HTMLElement>('.dam-image-detail__left')
      expect(dialog).not.toBeNull()
      const src = pictureIn(dialog!)
      expect(src).not.toBe('')

      return src
    })
  }

  it.each(PICTURES)('is %s', async (_what, width, height, shown) => {
    expect(await dialogPicture(imageFile(width, height))).toBe(shown)
  })

  it('is still the animated picture of an animated image over four widths tall', async () => {
    const animated = { url: ANIMATED, width: 20, height: 2000, requestedWidth: 0, requestedHeight: 0 }

    expect(await dialogPicture(imageFile(20, 2000, { image_animated: animated }))).toBe(ANIMATED)
  })

  it('draws no picture for a file without a detail link', async () => {
    const ui = await startUploadUi({ server })
    const { useAssetDetailStore } = await import('@/domains/coreDam/asset/store/assetDetailStore')
    const store = useAssetDetailStore()
    await ui.mount(() => import('@/domains/coreDam/asset/components/detail/components/AssetDetailDialog.vue'))
    store.setAsset(asset(withoutDetail()) as never)
    store.showDetail()
    store.hideLoader()
    const left = await eventually(() => {
      const found = document.body.querySelector<HTMLElement>('.dam-image-detail__left')
      expect(found).not.toBeNull()

      return found!
    })
    await vi.advanceTimersByTimeAsync(100)

    expect([pictureIn(left), left.querySelector('img')]).toEqual(['', null])
  })
})
