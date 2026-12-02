import { createFilter, createFilterStore } from '@anzusystems/common-admin'
import type { MakeFilterOption } from '@anzusystems/common-admin'

import { ENTITY } from '@/domains/coreDam/videoShowEpisode/api/videoShowEpisodeApi'
import { SYSTEM_CORE_DAM } from '@/shared/systems'

const filterFieldsList = [
  { name: 'id' as const, default: null, type: 'string' },
  {
    name: 'title' as const,
    apiName: 'texts.title',
    default: null,
    type: 'string',
    variant: 'startsWith',
    render: { skip: true },
  },
  {
    name: 'webPublicExportEnabled' as const,
    apiName: 'flags.webPublicExportEnabled',
    default: null,
    type: 'boolean',
  },
  {
    name: 'mobilePublicExportEnabled' as const,
    apiName: 'flags.mobilePublicExportEnabled',
    default: null,
    type: 'boolean',
  },
] satisfies readonly MakeFilterOption[]

const listFiltersStore = createFilterStore(filterFieldsList)

export function useVideoShowEpisodeListFilter() {
  return createFilter(filterFieldsList, listFiltersStore, {
    system: SYSTEM_CORE_DAM,
    subject: ENTITY,
  })
}

// Its own store: the episodes of an asset's detail must not take the episode list's filter.
export function useVideoShowEpisodeWidgetFilter() {
  return createFilter(filterFieldsList, createFilterStore(filterFieldsList), {
    system: SYSTEM_CORE_DAM,
    subject: ENTITY,
  })
}
