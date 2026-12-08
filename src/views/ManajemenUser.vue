<script setup>
import { onMounted, ref } from 'vue'
import { UserPlus, Users, RefreshCw, Mail, ShieldCheck, Power, PowerOff, AlertCircle } from 'lucide-vue-next'
import { listStaffUsers, inviteStaffUser, setStaffActive } from '../services/userManagementService'

const rows = ref([])
const loading = ref(false)
const saving = ref(false)
const busyId = ref(null)
const error = ref('')
const success = ref('')
const form = ref({ nama_lengkap: '', email: '', role: 'imunisasi' })

async function load() {
  loading.value = true
  error.value = ''
  try { rows.value = await listStaffUsers() }
  catch (e) { error.value = e.message || 'Gagal memuat akun petugas.' }
  finally { loading.value = false }
}
async function invite() {
  if (saving.value) return
  saving.value = true; error.value = ''; success.value = ''
  try {
    await inviteStaffUser(form.value)
    success.value = 'Undangan akun sudah diproses. Petugas perlu membuka email dan membuat password.'
    form.value = { nama_lengkap: '', email: '', role: 'imunisasi' }
    await load()
  } catch (e) { error.value = e.message || 'Gagal mengundang petugas.' }
  finally { saving.value = false }
}
async function toggle(user) {
  if (busyId.value) return
  if (!window.confirm(`${user.is_active ? 'Nonaktifkan' : 'Aktifkan'} akun ${user.nama_lengkap}?`)) return
  busyId.value = user.id; error.value = ''; success.value = ''
  try {
    await setStaffActive(user.id, !user.is_active)
    success.value = 'Status akun berhasil diperbarui.'
    await load()
  } catch (e) { error.value = e.message || 'Gagal mengubah status.' }
  finally { busyId.value = null }
}
onMounted(load)
</script>

<template>
  <main class="users-page">
    <div class="users-head">
      <div><div class="eyebrow"><ShieldCheck :size="16" /> AKSES SUPER ADMIN</div>
        <h1>Manajemen User</h1>
        <p>Kelola akun petugas berdasarkan pelayanan. Petugas imunisasi hanya mengakses modul imunisasi.</p>
      </div>
      <button class="outline" :disabled="loading" @click="load"><RefreshCw :size="16" /> Muat Ulang</button>
    </div>
    <div v-if="error" class="notice bad"><AlertCircle :size="18"/> {{ error }}</div>
    <div v-if="success" class="notice good"><ShieldCheck :size="18"/> {{ success }}</div>
    <div class="users-grid">
      <section class="users-card">
        <div class="section-title"><UserPlus :size="21"/><div><h2>Tambah Petugas</h2><p>Kirim email undangan untuk membuat akun baru.</p></div></div>
        <form @submit.prevent="invite" class="users-form">
          <label>Nama Lengkap
            <input v-model.trim="form.nama_lengkap" required minlength="2" maxlength="120" placeholder="Nama petugas" autocomplete="off" />
          </label>
          <label>Email Petugas
            <input v-model.trim="form.email" type="email" required placeholder="petugas@contoh.id" autocomplete="off" />
          </label>
          <label>Jenis Pelayanan
            <select v-model="form.role">
  <option value="petugas_obat">
    Petugas Pengingat Obat
  </option>

  <option value="imunisasi">
    Petugas Imunisasi
  </option>
</select>
          </label>
          <button type="submit" class="primary" :disabled="saving"><Mail :size="16"/> {{ saving ? 'Mengirim undangan...' : 'Undang Petugas' }}</button>
          <p class="hint">Petugas menerima tautan aktivasi akun. Super Admin tidak melihat atau membuat password petugas.</p>
        </form>
      </section>
      <section class="users-card">
        <div class="section-title"><Users :size="21"/><div><h2>Daftar Petugas</h2><p>{{ rows.length }} akun tercatat</p></div></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Nama dan Email</th><th>Pelayanan</th><th>Status</th><th>Aksi</th></tr></thead>
          <tbody>
            <tr v-if="loading"><td colspan="4">Memuat pengguna...</td></tr>
            <tr v-else-if="!rows.length"><td colspan="4">Belum ada akun petugas.</td></tr>
            <tr v-for="user in (loading ? [] : rows)" :key="user.id">
              <td><strong>{{ user.nama_lengkap }}</strong><small>{{ user.email }}</small></td>
              <td>Imunisasi</td>
              <td><span :class="['pill', user.is_active ? 'active' : 'inactive']">{{ user.is_active ? 'Aktif' : 'Nonaktif' }}</span></td>
              <td><button class="action-btn" :disabled="!!busyId" @click="toggle(user)">
                <PowerOff v-if="user.is_active" :size="15"/><Power v-else :size="15"/>
                {{ user.is_active ? 'Nonaktifkan' : 'Aktifkan' }}
              </button></td>
            </tr>
          </tbody>
        </table></div>
      </section>
    </div>
  </main>
</template>

<style scoped>
.users-page{padding:28px 32px;max-width:1440px;margin:auto;color:#153e34}.users-head{display:flex;justify-content:space-between;gap:20px;align-items:center;margin-bottom:24px}.users-head h1{font-size:28px;margin:8px 0}.users-head p,.section-title p,.hint{color:#70877f;font-size:13px;line-height:1.6;margin:6px 0}.eyebrow{color:#098768;font-size:12px;font-weight:800;display:flex;gap:6px;align-items:center}.users-grid{display:grid;grid-template-columns:minmax(260px,370px) minmax(0,1fr);gap:20px}.users-card{background:#fff;border:1px solid #dceae5;border-radius:20px;padding:24px;box-shadow:0 8px 30px #103f3210;min-width:0}.section-title{display:flex;gap:12px;align-items:flex-start;margin-bottom:22px;color:#087f60}.section-title h2{color:#173f34;margin:0;font-size:19px}.users-form{display:grid;gap:15px}.users-form label{display:grid;gap:7px;font-size:13px;font-weight:700}.users-form input,.users-form select{width:100%;padding:12px;border:1px solid #cfded8;border-radius:10px;font:inherit;box-sizing:border-box;background:white}.primary,.outline,.action-btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;cursor:pointer;border-radius:10px;font-weight:700;padding:12px 16px}.primary{background:#078d65;color:white;border:0}.outline{background:white;color:#087a5a;border:1px solid #cfe2d9}.action-btn{padding:8px;background:white;color:#0d7658;border:1px solid #d7e8df;font-size:12px}.primary:disabled,.outline:disabled,.action-btn:disabled{opacity:.5;cursor:wait}.notice{display:flex;align-items:center;gap:8px;margin-bottom:18px;padding:12px;border-radius:11px}.notice.bad{background:#fff1f1;color:#a52525}.notice.good{background:#ebfff4;color:#076f4b}.table-wrap{overflow-x:auto}table{width:100%;border-collapse:collapse;text-align:left;font-size:13px}th,td{padding:14px 9px;border-bottom:1px solid #edf3ef}th{color:#6c817b;background:#f7faf9}td small{display:block;color:#78918a;margin-top:4px}.pill{display:inline-block;padding:5px 10px;border-radius:999px;font-size:11px;font-weight:700}.pill.active{background:#e9faf0;color:#087a57}.pill.inactive{background:#fff0ee;color:#9e4034}@media(max-width:900px){.users-grid{grid-template-columns:1fr}.users-head{flex-wrap:wrap}.users-page{padding:18px}}
</style>
