import { test, expect, type Response } from '@playwright/test'
import { prepareUser } from '@pages/shared/login'
import { exactTextMatch } from '@pages/shared/admin'
import { ADMIN_SUITE } from '@pages/shared/constants'
import { datatable, ORDERING, waitForTableLoad } from '@pages/shared/datatable'
import { coreDamUrl } from '@pages/shared/urls'

/**
 * The user list sorts by `createdAt`, as 2.5.0 did. 3.0 draws it with the library's shared list, which sorted by `id`,
 * and dam ids come from the SSO, not in creation order, so `Najnovšie` did not show the newest users first.
 */
test.describe(`${ADMIN_SUITE} - User list ordering`, () => {
  test.beforeEach(async ({ page }) => {
    await prepareUser(page)
  })

  test('sorts by createdAt, newest first by default', async ({ page }) => {
    const listUrl = `${coreDamUrl()}/api/adm/users?`
    const isListCall = (url: string): boolean => url.startsWith(listUrl)
    const load = async (action: () => Promise<unknown>): Promise<{ query: string; createdAt: string[] }> => {
      const requested = page.waitForRequest((request) => isListCall(request.url()), { timeout: 30000 })
      const answered = page.waitForResponse((response) => isListCall(response.url()), { timeout: 30000 })
      await action()
      const query = decodeURIComponent((await requested).url())
      const response: Response = await answered
      expect(response.status(), query).toBe(200)
      await waitForTableLoad(page)
      const rows = ((await response.json()).data ?? []) as { createdAt: string }[]
      return { query, createdAt: rows.map((row) => row.createdAt) }
    }
    const table = datatable(page, '/users')

    const newest = await load(() => page.goto('/users'))
    expect(newest.query).toContain('order[createdAt]=desc')
    expect(newest.query).not.toContain('order[id]')
    expect(newest.createdAt, 'newest first').toEqual([...newest.createdAt].sort().reverse())
    await expect(table.orderingButton()).toContainText(ORDERING.newest)

    await table.orderingButton().click()
    const oldest = await load(() =>
      page
        .locator('.v-overlay--active .v-list-item')
        .filter({ hasText: exactTextMatch(ORDERING.oldest) })
        .click()
    )
    expect(oldest.query).toContain('order[createdAt]=asc')
    expect(oldest.createdAt, 'oldest first').toEqual([...oldest.createdAt].sort())
    await expect(table.orderingButton()).toContainText(ORDERING.oldest)
  })
})
