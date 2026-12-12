import { useCommonVuetifyConfig } from '@anzusystems/common-admin'
import { defineComponent, h } from 'vue'
import type { Plugin } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'

// What the app installs and a test mounting a component does not, so Vue warned on every render.
// The build imports Vuetify components into each template (vite-plugin-vuetify, autoImport). vitest does not, so a
// template looks them up by name. A stub renders what an unregistered component renders, an element of its name with
// the default slot and the attributes, so a test that finds `vbtn` keeps finding it.
// `Acl` and `AChipNoLink` are the components common-admin's plugin registers. A stubbed `Acl` shows what it guards.
// A component, directive or router the test installed before stays.
const COMMON_ADMIN_COMPONENTS = ['Acl', 'AChipNoLink']

const stub = (name: string) =>
  defineComponent({
    name,
    setup:
      (_props, { slots }) =>
      () =>
        h(name, null, slots.default?.()),
  })

export const testEnvironment: Plugin = {
  install: (app) => {
    for (const name of [
      ...Object.keys(components),
      ...Object.keys(useCommonVuetifyConfig().commonAliases()),
      ...COMMON_ADMIN_COMPONENTS,
    ])
      if (!app.component(name)) app.component(name, stub(name))
    for (const name of Object.keys(directives)) if (!app.directive(name)) app.directive(name, {})
    if (!app.config.globalProperties.$router)
      app.use(
        createRouter({
          history: createMemoryHistory(),
          routes: [{ path: '/:path(.*)*', component: { render: () => null } }],
        })
      )
  },
}
