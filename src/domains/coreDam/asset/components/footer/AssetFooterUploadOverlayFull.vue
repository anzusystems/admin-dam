<script setup lang="ts">
import { ADamUploadQueueStopButton, useAlerts, useTheme } from '@anzusystems/common-admin'
import { useVuelidate } from '@vuelidate/core'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDisplay } from 'vuetify'

import { bulkUpdateAssetsMetadata, hasMetadataToSave } from '@/domains/coreDam/asset/api/assetApi'
import AssetUpload from '@/domains/coreDam/asset/components/AssetUpload.vue'
import { useAssetListActions } from '@/domains/coreDam/asset/components/list/composables/assetListActions'
import AssetQueueEditable from '@/domains/coreDam/asset/components/queue/AssetQueueEditable.vue'
import { MASS_OPERATIONS_FROM } from '@/domains/coreDam/asset/components/queue/massOperations'
import { useAssetFooterBulkSave } from '@/domains/coreDam/asset/composables/assetFooterBulkSave'
import { useAssetFooterUploadView } from '@/domains/coreDam/asset/composables/assetFooterUpload'
import { metadataSaveFailed } from '@/domains/coreDam/asset/composables/metadataSaveFailed'
import { useUploadQueuesStore } from '@/domains/coreDam/asset/store/uploadQueuesStore'
import { rowFinishedAnyway } from '@/domains/coreDam/shared/services/upload/rowFinishedAnyway'
import { QUEUE_ID_UPLOAD_GLOBAL } from '@/domains/coreDam/shared/services/upload/uploadQueueIds'
import { ACL } from '@/domains/system/auth/auth'

const { t } = useI18n()

const { toolbarColor } = useTheme()

const saveButtonLoading = ref(false)
const saveAndCloseButtonLoading = ref(false)

const { fetchAssetList } = useAssetListActions()

const { footerViewUpload, showMinimalUpload, setMinimalUpload, autoShowUpload, hideUpload } = useAssetFooterUploadView()
const uploadQueuesStore = useUploadQueuesStore()

const queueTotalCount = computed(() => uploadQueuesStore.getQueueTotalCount(QUEUE_ID_UPLOAD_GLOBAL))
const queueProcessedCount = computed(() => uploadQueuesStore.getQueueProcessedCount(QUEUE_ID_UPLOAD_GLOBAL))

watch(queueTotalCount, (newValue, oldValue) => {
  if (newValue !== oldValue && newValue > 0) {
    autoShowUpload()
  }
})

const { mobile } = useDisplay()
const massOperations = ref(!mobile.value)

const list = computed(() => uploadQueuesStore.getQueueItems(QUEUE_ID_UPLOAD_GLOBAL))

const isUploading = computed(() => queueTotalCount.value > queueProcessedCount.value)

const isFinished = computed(() => queueTotalCount.value === queueProcessedCount.value)

const someProcessing = computed(() => list.value.some(rowFinishedAnyway))

const onStopConfirm = async () => {
  uploadQueuesStore.stopUpload(QUEUE_ID_UPLOAD_GLOBAL)
  hideUpload()
}

// Failed uploads, duplicates and items still waiting for metadata. Saving them would send nothing and report a failure.
const nothingToSave = computed(() => !list.value.some(hasMetadataToSave))

const { assetIdsToSave, leaveTypedOfPanel, refreshDetailAsset, panelTakesTypingAgain, typedKeptAfterFailure } =
  useAssetFooterBulkSave()

const toggleMassOperations = async () => {
  massOperations.value = !massOperations.value
}

const { showRecordWas, showValidationError } = useAlerts()

const v$ = useVuelidate()

const onSave = async () => {
  if (list.value.length === 0) return
  saveButtonLoading.value = true
  v$.value.$touch()
  if (v$.value.$invalid) {
    showValidationError()
    saveButtonLoading.value = false
    return
  }
  const savedAssetIds = assetIdsToSave(list.value)
  const left = await leaveTypedOfPanel(savedAssetIds)
  if (left === null) {
    saveButtonLoading.value = false
    return
  }
  try {
    await bulkUpdateAssetsMetadata(list.value)
    fetchAssetList()
    showRecordWas('updated')
    refreshDetailAsset(savedAssetIds)
  } catch (error) {
    typedKeptAfterFailure(left)
    metadataSaveFailed(error)
  } finally {
    panelTakesTypingAgain(left)
    saveButtonLoading.value = false
  }
}

const onSaveAndClose = async () => {
  if (list.value.length === 0) return
  saveAndCloseButtonLoading.value = true
  v$.value.$touch()
  if (v$.value.$invalid) {
    showValidationError()
    saveAndCloseButtonLoading.value = false
    return
  }
  const savedAssetIds = assetIdsToSave(list.value)
  const left = await leaveTypedOfPanel(savedAssetIds)
  if (left === null) {
    saveAndCloseButtonLoading.value = false
    return
  }
  try {
    await bulkUpdateAssetsMetadata(list.value)
    showRecordWas('updated')
    refreshDetailAsset(savedAssetIds)
    await onStopConfirm()
    fetchAssetList()
  } catch (error) {
    typedKeptAfterFailure(left)
    metadataSaveFailed(error)
  } finally {
    panelTakesTypingAgain(left)
    saveAndCloseButtonLoading.value = false
  }
}
</script>

<template>
  <div
    class="asset-footer__upload pa-0"
    :class="'asset-footer--' + footerViewUpload + ' asset-footer__upload--' + footerViewUpload"
  >
    <div class="d-flex w-100 h-100 flex-column">
      <VToolbar
        class="w-100 border-b pr-1"
        :color="toolbarColor"
        density="compact"
        :height="64"
      >
        <div class="d-flex align-center px-2">
          <div>
            <div
              v-if="isUploading"
              class="text-label-large d-flex align-center"
            >
              {{ t('coreDam.asset.upload.title') }}
            </div>
            <div
              v-else
              class="text-label-large d-flex align-center text-green-darken-3 font-weight-bold"
            >
              {{ t('coreDam.asset.upload.titleDone') }}
            </div>
          </div>
        </div>
        <VSpacer />
        <div
          v-if="isUploading"
          class="text-body-small d-flex align-center"
        >
          <VProgressCircular
            indeterminate
            color="primary"
            size="16"
            width="2"
            class="mr-1"
          />
          <div>{{ t('coreDam.asset.upload.uploading') }} {{ queueProcessedCount + 1 }}/{{ queueTotalCount }}</div>
        </div>
        <div class="d-flex align-center">
          <VDivider
            v-show="isUploading"
            vertical
            class="mx-4 my-2"
          />
          <Acl :permission="ACL.DAM_ASSET_UPDATE">
            <ABtnPrimary
              v-if="isFinished"
              :height="36"
              class="mr-2"
              rounded="pill"
              :loading="saveAndCloseButtonLoading"
              :disabled="saveButtonLoading || nothingToSave"
              @click.stop="onSaveAndClose"
            >
              {{ t('coreDam.asset.upload.saveAndClose') }}
            </ABtnPrimary>
            <VBtn
              :aria-label="t('coreDam.asset.upload.save')"
              variant="text"
              :height="36"
              :width="36"
              class="mr-2"
              icon
              :loading="saveButtonLoading"
              :disabled="saveAndCloseButtonLoading || nothingToSave"
              @click.stop="onSave"
            >
              <VIcon icon="mdi-content-save" />
              <VTooltip
                activator="parent"
                location="bottom"
              >
                {{ t('coreDam.asset.upload.save') }}
              </VTooltip>
            </VBtn>
          </Acl>
          <AssetUpload
            :height="36"
            variant="icon"
          />
          <VDivider
            vertical
            class="mx-4 my-2"
          />
          <!-- With fewer than two rows there is no panel to open. -->
          <VBtn
            v-if="list.length >= MASS_OPERATIONS_FROM"
            :aria-label="t('coreDam.asset.massOperations.title')"
            :aria-expanded="massOperations"
            :height="36"
            :width="36"
            :active="massOperations"
            :variant="massOperations ? 'flat' : 'text'"
            :color="massOperations ? 'secondary' : ''"
            class="mr-2"
            icon
            @click.stop="toggleMassOperations"
          >
            <VIcon icon="mdi-tag-text-outline" />
            <VTooltip
              activator="parent"
              location="bottom"
            >
              {{ t('coreDam.asset.massOperations.title') }}
            </VTooltip>
          </VBtn>
          <VBtn
            v-show="showMinimalUpload"
            :aria-label="t('common.system.modal.hide')"
            icon
            variant="flat"
            :height="36"
            :width="36"
            rounded="circle"
            class="mr-2"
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
          <ADamUploadQueueStopButton
            data-cy="button-close"
            :button-size="36"
            :is-uploading="isUploading"
            :processing="someProcessing"
            @confirm="onStopConfirm"
          />
        </div>
      </VToolbar>
      <AssetQueueEditable
        :queue-id="QUEUE_ID_UPLOAD_GLOBAL"
        :mass-operations="massOperations"
      />
    </div>
    <AssetUpload />
  </div>
</template>
