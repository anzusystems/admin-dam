<script lang="ts" setup>
import { AFilterWrapperSidebar, AFiltersSelected, FilterConfigKey, FilterDataKey } from '@anzusystems/common-admin'
import { provide, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import AssetListFilterForm from '@/domains/coreDam/asset/components/list/components/AssetListFilterForm.vue'
import { useAssetListActions } from '@/domains/coreDam/asset/components/list/composables/assetListActions'
import { useMainWrapper } from '@/domains/system/composables/useMainWrapper'

const { sidebarLeft } = useMainWrapper()

const { t } = useI18n()

const { filterData, filterConfig, fetchAssetList, resetAssetList } = useAssetListActions()

provide(FilterConfigKey, filterConfig)
provide(FilterDataKey, filterData)

const filterWrapper = ref<InstanceType<typeof AFilterWrapperSidebar> | null>(null)

const submitFilter = () => {
  filterConfig.touched = false
  fetchAssetList()
}

const resetFilter = () => {
  // clear filter values + selected-filter chips, then reset the list + refetch
  filterWrapper.value?.resetFilter()
  resetAssetList()
  filterConfig.touched = false
}
</script>

<template>
  <VNavigationDrawer
    v-model="sidebarLeft"
    class="asset-list-sidebar-filter"
    disable-resize-watcher
    mobile-breakpoint="md"
    :width="300"
  >
    <div class="v-expansion-panel-title px-2">
      {{ t('coreDam.asset.filterTitle') }}
    </div>
    <div class="pa-2">
      <AFilterWrapperSidebar
        ref="filterWrapper"
        @submit="submitFilter"
      >
        <AssetListFilterForm />
        <!-- Active-filter chips: rendered here (in the sidebar's provide scope where the selected map lives)
             and teleported under the toolbar into #asset-active-filters. -->
        <Teleport
          defer
          to="#asset-active-filters"
        >
          <AFiltersSelected />
        </Teleport>
      </AFilterWrapperSidebar>
    </div>
    <template #append>
      <div class="pa-2 d-flex align-center justify-center">
        <VBtn
          color="primary"
          class="mr-2"
          :variant="filterConfig.touched ? 'flat' : 'text'"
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

<style lang="scss">
// A classic scrollbar (Windows) appears once "Viac filtrov" opens and would narrow every field; its space is kept.
.asset-list-sidebar-filter .v-navigation-drawer__content {
  scrollbar-gutter: stable;
}
</style>
