
<script setup>
import { onMounted, ref, computed } from 'vue'

import {
  UserPlus,
  Users,
  RefreshCw,
  Mail,
  ShieldCheck,
  Power,
  PowerOff,
  AlertCircle,
  CheckCircle2,
  Clock3
} from 'lucide-vue-next'

import {
  listStaffUsers,
  inviteStaffUser,
  setStaffActive
} from '../services/userManagementService'

// ============================================
// STATE
// ============================================

const rows = ref([])
const loading = ref(false)
const saving = ref(false)
const busyId = ref(null)

const error = ref('')
const success = ref('')

const emptyForm = () => ({
  nama_lengkap: '',
  email: '',
  role: 'petugas_obat'
})

const form = ref(emptyForm())

// ============================================
// HELPER ROLE
// ============================================

function roleLabel(role) {
  switch (role) {
    case 'petugas_obat':
      return 'Pengingat Obat'

    case 'imunisasi':
      return 'Imunisasi'

    default:
      return role || '-'
  }
}

// ============================================
// HELPER STATUS
// ============================================

function isApproved(user) {
  return (
    user.approval_status === 'approved' &&
    user.is_active === true
  )
}

function statusLabel(user) {
  if (user.approval_status === 'pending') {
    return 'Menunggu Persetujuan'
  }

  if (isApproved(user)) {
    return 'Aktif'
  }

  return 'Nonaktif'
}

function statusClass(user) {
  if (user.approval_status === 'pending') {
    return 'pending'
  }

  if (isApproved(user)) {
    return 'active'
  }

  return 'inactive'
}

function actionLabel(user) {
  if (user.approval_status === 'pending') {
    return 'Setujui'
  }

  if (isApproved(user)) {
    return 'Nonaktifkan'
  }

  return 'Aktifkan Kembali'
}

// ============================================
// STATISTIK PETUGAS
// ============================================

const totalPetugas = computed(() => rows.value.length)

const totalAktif = computed(() =>
  rows.value.filter(user => isApproved(user)).length
)

const totalPending = computed(() =>
  rows.value.filter(user =>
    user.approval_status === 'pending'
  ).length
)

const totalNonaktif = computed(() =>
  rows.value.filter(user =>
    user.approval_status !== 'pending' &&
    !isApproved(user)
  ).length
)

// ============================================
// LOAD DATA PETUGAS
// ============================================

async function load() {
  loading.value = true
  error.value = ''

  try {
    const data = await listStaffUsers()

    rows.value = Array.isArray(data) ? data : []

  } catch (e) {
    console.error('Gagal memuat petugas:', e)

    error.value =
      e.message || 'Gagal memuat akun petugas.'

  } finally {
    loading.value = false
  }
}

// ============================================
// TAMBAH / UNDANG PETUGAS
// ============================================

async function invite() {
  if (saving.value) return

  saving.value = true
  error.value = ''
  success.value = ''

  try {
    const nama = form.value.nama_lengkap.trim()
    const email = form.value.email.trim().toLowerCase()
    const role = form.value.role

    if (nama.length < 2) {
      throw new Error(
        'Nama petugas minimal 2 karakter.'
      )
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error(
        'Alamat email petugas tidak valid.'
      )
    }

    if (!['petugas_obat', 'imunisasi'].includes(role)) {
      throw new Error(
        'Jenis pelayanan tidak valid.'
      )
    }

    await inviteStaffUser({
      nama_lengkap: nama,
      email,
      role
    })

    success.value =
      'Undangan berhasil diproses. Petugas perlu membuka email, membuat password, dan menunggu persetujuan Super Admin.'

    form.value = emptyForm()

    await load()

  } catch (e) {
    console.error('Gagal mengundang petugas:', e)

    error.value =
      e.message || 'Gagal mengundang petugas.'

  } finally {
    saving.value = false
  }
}

// ============================================
// PERSETUJUAN DAN NONAKTIFKAN
// ============================================

async function toggle(user) {
  if (busyId.value !== null) return

  const sudahAktif = isApproved(user)

  const akanAktif = !sudahAktif

  let pesanKonfirmasi = ''

  if (user.approval_status === 'pending') {
    pesanKonfirmasi =
      `Setujui akun ${user.nama_lengkap} sebagai ` +
      `${roleLabel(user.role)}?`

  } else if (sudahAktif) {
    pesanKonfirmasi =
      `Nonaktifkan akun ${user.nama_lengkap}?`

  } else {
    pesanKonfirmasi =
      `Aktifkan kembali akun ${user.nama_lengkap}?`
  }

  if (!window.confirm(pesanKonfirmasi)) {
    return
  }

  busyId.value = user.id
  error.value = ''
  success.value = ''

  try {
    // Edge Function manage-users
    // harus memperbarui:
    // is_active dan approval_status
    await setStaffActive(user.id, akanAktif)

    await load()

    if (!error.value) {
      success.value = akanAktif
        ? 'Akun petugas berhasil disetujui dan diaktifkan.'
        : 'Akun petugas berhasil dinonaktifkan.'
    }

  } catch (e) {
    console.error('Gagal mengubah status:', e)

    error.value =
      e.message || 'Gagal memperbarui status akun.'

  } finally {
    busyId.value = null
  }
}

// ============================================
// LIFECYCLE
// ============================================

onMounted(load)

</script>

<template>
  <main class="users-page">

    <!-- HEADER -->
    <div class="users-head">
      <div>
        <div class="eyebrow">
          <ShieldCheck :size="16" />
          AKSES SUPER ADMIN
        </div>

        <h1>Manajemen User</h1>

        <p>
          Kelola akun Petugas Pengingat Obat dan
          Petugas Imunisasi berdasarkan pelayanan.
          Setiap akun memerlukan persetujuan Super Admin.
        </p>
      </div>

      <button
        type="button"
        class="outline"
        :disabled="loading"
        @click="load"
      >
        <RefreshCw
          :size="16"
          :class="{ spinning: loading }"
        />
        Muat Ulang
      </button>
    </div>

    <!-- NOTIFIKASI ERROR -->
    <div
      v-if="error"
      class="notice bad"
      role="alert"
    >
      <AlertCircle :size="18" />
      <span>{{ error }}</span>
    </div>

    <!-- NOTIFIKASI BERHASIL -->
    <div
      v-if="success"
      class="notice good"
      role="status"
    >
      <CheckCircle2 :size="18" />
      <span>{{ success }}</span>
    </div>

    <!-- STATISTIK USER -->
    <div class="users-stats">

      <div class="stat-box">
        <Users :size="23" />
        <span>Total Petugas</span>
        <strong>{{ totalPetugas }}</strong>
      </div>

      <div class="stat-box">
        <CheckCircle2 :size="23" />
        <span>Petugas Aktif</span>
        <strong>{{ totalAktif }}</strong>
      </div>

      <div class="stat-box">
        <Clock3 :size="23" />
        <span>Menunggu Persetujuan</span>
        <strong>{{ totalPending }}</strong>
      </div>

      <div class="stat-box">
        <PowerOff :size="23" />
        <span>Petugas Nonaktif</span>
        <strong>{{ totalNonaktif }}</strong>
      </div>

    </div>

    <!-- FORM & TABEL -->
    <div class="users-grid">

      <!-- FORM TAMBAH PETUGAS -->
      <section class="users-card">

        <div class="section-title">
          <UserPlus :size="21" />

          <div>
            <h2>Tambah Petugas</h2>
            <p>
              Kirim email undangan untuk
              membuat akun baru.
            </p>
          </div>
        </div>

        <form
          class="users-form"
          @submit.prevent="invite"
        >

          <!-- NAMA -->
          <label>
            Nama Lengkap

            <input
              v-model.trim="form.nama_lengkap"
              type="text"
              required
              minlength="2"
              maxlength="120"
              placeholder="Nama lengkap petugas"
              autocomplete="off"
            />
          </label>

          <!-- EMAIL -->
          <label>
            Email Petugas

            <input
              v-model.trim="form.email"
              type="email"
              required
              placeholder="petugas@contoh.id"
              autocomplete="off"
            />
          </label>

          <!-- ROLE -->
          <label>
            Jenis Pelayanan

            <select
              v-model="form.role"
              required
            >
              <option value="petugas_obat">
                Petugas Pengingat Obat
              </option>

              <option value="imunisasi">
                Petugas Imunisasi
              </option>
            </select>
          </label>

          <!-- BUTTON UNDANG -->
          <button
            type="submit"
            class="primary"
            :disabled="saving"
          >
            <Mail :size="17" />

            {{
              saving
                ? 'Mengirim Undangan...'
                : 'Undang Petugas'
            }}
          </button>

          <p class="hint">
            Petugas menerima tautan aktivasi melalui email.
            Petugas membuat password sendiri dan harus
            disetujui oleh Super Admin sebelum mengakses
            pelayanan.
          </p>

        </form>
      </section>

      <!-- DAFTAR PETUGAS -->
      <section class="users-card">

        <div class="section-title">
          <Users :size="21" />

          <div>
            <h2>Daftar Petugas</h2>
            <p>
              {{ totalPetugas }} akun tercatat
            </p>
          </div>
        </div>

        <div class="table-wrap">
          <table>

            <thead>
              <tr>
                <th>Nama dan Email</th>
                <th>Pelayanan</th>
                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>

            <tbody>

              <!-- LOADING -->
              <tr v-if="loading">
                <td colspan="4">
                  Memuat daftar petugas...
                </td>
              </tr>

              <!-- DATA KOSONG -->
              <tr v-else-if="!rows.length">
                <td colspan="4">
                  Belum ada akun petugas.
                </td>
              </tr>

              <!-- DAFTAR USER -->
              <tr
                v-for="user in (loading ? [] : rows)"
                :key="user.id"
              >

                <!-- NAMA & EMAIL -->
                <td>
                  <strong>
                    {{ user.nama_lengkap }}
                  </strong>

                  <small>
                    {{ user.email }}
                  </small>
                </td>

                <!-- PELAYANAN -->
                <td>
                  {{ roleLabel(user.role) }}
                </td>

                <!-- STATUS -->
                <td>
                  <span
                    :class="[
                      'pill',
                      statusClass(user)
                    ]"
                  >
                    {{ statusLabel(user) }}
                  </span>
                </td>

                <!-- AKSI -->
                <td>
                  <button
                    type="button"
                    class="action-btn"
                    :disabled="busyId !== null"
                    @click="toggle(user)"
                  >

                    <!-- ICON APPROVE -->
                    <ShieldCheck
                      v-if="
                        user.approval_status === 'pending'
                      "
                      :size="15"
                    />

                    <!-- ICON NONAKTIFKAN -->
                    <PowerOff
                      v-else-if="isApproved(user)"
                      :size="15"
                    />

                    <!-- ICON AKTIFKAN -->
                    <Power
                      v-else
                      :size="15"
                    />

                    {{
                      busyId === user.id
                        ? 'Memproses...'
                        : actionLabel(user)
                    }}

                  </button>
                </td>

              </tr>

            </tbody>
          </table>
        </div>

      </section>

    </div>

  </main>
</template>

<style scoped>

/* ============================
   LAYOUT UTAMA
============================ */

.users-page {
  padding: 28px 32px;
  max-width: 1440px;
  margin: auto;
  color: #153e34;
}

.users-head {
  display: flex;
  justify-content: space-between;
  gap: 20px;
  align-items: center;
  margin-bottom: 24px;
}

.users-head h1 {
  font-size: 28px;
  margin: 8px 0;
}

.users-head p,
.section-title p,
.hint {
  color: #70877f;
  font-size: 13px;
  line-height: 1.6;
  margin: 6px 0;
}

.eyebrow {
  color: #098768;
  font-size: 12px;
  font-weight: 800;
  display: flex;
  gap: 6px;
  align-items: center;
}

/* ============================
   STATISTIK PETUGAS
============================ */

.users-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
  margin-bottom: 24px;
}

.stat-box {
  display: flex;
  flex-direction: column;
  gap: 12px;
  background: #fff;
  border: 1px solid #dceae5;
  border-radius: 18px;
  padding: 20px;
}

.stat-box svg {
  color: #078d65;
}

.stat-box span {
  color: #70877f;
  font-size: 13px;
}

.stat-box strong {
  font-size: 30px;
  color: #153e34;
}

/* ============================
   GRID FORM & TABEL
============================ */

.users-grid {
  display: grid;
  grid-template-columns:
    minmax(260px, 370px)
    minmax(0, 1fr);
  gap: 20px;
}

.users-card {
  background: #fff;
  border: 1px solid #dceae5;
  border-radius: 20px;
  padding: 24px;
  box-shadow: 0 8px 30px #103f3210;
  min-width: 0;
}

.section-title {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  margin-bottom: 22px;
  color: #087f60;
}

.section-title h2 {
  color: #173f34;
  margin: 0;
  font-size: 19px;
}

/* ============================
   FORM
============================ */

.users-form {
  display: grid;
  gap: 15px;
}

.users-form label {
  display: grid;
  gap: 7px;
  font-size: 13px;
  font-weight: 700;
}

.users-form input,
.users-form select {
  width: 100%;
  padding: 12px;
  border: 1px solid #cfded8;
  border-radius: 10px;
  font: inherit;
  box-sizing: border-box;
  background: white;
}

.users-form input:focus,
.users-form select:focus {
  outline: none;
  border-color: #078d65;
  box-shadow: 0 0 0 3px #078d6520;
}

/* ============================
   BUTTON
============================ */

.primary,
.outline,
.action-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  cursor: pointer;
  border-radius: 10px;
  font-weight: 700;
  padding: 12px 16px;
}

.primary {
  background: #078d65;
  color: white;
  border: 0;
}

.primary:hover {
  background: #067653;
}

.outline {
  background: white;
  color: #087a5a;
  border: 1px solid #cfe2d9;
}

.outline:hover {
  background: #effaf5;
}

.action-btn {
  padding: 9px 11px;
  background: white;
  color: #0d7658;
  border: 1px solid #d7e8df;
  font-size: 12px;
  white-space: nowrap;
}

.action-btn:hover {
  background: #eaf7f0;
}

.primary:disabled,
.outline:disabled,
.action-btn:disabled {
  opacity: .5;
  cursor: wait;
}

.hint {
  padding: 12px;
  background: #f4faf7;
  border-radius: 10px;
}

/* ============================
   NOTIFIKASI
============================ */

.notice {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 18px;
  padding: 12px 14px;
  border-radius: 11px;
}

.notice.bad {
  background: #fff1f1;
  color: #a52525;
}

.notice.good {
  background: #ebfff4;
  color: #076f4b;
}

/* ============================
   TABEL
============================ */

.table-wrap {
  overflow-x: auto;
}

table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
  font-size: 13px;
}

th,
td {
  padding: 14px 9px;
  border-bottom: 1px solid #edf3ef;
}

th {
  color: #6c817b;
  background: #f7faf9;
}

td strong {
  color: #183e34;
}

td small {
  display: block;
  color: #78918a;
  margin-top: 4px;
}

/* ============================
   STATUS BADGE
============================ */

.pill {
  display: inline-block;
  padding: 6px 10px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
}

/* Akun aktif */
.pill.active {
  background: #e9faf0;
  color: #087a57;
}

/* Akun pending */
.pill.pending {
  background: #fff3d6;
  color: #a66b0b;
}

/* Akun nonaktif */
.pill.inactive {
  background: #fff0ee;
  color: #9e4034;
}

/* ============================
   ANIMASI REFRESH
============================ */

.spinning {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

/* ============================
   RESPONSIVE
============================ */

@media (max-width: 1100px) {
  .users-stats {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (max-width: 900px) {
  .users-grid {
    grid-template-columns: 1fr;
  }

  .users-head {
    flex-wrap: wrap;
  }

  .users-page {
    padding: 18px;
  }
}

@media (max-width: 600px) {
  .users-stats {
    grid-template-columns: 1fr;
  }

  .users-card {
    padding: 18px;
  }

  .users-head h1 {
    font-size: 24px;
  }
}

</style>
