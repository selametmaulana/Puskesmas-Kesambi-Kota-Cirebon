<script setup>
import { computed, onMounted, ref } from 'vue'
import { Syringe, CalendarPlus, RefreshCw, CheckCircle2, Clock3, AlertCircle } from 'lucide-vue-next'
import { listImunisasi, tambahImunisasi, ubahStatusImunisasi } from '../services/imunisasiService'

const list = ref([])
const loading = ref(false)
const saving = ref(false)
const busy = ref(null)
const error = ref('')
const success = ref('')
const initial = () => ({ kode_sasaran: '', jenis_imunisasi: '', tanggal_jadwal: '', catatan: '' })
const form = ref(initial())
const counts = computed(() => ({
  terjadwal: list.value.filter(x => x.status === 'terjadwal').length,
  selesai: list.value.filter(x => x.status === 'selesai').length,
  ditunda: list.value.filter(x => x.status === 'ditunda').length,
}))
async function load() {
  loading.value = true; error.value = ''
  try { list.value = await listImunisasi() }
  catch(e) { error.value = e.message || 'Gagal mengambil jadwal imunisasi.' }
  finally { loading.value = false }
}
async function save() {
  if (saving.value) return
  saving.value = true; error.value = ''; success.value = ''
  try {
    await tambahImunisasi({ ...form.value, catatan: form.value.catatan.trim() || null })
    form.value = initial()
    success.value = 'Jadwal pelayanan imunisasi berhasil disimpan.'
    await load()
  } catch(e) { error.value = e.message || 'Gagal menyimpan jadwal.' }
  finally { saving.value = false }
}
async function changeStatus(row, status) {
  if (busy.value) return
  if (!window.confirm(`Ubah status ${row.kode_sasaran} menjadi ${status}?`)) return
  busy.value = row.id; error.value = ''; success.value = ''
  try {
    await ubahStatusImunisasi(row.id, status)
    success.value = 'Status pelayanan berhasil diperbarui.'
    await load()
  } catch(e) { error.value = e.message || 'Gagal mengubah status.' }
  finally { busy.value = null }
}
onMounted(load)
</script>

<template>
  <main class="im-content">
    <div class="im-title"><div><span class="im-eyebrow"><Syringe :size="16"/> MODUL PETUGAS IMUNISASI</span>
      <h1>Jadwal Pelayanan Imunisasi</h1><p>Kelola jadwal dan status pelayanan secara terpisah dari data pasien pengingat obat.</p></div>
      <button class="outline" :disabled="loading" @click="load"><RefreshCw :size="16"/> Muat Ulang</button>
    </div>
    <div v-if="error" class="note error"><AlertCircle :size="18"/> {{ error }}</div>
    <div v-if="success" class="note success"><CheckCircle2 :size="18"/> {{ success }}</div>
    <div class="im-stats">
      <div><Clock3 :size="20"/><span>Terjadwal</span><strong>{{ counts.terjadwal }}</strong></div>
      <div><CheckCircle2 :size="20"/><span>Selesai</span><strong>{{ counts.selesai }}</strong></div>
      <div><AlertCircle :size="20"/><span>Ditunda</span><strong>{{ counts.ditunda }}</strong></div>
    </div>
    <div class="im-grid">
      <section class="im-card"><h2><CalendarPlus :size="20"/> Tambah Jadwal</h2>
        <form class="im-form" @submit.prevent="save">
          <label>Kode Sasaran (tanpa nama lengkap)<input v-model.trim="form.kode_sasaran" required minlength="2" maxlength="40" placeholder="IM-001" /></label>
          <label>Jenis Imunisasi<input v-model.trim="form.jenis_imunisasi" required minlength="2" maxlength="100" placeholder="Contoh: BCG" /></label>
          <label>Tanggal Jadwal<input v-model="form.tanggal_jadwal" required type="date" /></label>
          <label>Catatan (opsional)<textarea v-model="form.catatan" rows="3" maxlength="250" placeholder="Catatan operasional tanpa data medis sensitif" /></label>
          <button class="primary" :disabled="saving">{{ saving ? 'Menyimpan...' : 'Simpan Jadwal' }}</button>
        </form>
      </section>
      <section class="im-card"><h2><Syringe :size="20"/> Daftar Pelayanan</h2>
        <div class="im-scroll"><table>
          <thead><tr><th>Kode Sasaran</th><th>Imunisasi</th><th>Jadwal</th><th>Status</th><th>Aksi</th></tr></thead>
          <tbody>
            <tr v-if="loading"><td colspan="5">Memuat data...</td></tr>
            <tr v-else-if="!list.length"><td colspan="5">Belum ada jadwal imunisasi.</td></tr>
            <tr v-for="row in (loading ? [] : list)" :key="row.id">
              <td><strong>{{ row.kode_sasaran }}</strong></td><td>{{ row.jenis_imunisasi }}</td><td>{{ row.tanggal_jadwal }}</td>
              <td><span class="pill">{{ row.status }}</span></td>
              <td><div class="actions"><button v-if="row.status !== 'selesai'" :disabled="!!busy" @click="changeStatus(row, 'selesai')">Selesai</button>
                <button v-if="row.status !== 'ditunda'" :disabled="!!busy" @click="changeStatus(row, 'ditunda')">Tunda</button></div></td>
            </tr>
          </tbody>
        </table></div>
      </section>
    </div>
    <p class="disclaimer">Modul ini adalah contoh operasional awal. Sebelum dipakai untuk pasien sebenarnya, sesuaikan dengan SOP imunisasi, alur rekam pelayanan, dan kebijakan privasi Puskesmas.</p>
  </main>
</template>

<style scoped>
.im-content{max-width:1450px;margin:auto;padding:28px 34px;color:#143f35}.im-title{display:flex;justify-content:space-between;align-items:center;gap:16px;margin-bottom:24px}.im-title h1{font-size:27px;margin:7px 0}.im-title p,.disclaimer{color:#74877e;font-size:13px;line-height:1.7}.im-eyebrow{display:flex;align-items:center;gap:5px;color:#11825f;font-size:12px;font-weight:800}.im-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:15px;margin-bottom:22px}.im-stats>div{background:#eaf8f2;border:1px solid #dceee4;border-radius:17px;padding:18px;display:grid;gap:7px}.im-stats strong{font-size:28px}.im-stats span{font-size:13px}.im-grid{display:grid;grid-template-columns:330px minmax(0,1fr);gap:18px}.im-card{background:white;border:1px solid #e1ebe6;border-radius:18px;padding:23px;min-width:0}.im-card h2{display:flex;align-items:center;gap:8px;font-size:18px;margin:0 0 20px}.im-form{display:grid;gap:14px}.im-form label{display:grid;gap:6px;font-weight:700;font-size:13px}.im-form input,.im-form textarea{padding:12px;border:1px solid #d3e3db;border-radius:10px;font:inherit;width:100%;box-sizing:border-box}.primary,.outline,.actions button{border-radius:9px;display:inline-flex;gap:8px;align-items:center;justify-content:center;cursor:pointer;padding:11px 14px;font-weight:700}.primary{background:#078b67;color:white;border:0}.outline,.actions button{background:white;border:1px solid #d2e4da;color:#087757}.im-scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:13px;text-align:left}th,td{border-bottom:1px solid #edf1ef;padding:12px 9px}th{background:#f7faf8;color:#667e74}.actions{display:flex;gap:5px}.actions button{padding:6px 9px;font-size:12px}.pill{background:#eff9f4;color:#0f7a57;padding:5px 9px;border-radius:999px;text-transform:capitalize;font-size:11px;font-weight:700}.note{display:flex;gap:8px;align-items:center;padding:12px;border-radius:10px;margin-bottom:16px}.note.error{background:#fff0f0;color:#aa3030}.note.success{background:#edfff5;color:#0b7b57}button:disabled{opacity:.5;cursor:wait}.disclaimer{margin-top:20px}@media(max-width:900px){.im-grid{grid-template-columns:1fr}.im-content{padding:18px}.im-title{flex-wrap:wrap}}@media(max-width:520px){.im-stats{grid-template-columns:1fr}}
</style>
