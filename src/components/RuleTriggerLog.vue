<script setup>
// RuleTriggerLog lists a rule's trigger log (ittt-orchestrator
// GET /rules/{id}/trigger-log), newest first: every time the rule was
// evaluated outside a dry run, and every device update a cooldown
// postponed. An evaluation expands to show the device states its conditions
// saw and the actions it triggered.
//
// It fetches when mounted, so as a DetailTabs panel (not kept) it is fresh
// every time its tab is opened.
import { computed, onMounted, reactive, ref, watch } from 'vue'
import axios from 'axios'
import AttributeValue from './AttributeValue.vue'

const props = defineProps({
  ruleId: { type: [Number, String], required: true },
})

const PAGE_SIZE = 50

// Each choice is a set of trigger-log filters (see the ittt-orchestrator README).
const FILTERS = {
  all: { label: 'All entries', filters: [] },
  matched: {
    label: 'Matched',
    filters: [
      { field: 'outcome-type', operator: 'in', value: 'evaluated' },
      { field: 'result', operator: 'bool-eq', value: 'true' },
    ],
  },
  'no-match': {
    label: 'No match',
    filters: [
      { field: 'outcome-type', operator: 'in', value: 'evaluated' },
      { field: 'result', operator: 'bool-eq', value: 'false' },
    ],
  },
  postponed: { label: 'Postponed', filters: [{ field: 'outcome-type', operator: 'in', value: 'cooldown' }] },
}

const filter = ref('all')
const entries = ref([])
const total = ref(0)
const loading = ref(false)
const error = ref(null)
const expanded = reactive(new Set())
// Bumped by every reload, so a slow response for an old filter or rule is dropped.
let generation = 0

async function load({ append = false } = {}) {
  const mine = append ? generation : ++generation
  loading.value = true
  error.value = null
  try {
    const params = { limit: PAGE_SIZE, offset: append ? entries.value.length : 0 }
    const filters = FILTERS[filter.value].filters
    if (filters.length) params.filters = JSON.stringify(filters)
    const response = await axios.get(`/ittt-orchestrator/v0/rules/${props.ruleId}/trigger-log`, { params })
    if (mine !== generation) return
    const page = response.data || []
    entries.value = append ? [...entries.value, ...page] : page
    const totalHeader = Number(response.headers['x-total-count'])
    total.value = Number.isFinite(totalHeader) ? totalHeader : entries.value.length
    if (!append) expanded.clear()
  } catch (err) {
    if (mine === generation) error.value = err
  } finally {
    if (mine === generation) loading.value = false
  }
}

onMounted(() => load())
watch(() => props.ruleId, () => load())
watch(filter, () => load())

const hasMore = computed(() => entries.value.length < total.value)

function toggle(entry) {
  if (expanded.has(entry.id)) expanded.delete(entry.id)
  else expanded.add(entry.id)
}

const isEvaluated = entry => entry.outcome?.type === 'evaluated'

function failedActions(entry) {
  return (entry.outcome?.actions || []).filter(action => action.error).length
}

function formatTime(value) {
  if (!value) return '—'
  return new Date(value).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'medium' })
}

const TRIGGER_LABELS = {
  'rule-upsert': 'Rule saved',
  'device-update': 'Device update',
  'cooldown-expired': 'Cooldown ended',
  schedule: 'Schedule',
}

// Each device's attributes as table rows; a device that couldn't be fetched
// is one row with its error, and an attribute it lacked one with no value.
function stateRows(entry) {
  const rows = []
  for (const device of entry.outcome?.states?.devices || []) {
    if (device.error) {
      rows.push({ key: `${device.id}`, deviceId: device.id, error: device.error })
      continue
    }
    for (const attribute of device.attributes || []) {
      rows.push({ key: `${device.id}/${attribute.name}`, deviceId: device.id, name: attribute.name, value: attributeValue(attribute) })
    }
    for (const name of device['missing-attributes'] || []) {
      rows.push({ key: `${device.id}/${name}`, deviceId: device.id, name, value: null, missing: true })
    }
  }
  return rows
}

function attributeValue(attribute) {
  if (attribute['string-state'] !== undefined && attribute['string-state'] !== null && attribute['string-state'] !== '') {
    return attribute['string-state']
  }
  if (attribute['boolean-state'] !== undefined && attribute['boolean-state'] !== null) return attribute['boolean-state']
  if (attribute['numeric-state'] !== undefined && attribute['numeric-state'] !== null) return attribute['numeric-state']
  return null
}

function targetRoute(action) {
  return action.type === 'group-capability'
    ? { name: 'GroupDetail', params: { id: action.id, tab: 'state' } }
    : { name: 'DeviceDetail', params: { id: action.id, tab: 'state' } }
}

function formatArgs(args) {
  return args && Object.keys(args).length ? JSON.stringify(args) : ''
}
</script>

<template>
  <div class="trigger-log">
    <div class="log-toolbar">
      <select v-model="filter" class="input input-sm log-filter" aria-label="Show">
        <option v-for="(choice, key) in FILTERS" :key="key" :value="key">{{ choice.label }}</option>
      </select>
      <span v-if="entries.length" class="hint">{{ entries.length }} of {{ total }}</span>
      <button
        type="button"
        class="icon-btn refresh"
        title="Refresh"
        aria-label="Refresh"
        :disabled="loading"
        @click="load()"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6" /></svg>
      </button>
    </div>

    <div v-if="error" class="alert alert-error">Error loading the trigger log: {{ error.message }}</div>
    <p v-else-if="loading && !entries.length" class="empty">Loading…</p>
    <p v-else-if="!entries.length" class="empty">
      {{ filter === 'all' ? 'This rule hasn’t been triggered yet.' : 'No entries match.' }}
    </p>

    <table v-else class="data-table log-table">
      <thead>
        <tr>
          <th class="toggle-cell"><span class="visually-hidden">Details</span></th>
          <th>Time</th>
          <th>Trigger</th>
          <th>Outcome</th>
        </tr>
      </thead>
      <tbody>
        <template v-for="entry in entries" :key="entry.id">
          <tr :class="{ open: expanded.has(entry.id) }">
            <td class="toggle-cell">
              <button
                v-if="isEvaluated(entry)"
                type="button"
                class="icon-btn toggle"
                :aria-expanded="expanded.has(entry.id)"
                :aria-label="expanded.has(entry.id) ? 'Hide details' : 'Show details'"
                @click="toggle(entry)"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
              </button>
            </td>
            <td class="muted nowrap">{{ formatTime(entry['created-at']) }}</td>
            <td>
              {{ TRIGGER_LABELS[entry.trigger?.type] || entry.trigger?.type }}
              <router-link
                v-if="entry.trigger?.['device-id'] != null"
                class="mono"
                :to="{ name: 'DeviceDetail', params: { id: entry.trigger['device-id'], tab: 'state' } }"
              >device {{ entry.trigger['device-id'] }}</router-link>
            </td>
            <td>
              <span class="outcome">
                <template v-if="isEvaluated(entry)">
                  <span class="badge" :class="entry.outcome.result ? 'badge-green' : 'badge-neutral'">
                    {{ entry.outcome.result ? 'Matched' : 'No match' }}
                  </span>
                  <span v-if="entry.outcome.actions?.length" class="sent">
                    <svg class="out-arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                    {{ entry.outcome.actions.length }} {{ entry.outcome.actions.length === 1 ? 'action' : 'actions' }}
                  </span>
                  <span v-if="failedActions(entry)" class="badge badge-danger">{{ failedActions(entry) }} failed</span>
                </template>
                <template v-else-if="entry.outcome?.type === 'cooldown'">
                  <span class="badge badge-neutral">Postponed</span>
                  <span class="muted">until {{ formatTime(entry.outcome['cooldown-until']) }}</span>
                </template>
              </span>
            </td>
          </tr>

          <tr v-if="isEvaluated(entry) && expanded.has(entry.id)" class="details-row">
            <td></td>
            <td colspan="3">
              <div class="entry-details">
                <p class="detail-line">
                  <strong>Evaluated at</strong> {{ formatTime(entry.outcome['evaluated-at']) }}
                </p>
                <p v-if="!entry.outcome.result && entry.outcome.reason" class="detail-line">
                  <strong>Reason</strong> <span class="muted">{{ entry.outcome.reason }}</span>
                </p>

                <h4 class="sub-title">Device states</h4>
                <p v-if="!stateRows(entry).length" class="hint">No device conditions were read (time conditions only).</p>
                <table v-else class="data-table inner-table">
                  <thead>
                    <tr><th>Device</th><th>Attribute</th><th>Value</th></tr>
                  </thead>
                  <tbody>
                    <tr v-for="row in stateRows(entry)" :key="row.key">
                      <td>
                        <router-link class="mono" :to="{ name: 'DeviceDetail', params: { id: row.deviceId, tab: 'state' } }">{{ row.deviceId }}</router-link>
                      </td>
                      <template v-if="row.error">
                        <td colspan="2" class="text-fail-plain">Couldn’t fetch: {{ row.error }}</td>
                      </template>
                      <template v-else>
                        <td>{{ row.name }}</td>
                        <td>
                          <span v-if="row.missing" class="na">Missing</span>
                          <span v-else class="value">
                            <span v-if="row.value === true" class="lit-dot" />
                            <AttributeValue :value="row.value" />
                          </span>
                        </td>
                      </template>
                    </tr>
                  </tbody>
                </table>

                <template v-if="entry.outcome.result">
                  <h4 class="sub-title">Actions</h4>
                  <p v-if="!entry.outcome.actions?.length" class="hint">The rule has no actions.</p>
                  <table v-else class="data-table inner-table">
                    <thead>
                      <tr><th></th><th>Target</th><th>Capability</th><th>Arguments</th><th>Result</th></tr>
                    </thead>
                    <tbody>
                      <tr v-for="(action, index) in entry.outcome.actions" :key="index">
                        <td class="out-cell">
                          <svg class="out-arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                        </td>
                        <td>
                          {{ action.type === 'group-capability' ? 'Group' : 'Device' }}
                          <router-link class="mono" :to="targetRoute(action)">{{ action.id }}</router-link>
                        </td>
                        <td>{{ action.capability }}</td>
                        <td><code v-if="formatArgs(action.args)" class="mono">{{ formatArgs(action.args) }}</code></td>
                        <td>
                          <span v-if="action.error" class="text-fail" :title="action.error">Failed</span>
                          <span v-else class="text-ok">Sent</span>
                          <div v-if="action.error" class="text-fail-plain action-error">{{ action.error }}</div>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </template>
              </div>
            </td>
          </tr>
        </template>
      </tbody>
    </table>

    <div v-if="hasMore && !error" class="load-more">
      <button type="button" class="btn btn-ghost btn-sm" :disabled="loading" @click="load({ append: true })">
        {{ loading ? 'Loading…' : 'Load more' }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.log-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}
.log-filter {
  width: auto;
}
.refresh {
  margin-left: auto;
}
.toggle-cell {
  width: 32px;
  padding-right: 0;
}
.toggle svg {
  transition: transform 0.2s;
}
tr.open .toggle svg {
  transform: rotate(90deg);
}
@media (prefers-reduced-motion: reduce) {
  .toggle svg { transition: none; }
}
.outcome {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
/* Actions sent are outbound commands: amber (DESIGN.md, section 2). */
.sent {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 0.85rem;
  color: var(--warm-ink);
}
.out-cell {
  width: 18px;
  padding-right: 0;
}
.out-arrow {
  display: block;
  width: 14px;
  height: 14px;
  fill: none;
  stroke: var(--warm);
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.details-row > td {
  padding-top: 0;
}
.entry-details {
  padding: 12px 14px 14px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--ink) 3%, transparent);
}
.detail-line {
  margin: 0 0 6px;
  font-size: 0.85rem;
}
.detail-line strong {
  font-weight: 600;
  color: var(--faint);
  margin-right: 6px;
}
.sub-title {
  margin: 14px 0 6px;
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--muted);
}
.inner-table {
  font-size: 0.85rem;
}
.inner-table td {
  padding: 6px 10px;
}
.value {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.action-error {
  margin-top: 2px;
  font-size: 0.8rem;
  overflow-wrap: anywhere;
}
.muted {
  color: var(--muted);
}
.nowrap {
  white-space: nowrap;
}
.text-fail-plain {
  color: var(--danger-ink);
}
.load-more {
  display: flex;
  justify-content: center;
  margin-top: 12px;
}
.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}
</style>
