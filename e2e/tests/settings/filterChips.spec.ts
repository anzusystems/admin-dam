import { test, expect, type Page } from '@playwright/test'
import { prepareUser } from '@pages/shared/login'
import { ADMIN_SUITE, CORE_DAM_API } from '@pages/shared/constants'
import { coreDamUrl } from '@pages/shared/urls'
import { filterInput } from '@pages/shared/admin'
import {
  chooseBooleanFilter,
  chooseTimeIntervalFilter,
  chooseValueFilter,
  closeChip,
  expectChip,
  expectNoChip,
  filterHash,
  openList,
  pickRemoteFilter,
  reloadList,
  resetListFilter,
  returnThroughSidebar,
  submitListFilter,
} from '@pages/shared/filterChips'

/**
 * An applied filter shows its chip also when the user did not pick the value just now (#87746): a link or bookmark,
 * F5, or coming back to a list that keeps its filter in memory. One field per kind of filter widget.
 * The users, permission group and log lists of the library keep the filter in the address and local storage;
 * admin-dam's own lists keep it in memory only and forget it on F5 (d278ace0), so they are left and entered again.
 */

const USERS = '/adm/users'
const LOGS = '/log/'
const AUTHORS = '/author/ext-system/'
const JOBS = '/job'
const LICENCES = '/asset-licence'
const KEYWORDS = '/keyword/ext-system/'

let page: Page
let user: { id: number; email: string; lastName: string }
let group: { id: number; title: string }
let extSystem: { id: number; name: string; slug: string }

interface AddressCase {
  kind: string
  list: string
  endpoint: string
  field: string
  value: () => string
  label: string
  chip: () => string
  query: () => string
}

const ADDRESS_CASES: AddressCase[] = [
  {
    kind: 'tri-state select',
    list: '/users',
    endpoint: USERS,
    field: 'enabled',
    value: () => 'true&_sort=createdAt,desc',
    label: 'Povolený',
    chip: () => 'áno',
    query: () => 'filter_eq[enabled]=1',
  },
  {
    kind: 'number field',
    list: '/users',
    endpoint: USERS,
    field: 'id',
    value: () => String(user.id),
    label: 'ID',
    chip: () => String(user.id),
    query: () => `filter_eq[id]=${user.id}`,
  },
  {
    kind: 'quick search field',
    list: '/users',
    endpoint: USERS,
    field: 'email',
    value: () => user.email,
    label: 'E-mail',
    chip: () => user.email,
    query: () => `filter_startsWith[email]=${user.email}`,
  },
  {
    kind: 'text field admin-dam adds',
    list: '/users',
    endpoint: USERS,
    field: 'lastName',
    value: () => user.lastName,
    label: 'Priezvisko',
    chip: () => user.lastName,
    query: () => `filter_startsWith[person.lastName]=${user.lastName}`,
  },
  {
    kind: 'permission group autocomplete',
    list: '/users',
    endpoint: USERS,
    field: 'permissionGroups',
    value: () => String(group.id),
    label: 'Skupiny oprávnení',
    chip: () => group.title,
    query: () => `filter_memberOf[permissionGroups]=${group.id}`,
  },
  {
    kind: 'option select',
    list: '/logs/dam/app',
    endpoint: LOGS,
    field: 'levelName',
    value: () => 'ERROR',
    label: 'Úroveň',
    chip: () => 'ERROR',
    query: () => 'filter_in[levelName]=ERROR',
  },
  {
    kind: 'text field holding several values',
    list: '/logs/dam/audit',
    endpoint: LOGS,
    field: 'resourceIds',
    value: () => String(user.id),
    label: 'ID entity',
    chip: () => String(user.id),
    query: () => `filter_in[context.resourceIds]=${user.id}`,
  },
]

// Not serial: every test opens its list afresh, so one missing chip does not skip the others.
test.describe(`${ADMIN_SUITE} - Filter chips`, () => {
  test.beforeAll(async ({ browser }) => {
    const ctx = await browser.newContext()
    page = await ctx.newPage()
    await prepareUser(page)

    const users = await page.request.get(`${coreDamUrl()}/api/adm/users?limit=50&offset=0&order[id]=desc`)
    expect(users.status(), 'users').toBe(200)
    const found = ((await users.json()).data as { id: number; email: string; person?: { lastName?: string } }[]).find(
      (item) => (item.person?.lastName ?? '').length >= 3
    )
    expect(found, 'a user with a last name').toBeDefined()
    user = { id: found!.id, email: found!.email.slice(0, 4), lastName: found!.person!.lastName!.slice(0, 3) }

    const groups = await page.request.get(`${CORE_DAM_API}/permission-group?limit=1&offset=0&order[id]=asc`)
    expect(groups.status(), 'permission groups').toBe(200)
    group = (await groups.json()).data[0]

    const extSystems = await page.request.get(`${CORE_DAM_API}/ext-system?limit=1&offset=0&order[id]=asc`)
    expect(extSystems.status(), 'ext systems').toBe(200)
    extSystem = (await extSystems.json()).data[0]
  })

  test.afterAll(async () => {
    await page.context().close()
  })

  for (const item of ADDRESS_CASES) {
    test(`${item.list}, ${item.kind}: a link shows the chip, F5 keeps it, closing it drops the filter`, async () => {
      const loaded = await openList(page, `${item.list}#${item.field}=${item.value()}~`, item.endpoint)
      expect(loaded).toContain(item.query())
      await expectChip(page, item.label, item.chip())

      expect(await reloadList(page, item.endpoint)).toContain(item.query())
      await expectChip(page, item.label, item.chip())

      await closeChip(page, item.label, item.chip())
      expect(await submitListFilter(page, item.endpoint)).not.toContain(item.query())
      expect(filterHash(page)).not.toContain(`${item.field}=`)
      await expectNoChip(page, item.label)
    })
  }

  test('/users: a value picked and submitted keeps its chip over F5', async () => {
    await openList(page, '/users', USERS)
    await resetListFilter(page, USERS)
    await chooseBooleanFilter(page, 'Povolený', 'áno')
    expect(await submitListFilter(page, USERS)).toContain('filter_eq[enabled]=1')
    await expectChip(page, 'Povolený', 'áno')
    expect(filterHash(page)).toContain('enabled=true')

    expect(await reloadList(page, USERS)).toContain('filter_eq[enabled]=1')
    await expectChip(page, 'Povolený', 'áno')
    await resetListFilter(page, USERS)
  })

  test('/keywords keeps no filter over F5 or a link, and so shows no chip either', async () => {
    expect(await openList(page, '/keywords#text=zz~', KEYWORDS)).not.toContain('text=zz')
    await expectNoChip(page, 'Text')

    await openList(page, '/keywords', KEYWORDS)
    await filterInput(page, 'Text').fill('zz')
    expect(await submitListFilter(page, KEYWORDS)).toContain('text=zz')
    await expectChip(page, 'Text', 'zz')
    expect(filterHash(page)).toBe('')

    expect(await reloadList(page, KEYWORDS)).not.toContain('text=zz')
    await expectNoChip(page, 'Text')
  })

  interface ReturnCase {
    kind: string
    list: string
    endpoint: string
    backCy: string
    label: string
    chip: () => string
    query: () => string
    pick: () => Promise<void>
  }

  const RETURN_CASES: ReturnCase[] = [
    {
      kind: 'tri-state select',
      list: '/authors',
      endpoint: AUTHORS,
      backCy: 'author-settings',
      label: 'Skontrolovaný',
      chip: () => 'áno',
      query: () => 'reviewed=true',
      pick: () => chooseBooleanFilter(page, 'Skontrolovaný', 'áno'),
    },
    {
      kind: 'option select',
      list: '/jobs',
      endpoint: JOBS,
      backCy: 'job-settings',
      label: 'Stav',
      chip: () => 'Hotovo',
      query: () => 'filter_in[status]=done',
      pick: () => chooseValueFilter(page, 'Stav', 'Hotovo'),
    },
    {
      kind: 'time interval',
      list: '/jobs',
      endpoint: JOBS,
      backCy: 'job-settings',
      label: 'Začiatok od - do',
      chip: () => '1 deň',
      query: () => 'filter_gte[startedAt]=',
      pick: () => chooseTimeIntervalFilter(page, 'Začiatok od - do', '1 deň'),
    },
    {
      kind: 'ext system autocomplete',
      list: '/asset-licences',
      endpoint: LICENCES,
      backCy: 'asset-licence-settings',
      label: 'Externý systém',
      chip: () => extSystem.slug,
      query: () => `filter_eq[extSystem]=${extSystem.id}`,
      pick: () => pickRemoteFilter(page, 'Externý systém', extSystem.name, extSystem.slug),
    },
  ]

  for (const item of RETURN_CASES) {
    test(`${item.list}, ${item.kind}: the chip comes back with the filter when the list is entered again`, async () => {
      await openList(page, item.list, item.endpoint)
      await resetListFilter(page, item.endpoint)
      await item.pick()
      expect(await submitListFilter(page, item.endpoint)).toContain(item.query())
      await expectChip(page, item.label, item.chip())

      const back = await returnThroughSidebar(page, 'keyword-settings', item.backCy, item.endpoint)
      expect(back, 'the list is entered with the filter it kept').toContain(item.query())
      await expectChip(page, item.label, item.chip())

      await closeChip(page, item.label, item.chip())
      expect(await submitListFilter(page, item.endpoint)).not.toContain(item.query())
    })
  }
})
