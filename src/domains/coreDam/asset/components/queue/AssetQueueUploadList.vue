<script setup lang="ts">
import type { UploadQueueItem } from '@anzusystems/common-admin'
import { computed } from 'vue'

import AssetQueueItemList from '@/domains/coreDam/asset/components/queue/AssetQueueItemList.vue'
import { useUploadQueuesStore } from '@/domains/coreDam/asset/store/uploadQueuesStore'
import { QUEUE_ID_UPLOAD_GLOBAL } from '@/domains/coreDam/shared/services/upload/uploadQueueIds'

const props = withDefaults(
  defineProps<{
    queueId?: string
  }>(),
  {
    queueId: QUEUE_ID_UPLOAD_GLOBAL,
  }
)

const uploadQueuesStore = useUploadQueuesStore()

const list = computed(() => uploadQueuesStore.getQueueItems(props.queueId))

const cancelItem = (data: { index: number; item: UploadQueueItem; queueId: string }) => {
  uploadQueuesStore.stopItemUpload(data.queueId, data.item)
}

const removeItem = (data: { item: UploadQueueItem; queueId: string }) => {
  uploadQueuesStore.removeItem(data.queueId, data.item)
}
</script>

<template>
  <div class="dam-upload-queue dam-upload-queue--list w-100 h-100 d-block">
    <AssetQueueItemList
      v-for="(item, index) in list"
      :key="item.key"
      :index="index"
      :item="item"
      :queue-id="queueId"
      @cancel-item="cancelItem"
      @remove-item="removeItem"
    />
  </div>
</template>
