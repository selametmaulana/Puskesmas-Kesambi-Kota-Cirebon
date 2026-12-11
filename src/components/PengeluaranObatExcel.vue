<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { getCurrentRole } from '../store/roleAuth'
import {
  FileSpreadsheet, Upload, Download, RefreshCw, Search,
  CalendarDays, ShieldCheck, AlertCircle, CheckCircle2,
  ChevronLeft, ChevronRight, Clock3, Pencil, X, MessageCircle
} from 'lucide-vue-next'
import {
  bacaLaporanPengeluaranObat,
  listPengeluaranObat,
  simpanBatchPengeluaranObat,
  eksporPengeluaranObat,
  simpanRencanaPengeluaranObat
} from '../services/pengeluaranObatExcelService'

const emit = defineEmits(['jadwalkan'])
const canImport = ref(false)
const rows = ref([])
const loading = ref(false)
const importing = ref(false)
const exporting = ref(false)
const error = ref('')
const success = ref('')
const query = ref('')
const periodFilter = ref('semua')
const page = ref(1)
const limit = 10
const fileInput = ref(null)
const preview = ref(null)
const result = ref(null)

// Form khusus register Excel: tidak memerlukan tanggal lahir,
// jenis kelamin, atau jenis pelayanan yang tidak tersedia di sumber.
const rencanaAktif = ref(null)
const menyimpanRencana = ref(false)
const rencanaError = ref('')
const formRencana = ref({
  no_hp: '', tanggal: '', wa_opt_in: false, wa_opt_in_sumber: ''
})

function bukaRencana(row) {
  rencanaAktif.value = row
  rencanaError.value = ''
  formRencana.value = {
    no_hp: row.no_hp || '',
    tanggal: row.tanggal_rencana_pengambilan_obat || '',
    wa_opt_in: row.wa_opt_in === true,
    wa_opt_in_sumber: row.wa_opt_in_sumber || ''
  }
}

function tutupRencana() {
  if (!menyimpanRencana.value) rencanaAktif.value = null
}

function nomorWA(value) {
  const raw = String(value || '').trim()
  if (!raw) return null
  let digit = raw.replace(/\D/g, '')
  if (digit.startsWith('0')) digit = `62${digit.slice(1)}`
  else if (digit.startsWith('8')) digit = `62${digit}`
  if (!/^62[0-9]{8,13}$/.test(digit)) {
    throw new Error('Nomor HP harus valid, misalnya 081234567890 atau 6281234567890.')
  }
  return digit
}

async function simpanRencana() {
  if (!rencanaAktif.value || menyimpanRencana.value || !canImport.value) return
  rencanaError.value = ''
  success.value = ''
  let phone
  try {
    phone = nomorWA(formRencana.value.no_hp)
    if (formRencana.value.wa_opt_in) {
      if (!phone) throw new Error('No HP/WhatsApp wajib diisi bila ada persetujuan WA.')
      if (!['Tertulis', 'Lisan terdokumentasi'].includes(formRencana.value.wa_opt_in_sumber)) {
        throw new Error('Pilih sumber persetujuan WhatsApp yang sudah diverifikasi.')
      }
    }
  } catch (e) {
    rencanaError.value = e.message
    return
  }

  menyimpanRencana.value = true
  try {
    const updated = await simpanRencanaPengeluaranObat(rencanaAktif.value.id, {
      no_hp: phone,
      tanggal: formRencana.value.tanggal || null,
      wa_opt_in: formRencana.value.wa_opt_in,
      wa_opt_in_sumber: formRencana.value.wa_opt_in
        ? formRencana.value.wa_opt_in_sumber : null
    })
    // Perbarui tabel lokal tanpa mereset filter/pagination.
    rows.value = rows.value.map(row => row.id === updated.id ? updated : row)
    rencanaAktif.value = null
    success.value = 'Data rencana tersimpan di Supabase. Pengiriman WhatsApp tidak dilakukan otomatis.'
  } catch (e) {
    rencanaError.value = e.message || 'Gagal menyimpan rencana ke Supabase.'
  } finally {
    menyimpanRencana.value = false
  }
}

// Pesan netral tanpa nama obat, diagnosis, atau status klinis.
// Tautan ini hanya membuka WhatsApp; petugas tetap perlu menekan Kirim.
function tautanWA(row) {
  if (!row.wa_opt_in || !row.no_hp || !row.tanggal_rencana_pengambilan_obat) return null
  if (row.tanggal_rencana_pengambilan_obat < new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(new Date())) return null
  let phone
  try { phone = nomorWA(row.no_hp) } catch { return null }
  if (!phone) return null
  const pesan = [
    'PUSKESMAS KESAMBI KOTA CIREBON',
    'Pengingat jadwal pelayanan',
    '',
    `Kami mengingatkan jadwal kunjungan Anda pada ${tampilTanggal(row.tanggal_rencana_pengambilan_obat)} di Puskesmas Kesambi Kota Cirebon.`,
    'Apabila berhalangan, silakan hubungi petugas.',
    '',
    'Jika tidak ingin menerima pengingat berikutnya, beri tahu petugas kami.'
  ].join('\n')
  return `https://wa.me/${phone}?text=${encodeURIComponent(pesan)}`
}

function tampilTanggal(iso) {
  if (!iso) return 'Belum ditentukan'
  const d = new Date(`${String(iso).slice(0, 10)}T12:00:00+07:00`)
  return Number.isNaN(d.getTime()) ? String(iso) : new Intl.DateTimeFormat('id-ID', {
    day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta'
  }).format(d)
}

async function muat() {
  loading.value = true
  error.value = ''
  try {
    rows.value = await listPengeluaranObat()
  } catch (e) {
    error.value = e.message || 'Gagal memuat register pengeluaran obat.'
  } finally {
    loading.value = false
  }
}

const daftarPeriode = computed(() => [...new Set(rows.value.map(r => r.periode_awal).filter(Boolean))].sort().reverse())
const filtered = computed(() => {
  const q = query.value.trim().toLocaleLowerCase('id-ID')
  return rows.value.filter(r => {
    if (periodFilter.value !== 'semua' && r.periode_awal !== periodFilter.value) return false
    if (!q) return true
    return [r.id_pasien_sumber, r.nama_pasien, r.alamat_lengkap, r.daftar_obat, r.no_hp]
      .some(x => String(x ?? '').toLocaleLowerCase('id-ID').includes(q))
  })
})
const pages = computed(() => Math.max(1, Math.ceil(filtered.value.length / limit)))
const visible = computed(() => filtered.value.slice((page.value - 1) * limit, page.value * limit))
watch([query, periodFilter], () => { page.value = 1 })
watch(pages, n => { if (page.value > n) page.value = n })

async function pilihExcel(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  if (!canImport.value) { error.value = 'Hanya petugas obat aktif dan disetujui yang dapat impor.'; return }
  preview.value = null
  result.value = null
  error.value = ''
  success.value = ''
  importing.value = true
  try {
    const parsed = await bacaLaporanPengeluaranObat(file)
    const existing = new Set(rows.value.map(r => [r.periode_awal, r.id_pasien_sumber, r.daftar_obat].join('::')))
    const ready = []
    const skippedLocal = []
    for (const entry of parsed.valid) {
      const key = [parsed.periode.mulai, entry.data.id_pasien_sumber, entry.data.daftar_obat].join('::')
      if (existing.has(key)) skippedLocal.push({ baris: entry.baris, alasan: 'Sudah ada dalam database pada periode ini.' })
      else ready.push(entry)
    }
    preview.value = { ...parsed, ready, problems: [...parsed.invalid, ...skippedLocal] }
  } catch (e) {
    error.value = e.message || 'Excel tidak dapat dibaca.'
  } finally {
    importing.value = false
  }
}

async function simpanImport() {
  if (!preview.value || importing.value || !preview.value.ready.length || !canImport.value) return
  importing.value = true
  error.value = ''
  success.value = ''
  let inserted = 0
  let skipped = 0
  let processed = 0
  const ready = preview.value.ready
  const failed = [...preview.value.problems]
  try {
    // Server menjalankan satu transaksi untuk setiap batch; perbarui hasil per batch.
    for (let i = 0; i < ready.length; i += 25) {
      const chunk = ready.slice(i, i + 25)
      try {
        const r = await simpanBatchPengeluaranObat(
          chunk.map(x => x.data), preview.value.periode, preview.value.namaFile
        )
        inserted += Number(r?.inserted ?? 0)
        skipped += Number(r?.skipped ?? 0)
        processed += chunk.length
      } catch (e) {
        failed.push({
          baris: chunk.map(x => x.baris).join(', '),
          alasan: `Batch gagal: ${e.message || 'kesalahan Supabase'}`
        })
      }
    }
    result.value = { inserted, skipped, processed, failed }
    preview.value = null
    await muat()
    success.value = `Import selesai: ${inserted} disimpan, ${skipped} duplikat database, ${failed.length} baris/batch tidak diproses.`
  } catch (e) {
    error.value = e.message || 'Import gagal.'
  } finally {
    importing.value = false
  }
}

async function exportExcel() {
  if (!filtered.value.length || exporting.value) return
  if (!window.confirm('File ekspor berisi informasi pasien dan obat yang bersifat rahasia. Unduh hanya di perangkat kerja berwenang?')) return
  exporting.value = true
  error.value = ''
  try {
    await eksporPengeluaranObat(filtered.value)
  } catch (e) {
    error.value = e.message || 'Gagal mengekspor data.'
  } finally {
    exporting.value = false
  }
}

onMounted(async () => {
  try {
    const account = await getCurrentRole()
    canImport.value = account?.role === 'petugas_obat'
  } catch {
    canImport.value = false
  }
  await muat()
})
</script>

<template>
  <section class="register-page">
    <div class="register-heading">
      <div>
        <p class="eyebrow"><FileSpreadsheet :size="16" /> LAPORAN PENGELUARAN OBAT</p>
        <h2>Data Pasien — Sesuai Excel</h2>
        <p>Menampilkan register pengeluaran obat sesuai tujuh kolom laporan yang diimpor.</p>
      </div>
      <div class="toolbar">
        <button type="button" class="reg-btn" :disabled="loading" @click="muat"><RefreshCw :size="16" /> Muat Ulang</button>
        <button type="button" class="reg-btn" :disabled="exporting || !filtered.length" @click="exportExcel"><Download :size="16" /> Export Excel</button>
        <button v-if="canImport" type="button" class="reg-btn primary" :disabled="importing" @click="fileInput?.click()"><Upload :size="16" /> {{ importing ? 'Memproses...' : 'Import Excel' }}</button>
        <input ref="fileInput" class="hidden" type="file" accept=".xlsx" @change="pilihExcel" />
      </div>
    </div>

    <p class="privacy-note"><ShieldCheck :size="16" /> Informasi pasien dan obat bersifat rahasia. File Excel tidak memuat persetujuan WhatsApp, sehingga import tidak akan membuat atau mengirim pengingat otomatis.</p>
    <div v-if="error" class="reg-alert reg-error" role="alert"><AlertCircle :size="17" /> {{ error }}</div>
    <div v-if="success" class="reg-alert reg-success" role="status"><CheckCircle2 :size="17" /> {{ success }}</div>

    <section v-if="preview" class="preview-card">
      <div class="preview-top">
        <h3>Konfirmasi Import Excel</h3>
        <button type="button" class="close-btn" title="Tutup" :disabled="importing" @click="preview = null"><X :size="18" /></button>
      </div>
      <p><b>File:</b> {{ preview.namaFile }} · <b>Sheet:</b> {{ preview.sheet }}</p>
      <p><b>Periode:</b> {{ tampilTanggal(preview.periode.mulai) }} – {{ tampilTanggal(preview.periode.akhir) }}</p>
      <div class="preview-stats"><span>{{ preview.ready.length }} siap diimpor</span><span>{{ preview.problems.length }} tidak valid / duplikat</span></div>
      <p v-if="preview.problems.length" class="problem-text">Contoh masalah: baris {{ preview.problems[0].baris }} — {{ preview.problems[0].alasan }}. Perbaiki Excel lalu impor ulang untuk baris yang gagal.</p>
      <div class="toolbar">
        <button type="button" class="reg-btn primary" :disabled="importing || !preview.ready.length" @click="simpanImport">{{ importing ? 'Menyimpan...' : `Konfirmasi Import ${preview.ready.length} Data` }}</button>
        <button type="button" class="reg-btn" :disabled="importing" @click="preview = null">Batal</button>
      </div>
    </section>
    <p v-if="result?.failed?.length" class="problem-text">Terdapat {{ result.failed.length }} masalah pada proses terakhir. Periksa konsol/error, kemudian ulangi file setelah diperbaiki; data yang sudah tersimpan akan dilewati sebagai duplikat.</p>

    <section class="register-card">
      <div class="table-toolbar">
        <div><h3>Daftar Pengeluaran Obat</h3><small>{{ filtered.length }} catatan ditemukan dari {{ rows.length }} catatan yang dimuat</small></div>
        <div class="filters">
          <label class="search"><Search :size="16" /><input v-model="query" placeholder="Cari ID, nama, alamat atau obat..." aria-label="Cari register" /></label>
          <select v-model="periodFilter" aria-label="Filter periode laporan">
            <option value="semua">Semua periode</option>
            <option v-for="p in daftarPeriode" :key="p" :value="p">{{ tampilTanggal(p) }}</option>
          </select>
        </div>
      </div>
      <p class="scroll-hint">Geser tabel ke kanan atau kiri untuk melihat seluruh kolom.</p>
      <div class="register-scroll" tabindex="0" aria-label="Tabel pengeluaran obat dapat digeser horizontal">
        <table class="register-table">
          <thead><tr>
            <th>No.</th>
            <th>Id Pasien</th>
            <th>Nama Pasien</th>
            <th>Alamat Lengkap</th>
            <th>Daftar Obat</th>
            <th>NO HP</th>
            <th>TGL RENCANA PENGAMBILAN OBAT</th>
            <th>Aksi</th>
          </tr></thead>
          <tbody>
            <tr v-if="loading"><td colspan="8" class="empty">Memuat data dari Supabase...</td></tr>
            <tr v-else-if="!visible.length"><td colspan="8" class="empty">Belum ada data. Gunakan Import Excel untuk menambahkan laporan.</td></tr>
            <tr v-for="(row, idx) in (loading ? [] : visible)" :key="row.id">
              <td>{{ (page - 1) * limit + idx + 1 }}</td>
              <td class="id-cell">{{ row.id_pasien_sumber }}</td>
              <td><strong>{{ row.nama_pasien }}</strong></td>
              <td class="address-cell">{{ row.alamat_lengkap || '—' }}</td>
              <td class="medicine-cell">{{ row.daftar_obat }}</td>
              <td class="id-cell">{{ row.no_hp || 'Belum ada' }}</td>
              <td><span class="date-cell"><CalendarDays :size="15" /> {{ tampilTanggal(row.tanggal_rencana_pengambilan_obat) }}</span></td>
              <td>
                <div class="aksi-rencana">
                  <button v-if="canImport" type="button" class="reg-btn small"
                    title="Jadwalkan Pengingat Obat" :aria-label="'Jadwalkan pengingat untuk ' + row.nama_pasien"
                    @click="emit('jadwalkan', row)"><Clock3 :size="18" /></button>
                  <button v-if="canImport" type="button" class="reg-btn small" title="Edit rencana register" @click="bukaRencana(row)"><Pencil :size="15" /> Edit</button>
                  <a v-if="canImport && tautanWA(row)" class="reg-btn small" :href="tautanWA(row)"
                    target="_blank" rel="noopener noreferrer" title="Buka WhatsApp; petugas harus menekan Kirim">
                    <MessageCircle :size="15" /> Buka WA
                  </a>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="footer-row">
        <span>Menampilkan {{ filtered.length ? (page - 1) * limit + 1 : 0 }}–{{ Math.min(page * limit, filtered.length) }} dari {{ filtered.length }} catatan</span>
        <div class="pager">
          <button type="button" :disabled="page <= 1" aria-label="Halaman sebelumnya" @click="page--"><ChevronLeft :size="17" /></button>
          <b>{{ page }} / {{ pages }}</b>
          <button type="button" :disabled="page >= pages" aria-label="Halaman berikutnya" @click="page++"><ChevronRight :size="17" /></button>
        </div>
      </div>
    </section>

    <!-- Modal khusus aksi pada REGISTER EXCEL, bukan form pasien lama -->
    <div v-if="rencanaAktif" class="reg-modal-backdrop" @click.self="tutupRencana">
      <form class="reg-modal" role="dialog" aria-modal="true" aria-labelledby="judul-rencana" @submit.prevent="simpanRencana">
        <header class="reg-modal-header">
          <div><h3 id="judul-rencana">Edit Rencana di Register</h3>
            <p>Gunakan ikon jam untuk membuat jadwal WhatsApp.</p></div>
          <button type="button" class="close-btn" aria-label="Tutup formulir" :disabled="menyimpanRencana" @click="tutupRencana"><X :size="20" /></button>
        </header>

        <div v-if="rencanaError" class="reg-alert reg-error" role="alert"><AlertCircle :size="17" /> {{ rencanaError }}</div>
        <div class="reg-fields">
          <label>ID Pasien <input :value="rencanaAktif.id_pasien_sumber" type="text" readonly /></label>
          <label>Nama Pasien <input :value="rencanaAktif.nama_pasien" type="text" readonly /></label>
          <label class="reg-field-wide">Alamat Lengkap <textarea :value="rencanaAktif.alamat_lengkap || '—'" rows="2" readonly /></label>
          <label class="reg-field-wide">Daftar Obat <textarea :value="rencanaAktif.daftar_obat" rows="2" readonly /></label>
          <label>No HP / WhatsApp
            <input v-model="formRencana.no_hp" type="tel" inputmode="tel" maxlength="18" placeholder="081234567890 (boleh kosong)" autocomplete="off" />
          </label>
          <label>Tanggal Rencana Pengambilan Obat
            <input v-model="formRencana.tanggal" type="date" />
          </label>
        </div>

        <div class="reg-consent">
          <label class="reg-consent-check">
            <input v-model="formRencana.wa_opt_in" type="checkbox" />
            <span>Pasien telah memberikan persetujuan khusus untuk menerima pengingat WhatsApp.</span>
          </label>
          <label v-if="formRencana.wa_opt_in">Sumber persetujuan
            <select v-model="formRencana.wa_opt_in_sumber" required>
              <option value="" disabled>Pilih sumber yang benar-benar diperoleh</option>
              <option>Tertulis</option>
              <option>Lisan terdokumentasi</option>
            </select>
          </label>
          <p>Jika belum ada persetujuan, biarkan kosong. Penyimpanan ini tidak mengirim WA otomatis dan tidak mengubah status pengambilan obat.</p>
        </div>

        <footer class="reg-modal-actions">
          <button type="button" class="reg-btn" :disabled="menyimpanRencana" @click="tutupRencana">Batal</button>
          <button type="submit" class="reg-btn primary" :disabled="menyimpanRencana">
            {{ menyimpanRencana ? 'Menyimpan...' : 'Simpan Rencana ke Supabase' }}
          </button>
        </footer>
      </form>
    </div>
  </section>
</template>

<style scoped>
.register-page{width:100%;max-width:100%;min-width:0;display:grid;gap:15px;color:#194638}
.register-heading,.table-toolbar,.footer-row{display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap}
.register-heading h2{font-size:22px;margin:6px 0;color:#174437}
.register-heading p:not(.eyebrow){color:#738b82;font-size:13px;margin:0}
.eyebrow{display:flex;align-items:center;gap:7px;font-weight:800;color:#07865f;font-size:11px;letter-spacing:.05em;margin:0}
.toolbar{display:flex;flex-wrap:wrap;gap:8px}
.reg-btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;padding:10px 12px;border:1px solid #cce5d9;background:#fff;color:#087b59;border-radius:10px;font-weight:750;font-size:12px;cursor:pointer;white-space:nowrap}
.reg-btn.primary{background:#068b64;color:white;border-color:#068b64}
.reg-btn.small{padding:7px 9px;font-size:11px}
.reg-btn:disabled{opacity:.5;cursor:not-allowed}
.hidden{display:none}
.privacy-note{background:#edf8f1;border:1px solid #d7eade;color:#4d7666;padding:12px 14px;border-radius:12px;font-size:12px;margin:0;display:flex;align-items:flex-start;gap:8px;line-height:1.6}
.privacy-note svg{flex-shrink:0}
.reg-alert{padding:12px 14px;border-radius:10px;display:flex;align-items:center;gap:8px;font-size:12px}
.reg-error{background:#fff0ef;color:#ac3939}.reg-success{background:#e6f8ed;color:#166c4c}
.preview-card,.register-card{min-width:0;width:100%;max-width:100%;box-sizing:border-box;background:#fff;border:1px solid #dfebe4;border-radius:17px;padding:18px;box-shadow:0 4px 18px #1d54300a}
.preview-card{display:grid;gap:8px;background:#f7fffa}
.preview-card h3,.register-card h3{font-size:16px;margin:0;color:#174637}
.preview-card p{margin:0;font-size:12px;color:#5a7c6e}
.preview-top{display:flex;justify-content:space-between;align-items:center}
.close-btn{border:0;background:transparent;color:#567a6a;cursor:pointer}
.preview-stats{display:flex;gap:12px;flex-wrap:wrap;font-size:12px;font-weight:800;color:#086849}
.problem-text{font-size:12px;color:#ad5a1d;line-height:1.5;margin:2px 0}
.table-toolbar{margin-bottom:12px}
.table-toolbar small{display:block;margin-top:6px;font-size:12px;color:#779085}
.filters{display:flex;flex-wrap:wrap;gap:8px}
.search{display:flex;align-items:center;gap:8px;border:1px solid #cfe3d9;padding:0 10px;border-radius:10px;color:#6f9382}
.search input{border:0;outline:0;padding:11px 0;min-width:0;width:260px;font:inherit;font-size:12px;background:transparent;color:#1c4939}
.filters select{padding:10px;border:1px solid #cfe3d9;border-radius:10px;font-size:12px;color:#285443;background:white}
.scroll-hint{font-size:11px;color:#728b80;margin:4px 0 12px}
.register-scroll{width:100%;max-width:100%;min-width:0;overflow-x:auto;overscroll-behavior-x:contain;-webkit-overflow-scrolling:touch;border:1px solid #e6f0ea;border-radius:11px}
.register-scroll:focus-visible{outline:2px solid #07865f;outline-offset:2px}
.register-table{width:max-content;min-width:100%;border-collapse:collapse;font-size:12px;text-align:left}
.register-table th{padding:13px 14px;background:#e5f6ed;color:#245948;font-weight:800;white-space:nowrap;border-bottom:1px solid #d2e9da}
.register-table td{padding:14px;border-bottom:1px solid #ebf1ed;vertical-align:middle;max-width:380px}
.register-table tbody tr:nth-child(even){background:#f9fcfa}
.register-table tbody tr:hover{background:#f0faf4}
.register-table th:nth-child(1),.register-table td:nth-child(1){min-width:40px}
.register-table th:nth-child(2),.register-table td:nth-child(2){min-width:145px}
.register-table th:nth-child(3),.register-table td:nth-child(3){min-width:170px}
.register-table th:nth-child(4),.register-table td:nth-child(4){min-width:170px}
.register-table th:nth-child(5),.register-table td:nth-child(5){min-width:260px}
.register-table th:nth-child(6),.register-table td:nth-child(6){min-width:135px}
.register-table th:nth-child(7),.register-table td:nth-child(7){min-width:215px}
.register-table th:nth-child(8),.register-table td:nth-child(8){min-width:170px}
.id-cell{white-space:nowrap;font-variant-numeric:tabular-nums}.address-cell,.medicine-cell{overflow-wrap:break-word;line-height:1.45}
.date-cell{display:inline-flex;align-items:center;gap:6px;white-space:nowrap;color:#446f5d}
.empty{text-align:center;padding:30px!important;color:#718d80}
.footer-row{font-size:11px;color:#718b7f;margin-top:13px}
.pager{display:flex;align-items:center;gap:10px}.pager button{display:grid;place-items:center;border:1px solid #d7e9df;background:#fff;border-radius:7px;color:#087858;padding:6px;cursor:pointer}.pager button:disabled{opacity:.4;cursor:not-allowed}
@media(max-width:720px){.register-heading{align-items:stretch}.search input{width:170px}.filters{width:100%}.register-card{padding:12px}}

.aksi-rencana{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
.reg-modal-backdrop{position:fixed;inset:0;z-index:10000;background:#071f1bc0;display:flex;align-items:center;justify-content:center;padding:16px}
.reg-modal{background:#fff;color:#174637;border-radius:18px;border:1px solid #dcebe3;box-shadow:0 15px 45px #0003;width:min(660px,100%);max-height:calc(100vh - 32px);overflow-y:auto;padding:24px;box-sizing:border-box;display:grid;gap:16px}
.reg-modal-header{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}
.reg-modal-header h3{margin:0;font-size:19px;line-height:1.3;color:#164637}
.reg-modal-header p{margin:5px 0 0;font-size:12px;color:#6b8479}
.reg-fields{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px}
.reg-fields label,.reg-consent>label{display:grid;gap:7px;font-size:12px;font-weight:750;color:#285445;min-width:0}
.reg-field-wide{grid-column:1/-1}
.reg-fields input,.reg-fields textarea,.reg-consent select{width:100%;max-width:100%;padding:11px 12px;border:1px solid #cbded5;border-radius:9px;font:inherit;font-size:13px;color:#214a3d;box-sizing:border-box;outline-offset:2px}
.reg-fields input[readonly],.reg-fields textarea[readonly]{background:#f4f7f5;color:#4d6c60}
.reg-consent{padding:12px;border:1px solid #d7eee1;border-radius:12px;background:#f0faf4;display:grid;gap:12px}
.reg-consent .reg-consent-check{display:flex;align-items:flex-start;gap:10px;font-size:12px;line-height:1.55}
.reg-consent-check input{width:17px;height:17px;accent-color:#07865f;flex-shrink:0;margin-top:1px}
.reg-consent p{margin:0;font-size:11px;line-height:1.6;color:#5e7a6a}
.reg-modal-actions{display:flex;justify-content:flex-end;gap:9px;flex-wrap:wrap}
@media(max-width:560px){.reg-modal{padding:16px}.reg-fields{grid-template-columns:minmax(0,1fr)}.reg-field-wide{grid-column:auto}}
</style>
