<script lang="ts" setup>
import { AActionCreateButton, AAnzuUserDatatable, ACard, defineBreadcrumbs } from '@anzusystems/common-admin'
import type { MakeFilterOption } from '@anzusystems/common-admin'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import PermissionGroupRemoteSelect from '@/domains/common/permissionGroup/components/PermissionGroupRemoteSelect.vue'
import { ACL, useAuth } from '@/domains/system/auth/auth'
import { damUserSystemDescriptor } from '@/domains/system/descriptors/userSystemDescriptor'
import ActionbarWrapper from '@/layouts/ActionbarWrapper.vue'
import { damClient } from '@/shared/apiClients/damClient'

definePage({
  meta: {
    requiresAuth: true,
    requiredPermissions: [ACL.DAM_USER_READ],
    layout: 'AppLayoutDrawer',
  },
})

const { can } = useAuth()
const router = useRouter()

const { t } = useI18n()

// Filters the three shared ones do not cover.
// `memberOf`: `/adm/users` ignores `custom`.
const filterFields = [
  {
    name: 'lastName' as const,
    default: null,
    type: 'string',
    variant: 'startsWith',
    apiName: 'person.lastName',
    // The filter's subject is the library's `common.anzuUser`, which has no key for this one.
    titleT: 'coreDam.user.model.lastName',
  },
  // One group: core-dam's memberOf (common-bundle) takes only the last of several, so several would list the last one's
  // users (#87938).
  { name: 'permissionGroups' as const, default: null, type: 'string', variant: 'memberOf' },
] satisfies readonly MakeFilterOption[]

const breadcrumbs = defineBreadcrumbs(() => [{ title: t('breadcrumb.anzuUser.list'), routeName: '/(coreDam)/users' }])
</script>

<template>
  <ActionbarWrapper :breadcrumbs="breadcrumbs">
    <template #buttons>
      <AActionCreateButton
        v-if="can(ACL.DAM_USER_CREATE)"
        :route-name="'/(coreDam)/users/new'"
      />
    </template>
  </ActionbarWrapper>

  <ACard>
    <VCardText>
      <!-- This is the owning system's own list, so the buttons are gated with `<Acl>`. -->
      <!-- `createdAt`: dam ids come from the SSO, not in creation order. -->
      <AAnzuUserDatatable
        :client="damClient"
        system="dam"
        ordering-variant="createdAt"
        :entity="damUserSystemDescriptor.entity"
        :end-point="damUserSystemDescriptor.endpoints.list"
        :can-update="can(ACL.DAM_USER_UPDATE)"
        :detail-route="(user) => ({ name: '/(coreDam)/users/[id]', params: { id: String(user.id) } })"
        :edit-route="(user) => ({ name: '/(coreDam)/users/[id]/edit', params: { id: String(user.id) } })"
        :system-columns="[
          { key: 'person.firstName', title: t('coreDam.user.model.firstName') },
          { key: 'person.lastName', title: t('coreDam.user.model.lastName') },
        ]"
        :filter-fields="filterFields"
        :filter-client="damClient"
        @row-click="(user) => router.push({ name: '/(coreDam)/users/[id]', params: { id: String(user.id) } })"
      >
        <template #filter.permissionGroups>
          <PermissionGroupRemoteSelect name="permissionGroups" />
        </template>
        <template #systemColumns="{ column, user }">
          {{ column === 'person.firstName' ? user.person.firstName : user.person.lastName }}
        </template>
      </AAnzuUserDatatable>
    </VCardText>
  </ACard>
</template>
