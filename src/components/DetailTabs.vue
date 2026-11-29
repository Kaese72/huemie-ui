<script setup>
// DetailTabs: the pill tabs of a detail pane (DESIGN.md, section 5) and the
// panels they switch between. Any detail screen can use it:
//
//   <DetailTabs :tabs="[
//     { key: 'state', label: 'State' },
//     { key: 'rules', label: 'Automation rules', count: rules.length, hidden: !available },
//   ]">
//     <template #state>…</template>
//     <template #rules>…</template>
//   </DetailTabs>
//
// Each tab's panel is the slot named after its key.
//
// - The active tab lives in the URL, in the route param `param` (default
//   "tab"), so it survives a reload and can be linked to. Selecting a tab
//   pushes the current route with that param changed. The route needs the
//   param, required (`:id/:tab`) or optional (`:id/:tab?`). A missing or
//   unknown value shows the first visible tab.
// - A panel is only mounted while its tab is active, so a panel component
//   can fetch its data when it mounts and is fresh each time it is opened.
//   `keep: true` keeps it mounted (hidden) once it has been opened, for a
//   panel holding state that must survive switching away, such as an
//   unsaved form.
// - `hidden: true` leaves a tab out. With fewer than two visible tabs the
//   strip isn't shown at all, and the one panel is shown on its own.
// - `count` is shown after the label, as in "Automation rules (3)". Leave it
//   null while it isn't known.
import { computed, reactive, useId, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

const props = defineProps({
  // [{ key: string, label: string, count?: number|null, hidden?: boolean, keep?: boolean }]
  tabs: { type: Array, required: true },
  // The route param holding the active tab's key.
  param: { type: String, default: 'tab' },
  // Accessible name of the tab strip.
  label: { type: String, default: 'Sections' },
})

const route = useRoute()
const router = useRouter()
const uid = useId()

const visibleTabs = computed(() => props.tabs.filter(tab => !tab.hidden))

const activeKey = computed(() => {
  const requested = route.params[props.param]
  const match = visibleTabs.value.find(tab => tab.key === requested)
  return (match ?? visibleTabs.value[0])?.key ?? null
})

// Keys of `keep` tabs opened so far, which stay mounted from then on.
const opened = reactive(new Set())
watch(activeKey, key => { if (key) opened.add(key) }, { immediate: true })

function isMounted(tab) {
  return tab.key === activeKey.value || (tab.keep && opened.has(tab.key))
}

function select(key) {
  if (key === activeKey.value) return
  router.push({ name: route.name, params: { ...route.params, [props.param]: key }, query: route.query })
}

// Arrow keys, Home and End move between tabs (the WAI-ARIA tabs pattern,
// with automatic activation). Only the active tab is in the Tab order.

function onKeydown(event) {
  const tabs = visibleTabs.value
  const current = tabs.findIndex(tab => tab.key === activeKey.value)
  let next
  switch (event.key) {
    case 'ArrowRight': next = (current + 1) % tabs.length; break
    case 'ArrowLeft': next = (current - 1 + tabs.length) % tabs.length; break
    case 'Home': next = 0; break
    case 'End': next = tabs.length - 1; break
    default: return
  }
  event.preventDefault()
  select(tabs[next].key)
  document.getElementById(tabId(tabs[next].key))?.focus()
}

const tabId = key => `${uid}-tab-${key}`
const panelId = key => `${uid}-panel-${key}`
const showStrip = computed(() => visibleTabs.value.length > 1)
</script>

<template>
  <div class="detail-tabs">
    <div v-if="showStrip" class="tabs" role="tablist" :aria-label="label" @keydown="onKeydown">
      <button
        v-for="tab in visibleTabs"
        :id="tabId(tab.key)"
        :key="tab.key"
        type="button"
        role="tab"
        class="tab"
        :class="{ active: tab.key === activeKey }"
        :aria-selected="tab.key === activeKey"
        :aria-controls="panelId(tab.key)"
        :tabindex="tab.key === activeKey ? 0 : -1"
        @click="select(tab.key)"
      >
        {{ tab.label }}<template v-if="tab.count != null"> ({{ tab.count }})</template>
      </button>
    </div>

    <template v-for="tab in visibleTabs" :key="tab.key">
      <div
        v-if="isMounted(tab)"
        v-show="tab.key === activeKey"
        :id="panelId(tab.key)"
        :role="showStrip ? 'tabpanel' : undefined"
        :aria-labelledby="showStrip ? tabId(tab.key) : undefined"
      >
        <slot :name="tab.key" />
      </div>
    </template>
  </div>
</template>
