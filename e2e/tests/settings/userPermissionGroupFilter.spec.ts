import { test, expect } from '@playwright/test'
import { prepareUser } from '@pages/shared/login'
import { ADMIN_SUITE } from '@pages/shared/constants'
import { columnValues, datatable, waitForTableLoad } from '@pages/shared/datatable'
import { coreDamUrl } from '@pages/shared/urls'

/**
 * The user list filtered by a permission group shows that group's members only. 2.5.0 listed users from
 * `/adm/v1/anzu-user`, which read `filter_custom[permissionGroups]`; 3.0 lists them from `/adm/users`, which answers
 * the same question with `filter_memberOf[permissionGroups]` and ignores the `custom` one, so the filter showed every
 * user. The group and its members are read from the API, so the spec follows the environment's data.
 */
interface UserRow {
  id: number
  permissionGroups?: (number | string)[]
}

test.describe(`${ADMIN_SUITE} - User list permission group filter`, () => {
  test.beforeEach(async ({ page }) => {
    await prepareUser(page)
  })

  test('shows only the members of the picked permission group', async ({ page }) => {
    const users = async (query: string): Promise<UserRow[]> => {
      const response = await page.request.get(`${coreDamUrl()}/api/adm/users?limit=100&offset=0&${query}`)
      expect(response.status(), `users ${query}`).toBe(200)
      return ((await response.json()).data ?? []) as UserRow[]
    }

    const everyone = await users('order[id]=desc')
    // The smallest group with members, so the filter has something to leave out.
    const groupsResponse = await page.request.get(`${coreDamUrl()}/api/adm/v1/permission-group?limit=100&offset=0`)
    expect(groupsResponse.status(), 'permission groups').toBe(200)
    const groupIds = (((await groupsResponse.json()).data ?? []) as { id: number }[]).map((item) => item.id)
    let group: number | undefined
    let members: UserRow[] = []
    for (const id of groupIds) {
      const candidate = await users(`filter_memberOf[permissionGroups]=${id}`)
      if (candidate.length > 0 && candidate.length < everyone.length && (!group || candidate.length < members.length)) {
        group = id
        members = candidate
      }
    }
    test.skip(group === undefined, 'no permission group holds some users but not all')
    const memberIds = new Set(members.map((user) => String(user.id)))

    const listUrl = `${coreDamUrl()}/api/adm/users?`
    const requested = page.waitForRequest((request) => request.url().startsWith(listUrl), { timeout: 30000 })
    await page.goto(`/users#permissionGroups=${group}&_sort=id,desc~`)
    const query = decodeURIComponent((await requested).url())
    await waitForTableLoad(page)

    expect(query).toContain(`filter_memberOf[permissionGroups]=${group}`)
    expect(query).not.toContain('filter_custom')

    const shownIds = (await columnValues(page, 0)).map((id) => id.trim())
    expect(
      shownIds.filter((id) => !memberIds.has(id)),
      'users outside the group'
    ).toEqual([])
    expect(shownIds.length).toBe(Math.min(memberIds.size, 25))

    // The list is an infinite one: its `totalCount` is the look-ahead `limit + offset + 1` (26) for any non-empty
    // page, so the footer must count from `hasNextPage`, not from it.
    if (memberIds.size <= 25) {
      const table = datatable(page, '/users')
      expect((await table.summary()).replace(/\s+/g, ' ').trim()).toBe(`1 - ${memberIds.size} od ${memberIds.size}`)
      await expect(table.paginatorButton('next')).toBeDisabled()
      await expect(table.paginatorButton('last')).toBeDisabled()
    }
  })
})
