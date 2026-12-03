<script lang="ts" setup>
import {
  ADamAuthorFilterRemoteAutocomplete,
  ADamKeywordFilterRemoteAutocomplete,
  ADamUserFilterRemoteAutocomplete,
  AFilterBooleanSelect,
  AFilterInteger,
  AFilterMore,
  AFilterString,
  AFilterTimeInterval,
  AFilterValueObjectOptionsSelect,
  FilterDataKey,
  ImageMinHeightOptions,
  ImageMinWidthOptions,
  TimeIntervalQuickOptions,
  useImageOrientation,
} from '@anzusystems/common-admin'
import { computed, inject } from 'vue'
import { useI18n } from 'vue-i18n'

import AssetSlotsFilter from '@/domains/coreDam/asset/components/AssetSlotsFilter.vue'
import { useCurrentExtSystem } from '@/domains/coreDam/asset/composables/currentExtSystem'
import { useAssetStatus } from '@/domains/coreDam/asset/valueObject/DamAssetStatus'
import { useAssetType } from '@/domains/coreDam/asset/valueObject/DamAssetType'
import FilterClosestColor from '@/domains/coreDam/shared/components/FilterClosestColor.vue'
import DistributionServiceNameFilter from '@/domains/coreDam/shared/distribution/components/DistributionServiceNameFilter.vue'
import { allowedTimeIntervalValuesSubject } from '@/domains/system/composables/timeInterval'

const { assetTypeOptions } = useAssetType()
const { assetStatusOptions } = useAssetStatus()
const { imageOrientationOptions } = useImageOrientation()
const { currentExtSystemId } = useCurrentExtSystem()
const { t } = useI18n()

// core-dam searches by id alone and leaves the other filters out (AssetQueryFactory::getFilter), so say so.
const filterData = inject(FilterDataKey)
const idHint = computed(() =>
  filterData?.assetAndMainFileIds ? t('common.assetSelect.filter.idIgnoresOthers') : undefined
)
</script>

<template>
  <VRow>
    <VCol>
      <AFilterString name="text" />
    </VCol>
  </VRow>
  <VRow>
    <VCol>
      <AFilterTimeInterval
        name-from="createdAtFrom"
        name-until="createdAtUntil"
        :allowed="TimeIntervalQuickOptions"
        variant="buttons"
      />
    </VCol>
  </VRow>
  <VRow>
    <VCol>
      <ADamAuthorFilterRemoteAutocomplete
        name="sourceIds"
        :ext-system="currentExtSystemId"
        source
      />
    </VCol>
  </VRow>
  <VRow>
    <VCol>
      <ADamAuthorFilterRemoteAutocomplete
        name="authorIds"
        :ext-system="currentExtSystemId"
      />
    </VCol>
  </VRow>
  <VRow>
    <VCol>
      <ADamKeywordFilterRemoteAutocomplete
        name="keywordIds"
        :ext-system="currentExtSystemId"
      />
    </VCol>
  </VRow>
  <VRow>
    <VCol>
      <AFilterString
        name="assetAndMainFileIds"
        :hint="idHint"
      />
    </VCol>
  </VRow>
  <VRow>
    <VCol>
      <AFilterValueObjectOptionsSelect
        name="widthFrom"
        :items="ImageMinWidthOptions"
        variant="buttons"
      />
    </VCol>
  </VRow>
  <VRow>
    <VCol>
      <AFilterValueObjectOptionsSelect
        name="heightFrom"
        :items="ImageMinHeightOptions"
        variant="buttons"
      />
    </VCol>
  </VRow>
  <AFilterMore>
    <VRow>
      <VCol>
        <ADamUserFilterRemoteAutocomplete name="createdByIds" />
      </VCol>
    </VRow>
    <VRow>
      <VCol>
        <AFilterValueObjectOptionsSelect
          name="type"
          :items="assetTypeOptions"
        />
      </VCol>
    </VRow>
    <VRow>
      <VCol>
        <AFilterBooleanSelect name="inPodcast" />
      </VCol>
    </VRow>
    <VRow>
      <VCol>
        <AFilterBooleanSelect name="fromRss" />
      </VCol>
    </VRow>
    <VRow>
      <VCol>
        <AFilterBooleanSelect name="ttsAudio" />
      </VCol>
    </VRow>
    <VRow>
      <VCol>
        <AFilterValueObjectOptionsSelect
          name="status"
          :items="assetStatusOptions"
        />
      </VCol>
    </VRow>
    <VRow>
      <VCol>
        <AFilterBooleanSelect name="mainFileSingleUse" />
      </VCol>
    </VRow>
    <VRow>
      <VCol>
        <AFilterBooleanSelect name="mainFileInternal" />
      </VCol>
    </VRow>
    <VRow>
      <VCol>
        <AFilterBooleanSelect name="described" />
      </VCol>
    </VRow>
    <VRow>
      <VCol>
        <AFilterBooleanSelect name="visible" />
      </VCol>
    </VRow>
    <VRow>
      <VCol>
        <AFilterBooleanSelect name="generatedBySystem" />
      </VCol>
    </VRow>
    <VRow>
      <VCol>
        <AssetSlotsFilter name="slotNames" />
      </VCol>
    </VRow>
    <VRow>
      <VCol>
        <DistributionServiceNameFilter name="distributedInServices" />
      </VCol>
    </VRow>
    <VRow>
      <VCol>
        <FilterClosestColor name="closestMostDominantColor" />
      </VCol>
    </VRow>
    <VRow>
      <VCol>
        <AFilterValueObjectOptionsSelect
          name="orientation"
          :items="imageOrientationOptions"
          variant="buttons"
        />
      </VCol>
    </VRow>
    <VRow>
      <VCol>
        <AFilterInteger name="pixelSizeFrom" />
      </VCol>
      <VCol>
        <AFilterInteger name="pixelSizeUntil" />
      </VCol>
    </VRow>
    <VRow>
      <VCol>
        <AFilterInteger name="widthUntil" />
      </VCol>
      <VCol>
        <AFilterInteger name="heightUntil" />
      </VCol>
    </VRow>
    <VRow>
      <VCol>
        <AFilterInteger name="ratioWidthFrom" />
      </VCol>
      <VCol>
        <AFilterInteger name="ratioWidthUntil" />
      </VCol>
    </VRow>
    <VRow>
      <VCol>
        <AFilterInteger name="ratioHeightFrom" />
      </VCol>
      <VCol>
        <AFilterInteger name="ratioHeightUntil" />
      </VCol>
    </VRow>
    <VRow>
      <VCol>
        <AFilterInteger name="rotationFrom" />
      </VCol>
      <VCol>
        <AFilterInteger name="rotationUntil" />
      </VCol>
    </VRow>
    <VRow>
      <VCol>
        <AFilterInteger name="durationFrom" />
      </VCol>
      <VCol>
        <AFilterInteger name="durationUntil" />
      </VCol>
    </VRow>
    <VRow>
      <VCol>
        <AFilterInteger name="bitrateFrom" />
      </VCol>
      <VCol>
        <AFilterInteger name="bitrateUntil" />
      </VCol>
    </VRow>
    <VRow>
      <VCol>
        <AFilterInteger name="slotsCountFrom" />
      </VCol>
      <VCol>
        <AFilterInteger name="slotsCountUntil" />
      </VCol>
    </VRow>
    <VRow>
      <VCol>
        <AFilterTimeInterval
          name-from="uploadedAtFrom"
          name-until="uploadedAtUntil"
          :allowed="allowedTimeIntervalValuesSubject"
        />
      </VCol>
    </VRow>
  </AFilterMore>
</template>
