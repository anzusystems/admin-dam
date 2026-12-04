<script lang="ts" setup>
import { AFilterString, AFilterWrapperSidebar } from '@anzusystems/common-admin'
import { useI18n } from 'vue-i18n'

import { useExternalProviderAssetListActions } from '@/domains/coreDam/externalProvider/composables/externalProviderAssetListActions'
import { useMainWrapper } from '@/domains/system/composables/useMainWrapper'

const { sidebarLeft } = useMainWrapper()

const { t } = useI18n()

const { filterConfig, fetchAssetList, resetAssetList } = useExternalProviderAssetListActions()

const submitFilter = () => {
  filterConfig.touched = false
  fetchAssetList()
}

const resetFilter = () => {
  resetAssetList()
  filterConfig.touched = false
}
</script>

<template>
  <VNavigationDrawer
    v-model="sidebarLeft"
    disable-resize-watcher
    mobile-breakpoint="md"
    :width="300"
  >
    <div class="v-expansion-panel-title px-2">
      {{ t('coreDam.asset.filterTitle') }}
    </div>
    <div class="pa-2">
      <AFilterWrapperSidebar @submit="submitFilter">
        <VRow>
          <VCol>
            <AFilterString name="term" />
          </VCol>
        </VRow>
      </AFilterWrapperSidebar>
    </div>
    <template #append>
      <div class="pa-2 d-flex align-center justify-center">
        <VBtn
          :color="filterConfig.touched ? 'success' : 'secondary'"
          class="mr-2"
          variant="flat"
          size="small"
          @click.stop="submitFilter"
        >
          {{ t('common.button.submitFilter') }}
        </VBtn>
        <VBtn
          :aria-label="t('common.button.resetFilter')"
          class="px-2"
          color="light"
          min-width="36px"
          variant="flat"
          size="small"
          @click.stop="resetFilter"
        >
          <VIcon icon="mdi-filter-remove-outline" />
          <VTooltip
            activator="parent"
            location="bottom"
          >
            {{ t('common.button.resetFilter') }}
          </VTooltip>
        </VBtn>
      </div>
    </template>
  </VNavigationDrawer>
</template>
