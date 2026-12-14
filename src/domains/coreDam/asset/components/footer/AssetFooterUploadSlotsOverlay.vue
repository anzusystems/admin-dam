<script setup lang="ts">
import { ADamUploadQueueStopButton, isOneOf, useTheme } from '@anzusystems/common-admin'
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AssetQueueUploadList from '@/domains/coreDam/asset/components/queue/AssetQueueUploadList.vue'
import { FooterViewUpload, useAssetFooterUploadView } from '@/domains/coreDam/asset/composables/assetFooterUpload'
import { useAssetFooterUploadSlotsView } from '@/domains/coreDam/asset/composables/assetFooterUploadSlots'
import { useUploadQueuesStore } from '@/domains/coreDam/asset/store/uploadQueuesStore'
import { rowFinishedAnyway } from '@/domains/coreDam/shared/services/upload/rowFinishedAnyway'
import { QUEUE_ID_UPLOAD_SLOTS } from '@/domains/coreDam/shared/services/upload/uploadQueueIds'

const { t } = useI18n()

const { toolbarColor } = useTheme()

const { footerViewUpload } = useAssetFooterUploadView()
const {
  footerViewUploadSlots,
  showCompactUpload,
  setCompactUpload,
  showMinimalUpload,
  setMinimalUpload,
  autoShowUpload,
  hideUpload,
} = useAssetFooterUploadSlotsView()
const uploadQueuesStore = useUploadQueuesStore()

const queueTotalCount = computed(() => uploadQueuesStore.getQueueTotalCount(QUEUE_ID_UPLOAD_SLOTS))
const queueProcessedCount = computed(() => uploadQueuesStore.getQueueProcessedCount(QUEUE_ID_UPLOAD_SLOTS))

watch(queueTotalCount, (newValue, oldValue) => {
  if (newValue !== oldValue && newValue > 0) {
    autoShowUpload()
  }
})

const onStopConfirm = () => {
  uploadQueuesStore.stopUpload(QUEUE_ID_UPLOAD_SLOTS)
  hideUpload()
}

const isUploading = computed(() => queueTotalCount.value > queueProcessedCount.value)

const someProcessing = computed(() => uploadQueuesStore.getQueueItems(QUEUE_ID_UPLOAD_SLOTS).some(rowFinishedAnyway))

const classComputed = computed(() => {
  const classes = []
  classes.push('asset-upload-overlay--' + footerViewUploadSlots.value)
  if (isOneOf(footerViewUpload.value, [FooterViewUpload.Minimal, FooterViewUpload.Compact])) {
    classes.push('asset-upload-overlay--second')
  }
  return classes.join(' ')
})
</script>

<template>
  <div
    class="asset-upload-overlay"
    :class="classComputed"
  >
    <div class="d-flex w-100 h-100 flex-column">
      <VToolbar
        class="w-100"
        :color="toolbarColor"
        density="compact"
        :height="48"
      >
        <div class="d-flex px-2">
          <div class="d-flex align-center">
            <div
              v-if="isUploading"
              class="text-body-small d-flex align-center font-weight-bold"
            >
              {{ t('coreDam.asset.upload.title') }}
            </div>
            <div
              v-else
              class="text-body-small d-flex align-center text-green-darken-3 font-weight-bold"
            >
              {{ t('coreDam.asset.upload.titleDone') }}
            </div>
          </div>
        </div>
        <VSpacer />
        <div class="d-flex align-center pr-1">
          <div
            v-if="isUploading"
            class="text-body-small mr-2 d-flex align-center"
          >
            <VProgressCircular
              indeterminate
              color="primary"
              size="16"
              width="2"
              class="mr-1"
            />
            <div>{{ queueProcessedCount + 1 }}/{{ queueTotalCount }}</div>
          </div>
          <VBtn
            v-show="showMinimalUpload"
            :aria-label="t('common.system.modal.hide')"
            icon
            variant="flat"
            :height="26"
            :width="26"
            rounded="circle"
            class="mr-1"
            @click.stop="setMinimalUpload"
          >
            <VIcon icon="mdi-chevron-down" />
            <VTooltip
              activator="parent"
              location="bottom"
            >
              {{ t('common.system.modal.hide') }}
            </VTooltip>
          </VBtn>
          <VBtn
            v-show="showCompactUpload"
            :aria-label="t('common.system.modal.show')"
            icon
            variant="flat"
            :height="26"
            :width="26"
            rounded="circle"
            class="mr-1"
            @click.stop="setCompactUpload"
          >
            <VIcon icon="mdi-chevron-up" />
            <VTooltip
              activator="parent"
              location="bottom"
            >
              {{ t('common.system.modal.show') }}
            </VTooltip>
          </VBtn>
          <ADamUploadQueueStopButton
            :is-uploading="isUploading"
            :processing="someProcessing"
            @confirm="onStopConfirm"
          />
        </div>
      </VToolbar>
      <VToolbar
        class="w-100"
        :color="toolbarColor"
        density="compact"
        :height="48"
      >
        <div class="ml-2 text-body-small">
          {{ t('coreDam.asset.upload.slotsUploadOverlayTitle') }}
        </div>
        <VSpacer />
        <div class="d-flex">
          <VBtn
            v-show="!isUploading"
            color="primary"
            variant="flat"
            :height="26"
            class="mr-2"
            @click.stop="onStopConfirm"
          >
            {{ t('coreDam.asset.upload.clear') }}
          </VBtn>
        </div>
      </VToolbar>
      <div class="asset-upload-overlay__content pa-2">
        <AssetQueueUploadList :queue-id="QUEUE_ID_UPLOAD_SLOTS" />
      </div>
    </div>
  </div>
</template>
