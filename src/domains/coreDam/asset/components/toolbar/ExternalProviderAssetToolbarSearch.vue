<script lang="ts" setup>
import { computed } from 'vue'
import { useDisplay } from 'vuetify'

import AssetSearchInput from '@/domains/coreDam/asset/components/toolbar/AssetSearchInput.vue'
import { useExternalProviderAssetListActions } from '@/domains/coreDam/externalProvider/composables/externalProviderAssetListActions'
import { useMainWrapper } from '@/domains/system/composables/useMainWrapper'

const { filterData, fetchAssetList } = useExternalProviderAssetListActions()

const { mdAndUp } = useDisplay()
const { sidebarLeft } = useMainWrapper()

const term = computed<string | null>({
  get: () => (filterData.term as string | null) ?? null,
  set: (value) => {
    filterData.term = value
  },
})

// Most people do not know the filter is there, so a search shows it. Below md it would cover the results.
const submitFilter = () => {
  if (mdAndUp.value) sidebarLeft.value = true
  fetchAssetList()
}
</script>

<template>
  <VForm
    name="search"
    @submit.prevent="submitFilter"
  >
    <AssetSearchInput
      v-model="term"
      @submit="submitFilter"
    />
  </VForm>
</template>
