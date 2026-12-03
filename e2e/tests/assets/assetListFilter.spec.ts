import { test, expect, type Page } from '@playwright/test'
import { prepareUser } from '@pages/shared/login'
import { ADMIN_SUITE, ALERT_UPLOAD, RAND_NUM } from '@pages/shared/constants'
import { uniqueFixtureCopy } from '@pages/shared/fixtures'
import { finishUpload, uploadFiles, waitForAssetList, waitForUpload } from '@pages/shared/upload'
import { cleanupAssets, getAsset, waitForAssetProcessed } from '@pages/shared/api'
import { deleteViaApi } from '@pages/shared/crud'
import { addNewKeyword, fillMetadataText, openAssetDetail, saveMetadata } from '@pages/assets/assetDetailPage'
import { tiles } from '@pages/assets/assetBulkEditPage'
import {
  chooseAssetType,
  chooseCreatedAtQuickOption,
  chooseFilterOption,
  chooseSorting,
  colourSwatch,
  fillFilter,
  filterButton,
  filterField,
  loadNextPage,
  openFilterDrawer,
  pickColourSwatch,
  pickFilterKeyword,
  pressFilterButton,
  resetFilter,
  submitFilter,
  submitFilterForTiles,
} from '@pages/assets/assetListFilterPage'

/**
 * Finding assets again: the filter drawer, quick type buttons, ordering and paging.
 * One filter of each kind is covered, not all ~35 fields, since the kind carries the behaviour.
 * Results are asserted only for fixtures this spec uploaded, pinned by `Text`. The licence holds thousands of assets
 * that others keep changing. `Text` is the one filter the search reliably combines with others; `Id` searches by
 * the id alone (core-dam leaves the other filters out on purpose, and the drawer says so).
 */

let page: Page
let IMAGE_ID = ''
let DOCUMENT_ID = ''
let KEYWORD_ID = ''

/**
 * Shared by both fixture titles, so one text search finds exactly this run's pair and nothing else. The search
 * splits letters from digits, so the letters must be no word: `Filter<n>` also found staging's "No filter".
 */
const TOKEN = `Zqf${RAND_NUM}`
const TITLE_IMAGE = `${TOKEN} Img`
const TITLE_DOCUMENT = `${TOKEN} Doc`
const KEYWORD = `Zqk${RAND_NUM}`

test.describe.serial(`${ADMIN_SUITE} - Asset list filters`, () => {
  test.beforeAll(async ({ browser }) => {
    const ctx = await browser.newContext()
    page = await ctx.newPage()
    await prepareUser(page)
  })

  test.afterAll(async () => {
    await cleanupAssets(page, [IMAGE_ID, DOCUMENT_ID].filter(Boolean))
    if (KEYWORD_ID) await deleteViaApi(page, `keyword/${KEYWORD_ID}`)
    await page.context().close()
  })

  test('uploads an image and a document sharing one word in their titles', async () => {
    // Unique copies: an identical re-upload is stored as a duplicate, which leaves the asset a draft.
    const files = [uniqueFixtureCopy('image/sample.png'), uniqueFixtureCopy('document/sample.pdf')]
    ;[IMAGE_ID, DOCUMENT_ID] = await uploadFiles(page, files)
    await waitForUpload(page, ALERT_UPLOAD, 180000)
    await finishUpload(page)

    for (const id of [IMAGE_ID, DOCUMENT_ID]) await waitForAssetProcessed(page, id)

    for (const [id, title] of [
      [IMAGE_ID, TITLE_IMAGE],
      [DOCUMENT_ID, TITLE_DOCUMENT],
    ] as const) {
      await openAssetDetail(page, id)
      await fillMetadataText(page, 'title', title)
      await saveMetadata(page)
    }
  })

  test('tags the image with a keyword the filter can then search by', async () => {
    await openAssetDetail(page, IMAGE_ID)
    KEYWORD_ID = await addNewKeyword(page, KEYWORD)
    await saveMetadata(page)
    expect((await getAsset(page, IMAGE_ID)).keywords).toContain(KEYWORD_ID)
  })

  test('finds both fixtures by a word of their titles', async () => {
    await page.goto('/assets')
    await waitForAssetList(page)
    await openFilterDrawer(page)
    await resetFilter(page)

    await fillFilter(page, 'Text', TOKEN)
    await submitFilterForTiles(page, [TITLE_IMAGE, TITLE_DOCUMENT])
    expect((await submitFilter(page)).get('text')).toBe(TOKEN)
  })

  test('narrows a text search to one asset type', async () => {
    await chooseFilterOption(page, 'Typ', 'Dokument')

    const params = await submitFilter(page)
    expect(params.get('text')).toBe(TOKEN)
    expect(params.get('type')).toBe('document')
    await submitFilterForTiles(page, [TITLE_DOCUMENT])
  })

  test('splits the results by the "Popísaný" tri-state', async () => {
    await resetFilter(page)
    await fillFilter(page, 'Text', TOKEN)

    await chooseFilterOption(page, 'Popísaný', 'áno')
    expect((await submitFilter(page)).get('described')).toBe('true')
    await submitFilterForTiles(page, [TITLE_IMAGE, TITLE_DOCUMENT])

    await chooseFilterOption(page, 'Popísaný', 'nie')
    expect((await submitFilter(page)).get('described')).toBe('false')
    await submitFilterForTiles(page, [])

    // "Všetko" is the third state, and it drops the field from the query rather than sending a default.
    await chooseFilterOption(page, 'Popísaný', 'Všetko')
    expect((await submitFilter(page)).get('described')).toBeNull()
    await submitFilterForTiles(page, [TITLE_IMAGE, TITLE_DOCUMENT])
  })

  test('finds a single asset by its exact id', async () => {
    await resetFilter(page)
    await fillFilter(page, 'Id', IMAGE_ID)

    expect((await submitFilter(page)).get('assetAndMainFileIds')).toBe(IMAGE_ID)
    await submitFilterForTiles(page, [TITLE_IMAGE])
  })

  // DAM-B2 was no bug: core-dam searches by id alone on purpose (AssetQueryFactory::getFilter).
  test('searches by the id alone and says the other filters are left out', async () => {
    await resetFilter(page)
    // The field's hint, only while it holds an id.
    const idHint = filterField(page, 'Id').locator('.v-messages')
    await expect(idHint).toHaveCount(0)
    await fillFilter(page, 'Id', IMAGE_ID)
    await expect(idHint).toHaveText('S vyplneným Id sa ostatné filtre nepoužijú.')
    await submitFilterForTiles(page, [TITLE_IMAGE])

    // A document type filter would drop the image; with an id it is not applied.
    await chooseFilterOption(page, 'Typ', 'Dokument')
    await submitFilterForTiles(page, [TITLE_IMAGE])
  })

  test('finds the tagged asset by its keyword', async () => {
    await resetFilter(page)
    await pickFilterKeyword(page, KEYWORD)

    expect((await submitFilter(page)).get('keywordIds')).toBe(KEYWORD_ID)
    await submitFilterForTiles(page, [TITLE_IMAGE])
  })

  test('filters images by width: an upper bound above it keeps the image, a minimum width above it drops it', async () => {
    const width: number = (await getAsset(page, IMAGE_ID)).mainFile.imageAttributes.width

    await resetFilter(page)
    await fillFilter(page, 'Text', TOKEN)
    await fillFilter(page, 'Šírka do', String(width + 1))

    expect((await submitFilter(page)).get('widthUntil')).toBe(String(width + 1))
    // The document has no width, so a width range drops it.
    // This is the slowest step: an image's dimensions reach the search index a good
    // while after its file is `processed`, and until then a width range matches nothing.
    await submitFilterForTiles(page, [TITLE_IMAGE])

    // The fixture is 500 px wide, below the smallest step.
    await pressFilterButton(page, '1200 px')
    await expect(filterButton(page, '1200 px')).toHaveAttribute('aria-pressed', 'true')
    expect((await submitFilter(page)).get('widthFrom')).toBe('1200')
    await submitFilterForTiles(page, [], 15000)
  })

  // DAM-B10, fixed in 3.0: an upper bound on its own kept the assets without a width, which core-dam indexes as 0.
  test('narrows the width range from the upper bound alone', async () => {
    const width: number = (await getAsset(page, IMAGE_ID)).mainFile.imageAttributes.width

    // The upper bound must work on its own, without a minimum width chosen.
    // Below the image's width it drops the image, and the document has no
    // width, so the pair is gone and the `Text` filter leaves nothing.
    await resetFilter(page)
    await fillFilter(page, 'Text', TOKEN)
    await fillFilter(page, 'Šírka do', String(width - 1))
    const params = await submitFilter(page)
    expect(params.get('widthUntil')).toBe(String(width - 1))
    // Sent with a lower bound of 1, so the document (width 0 in the index) is left out.
    expect(params.get('widthFrom')).toBe('1')
    await expect(filterButton(page, '1200 px')).toHaveAttribute('aria-pressed', 'false')
    await submitFilterForTiles(page, [], 15000)
  })

  test('filters by the created-at interval', async () => {
    await resetFilter(page)
    await fillFilter(page, 'Text', TOKEN)
    await chooseCreatedAtQuickOption(page, '1 deň')

    const params = await submitFilter(page)
    const from = new Date(params.get('createdAtFrom') ?? '')
    const until = new Date(params.get('createdAtUntil') ?? '')
    expect(until.getTime() - from.getTime(), 'the "1 deň" preset spans a day').toBe(24 * 60 * 60 * 1000)
    await submitFilterForTiles(page, [TITLE_IMAGE, TITLE_DOCUMENT])
  })

  test('sends the picked colour swatch as the dominant colour', async () => {
    await resetFilter(page)
    await expect(colourSwatch(page, 'Červená').locator('.mdi-check')).toBeHidden()

    const hex = await pickColourSwatch(page, 'Červená')
    // Which assets are closest to a palette colour is the backend's judgement and cannot be
    // set up in a fixture. This asserts the query the palette builds, not the assets returned.
    expect((await submitFilter(page)).get('closestMostDominantColor')).toBe(hex)
  })

  test('resets every filter but keeps the ordering', async () => {
    await chooseSorting(page, 'oldest')
    await fillFilter(page, 'Text', TOKEN)
    await chooseAssetType(page, 'image')

    const params = await resetFilter(page)
    expect(params.get('text'), 'the drawer field is cleared').toBeNull()
    expect(params.get('type'), 'the quick type button is cleared too').toBeNull()
    expect(params.get('closestMostDominantColor')).toBeNull()
    expect(params.get('order[score_date]'), 'the ordering survives a filter reset').toBe('asc')
    await expect(colourSwatch(page, 'Červená').locator('.mdi-check')).toBeHidden()
  })

  test('limits the list with the quick asset type buttons', async () => {
    expect((await chooseAssetType(page, 'image')).get('type')).toBe('image')
    expect((await chooseAssetType(page, 'video')).get('type')).toBe('image,video')

    // "V podcastoch" is not one more type — it asks for audio that is in a podcast.
    const inPodcast = await chooseAssetType(page, 'in-podcast')
    expect(inPodcast.get('type')).toBe('audio')
    expect(inPodcast.get('inPodcast')).toBe('true')

    const all = await chooseAssetType(page, 'all')
    expect(all.get('type')).toBeNull()
    expect(all.get('inPodcast')).toBeNull()
  })

  test('orders the list by each of the three sortings', async () => {
    expect((await chooseSorting(page, 'relevant')).get('order[score_best]')).toBe('desc')
    expect((await chooseSorting(page, 'newest')).get('order[score_date]')).toBe('desc')
    expect((await chooseSorting(page, 'oldest')).get('order[score_date]')).toBe('asc')
  })

  test('loads the next page when the list is scrolled to its end', async () => {
    await resetFilter(page)
    await expect(tiles(page)).toHaveCount(25)

    expect((await loadNextPage(page)).get('offset')).toBe('25')
    // Only the lower bound is asserted: scrolling to the end of the first page
    // can already reach into the second, and the list then loads a third.
    await expect(tiles(page)).not.toHaveCount(25)
    expect(await tiles(page).count(), 'the second page is appended to the first').toBeGreaterThanOrEqual(50)
  })
})
