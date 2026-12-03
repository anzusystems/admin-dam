import { test, expect, type Page } from '@playwright/test'
import { prepareUser } from '@pages/shared/login'
import { ADMIN_SUITE, RAND_NUM, isAssetListSearch } from '@pages/shared/constants'
import { waitForAssetList } from '@pages/shared/upload'
import { backToAssets, openFromAppsMenu } from '@pages/navigation/appsMenu'
import { chipTexts, closeChip, expectChip, expectNoChip } from '@pages/shared/filterChips'
import {
  chooseAssetType,
  chooseFilterOption,
  fillFilter,
  filterButton,
  filterField,
  openFilterDrawer,
  pickColourSwatch,
  pressFilterButton,
  searchParams,
  submitFilter,
} from '@pages/assets/assetListFilterPage'

/**
 * The asset list's chips sit under the toolbar and are written by the drawer's widgets (#87746). The list keeps its
 * filter in memory only: leaving it and coming back in the app searches with the kept filter again, F5 starts over.
 */

let page: Page
const TEXT = `Zqc${RAND_NUM}`

/** Picks the first option the select offers and returns its title. */
async function chooseFirstOption(label: string): Promise<string> {
  await filterField(page, label).click()
  const option = page.locator('.v-overlay--active .v-list-item').first()
  await expect(option).toBeVisible()
  const title = (await option.innerText()).trim()
  await option.click()
  await page.keyboard.press('Escape')
  return title
}

/** A full load, so the list starts from its default filter whatever an earlier test left. */
async function openAssets(): Promise<void> {
  const listed = waitForAssetList(page)
  await page.goto('/assets')
  await listed
  await openFilterDrawer(page)
}

/** Text, an option select, a time interval and admin-dam's slot select, each with its chip. */
async function pickKeptFilter(): Promise<{ slotName: string; params: URLSearchParams }> {
  await fillFilter(page, 'Text', TEXT)
  await chooseFilterOption(page, 'Stav', 'Koncept')
  await filterButton(page, '1 deň').click()
  const slotName = await chooseFirstOption('Názvy slotov')
  await chooseFilterOption(page, 'Popísaný', 'áno')
  return { slotName, params: await submitFilter(page) }
}

async function returnInApp(): Promise<URLSearchParams> {
  await openFromAppsMenu(page, 'button-main-podcast', '/podcasts')
  return searchParams(page, () => backToAssets(page))
}

// Not serial: every test loads the list afresh, so one missing chip does not skip the others.
test.describe(`${ADMIN_SUITE} - Asset list filter chips`, () => {
  test.beforeAll(async ({ browser }) => {
    const ctx = await browser.newContext()
    page = await ctx.newPage()
    await prepareUser(page)
  })

  test.afterAll(async () => {
    await page.context().close()
  })

  test.beforeEach(async () => {
    await openAssets()
  })

  test('shows the chip of each kind of drawer field it searches with', async () => {
    await pressFilterButton(page, '1200 px')
    const { slotName, params } = await pickKeptFilter()
    expect(params.get('text')).toBe(TEXT)
    expect(params.get('widthFrom')).toBe('1200')
    expect(params.get('described')).toBe('true')
    expect(params.get('status')).toBe('with_file,draft')
    expect(params.get('createdAtFrom')).not.toBeNull()
    expect(params.get('slotNames')).not.toBeNull()

    await expectChip(page, 'Text', TEXT)
    await expectChip(page, 'Min. šírka', '1200 px')
    await expectChip(page, 'Stav', 'Obsahuje súbor Koncept')
    await expectChip(page, 'Vytvorené od - do', '1 deň')
    await expectChip(page, 'Názvy slotov', slotName)
    await expectChip(page, 'Popísaný', 'áno')
  })

  test('closing a chip drops its filter from the search', async () => {
    await pressFilterButton(page, '1200 px')
    expect((await submitFilter(page)).get('widthFrom')).toBe('1200')
    await expectChip(page, 'Min. šírka', '1200 px')

    await closeChip(page, 'Min. šírka', '1200 px')
    expect((await submitFilter(page)).get('widthFrom')).toBeNull()
    await expectNoChip(page, 'Min. šírka')
  })

  test('coming back to the list in the app shows the chips of the filter it searches with again', async () => {
    const { slotName } = await pickKeptFilter()

    const params = await returnInApp()
    expect(params.get('text'), 'the kept filter is searched with').toBe(TEXT)
    expect(params.get('described')).toBe('true')
    await expectChip(page, 'Text', TEXT)
    await expectChip(page, 'Stav', 'Obsahuje súbor Koncept')
    await expectChip(page, 'Vytvorené od - do', '1 deň')
    await expectChip(page, 'Názvy slotov', slotName)
    await expectChip(page, 'Popísaný', 'áno')
  })

  test('F5 starts over, without the filter and without its chips', async () => {
    await pickKeptFilter()

    const searched = page.waitForResponse((response) => isAssetListSearch(response.url()))
    await page.reload()
    const params = new URL((await searched).url()).searchParams
    expect(params.get('text')).toBeNull()
    expect(params.get('described')).toBeNull()
    // The list still searches with its defaults, but they have no chips.
    expect(params.get('visible')).toBe('true')
    expect(params.get('generatedBySystem')).toBe('false')
    await expect.poll(() => chipTexts(page)).toEqual([])
  })

  test('the colour swatch shows its chip', async () => {
    const hex = await pickColourSwatch(page, 'Červená')
    expect((await submitFilter(page)).get('closestMostDominantColor')).toBe(hex)
    await expectChip(page, 'Najdominantnejšia farba', 'Červená')
  })

  test('the "V podcastoch" button shows its chip and takes it away again', async () => {
    expect((await chooseAssetType(page, 'in-podcast')).get('inPodcast')).toBe('true')
    await expectChip(page, 'V podcastoch', 'áno')

    expect((await chooseAssetType(page, 'in-podcast')).get('inPodcast')).toBeNull()
    await expectNoChip(page, 'V podcastoch')
  })

  test('the chip picked in the drawer goes when the "V podcastoch" button clears the filter', async () => {
    await chooseFilterOption(page, 'V podcastoch', 'áno')
    expect((await submitFilter(page)).get('inPodcast')).toBe('true')
    await expectChip(page, 'V podcastoch', 'áno')

    expect((await chooseAssetType(page, 'in-podcast')).get('inPodcast')).toBeNull()
    await expectNoChip(page, 'V podcastoch')
  })
})
