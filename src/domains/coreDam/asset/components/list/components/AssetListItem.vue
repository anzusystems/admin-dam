<script lang="ts" setup>
import { ADamAssetImage } from '@anzusystems/common-admin'
import type { DocId } from '@anzusystems/common-admin'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { useAssetItemActions } from '@/domains/coreDam/asset/components/list/composables/assetItemActions'
import type { AssetListItem } from '@/domains/coreDam/asset/store/assetListStore'

const props = withDefaults(
  defineProps<{
    index: number
    item: AssetListItem
    showMetaIcons?: boolean
  }>(),
  {
    showMetaIcons: false,
  }
)

const emit = defineEmits<{
  showDetail: [data: { assetId: DocId; index: number }]
  itemClick: [data: { assetId: DocId; index: number; tile: Element | null }]
  toggleSelected: [data: { assetId: DocId; index: number }]
  selectMultiple: [data: { assetId: DocId; index: number }]
}>()

const { t } = useI18n()

const IMAGE_HEIGHT = 200

// eslint-disable-next-line vue/no-setup-props-reactivity-loss
const { asset, assetType, assetStatus, imageProperties, licenceBadge, sourceBadges } = useAssetItemActions(props.item)

const aspectRatioStyle = computed(() => {
  const width = props.item.asset.assetFileProperties?.width ?? 0
  const height = props.item.asset.assetFileProperties?.height ?? 0
  return width > 0 && height > 0 ? { '--asset-ratio': width / height } : undefined
})

const showDetail = () => {
  emit('showDetail', { assetId: asset.value.id, index: props.index })
}

// Pass the clicked element so a double click started on it can be told from one started elsewhere.
const onItemClick = (event: MouseEvent) => {
  emit('itemClick', { assetId: asset.value.id, index: props.index, tile: event.currentTarget as Element | null })
}

const toggleSelected = () => {
  emit('toggleSelected', { assetId: asset.value.id, index: props.index })
}

const selectMultiple = () => {
  emit('selectMultiple', { assetId: asset.value.id, index: props.index })
}
</script>

<template>
  <div
    class="dam-image-grid__item"
    :class="{ 'dam-image-grid__item--active': item.active, 'dam-image-grid__item--selected': item.selected }"
    :style="aspectRatioStyle"
    @click.stop.exact="onItemClick"
    @dblclick.stop.exact="showDetail"
    @click.ctrl.stop="toggleSelected"
    @click.shift.stop="selectMultiple"
  >
    <div class="dam-image-grid__item-card">
      <div
        v-if="item.selected"
        class="selected-triangle"
      >
        <div class="selected-triangle__bg" />
        <VIcon
          class="selected-triangle__icon"
          icon="mdi-check"
          color="white"
          size="large"
        />
      </div>
      <ADamAssetImage
        :asset-type="assetType"
        :asset-status="assetStatus"
        :src="imageProperties.url"
        :background-color="imageProperties.bgColor"
        :width="imageProperties.width"
        :height="imageProperties.height"
        :fallback-height="IMAGE_HEIGHT"
        :asset-file-properties="item.asset.assetFileProperties"
        :show-meta-icons="showMetaIcons"
        :licence-badge="licenceBadge"
        :source-badges="sourceBadges"
        :single-use="asset.mainFileSingleUse === true"
        show-tts
      />
      <div class="dam-image-grid__item-text text-body-small px-2 py-1">
        <div class="d-flex align-center justify-space-between position-relative">
          <div class="text-truncate">
            {{ asset.texts.displayTitle || t('coreDam.asset.list.noTitle') }}
          </div>
          <div class="dam-image-grid__item-card-actions">
            <VBtn
              :aria-label="t('coreDam.asset.list.toggleSelect')"
              :aria-pressed="item.selected"
              variant="flat"
              class="detail-icon mr-1"
              color="secondary"
              :width="34"
              :height="34"
              icon
              @click.stop="toggleSelected"
            >
              <VIcon
                v-if="item.selected"
                icon="mdi-checkbox-outline"
                :size="20"
              />
              <VIcon
                v-else
                icon="mdi-checkbox-blank-outline"
                :size="20"
              />
              <VTooltip
                activator="parent"
                location="bottom"
              >
                {{ t('coreDam.asset.list.toggleSelect') }}
              </VTooltip>
            </VBtn>
            <VBtn
              :aria-label="t('coreDam.asset.list.edit')"
              variant="flat"
              color="secondary"
              class="detail-icon"
              :width="34"
              :height="34"
              icon
              @click.stop="showDetail"
            >
              <VIcon
                icon="mdi-pencil"
                :size="20"
              />
              <VTooltip
                activator="parent"
                location="bottom"
              >
                {{ t('coreDam.asset.list.edit') }}
              </VTooltip>
            </VBtn>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
