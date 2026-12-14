<script lang="ts" setup>
import type { UploadQueueItem, UploadQueueItemStatusType } from '@anzusystems/common-admin'
import {
  AssetFileFailReason,
  UploadQueueItemStatus,
  useDamAssetFileFailReason,
  useRemainingTime,
} from '@anzusystems/common-admin'
import { computed, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { rowCancelable, rowFinishSent } from '@/domains/coreDam/shared/services/upload/rowCancel'

const props = withDefaults(
  defineProps<{
    index: number
    item: UploadQueueItem
    queueId: string
  }>(),
  {}
)

const emit = defineEmits<{
  cancelItem: [data: { index: number; item: UploadQueueItem; queueId: string }]
  removeItem: [data: { item: UploadQueueItem; queueId: string }]
}>()

const { t } = useI18n()
const { getAssetFileFailReasonOption } = useDamAssetFileFailReason()

/* This row has no chip or room for a message, so the failure reason or fallback message goes on the icon title. */
const errorTitle = computed(() => {
  if (props.item.error.assetFileFailReason !== AssetFileFailReason.None) {
    return getAssetFileFailReasonOption(props.item.error.assetFileFailReason)?.title ?? ''
  }

  return props.item.error.message
})

const loading = computed(() =>
  (
    [
      UploadQueueItemStatus.Waiting,
      UploadQueueItemStatus.Uploading,
      UploadQueueItemStatus.Loading,
      UploadQueueItemStatus.Processing,
    ] as unknown as UploadQueueItemStatusType
  ).includes(props.item.status)
)

const loadingProgress = computed(() => props.item.progress.progressPercent)

const cancelItem = () => {
  emit('cancelItem', { index: props.index, item: props.item, queueId: props.queueId })
}

const showCancel = computed(() => rowCancelable(props.item))

/*
 * The row covers the slot for every status except `Uploaded`, so one that cannot be cancelled can be removed, as in the
 * library: a failed row at once, one under way 20 s after its last change of status, never while its finish request
 * is on its way. Removing takes the row out of the queue only. The DAM still finishes a file it has (#88055).
 * One button fits over the icon: Cancel while it can still stop the upload, which also takes the row out.
 */
const REMOVE_AFTER_SECONDS = 20
const removeDue = ref(false)
let removeTimer: ReturnType<typeof setTimeout> | undefined
watch(
  () => props.item.status,
  (status) => {
    clearTimeout(removeTimer)
    removeTimer = undefined
    removeDue.value = false
    if (status !== UploadQueueItemStatus.Uploading && status !== UploadQueueItemStatus.Processing) return
    removeTimer = setTimeout(() => {
      removeDue.value = true
    }, REMOVE_AFTER_SECONDS * 1000)
  },
  { immediate: true }
)
onUnmounted(() => clearTimeout(removeTimer))

const showRemove = computed(() => {
  if (showCancel.value) return false
  if (props.item.status === UploadQueueItemStatus.Failed) return true

  return removeDue.value && !rowFinishSent(props.item)
})

const removeItem = () => {
  emit('removeItem', { item: props.item, queueId: props.queueId })
}

const { remainingTimeShort } = useRemainingTime()
</script>

<template>
  <div class="dam-upload-queue__item">
    <div class="dam-upload-queue__item-card">
      <div class="d-flex align-center w-100">
        <div class="position-relative pr-1">
          <div
            class="dam-upload-queue__item-status align-center justify-center"
            :class="{ 'dam-upload-queue__item-status--permanent': !showCancel && !showRemove }"
            :title="errorTitle"
          >
            <!--
              Error first: an item that gave up waiting keeps its status, so the spinner would otherwise hide the error.
            -->
            <VIcon
              v-if="item.error.hasError"
              icon="mdi-alert"
              color="error"
              :size="16"
            />
            <VProgressCircular
              v-else-if="loading"
              color="primary"
              :indeterminate="loadingProgress === null"
              :size="16"
              :width="3"
              :model-value="loadingProgress ? loadingProgress : undefined"
            />
            <VIcon
              v-else-if="item.isDuplicate"
              icon="mdi-alert"
              color="warning"
              data-cy="icon-duplicate"
              :size="16"
            />
            <VIcon
              v-else
              icon="mdi-check"
              color="success"
              :size="16"
            />
          </div>
          <VBtn
            v-if="showCancel"
            :aria-label="t('common.button.cancel')"
            icon
            variant="text"
            :width="16"
            :height="16"
            class="dam-upload-queue__item-remove"
            @click.stop="cancelItem"
          >
            <VIcon
              icon="mdi-close-circle-outline"
              :size="16"
            />
            <VTooltip
              activator="parent"
              location="bottom"
            >
              {{ t('common.button.cancel') }}
            </VTooltip>
          </VBtn>
          <VBtn
            v-else-if="showRemove"
            :aria-label="t('coreDam.asset.queueItem.removeFromQueue')"
            icon
            variant="text"
            :width="16"
            :height="16"
            class="dam-upload-queue__item-remove"
            @click.stop="removeItem"
          >
            <VIcon
              icon="mdi-trash-can-outline"
              :size="16"
            />
            <VTooltip
              activator="parent"
              location="bottom"
            >
              {{ t('coreDam.asset.queueItem.removeFromQueue') }}
            </VTooltip>
          </VBtn>
        </div>
        <div class="text-body-small text-truncate">
          {{ item.displayTitle || t('coreDam.asset.list.noTitle') }}
          <VTooltip
            v-if="item.displayTitle"
            activator="parent"
            location="bottom"
          >
            {{ item.displayTitle }}
          </VTooltip>
        </div>
        <div
          v-if="item.progress.remainingTime && item.progress.remainingTime > 0"
          class="ml-auto text-body-small font-weight-bold text-no-wrap"
        >
          {{ remainingTimeShort(item.progress.remainingTime) }}
        </div>
      </div>
    </div>
  </div>
</template>
