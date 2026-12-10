
<script setup>
import { ref, onMounted, computed } from 'vue'
import {
  Users, UserCheck, Clock3,
  CheckCircle2, RefreshCw, AlertCircle
} from 'lucide-vue-next'
import {
  loadUsers,
  approveUser
} from '../services/siperoAdminServices'

const users = ref([])
const stats = ref({
  total: 0,
  approved: 0,
  pending: 0
})

const loading = ref(false)
const busyId = ref(null)
const error = ref('')
const success = ref('')

const pendingUsers = computed(() =>
  users.value.filter(
    user => user.approval_status === 'pending'
  )
)

async function refresh() {
  loading.value = true
  error.value = ''

  try {
    const result = await loadUsers()
    users.value = result.users || []
    stats.value = result.stats || {
      total: 0,
      approved: 0,
      pending: 0
    }
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}

async function approve(user) {
  if (!window.confirm(
    `Setujui akun petugas ${user.nama_lengkap}?`
  )) return

  busyId.value = user.id
  error.value = ''
  success.value = ''

  try {
    await approveUser(user.id)
    success.value = 'Akun petugas berhasil disetujui.'
    await refresh()
  } catch (e) {
    error.value = e.message
  } finally {
    busyId.value = null
  }
}

function roleLabel(role) {
  return role === 'petugas_obat'
    ? 'Pengingat Obat'
    : 'Imunisasi'
}

onMounted(refresh)
</script>

<template>
  <div class="admin-dashboard">
    <div class="heading">
      <div>
        <p class="eyebrow">SUPER ADMIN SIPERO</p>
        <h1>Dashboard Administrator</h1>
        <p>Kelola persetujuan akun dan pantau jumlah petugas.</p>
      </div>

      <button @click="refresh" :disabled="loading">
        <RefreshCw :size="17" />
        Muat Ulang
      </button>
    </div>

    <p v-if="error" class="alert error">
      <AlertCircle :size="17" /> {{ error }}
    </p>

    <p v-if="success" class="alert success">
      <CheckCircle2 :size="17" /> {{ success }}
    </p>

    <div class="stats">
      <div class="stat-card">
        <Users :size="24" />
        <span>Total Petugas</span>
        <strong>{{ stats.total }}</strong>
      </div>

      <div class="stat-card">
        <UserCheck :size="24" />
        <span>Petugas Disetujui</span>
        <strong>{{ stats.approved }}</strong>
      </div>

      <div class="stat-card">
        <Clock3 :size="24" />
        <span>Menunggu Persetujuan</span>
        <strong>{{ stats.pending }}</strong>
      </div>
    </div>

    <section class="approval-panel">
      <div class="section-header">
        <div>
          <h2>Persetujuan Akun Petugas</h2>
          <p>Setujui akun sebelum petugas mengakses pelayanan.</p>
        </div>
      </div>

      <div class="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Nama Petugas</th>
              <th>Pelayanan</th>
              <th>Status</th>
              <th>Aksi</th>
            </tr>
          </thead>

          <tbody>
            <tr v-if="loading">
              <td colspan="4">Memuat data...</td>
            </tr>

            <tr v-else-if="!pendingUsers.length">
              <td colspan="4">
                Tidak ada akun menunggu persetujuan.
              </td>
            </tr>

            <tr
              v-for="user in (loading ? [] : pendingUsers)"
              :key="user.id"
            >
              <td>
                <strong>{{ user.nama_lengkap }}</strong>
                <small>{{ user.email }}</small>
              </td>

              <td>{{ roleLabel(user.role) }}</td>

              <td>
                <span class="pending">Menunggu</span>
              </td>

              <td>
                <button
                  class="approve-button"
                  :disabled="busyId === user.id"
                  @click="approve(user)"
                >
                  <CheckCircle2 :size="16" />
                  Setujui
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <router-link
        to="/manajemen-user"
        class="manage-link"
      >
        Kelola Semua Petugas
      </router-link>
    </section>
  </div>
</template>

<style scoped>
.admin-dashboard {
  padding: 24px;
  color: #19483d;
}

.heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  margin-bottom: 26px;
}

.heading h1 {
  font-size: 30px;
  margin: 4px 0 8px;
}

.heading p,
.section-header p {
  color: #728a81;
  font-size: 14px;
}

.eyebrow {
  color: #078c68 !important;
  font-weight: 700;
  letter-spacing: 1px;
}

button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 11px 15px;
  border: 1px solid #cde5db;
  border-radius: 10px;
  cursor: pointer;
  background: white;
  color: #087f65;
  font-weight: 700;
}

button:disabled {
  opacity: .55;
  cursor: wait;
}

.stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 18px;
  margin-bottom: 25px;
}

.stat-card,
.approval-panel {
  background: white;
  border: 1px solid #e1ece7;
  border-radius: 20px;
  padding: 24px;
}

.stat-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.stat-card svg {
  color: #078d69;
}

.stat-card span {
  font-size: 14px;
  color: #71877f;
}

.stat-card strong {
  font-size: 34px;
}

.section-header {
  margin-bottom: 22px;
}

.section-header h2 {
  margin: 0;
  font-size: 20px;
}

.table-scroll {
  overflow-x: auto;
}

table {
  width: 100%;
  border-collapse: collapse;
  min-width: 570px;
}

th, td {
  padding: 15px 12px;
  text-align: left;
  border-bottom: 1px solid #edf1ef;
  font-size: 13px;
}

th {
  background: #f5faf7;
  color: #648075;
}

td small {
  display: block;
  margin-top: 5px;
  color: #86978f;
}

.pending {
  color: #a46c0c;
  background: #fff3db;
  padding: 6px 10px;
  border-radius: 999px;
}

.approve-button {
  color: white;
  background: #078d69;
}

.manage-link {
  display: inline-block;
  margin-top: 20px;
  color: #078d69;
  font-weight: 700;
  text-decoration: none;
}

.alert {
  display: flex;
  gap: 9px;
  padding: 12px;
  border-radius: 10px;
}

.error {
  background: #fff0f0;
  color: #b43f3f;
}

.success {
  background: #eaf9f0;
  color: #087f65;
}

@media (max-width: 850px) {
  .stats {
    grid-template-columns: 1fr;
  }

  .heading {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
