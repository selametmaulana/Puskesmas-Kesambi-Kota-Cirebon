<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import {
  AlertTriangle, CalendarDays, ChevronLeft, ChevronRight,
  Download, Eye, FileSpreadsheet, Filter, Pencil, RefreshCw,
  Search, ShieldCheck, Upload, X, Archive, ClipboardList
} from 'lucide-vue-next'
import {
  KOLOM_SUMBER, bacaExcelCapaian, cekBaris, eksporExcelCapaian,
  nikValid, unduhLaporanGagal
} from '../services/capaianExcelService'
import {
  listCapaianImunisasi, simpanBatchCapaian,
  ubahCapaianImunisasi, arsipkanCapaian
} from '../services/capaianImunisasiService'

const items = ref([])
const loading = ref(false)
const busy = ref(false)
const error = ref('')
const notice = ref('')
const search = ref('')
const gender = ref('semua')
const antigen = ref('semua')
const status = ref('semua')
const allColumns = ref(false)
const tableScroll = ref(null)

function geserTabel(jarak) {
  tableScroll.value?.scrollBy({ left: jarak, behavior: 'smooth' })
}
const page = ref(1)
const limit = 10
const inputFile = ref(null)
const preview = ref(null)
const result = ref(null)
const activeRecord = ref(null)
const editMode = ref(false)
const editForm = ref({})

// Mode ringkas sengaja menampilkan kolom utama saja.
// Seluruh 22 kolom tetap tersedia lewat tombol '22 kolom' dan ekspor Excel.
const shortlist = [
  'nik_anak_sumber', 'nama_anak', 'tanggal_lahir_anak',
  'jenis_kelamin_anak', 'nama_ibu_kandung',
  'nama_antigen', 'status_imunisasi'
]
const columns = computed(() => allColumns.value
  ? KOLOM_SUMBER
  : KOLOM_SUMBER.filter(([, key]) => shortlist.includes(key)))
const antigens = computed(() => Array.from(new Set(items.value.map(r => r.nama_antigen).filter(Boolean))).sort())
const statuses = computed(() => Array.from(new Set(items.value.map(r => r.status_imunisasi).filter(Boolean))).sort())
const filtered = computed(() => {
  const q = search.value.trim().toLocaleLowerCase('id-ID')
  return items.value.filter(r => {
    if (gender.value !== 'semua' && r.jenis_kelamin_anak !== gender.value) return false
    if (antigen.value !== 'semua' && r.nama_antigen !== antigen.value) return false
    if (status.value !== 'semua' && r.status_imunisasi !== status.value) return false
    if (!q) return true
    return [r.nik_anak_sumber, r.nama_anak, r.nama_ibu_kandung,
      r.nama_wali, r.alamat_domisili_individu, r.puskesmas,
      r.nama_antigen, r.nomor_batch, r.pos_imunisasi]
      .some(v => String(v ?? '').toLocaleLowerCase('id-ID').includes(q))
  })
})
const pageCount = computed(() => Math.max(1, Math.ceil(filtered.value.length / limit)))
const shown = computed(() => filtered.value.slice((page.value - 1) * limit, page.value * limit))
watch([search, gender, antigen, status, allColumns], () => { page.value = 1 })
watch(pageCount, last => { if (page.value > last) page.value = last })

function tanggal(value) {
  if (!value) return '—'
  const raw = String(value).slice(0, 10)
  const date = new Date(`${raw}T12:00:00+07:00`)
  return Number.isNaN(date.getTime()) ? raw : new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric'
  }).format(date)
}
function shownValue(row, key) {
  const v = row[key]
  if (!v) return '—'
  if (['tanggal_lahir_anak', 'tanggal_imunisasi', 'tanggal_input_data'].includes(key)) return tanggal(v)
  return String(v)
}
function isNikColumn(key) { return ['nik_anak_sumber', 'nik_ibu_kandung', 'nik_wali'].includes(key) }
function needsNikCheck(row, key) { return isNikColumn(key) && Boolean(row[key]) && !nikValid(row[key]) }

async function refresh() {
  loading.value = true
  error.value = ''
  try { items.value = await listCapaianImunisasi() }
  catch (e) { error.value = e.message || 'Gagal memuat data capaian dari Supabase.' }
  finally { loading.value = false }
}

async function readFile(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  busy.value = true
  error.value = ''
  notice.value = ''
  preview.value = null
  result.value = null
  try {
    const read = await bacaExcelCapaian(file)
    preview.value = { filename: file.name, ...read }
  } catch (e) {
    error.value = e.message || 'File tidak berhasil dibaca.'
  } finally { busy.value = false }
}

async function importRows() {
  if (!preview.value || busy.value) return
  busy.value = true
  error.value = ''
  notice.value = ''
  const records = preview.value.valid
  const gagal = [...preview.value.gagal]
  let saved = 0
  let duplicate = 0
  try {
    for (let idx = 0; idx < records.length; idx += 25) {
      const batch = records.slice(idx, idx + 25)
      const payload = batch.map(({ baris, data }) => ({
        ...data, sumber_file: preview.value.filename.slice(0, 255),
        nomor_baris_sumber: baris
      }))
      try {
        const count = await simpanBatchCapaian(payload)
        saved += count
        duplicate += payload.length - count
      } catch (e) {
        // Per baris untuk laporan kesalahan lebih spesifik.
        for (let j = 0; j < payload.length; j++) {
          try {
            const count = await simpanBatchCapaian([payload[j]])
            saved += count
            duplicate += 1 - count
          } catch (err) {
            gagal.push({ baris: batch[j].baris, alasan: err.message || 'Ditolak Supabase/RLS.' })
          }
        }
      }
    }
    result.value = { saved, duplicate, gagal }
    preview.value = null
    await refresh()
    notice.value = `Import selesai: ${saved} catatan baru; ${duplicate} duplikat dilewati; ${gagal.length} baris gagal.`
  } catch (e) { error.value = e.message || 'Proses impor terhenti.' }
  finally { busy.value = false }
}

async function exportRows() {
  busy.value = true
  error.value = ''
  try {
    const now = new Date().toISOString().slice(0, 10)
    await eksporExcelCapaian(filtered.value, `SIPERO_Capaian_Bayi_${now}.xlsx`)
    notice.value = `${filtered.value.length} catatan diekspor sesuai filter.`
  } catch (e) { error.value = e.message || 'Gagal membuat file Excel.' }
  finally { busy.value = false }
}

function openDetail(row, editing = false) {
  activeRecord.value = row
  editMode.value = editing
  editForm.value = Object.fromEntries(KOLOM_SUMBER.map(([, key]) => [key, row[key] || '']))
}

async function saveEdit() {
  if (!activeRecord.value || busy.value) return
  busy.value = true
  error.value = ''
  try {
    const changes = {}
    for (const [, key] of KOLOM_SUMBER) {
      const val = String(editForm.value[key] ?? '').trim()
      changes[key] = val || null
    }
    // Hanya validasi data capaian; tidak mengubah jadwal imunisasi.
    cekBaris(changes)
    await ubahCapaianImunisasi(activeRecord.value.id, changes)
    activeRecord.value = null
    await refresh()
    notice.value = 'Data diperbarui. Riwayat perubahan dicatat pada audit Supabase.'
  } catch (e) { error.value = e.message || 'Gagal mengubah data.' }
  finally { busy.value = false }
}

async function archive(row) {
  if (busy.value || !window.confirm('Arsipkan catatan capaian ini? Data tidak akan dihapus permanen.')) return
  busy.value = true
  error.value = ''
  try {
    await arsipkanCapaian(row.id)
    await refresh()
    notice.value = 'Catatan berhasil diarsipkan.'
  } catch (e) { error.value = e.message || 'Gagal mengarsipkan data.' }
  finally { busy.value = false }
}

onMounted(refresh)
</script>

<template>
  <div class="capaian-page">
    <div class="capaian-hero">
      <div>
        <span class="eyebrow"><ClipboardList :size="16" /> DATA INDIVIDU CAPAIAN IMUNISASI</span>
        <h2>Data Bayi — Riwayat Capaian</h2>
        <p>Tabel sesuai 22 kolom Excel Sehat Indonesiaku. Data anak dan catatan pemberian vaksin dipertahankan sesuai sumber.</p>
      </div>
      <div class="capaian-buttons">
        <button type="button" class="btn secondary" :disabled="busy || loading" @click="refresh"><RefreshCw :size="16" /> Muat Ulang</button>
        <button type="button" class="btn secondary" :disabled="busy || loading" @click="exportRows"><Download :size="16" /> Export Excel</button>
        <button type="button" class="btn primary" :disabled="busy || loading" @click="inputFile?.click()"><Upload :size="16" /> Import Excel</button>
        <input ref="inputFile" class="offscreen" type="file" accept=".xlsx" @change="readFile" />
      </div>
    </div>

    <div v-if="error" class="message danger" role="alert"><AlertTriangle :size="17" /> {{ error }}</div>
    <div v-if="notice" class="message success" role="status"><ShieldCheck :size="17" /> {{ notice }}</div>

    <div class="capaian-card">
      <div class="card-heading">
        <div>
          <h3><FileSpreadsheet :size="20" /> Tabel Capaian Imunisasi Bayi</h3>
          <p>{{ filtered.length }} hasil dari {{ items.length }} catatan terdaftar</p>
        </div>
        <div class="filters">
          <label class="search-box"><Search :size="16" /><input v-model="search" placeholder="Cari nama, NIK, wali, vaksin, batch..." aria-label="Cari catatan" /></label>
          <select v-model="gender" aria-label="Filter jenis kelamin"><option value="semua">Semua kelamin</option><option>Laki-laki</option><option>Perempuan</option></select>
          <select v-model="antigen" aria-label="Filter antigen"><option value="semua">Semua antigen</option><option v-for="v in antigens" :key="v">{{ v }}</option></select>
          <select v-model="status" aria-label="Filter status"><option value="semua">Semua status</option><option v-for="v in statuses" :key="v">{{ v }}</option></select>
        </div>
      </div>
      <div class="table-settings">
        <div class="privacy"><ShieldCheck :size="16" /> Data pasien bersifat rahasia; ekspor hanya pada perangkat kerja yang berwenang.</div>
        <div class="view-controls" role="group" aria-label="Jumlah kolom tabel">
          <button type="button" :class="{ active: !allColumns }" @click="allColumns = false">Ringkas</button>
          <button type="button" :class="{ active: allColumns }" @click="allColumns = true">22 kolom</button>
        </div>
      </div>

      <!-- Navigasi horizontal hanya untuk tabel, bukan seluruh halaman -->
      <div v-if="!loading" class="capaian-scroll-tools">
        <span>Geser tabel ke samping untuk melihat kolom lainnya.</span>
        <div class="capaian-scroll-buttons">
          <button type="button" @click="geserTabel(-420)" aria-label="Geser tabel ke kiri">← Kiri</button>
          <button type="button" @click="geserTabel(420)" aria-label="Geser tabel ke kanan">Kanan →</button>
        </div>
      </div>
      <div v-if="loading" class="empty">Memuat data dari Supabase...</div>
      <div v-else ref="tableScroll" class="table-wrap capaian-table-scroll" role="region" aria-label="Tabel capaian imunisasi, geser ke samping untuk melihat kolom lainnya" tabindex="0">
        <table class="capaian-table">
          <thead><tr><th>No</th><th v-for="[label,key] in columns" :key="key">{{ label }}</th><th>Aksi</th></tr></thead>
          <tbody>
            <tr v-if="!shown.length"><td :colspan="columns.length + 2" class="empty">Belum ada data. Klik Import Excel untuk menambahkan catatan capaian.</td></tr>
            <tr v-for="(row, index) in shown" :key="row.id">
              <td>{{ (page - 1) * limit + index + 1 }}</td>
              <td v-for="[,key] in columns" :key="key" :class="['value-cell', { 'nik-column': isNikColumn(key) }]">
                <div v-if="key === 'status_imunisasi'" class="status-pill">{{ shownValue(row,key) }}</div>
                <div v-else>
                  <span :class="{ 'bold-name': key === 'nama_anak' }">{{ shownValue(row,key) }}</span>
                  <span v-if="needsNikCheck(row,key)" class="warning-tag" title="Nomor tidak berformat 16 digit, verifikasi dengan dokumen sumber">Perlu verifikasi</span>
                </div>
              </td>
              <td class="actions"><div class="action-buttons">
                <button type="button" class="detail" @click="openDetail(row)"><Eye :size="14" /> Detail</button>
                <button type="button" class="edit" @click="openDetail(row, true)"><Pencil :size="14" /> Ubah</button>
                <button type="button" class="archive" :disabled="busy" @click="archive(row)"><Archive :size="14" /> Arsipkan</button>
              </div></td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="footer">
        <span>Menampilkan {{ filtered.length ? (page - 1) * limit + 1 : 0 }}–{{ Math.min(page * limit, filtered.length) }} dari {{ filtered.length }}</span>
        <div class="pagination"><button type="button" :disabled="page === 1" @click="page--"><ChevronLeft :size="16" /></button><strong>{{ page }} / {{ pageCount }}</strong><button type="button" :disabled="page >= pageCount" @click="page++"><ChevronRight :size="16" /></button></div>
      </div>
    </div>

    <section v-if="preview" class="preview-panel" aria-label="Konfirmasi import">
      <h3><Upload :size="18" /> Konfirmasi Import Excel</h3>
      <p><strong>{{ preview.filename }}</strong></p>
      <p><strong>{{ preview.valid.length }}</strong> baris dapat diproses; <strong>{{ preview.gagal.length }}</strong> gagal/duplikat internal.</p>
      <div class="notice-warning">
        <AlertTriangle :size="16" />
        <div>{{ preview.warnings.nik_anak_tidak_valid }} NIK Anak belum 16 digit; {{ preview.warnings.ibu_tidak_ada }} Nama Ibu Kandung kosong. Nilai asli disimpan untuk verifikasi, bukan dianggap NIK resmi.</div>
      </div>
      <p class="hint">Data riwayat capaian disimpan terpisah dari jadwal bayi. Import tidak otomatis menandai vaksin sudah diberikan pada jadwal SIPERO.</p>
      <div class="capaian-buttons">
        <button class="btn primary" type="button" :disabled="busy || !preview.valid.length" @click="importRows">{{ busy ? 'Memproses...' : `Import ${preview.valid.length} Baris` }}</button>
        <button class="btn secondary" type="button" :disabled="busy" @click="preview = null">Batal</button>
        <button v-if="preview.gagal.length" class="btn secondary" type="button" @click="unduhLaporanGagal(preview.gagal)">Unduh baris bermasalah</button>
      </div>
    </section>
    <section v-if="result && result.gagal.length" class="preview-panel">
      <p><strong>Hasil:</strong> {{ result.saved }} baru, {{ result.duplicate }} duplikat, {{ result.gagal.length }} gagal.</p>
      <button type="button" class="btn secondary" @click="unduhLaporanGagal(result.gagal)"><Download :size="15" /> Unduh laporan gagal</button>
    </section>

    <div v-if="activeRecord" class="modal-backdrop" @click.self="!busy && (activeRecord = null)">
      <section class="modal" role="dialog" aria-modal="true" :aria-label="editMode ? 'Ubah capaian' : 'Detail capaian'">
        <header class="modal-header"><h3>{{ editMode ? 'Ubah Catatan Capaian' : 'Detail Capaian Imunisasi' }}</h3><button type="button" class="close" :disabled="busy" @click="activeRecord = null"><X :size="20" /></button></header>
        <p class="hint">{{ editMode ? 'Perubahan identitas dan capaian tersimpan dalam audit database.' : 'Seluruh informasi 22 kolom sesuai data Excel.' }}</p>
        <form v-if="editMode" @submit.prevent="saveEdit">
          <div class="modal-grid">
            <label v-for="[label,key] in KOLOM_SUMBER" :key="key">{{ label }}
              <select v-if="key === 'jenis_kelamin_anak'" v-model="editForm[key]"><option>Laki-laki</option><option>Perempuan</option></select>
              <input v-else :type="['tanggal_lahir_anak', 'tanggal_imunisasi', 'tanggal_input_data'].includes(key) ? 'date' : 'text'" v-model="editForm[key]" :maxlength="key === 'alamat_domisili_individu' ? 500 : 180" />
            </label>
          </div>
          <div class="modal-footer"><button type="button" class="btn secondary" @click="editMode = false">Batal</button><button type="submit" class="btn primary" :disabled="busy">{{ busy ? 'Menyimpan...' : 'Simpan Perubahan' }}</button></div>
        </form>
        <div v-else class="detail-grid">
          <template v-for="[label,key] in KOLOM_SUMBER" :key="key"><span>{{ label }}</span><strong>{{ shownValue(activeRecord, key) }} <em v-if="needsNikCheck(activeRecord,key)">Perlu verifikasi</em></strong></template>
        </div>
        <div v-if="!editMode" class="modal-footer"><button type="button" class="btn secondary" @click="editMode = true">Ubah Data</button><button type="button" class="btn primary" @click="activeRecord = null">Tutup</button></div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.capaian-page{width:100%;display:grid;gap:15px;color:#173f36}
.capaian-hero,.card-heading,.footer,.table-settings{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap}
.capaian-hero h2{font-size:26px;margin:7px 0 4px}.capaian-hero p,.card-heading p{margin:0;color:#72867d;font-size:12px;line-height:1.6}
.eyebrow{display:flex;align-items:center;gap:7px;font-weight:800;color:#008c6a;font-size:12px;letter-spacing:.03em}
.capaian-buttons{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.btn{display:inline-flex;gap:7px;align-items:center;border-radius:9px;padding:10px 13px;font-weight:700;font-size:12px;cursor:pointer}.primary{background:#078e6d;color:white;border:1px solid #078e6d}.secondary{background:white;color:#077c5b;border:1px solid #cfe5d9}.btn:disabled,.action-buttons button:disabled{opacity:.55;cursor:not-allowed}
.offscreen{display:none}.capaian-card,.preview-panel{background:white;border:1px solid #dceae3;border-radius:18px;padding:19px;box-shadow:0 4px 12px #163e3208}.card-heading h3,.preview-panel h3{display:flex;align-items:center;gap:8px;margin:0 0 5px;font-size:18px}.card-heading h3 svg{color:#078e69}
.filters{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.filters select,.search-box{background:#fff;border:1px solid #d4e4dc;border-radius:9px;padding:10px;color:#255346;font:inherit;font-size:12px}.search-box{display:flex;align-items:center;gap:7px;padding:0 10px}.search-box input{border:0;outline:0;padding:11px 2px;min-width:245px;font:inherit;font-size:12px;color:#183f34}
.table-settings{align-items:center;margin:15px 0}.privacy{display:flex;align-items:center;gap:7px;color:#638174;font-size:11px}.view-controls{display:flex;gap:3px;background:#eaf5ef;border-radius:9px;padding:3px}.view-controls button{border:0;background:transparent;padding:7px 12px;border-radius:7px;color:#427262;font-weight:700;font-size:11px;cursor:pointer}.view-controls button.active{background:#fff;color:#087957;box-shadow:0 1px 5px #163e3215}
.table-wrap{width:100%;max-width:100%;overflow:auto;border:1px solid #e0e9e4;border-radius:11px}.capaian-table{border-collapse:collapse;width:100%;min-width:1500px;font-size:12px;text-align:left}.capaian-table th{position:sticky;top:0;z-index:1;background:#e3f4eb;color:#2c5345;font-weight:800;padding:13px 11px;white-space:nowrap}.capaian-table td{padding:12px 11px;border-bottom:1px solid #edf1ef;vertical-align:middle;max-width:310px;overflow-wrap:anywhere}.capaian-table tr:nth-child(even){background:#f9fbfa}.value-cell{min-width:115px}.value-cell:nth-child(3){min-width:180px}.nik-column{font-variant-numeric:tabular-nums;min-width:145px}.bold-name{font-weight:800}.warning-tag{display:block;margin-top:5px;font-size:10px;color:#9b6212;background:#fff4d9;border-radius:5px;width:max-content;padding:3px 5px}.status-pill{display:inline-block;background:#e5f7eb;color:#117a51;border-radius:20px;padding:6px 9px;font-weight:700;text-transform:capitalize}.actions{min-width:240px}.action-buttons{display:flex;gap:5px}.action-buttons button{display:inline-flex;align-items:center;gap:5px;border-radius:8px;padding:8px;font-size:11px;background:#fff;cursor:pointer;white-space:nowrap}.action-buttons .detail{color:#07836a;border:1px solid #b9ded2}.action-buttons .edit{color:#19749e;border:1px solid #b4d4e6}.action-buttons .archive{color:#ac6923;border:1px solid #f2cf9f}
.footer{align-items:center;margin-top:14px;color:#718579;font-size:12px}.pagination{display:flex;align-items:center;gap:10px}.pagination button{display:grid;place-items:center;border:1px solid #cfdfd5;border-radius:8px;background:#fff;padding:7px;cursor:pointer}.pagination button:disabled{opacity:.4;cursor:not-allowed}
.message{display:flex;align-items:center;gap:9px;padding:12px 15px;border-radius:10px;font-size:12px}.danger{background:#fff0f0;color:#a73131}.success{background:#e7f8ee;color:#05704d}.preview-panel{display:grid;gap:12px}.preview-panel p{margin:0;font-size:12px}.notice-warning{display:flex;gap:7px;background:#fff8e8;color:#805f25;border:1px solid #f3dfb3;padding:10px;border-radius:9px;font-size:12px}.hint{color:#778b80!important;font-size:12px!important;line-height:1.6}.empty{text-align:center;padding:28px;color:#718a80}
.modal-backdrop{position:fixed;inset:0;z-index:2000;background:#132e28a8;display:grid;place-items:center;padding:18px}.modal{width:min(900px,100%);max-height:90vh;overflow:auto;background:#fff;border-radius:17px;padding:23px;box-sizing:border-box}.modal-header{display:flex;align-items:center;justify-content:space-between;gap:10px}.modal-header h3{margin:0}.close{border:0;background:none;cursor:pointer}.detail-grid{display:grid;grid-template-columns:190px minmax(0,1fr);gap:12px;border-top:1px solid #e5efea;padding-top:15px;font-size:12px}.detail-grid span{color:#70877b}.detail-grid strong{overflow-wrap:anywhere}.detail-grid em{color:#ac6923;font-style:normal;font-size:10px}.modal-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}.modal-grid label{font-size:12px;font-weight:700;display:grid;gap:5px}.modal-grid input,.modal-grid select{width:100%;box-sizing:border-box;padding:10px;border:1px solid #cbded5;border-radius:8px;font-size:12px}.modal-footer{display:flex;justify-content:flex-end;gap:8px;margin-top:15px}
@media(max-width:760px){.capaian-hero h2{font-size:21px}.search-box input{min-width:140px;width:150px}.modal-grid{grid-template-columns:1fr}.detail-grid{grid-template-columns:130px minmax(0,1fr)}.capaian-card{padding:12px}}

/* PERBAIKAN LAYOUT: TABEL HANYA BOLEH SCROLL DI AREA TABEL */
.capaian-page {
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
  grid-template-columns: minmax(0, 1fr);
}
.capaian-hero,
.card-heading,
.table-settings,
.footer {
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
}
.capaian-hero > div:first-child,
.card-heading > div:first-child {
  min-width: 0;
  flex: 1 1 250px;
}
.capaian-hero p,
.card-heading p {
  overflow-wrap: anywhere;
}
.capaian-buttons {
  max-width: 100%;
  justify-content: flex-start;
}
.capaian-card,
.preview-panel {
  min-width: 0;
  max-width: 100%;
  width: 100%;
  box-sizing: border-box;
}
.filters {
  min-width: 0;
  flex: 1 1 520px;
  justify-content: flex-end;
}
.filters .search-box {
  min-width: 0;
  flex: 1 1 210px;
}
.filters .search-box input {
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
}
.filters select {
  flex: 0 1 145px;
  min-width: 110px;
  max-width: 100%;
}
.table-wrap {
  display: block;
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  max-width: 100%;
  overflow-x: auto;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: thin;
  overscroll-behavior-inline: contain;
}
.capaian-table {
  width: max-content;
  min-width: 100%;
  table-layout: auto;
}
.capaian-table .nik-column {
  white-space: nowrap;
  overflow-wrap: normal;
}
.capaian-table td,
.capaian-table th {
  box-sizing: border-box;
}
@media (max-width: 850px) {
  .card-heading {
    flex-direction: column;
    align-items: stretch;
  }
  .filters {
    width: 100%;
    flex: 1 1 auto;
    justify-content: flex-start;
  }
  .capaian-hero {
    align-items: stretch;
    flex-direction: column;
  }
  .capaian-hero .capaian-buttons {
    justify-content: flex-start;
  }
  .capaian-table {
    font-size: 11px;
  }
}


/* ===========================================================
   SCROLL HORIZONTAL SEPERTI TABEL DAFTAR IDENTITAS BAYI
   Jangan melebarkan halaman, hanya isi tabel yang bergeser.
   =========================================================== */
.capaian-page {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  width: 100%;
  max-width: 100%;
  min-width: 0;
  box-sizing: border-box;
}
.capaian-card,
.capaian-hero,
.card-heading,
.table-settings,
.footer {
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
}
.capaian-card {
  width: 100%;
  overflow: hidden;
}
.capaian-table-scroll {
  display: block;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  box-sizing: border-box;
  overflow-x: auto;
  overflow-y: auto;
  overscroll-behavior-x: contain;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: thin;
  scrollbar-color: #7dad96 #eaf4ee;
}
.capaian-table-scroll::-webkit-scrollbar {
  height: 10px;
}
.capaian-table-scroll::-webkit-scrollbar-track {
  background: #eaf4ee;
  border-radius: 6px;
}
.capaian-table-scroll::-webkit-scrollbar-thumb {
  background: #8cbaa1;
  border-radius: 6px;
  border: 2px solid #eaf4ee;
}
.capaian-table-scroll .capaian-table {
  width: max-content;
  min-width: 100%;
  max-width: none;
  table-layout: auto;
  border-collapse: collapse;
}
.capaian-table-scroll .capaian-table th {
  white-space: nowrap;
}
.capaian-table-scroll .capaian-table .nik-column {
  white-space: nowrap;
  overflow-wrap: normal;
}
.capaian-scroll-tools {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  margin: 0 0 9px;
  font-size: 11px;
  color: #527568;
}
.capaian-scroll-buttons {
  display: flex;
  gap: 7px;
}
.capaian-scroll-buttons button {
  cursor: pointer;
  padding: 7px 12px;
  border-radius: 8px;
  border: 1px solid #c7dfd2;
  background: #f6fcf8;
  color: #087956;
  font: inherit;
  font-weight: 750;
}
.capaian-scroll-buttons button:hover,
.capaian-scroll-buttons button:focus-visible {
  background: #e2f7eb;
}
</style>
