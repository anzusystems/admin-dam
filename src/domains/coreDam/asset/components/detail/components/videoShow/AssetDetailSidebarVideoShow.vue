<script lang="ts" setup>
import { ADatatablePagination, DatatablePaginationKey, usePagination } from '@anzusystems/common-admin'
import type { DocId } from '@anzusystems/common-admin'
import { computed, onMounted, provide, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import AssetDetailSidebarActionsWrapper from '@/domains/coreDam/asset/components/detail/components/AssetDetailSidebarActionsWrapper.vue'
import VideoShowEpisodeListItem from '@/domains/coreDam/asset/components/detail/components/videoShow/VideoShowEpisodeListItem.vue'
import VideoShowEpisodeNewDialog from '@/domains/coreDam/asset/components/detail/components/videoShow/VideoShowEpisodeNewDialog.vue'
import { useAssetDetailStore } from '@/domains/coreDam/asset/store/assetDetailStore'
import { useCachedVideoShows } from '@/domains/coreDam/videoShow/composables/cachedVideoShow'
import { useFetchVideoShowEpisodeListByAsset } from '@/domains/coreDam/videoShowEpisode/api/videoShowEpisodeApi'
import { useVideoShowEpisodeWidgetFilter } from '@/domains/coreDam/videoShowEpisode/filter/VideoShowEpisodeFilter'
import type { VideoShowEpisode } from '@/domains/coreDam/videoShowEpisode/types/VideoShowEpisode'
import { ACL } from '@/domains/system/auth/auth'

const props = withDefaults(
  defineProps<{
    isActive: boolean
    dataCy?: string
    assetId: DocId
  }>(),
  {
    dataCy: undefined,
  }
)

const { t } = useI18n()
// Off for an asset being deleted.
const assetDetailStore = useAssetDetailStore()
const { pagination } = usePagination('position')
provide(DatatablePaginationKey, pagination)
const { filterConfig, filterData } = useVideoShowEpisodeWidgetFilter()

const showPagination = computed(
  () => !(pagination.value.page === 1 && pagination.value.currentViewCount < pagination.value.rowsPerPage)
)

const { execute } = useFetchVideoShowEpisodeListByAsset()

const listItems = ref<VideoShowEpisode[]>([])
const loading = ref(false)

const dialogNew = ref(false)

const reloadList = () => {
  getList()
}

const addNew = async () => {
  dialogNew.value = true
}

const { addToCachedVideoShows, fetchCachedVideoShows } = useCachedVideoShows()

const getList = async () => {
  loading.value = true
  const items = await execute(pagination, filterData, filterConfig, { urlParams: { assetId: props.assetId } })
  addToCachedVideoShows(items.map((item) => item.videoShow))
  fetchCachedVideoShows()
  listItems.value = items
  loading.value = false
}

onMounted(async () => {
  await getList()
})
</script>

<template>
  <AssetDetailSidebarActionsWrapper v-if="isActive">
    <Acl :permission="[ACL.DAM_VIDEO_SHOW_EPISODE_CREATE, ACL.DAM_ASSET_UPDATE]">
      <ABtnPrimary
        data-cy="button-add-new-vs-episode"
        :disabled="assetDetailStore.isDeleting"
        @click.stop="addNew"
      >
        {{ t('coreDam.videoShowEpisode.common.addAssetToNewVideoShowEpisode') }}
      </ABtnPrimary>
    </Acl>
  </AssetDetailSidebarActionsWrapper>
  <div
    v-if="loading"
    class="d-flex w-100 h-100 justify-center align-center pa-2"
  >
    <VProgressCircular
      indeterminate
      color="primary"
    />
  </div>
  <div
    v-else-if="listItems.length === 0"
    class="pa-4 text-body-small"
  >
    {{ t('coreDam.videoShowEpisode.common.noEntries') }}
  </div>
  <div v-else>
    <VideoShowEpisodeListItem
      v-for="item in listItems"
      :key="item.id"
      :item="item"
    />
    <ADatatablePagination
      v-if="showPagination"
      hide-records-per-page
      @change="getList"
    />
  </div>
  <VideoShowEpisodeNewDialog
    v-model="dialogNew"
    :asset-id="assetId"
    @reload-list="reloadList"
  />
</template>
