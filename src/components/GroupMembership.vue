<script setup>
// GroupMembership lists, on a detail page, the groups a device is in
// (kind="groups") or the devices in a group (kind="devices"), each linking
// to its own detail page.
//
// Membership is reported by the adapter and is informational only: it never
// changes what triggering a group does.
//
// The panel is mounted only while its tab is open (see DetailTabs), so it
// fetches names on mount and is fresh each time the tab is opened.
import { ref, onMounted, watch } from 'vue'
import axios from 'axios'

const props = defineProps({
  kind: { type: String, required: true }, // 'groups' | 'devices'
  ids: { type: Array, required: true },
})

// The devices list endpoint returns at most 50 rows per request.
const DEVICE_PAGE_LIMIT = 50

const rows = ref([])
const loading = ref(false)
const error = ref(null)
let requestSeq = 0

async function fetchDevices(ids) {
  const found = new Map()
  for (let i = 0; i < ids.length; i += DEVICE_PAGE_LIMIT) {
    const chunk = ids.slice(i, i + DEVICE_PAGE_LIMIT)
    const response = await axios.get('/service/device-store/v0/devices', {
      params: {
        limit: chunk.length,
        filters: JSON.stringify([{ field: 'id', operator: 'in', value: chunk.join(',') }]),
      },
    })
    for (const device of response.data || []) found.set(device.id, device)
  }
  return ids.map(id => found.get(id) ?? { id, missing: true })
}

// The groups endpoint only filters on a single ID, and a device is in few
// groups, so each group is fetched on its own.
async function fetchGroups(ids) {
  return Promise.all(ids.map(async id => {
    try {
      const response = await axios.get(`/service/device-store/v0/groups/${id}`)
      return response.data
    } catch (err) {
      if (err.response?.status === 404) return { id, missing: true }
      throw err
    }
  }))
}

async function refresh() {
  const ids = [...props.ids].sort((a, b) => a - b)
  const seq = ++requestSeq
  error.value = null
  if (!ids.length) {
    rows.value = []
    return
  }
  loading.value = true
  try {
    const result = props.kind === 'devices' ? await fetchDevices(ids) : await fetchGroups(ids)
    if (seq !== requestSeq) return
    rows.value = result.sort((a, b) => (a.name || '').localeCompare(b.name || '') || a.id - b.id)
  } catch (err) {
    if (seq === requestSeq) error.value = err
  } finally {
    if (seq === requestSeq) loading.value = false
  }
}

onMounted(refresh)
watch(() => props.ids.join(','), refresh)

function detailRoute(row) {
  return {
    name: props.kind === 'devices' ? 'DeviceDetail' : 'GroupDetail',
    params: { id: row.id, tab: 'state' },
  }
}
</script>

<template>
  <div v-if="error" class="alert alert-error">Error loading {{ kind }}: {{ error.message }}</div>
  <p v-else-if="!ids.length" class="empty">
    {{ kind === 'devices' ? 'No devices are reported as members of this group.' : 'This device is not reported as a member of any group.' }}
  </p>
  <p v-else-if="loading && !rows.length" class="empty">Loading…</p>
  <template v-else>
    <table class="data-table">
      <thead>
        <tr>
          <th>Name</th>
          <th>ID</th>
          <th>Bridge identifier</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.id">
          <td>
            <span v-if="row.missing" class="muted">Not found</span>
            <router-link v-else :to="detailRoute(row)">{{ row.name || '(unnamed)' }}</router-link>
          </td>
          <td class="mono">{{ row.id }}</td>
          <td class="mono muted">{{ row.bridgeIdentifier || '' }}</td>
        </tr>
      </tbody>
    </table>
    <p class="note muted">Membership is reported by the adapter.</p>
  </template>
</template>

<style scoped>
.muted {
  color: var(--muted);
}
.note {
  margin-top: 8px;
  font-size: 0.85rem;
}
</style>
