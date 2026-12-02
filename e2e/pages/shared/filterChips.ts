import { type Locator, type Page, expect } from '@playwright/test'
import { exactTextMatch } from '@pages/shared/admin'
import { visibleCy } from '@pages/shared/crud'
import { waitForTableLoad } from '@pages/shared/datatable'
import { coreDamUrl } from '@pages/shared/urls'

/**
 * The bar of applied filters above a list (`.a-selected-filters`, one group per field: "Label:" and its chips).
 * Each filter widget writes its own chip, so a widget that does not write one for a value loaded from the address,
 * or restored from the filter store on an in-app return, leaves the list filtered without saying so.
 *
 * Only the users, permission group and log lists of the library keep their filter in the address
 * (`#field=value&_sort=key,order~`, the `~` ends it) and local storage. admin-dam's own lists keep it in memory only,
 * for an in-app return, and drop it on F5 (d278ace0: the ext system and licence are not part of the filter).
 */

export function chipGroup(page: Page, label: string): Locator {
  return page
    .locator('.a-selected-filters')
    .filter({ has: page.locator('.a-selected-filters__label').getByText(`${label}:`, { exact: true }) })
}

export function chip(page: Page, label: string, value: string): Locator {
  return chipGroup(page, label)
    .locator('.a-selected-filters__chip')
    .filter({ hasText: exactTextMatch(value) })
}

/** Each group as "Label: chip chip". */
export async function chipTexts(page: Page): Promise<string[]> {
  return page
    .locator('.a-selected-filters')
    .evaluateAll((groups) => groups.map((group) => (group as HTMLElement).innerText.replace(/\s+/g, ' ').trim()))
}

/** The field's group holds exactly this one chip. A failure prints the whole bar. */
export async function expectChip(page: Page, label: string, value: string): Promise<void> {
  await expect
    .poll(() => chipTexts(page), { message: `chip "${label}: ${value}"`, timeout: 10000 })
    .toContain(`${label}: ${value}`)
}

export async function expectNoChip(page: Page, label: string): Promise<void> {
  await expect
    .poll(async () => (await chipTexts(page)).filter((text) => text.startsWith(`${label}:`)), {
      message: `no "${label}" chip`,
    })
    .toEqual([])
}

/** Closing a chip only edits the filter; the list asks again on the next submit. */
export async function closeChip(page: Page, label: string, value: string): Promise<void> {
  await chip(page, label, value).locator('.v-chip__close').click()
  await expect(chip(page, label, value)).toHaveCount(0)
}

/** The filter's address part, decoded, without the `#`. */
export function filterHash(page: Page): string {
  return decodeURIComponent(new URL(page.url()).hash.replace(/^#/, ''))
}

const listCall = (endpoint: string) => (url: string) =>
  url.startsWith(coreDamUrl()) && url.includes(endpoint) && url.includes('limit=')

/** Runs `action` and returns the decoded url of the list request it causes. */
export async function listQuery(page: Page, endpoint: string, action: () => Promise<unknown>): Promise<string> {
  const isList = listCall(endpoint)
  const requested = page.waitForRequest((request) => isList(request.url()), { timeout: 30000 })
  const answered = page.waitForResponse((response) => isList(response.url()), { timeout: 30000 })
  await action()
  const url = decodeURIComponent((await requested).url())
  await answered
  await waitForTableLoad(page)
  return url
}

/** Opened from a blank page, so the app boots on that address as from a link or a bookmark. */
export async function openList(page: Page, address: string, endpoint: string): Promise<string> {
  await page.goto('about:blank')
  return listQuery(page, endpoint, () => page.goto(address))
}

export async function reloadList(page: Page, endpoint: string): Promise<string> {
  return listQuery(page, endpoint, () => page.reload())
}

export async function submitListFilter(page: Page, endpoint: string): Promise<string> {
  return listQuery(page, endpoint, () => visibleCy(page, 'filter-submit').click())
}

export async function resetListFilter(page: Page, endpoint: string): Promise<string> {
  return listQuery(page, endpoint, () => visibleCy(page, 'filter-reset').click())
}

/** Opens the advanced filters when the field is in them and they are closed. */
async function filterWidget(page: Page, selector: string, label: string): Promise<Locator> {
  const widget = page
    .locator(selector)
    .filter({ has: page.locator('label').getByText(label, { exact: true }) })
    .first()
  if (!(await widget.isVisible())) await visibleCy(page, 'filter-advanced').click()
  await expect(widget).toBeVisible()
  return widget
}

const menuOption = (page: Page, option: string): Locator =>
  page
    .locator('.v-overlay--active .v-list-item')
    .filter({ hasText: exactTextMatch(option) })
    .first()

/** A multi-select keeps its menu open and it would swallow the next click, so it is closed with Escape. */
async function chooseOption(page: Page, dataCy: string, label: string, option: string): Promise<void> {
  await (await filterWidget(page, `[data-cy="${dataCy}"]`, label)).click()
  await menuOption(page, option).click()
  if (await page.locator('.v-overlay--active .v-list').isVisible()) await page.keyboard.press('Escape')
  await expect(page.locator('.v-overlay--active .v-list')).toHaveCount(0)
}

/** A tri-state select: `Všetko` / `áno` / `nie`. */
export async function chooseBooleanFilter(page: Page, label: string, option: string): Promise<void> {
  await chooseOption(page, 'filter-boolean', label, option)
}

export async function chooseValueFilter(page: Page, label: string, option: string): Promise<void> {
  await chooseOption(page, 'filter-value', label, option)
}

/** A preset of a time interval, e.g. `1 deň`. */
export async function chooseTimeIntervalFilter(page: Page, label: string, option: string): Promise<void> {
  await chooseOption(page, 'filter-time-interval', label, option)
}

/** A remote autocomplete searches from two letters; `option` is the title it lists. */
export async function pickRemoteFilter(page: Page, label: string, search: string, option: string): Promise<void> {
  const input = (await filterWidget(page, '.v-autocomplete', label)).locator('input').first()
  await input.click()
  await input.fill(search)
  await expect(menuOption(page, option)).toBeVisible({ timeout: 15000 })
  await menuOption(page, option).click()
  if (await page.locator('.v-overlay--active .v-list').isVisible()) await page.keyboard.press('Escape')
}

/** Leaves the list and comes back through the sidebar, so the app keeps what it holds in memory. */
export async function returnThroughSidebar(
  page: Page,
  awayCy: string,
  backCy: string,
  endpoint: string
): Promise<string> {
  await visibleCy(page, awayCy).click()
  await expect(page.locator('.v-breadcrumbs-item__text').last()).toBeVisible()
  await waitForTableLoad(page)
  return listQuery(page, endpoint, () => visibleCy(page, backCy).click())
}
