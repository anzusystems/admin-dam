<script lang="ts" setup>
import { computed } from 'vue'
import { useDisplay } from 'vuetify'

import { useAssetListActions } from '@/domains/coreDam/asset/components/list/composables/assetListActions'
import AssetSearchInput from '@/domains/coreDam/asset/components/toolbar/AssetSearchInput.vue'
import { useMainWrapper } from '@/domains/system/composables/useMainWrapper'

const { filterData, fetchAssetList } = useAssetListActions()

const { mdAndUp } = useDisplay()
const { sidebarLeft } = useMainWrapper()

const term = computed<string | null>({
  get: () => (filterData.text as string | null) ?? null,
  set: (value) => {
    filterData.text = value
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
