<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  Syringe, Baby, CalendarDays, CheckCircle2, AlertCircle,
  ClipboardList, History, Plus, RefreshCw, X, Clock3,
  Settings2, ArrowRight, Users, ShieldCheck, Search,
  Activity, CalendarClock, Eye, ChevronRight, BarChart3
} from 'lucide-vue-next'
import {
  listBayiImunisasi, tambahBayiImunisasi, ubahStatusBayi,
  listJadwalBayi, listRiwayatImunisasi,
  listMasterImunisasi, getPengaturanImunisasi, perbaruiJadwalImunisasi
} from '../services/imunisasiBayiService'
import JadwalImunisasiAccordion from '../components/JadwalImunisasiAccordion.vue'
import { supabase } from '../services/supabase'

const route = useRoute()
const router = useRouter()
const validTabs = ['dashboard', 'bayi', 'jadwal', 'riwayat']
const tab = ref(validTabs.includes(route.query.tab) ? route.query.tab : 'dashboard')

const loading = ref(true)
const saving = ref(false)
const error = ref('')
const success = ref('')
const bayi = ref([])
const jadwal = ref([])
const riwayat = ref([])
const master = ref([])
const hariSesi = ref(28)
const filterStatus = ref('semua')
const search = ref(typeof route.query.search === 'string' ? route.query.search : '')
const modalJadwal = ref(null)
const loadingVaksinId = ref(null)
const modalSesi = ref(false)
const detailBayi = ref(null)

const today = () => new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit'
}).format(new Date())
const tanggalHariIni = ref(today())
const bulanGrafik = ref(today().slice(0, 7))

const emptyBayi = () => ({
  kode_bayi: '', nama_bayi: '', tanggal_lahir: '', jenis_kelamin: '',
  nama_ibu: '', no_wa: '', wa_opt_in: false, alamat: ''
})
const formBayi = ref(emptyBayi())
const formJadwal = ref({
  status: 'selesai', tanggal_jadwal: '', tanggal_realisasi: '', catatan: ''
})

function pilihTab(next) {
  if (!validTabs.includes(next)) return
  tab.value = next
  const query = { ...route.query, tab: next }
  if (next !== 'jadwal') delete query.search
  router.replace({ name: 'imunisasi', query }).catch(() => {})
}

watch(() => route.query.tab, (next) => {
  tab.value = validTabs.includes(next) ? next : 'dashboard'
})
watch(() => route.query.search, (next) => {
  if (typeof next === 'string') search.value = next
})

function formatDate(value) {
  if (!value) return '—'
  const datePart = String(value).slice(0, 10)
  const d = new Date(`${datePart}T12:00:00+07:00`)
  if (Number.isNaN(d.getTime())) return '—'
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta', day: 'numeric', month: 'long', year: 'numeric'
  }).format(d)
}
function formatWib(value) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta', day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit'
  }).format(d) + ' WIB'
}
function normalizeWa(value) {
  let number = String(value || '').replace(/\D/g, '')
  if (number.startsWith('0')) number = '62' + number.slice(1)
  else if (number.startsWith('8')) number = '62' + number
  return number || null
}
function statusLabel(value) {
  return ({
    terjadwal: 'Terjadwal', selesai: 'Selesai', ditunda: 'Ditunda',
    tidak_hadir: 'Tidak Hadir', dibatalkan: 'Dibatalkan'
  })[value] || value || '—'
}
function labelBulan(value) {
  if (!/^\d{4}-\d{2}$/.test(value || '')) return '—'
  return new Intl.DateTimeFormat('id-ID', {
    month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta'
  }).format(new Date(`${value}-01T12:00:00+07:00`))
}

async function reload() {
  loading.value = true
  error.value = ''
  tanggalHariIni.value = today()
  try {
    const [listBayi, listJadwal, listRiwayat, listMaster, settings] = await Promise.all([
      listBayiImunisasi(), listJadwalBayi(), listRiwayatImunisasi(),
      listMasterImunisasi(), getPengaturanImunisasi()
    ])
    bayi.value = listBayi || []
    jadwal.value = listJadwal || []
    riwayat.value = listRiwayat || []
    master.value = listMaster || []
    hariSesi.value = settings?.hari_sesi_rutin ?? 28
  } catch (e) {
    error.value = e.message || 'Gagal memuat data dari Supabase.'
  } finally {
    loading.value = false
  }
}

const jadwalAktif = computed(() => jadwal.value.filter(x => x.bayi_imunisasi?.is_active))
const jumlahHariIni = computed(() => jadwalAktif.value.filter(x =>
  x.tanggal_jadwal === tanggalHariIni.value && x.status !== 'dibatalkan').length)
const terlambat = computed(() => jadwalAktif.value.filter(x =>
  x.tanggal_jadwal < tanggalHariIni.value && ['terjadwal', 'tidak_hadir', 'ditunda'].includes(x.status)))
const mendatang = computed(() => jadwalAktif.value.filter(x =>
  x.tanggal_jadwal >= tanggalHariIni.value && ['terjadwal', 'ditunda'].includes(x.status))
  .sort((a, b) => a.tanggal_jadwal.localeCompare(b.tanggal_jadwal)))
const selesai = computed(() => jadwal.value.filter(x => x.status === 'selesai'))
const bayiTerbaru = computed(() => [...bayi.value]
  .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))
  .slice(0, 5))

const tampilJadwal = computed(() => {
  const q = search.value.toLocaleLowerCase('id-ID').trim()
  return jadwal.value.filter(x => {
    const matchesStatus = filterStatus.value === 'semua' || x.status === filterStatus.value
    const text = `${x.bayi_imunisasi?.kode_bayi || ''} ${x.bayi_imunisasi?.nama_bayi || ''} ${x.nama_tahap} ${(x.jenis_imunisasi || []).join(' ')}`.toLocaleLowerCase('id-ID')
    return matchesStatus && (!q || text.includes(q))
  })
})
const jadwalUntukAccordion = computed(() => tampilJadwal.value.map(r => ({
  ...r,
  bayi_id: r.bayi_id ?? r.bayi_imunisasi?.id,
  nama_bayi: r.bayi_imunisasi?.nama_bayi ?? 'Bayi',
  kode_bayi: r.bayi_imunisasi?.kode_bayi ?? '—',
  usia_tahap: r.nama_tahap,
  vaksin: (r.jenis_imunisasi || []).join(', ')
})))

const statusInfo = [
  { key: 'terjadwal', label: 'Terjadwal', color: '#079867' },
  { key: 'selesai', label: 'Selesai', color: '#8bdd72' },
  { key: 'ditunda', label: 'Ditunda', color: '#f4ba42' },
  { key: 'tidak_hadir', label: 'Tidak Hadir', color: '#ee6464' },
  { key: 'dibatalkan', label: 'Dibatalkan', color: '#94a6ac' }
]

const distribusiStatus = computed(() => statusInfo.map(item => ({
  ...item, count: jadwalAktif.value.filter(j => j.status === item.key).length
})))
const totalStatus = computed(() => distribusiStatus.value.reduce((sum, s) => sum + s.count, 0))
const warnaDonut = computed(() => {
  if (!totalStatus.value) return 'conic-gradient(#e8f1ee 0% 100%)'
  let start = 0
  const stops = distribusiStatus.value.map(s => {
    const end = start + s.count * 100 / totalStatus.value
    const segment = `${s.color} ${start}% ${end}%`
    start = end
    return segment
  })
  return `conic-gradient(${stops.join(', ')})`
})
const grafikBulan = computed(() => {
  const list = jadwalAktif.value.filter(j => String(j.tanggal_jadwal || '').startsWith(bulanGrafik.value))
  return statusInfo.map(s => ({ ...s, count: list.filter(j => j.status === s.key).length }))
})
const maxGrafik = computed(() => Math.max(1, ...grafikBulan.value.map(s => s.count)))

async function simpanBayi() {
  if (saving.value) return
  error.value = ''
  success.value = ''
  const f = formBayi.value
  const wa = normalizeWa(f.no_wa)
  if (!f.kode_bayi.trim() || !f.nama_bayi.trim() || !f.nama_ibu.trim() ||
      !f.tanggal_lahir || f.tanggal_lahir > today() ||
      !['Laki-laki', 'Perempuan'].includes(f.jenis_kelamin)) {
    error.value = 'Periksa kode bayi, nama, jenis kelamin, nama ibu, dan tanggal lahir.'
    return
  }
  if (wa && !/^62[0-9]{8,13}$/.test(wa)) {
    error.value = 'Nomor WhatsApp harus berformat Indonesia (contoh: 081234567890).'
    return
  }
  if (f.wa_opt_in && !wa) {
    error.value = 'Persetujuan WA hanya dapat diaktifkan jika nomor sudah diisi.'
    return
  }
  saving.value = true
  try {
    const created = await tambahBayiImunisasi({
      kode_bayi: f.kode_bayi.trim().toUpperCase(),
      nama_bayi: f.nama_bayi.trim(),
      nama_ibu: f.nama_ibu.trim(),
      tanggal_lahir: f.tanggal_lahir,
      jenis_kelamin: f.jenis_kelamin,
      no_wa: wa,
      wa_opt_in: Boolean(f.wa_opt_in),
      alamat: f.alamat.trim() || null
    })
    formBayi.value = emptyBayi()
    await reload()
    success.value = `Data ${created.kode_bayi} tersimpan. Jadwal imunisasi otomatis sudah dibuat.`
    pilihTab('jadwal')
  } catch (e) {
    error.value = e.code === '23505' ? 'Kode bayi sudah digunakan.' : (e.message || 'Gagal menyimpan data bayi.')
  } finally {
    saving.value = false
  }
}

async function setBayiAktif(row) {
  if (saving.value) return
  if (!window.confirm(`${row.is_active ? 'Nonaktifkan' : 'Aktifkan'} sasaran ${row.kode_bayi}?`)) return
  saving.value = true
  error.value = ''
  try {
    await ubahStatusBayi(row.id, !row.is_active)
    await reload()
    success.value = 'Status data bayi diperbarui.'
  } catch (e) { error.value = e.message || 'Gagal mengubah status.' }
  finally { saving.value = false }
}

function bukaJadwal(row, status) {
  error.value = ''
  if (row.status === 'dibatalkan' && status !== 'terjadwal') return
  modalJadwal.value = row
  formJadwal.value = {
    status,
    tanggal_jadwal: row.tanggal_jadwal,
    tanggal_realisasi: status === 'selesai' ? today() : '',
    catatan: row.catatan || ''
  }
}

async function simpanJadwal() {
  if (saving.value || !modalJadwal.value) return
  error.value = ''
  const f = formJadwal.value
  const original = modalJadwal.value
  if (!f.tanggal_jadwal) { error.value = 'Tanggal jadwal harus diisi.'; return }
  if (f.status === 'selesai' && (!f.tanggal_realisasi || f.tanggal_realisasi > today())) {
    error.value = 'Isi tanggal pelaksanaan yang valid (tidak di masa depan).'
    return
  }
  if (f.status === 'tidak_hadir' && original.tanggal_jadwal >= today()) {
    error.value = 'Status Tidak Hadir hanya dapat dicatat setelah tanggal jadwal terlewati.'
    return
  }
  if (f.status === 'ditunda' && f.tanggal_jadwal <= original.tanggal_jadwal) {
    error.value = 'Untuk menunda, pilih tanggal baru setelah jadwal sebelumnya.'
    return
  }
  if (f.status !== 'selesai' && f.catatan.trim().length < 5) {
    error.value = 'Isi alasan/keterangan minimal 5 karakter untuk perubahan selain selesai.'
    return
  }
  saving.value = true
  try {
    await perbaruiJadwalImunisasi(original.id, {
      status: f.status,
      tanggal_jadwal: f.tanggal_jadwal,
      tanggal_realisasi: f.status === 'selesai' ? f.tanggal_realisasi : null,
      catatan: f.catatan.trim()
    })
    modalJadwal.value = null
    await reload()
    success.value = 'Status/tanggal jadwal diperbarui dan tindakan dicatat di riwayat.'
  } catch (e) {
    error.value = e.message || 'Gagal menyimpan perubahan jadwal.'
  } finally { saving.value = false }
}

// Simpan BCG dan Polio 1 secara terpisah tanpa mengubah status tahap.
async function simpanChecklistVaksin({ item, vaksin, dicentang }) {
  if (loadingVaksinId.value !== null) return

  loadingVaksinId.value = item.id
  error.value = ''
  success.value = ''

  try {
    const { data, error: rpcError } = await supabase.rpc(
      'set_checklist_vaksin',
      {
        p_jadwal_id: item.id,
        p_vaksin: vaksin,
        p_dicentang: dicentang
      }
    )

    if (rpcError) throw rpcError

    jadwal.value = jadwal.value.map(row =>
      row.id === item.id
        ? { ...row, vaksin_tercentang: data }
        : row
    )

    success.value = `Checklist ${vaksin} berhasil ${dicentang ? 'dicentang' : 'dibatalkan'}.`
  } catch (e) {
    error.value = e.message || 'Gagal menyimpan checklist vaksin.'
  } finally {
    loadingVaksinId.value = null
  }
}

onMounted(reload)
</script>

<template>
  <main class="im-content">
    <div v-if="error" class="alert error" role="alert"><AlertCircle :size="18" /> {{ error }}</div>
    <div v-if="success" class="alert success" role="status"><CheckCircle2 :size="18" /> {{ success }}</div>

    <p v-if="loading" class="loading"><RefreshCw :size="20" class="spin" /> Memuat data imunisasi dari Supabase...</p>

    <template v-else>
      <!-- DASHBOARD SESUAI REFERENSI -->
      <section v-if="tab === 'dashboard'" class="dash-stack">
        <div class="hero-banner">
          <div class="hero-copy">
            <span class="hero-kicker"><Syringe :size="16" /> SIPERO · PELAYANAN IMUNISASI</span>
            <h1>Selamat Datang di Dashboard Imunisasi <span class="wave">👋</span></h1>
            <p>Kelola data bayi, jadwal, dan riwayat imunisasi dengan mudah, cepat, dan terintegrasi di Puskesmas Kesambi.</p>
          </div>
          <div class="hero-art" aria-hidden="true">
            <div class="art-circle art-circle-one"></div>
            <div class="art-circle art-circle-two"></div>
            <ShieldCheck class="art-shield" :size="78" :stroke-width="1.35" />
            <Baby class="art-baby" :size="88" :stroke-width="1.35" />
          </div>
        </div>

        <div class="kpi-grid">
          <article class="kpi kpi-green">
            <div class="kpi-icon"><Baby :size="27" /></div>
            <div><p>Total Bayi Terdaftar</p><strong>{{ bayi.length }}</strong><small>Data bayi dalam sistem</small></div>
            <Users class="kpi-watermark" :size="76" />
          </article>
          <article class="kpi kpi-blue">
            <div class="kpi-icon"><CalendarDays :size="27" /></div>
            <div><p>Jadwal Hari Ini</p><strong>{{ jumlahHariIni }}</strong><small>{{ jumlahHariIni ? 'Perlu dikonfirmasi' : 'Tidak ada jadwal' }}</small></div>
            <CalendarDays class="kpi-watermark" :size="72" />
          </article>
          <article class="kpi kpi-amber">
            <div class="kpi-icon"><Clock3 :size="27" /></div>
            <div><p>Jadwal Mendatang</p><strong>{{ mendatang.length }}</strong><small>Jadwal yang akan datang</small></div>
            <CalendarClock class="kpi-watermark" :size="76" />
          </article>
          <article class="kpi kpi-purple">
            <div class="kpi-icon"><CheckCircle2 :size="27" /></div>
            <div><p>Imunisasi Selesai</p><strong>{{ selesai.length }}</strong><small>{{ terlambat.length }} perlu tindak lanjut</small></div>
            <CheckCircle2 class="kpi-watermark" :size="76" />
          </article>
        </div>

        <div class="dashboard-top-grid">
          <section class="card chart-card">
            <div class="card-header">
              <div><h2><BarChart3 :size="21" /> Jadwal Imunisasi Bulan Ini</h2><p>Jumlah jadwal berdasarkan status pada {{ labelBulan(bulanGrafik) }}</p></div>
              <label class="month-picker"><CalendarDays :size="16" /><input v-model="bulanGrafik" type="month" aria-label="Pilih bulan grafik" /></label>
            </div>
            <div class="bar-chart" role="img" :aria-label="'Grafik status imunisasi ' + labelBulan(bulanGrafik)">
              <div class="chart-grid-lines" aria-hidden="true"><span v-for="n in 5" :key="n"></span></div>
              <div v-for="s in grafikBulan" :key="s.key" class="bar-col">
                <div class="bar-slot">
                  <span class="bar-value">{{ s.count }}</span>
                  <div class="bar" :style="{ height: `${s.count ? Math.max(7, s.count / maxGrafik * 100) : 0}%`, backgroundColor: s.color }"></div>
                </div>
                <span class="bar-label">{{ s.label }}</span>
              </div>
            </div>
          </section>

          <section class="card quick-card">
            <div class="card-header"><div><h2><Activity :size="21" /> Aksi Cepat</h2><p>Akses fitur pelayanan</p></div></div>
            <div class="quick-grid">
              <button type="button" @click="pilihTab('bayi')"><Plus :size="26" /><span>Tambah<br>Bayi Baru</span></button>
              <button type="button" @click="pilihTab('jadwal')"><CalendarDays :size="26" /><span>Lihat Jadwal<br>Imunisasi</span></button>
              <button type="button" @click="pilihTab('riwayat')"><RefreshCw :size="26" /><span>Riwayat<br>Pelayanan</span></button>
              <button type="button" @click="modalSesi = true"><Settings2 :size="26" /><span>Info Sesi<br>Rutin</span></button>
            </div>
          </section>

          <section class="card upcoming-card">
            <div class="card-header"><div><h2><CalendarDays :size="21" /> Jadwal Terdekat</h2><p>{{ mendatang.length }} jadwal mendatang</p></div></div>
            <div v-if="!mendatang.length" class="empty">Belum ada jadwal mendatang.</div>
            <div v-else class="upcoming-list">
              <div v-for="r in mendatang.slice(0, 4)" :key="r.id" class="upcoming-item">
                <div class="upcoming-icon"><Baby :size="19" /></div>
                <div class="upcoming-info"><strong>{{ r.bayi_imunisasi?.nama_bayi || 'Bayi' }} <span>({{ r.bayi_imunisasi?.kode_bayi || '—' }})</span></strong><small>{{ r.nama_tahap }} · {{ (r.jenis_imunisasi || []).join(', ') }}</small></div>
                <span class="date-chip">{{ formatDate(r.tanggal_jadwal) }}</span>
              </div>
            </div>
            <button class="text-link" type="button" @click="pilihTab('jadwal')">Lihat Semua Jadwal <ArrowRight :size="17" /></button>
          </section>
        </div>

        <div class="dashboard-bottom-grid">
          <section class="card recent-card">
            <div class="card-header"><div><h2><Baby :size="21" /> Data Bayi Terbaru</h2><p>Data bayi yang sudah terdaftar</p></div><button class="secondary" type="button" @click="pilihTab('bayi')">Lihat Semua <ArrowRight :size="16" /></button></div>
            <div class="table-scroll"><table><thead><tr><th>Kode</th><th>Nama Bayi</th><th>Tanggal Lahir</th><th>Nama Ibu</th><th>Status</th><th>Aksi</th></tr></thead><tbody>
              <tr v-if="!bayiTerbaru.length"><td colspan="6" class="empty">Belum ada data bayi.</td></tr>
              <tr v-for="b in bayiTerbaru" :key="b.id"><td>{{ b.kode_bayi }}</td><td><strong>{{ b.nama_bayi }}</strong></td><td>{{ formatDate(b.tanggal_lahir) }}</td><td>{{ b.nama_ibu }}</td><td><span class="status" :class="b.is_active ? 'selesai' : 'dibatalkan'">{{ b.is_active ? 'Aktif' : 'Nonaktif' }}</span></td><td><button class="icon-action" type="button" :aria-label="'Lihat ' + b.nama_bayi" @click="detailBayi = b"><Eye :size="17" /></button></td></tr>
            </tbody></table></div>
          </section>
          <section class="card donut-card">
            <div class="card-header"><div><h2><Clock3 :size="21" /> Distribusi Status Jadwal</h2><p>Persentase seluruh jadwal bayi aktif</p></div></div>
            <div class="donut-content">
              <div class="donut" :style="{ background: warnaDonut }" role="img" aria-label="Distribusi status jadwal"><div class="donut-hole"><strong>{{ totalStatus }}</strong><span>Jadwal</span></div></div>
              <div class="donut-legend"><div v-for="s in distribusiStatus" :key="s.key" class="legend-row"><span class="legend-color" :style="{ backgroundColor: s.color }"></span><span>{{ s.label }}</span><strong>{{ s.count }} ({{ totalStatus ? (s.count * 100 / totalStatus).toFixed(1).replace('.', ',') : '0' }}%)</strong></div></div>
            </div>
          </section>
        </div>
      </section>

      <!-- HALAMAN DATA BAYI: MEKANISME BACKEND ASLI DIPERTAHANKAN -->
      <section v-else-if="tab === 'bayi'" class="workspace-section">
        <div class="workspace-title"><div><span class="eyebrow"><Baby :size="16" /> PELAYANAN IMUNISASI</span><h1>Data Bayi</h1><p>Tambah sasaran imunisasi dan kelola status data yang tersimpan di Supabase.</p></div><button class="secondary" type="button" :disabled="loading" @click="reload"><RefreshCw :size="16" /> Muat Ulang</button></div>
        <div class="grid-2">
          <section class="card form-card"><h2><Plus :size="20" /> Tambah Bayi Baru Lahir</h2>
            <form class="form" @submit.prevent="simpanBayi">
              <label>Kode Bayi *<input v-model="formBayi.kode_bayi" maxlength="40" required placeholder="BY-001" /></label>
              <label>Nama Bayi *<input v-model="formBayi.nama_bayi" maxlength="120" required placeholder="Nama bayi" /></label>
              <label>Tanggal Lahir *<input v-model="formBayi.tanggal_lahir" type="date" required :max="tanggalHariIni" /></label>
              <label>Jenis Kelamin *<select v-model="formBayi.jenis_kelamin" required><option value="" disabled>Pilih jenis kelamin</option><option>Laki-laki</option><option>Perempuan</option></select></label>
              <label>Nama Ibu / Wali *<input v-model="formBayi.nama_ibu" maxlength="120" required placeholder="Nama orang tua/wali" /></label>
              <label>No. WA Orang Tua (opsional)<input v-model="formBayi.no_wa" type="tel" maxlength="18" placeholder="081234567890" /></label>
              <label class="check"><input v-model="formBayi.wa_opt_in" type="checkbox" /> Orang tua sudah memberikan persetujuan untuk menerima pengingat WhatsApp.</label>
              <label>Alamat (opsional)<textarea v-model="formBayi.alamat" rows="2" maxlength="300" placeholder="Alamat singkat" /></label>
              <button class="primary" :disabled="saving"><Plus :size="17" /> {{ saving ? 'Menyimpan...' : 'Simpan Bayi & Buat Jadwal Otomatis' }}</button>
            </form>
          </section>
          <section class="card"><h2><Users :size="20" /> Daftar Bayi</h2><p class="muted">Tanggal lahir tidak dapat diedit langsung karena digunakan untuk membentuk jadwal otomatis.</p>
            <div class="table-scroll"><table><thead><tr><th>Kode</th><th>Nama Bayi</th><th>Tanggal Lahir</th><th>Nama Ibu</th><th>Status</th><th>Aksi</th></tr></thead><tbody>
              <tr v-if="!bayi.length"><td colspan="6" class="empty">Belum ada data bayi.</td></tr>
              <tr v-for="b in bayi" :key="b.id"><td>{{ b.kode_bayi }}</td><td><strong>{{ b.nama_bayi }}</strong></td><td>{{ formatDate(b.tanggal_lahir) }}</td><td>{{ b.nama_ibu }}</td><td><span class="status" :class="b.is_active ? 'selesai' : 'dibatalkan'">{{ b.is_active ? 'Aktif' : 'Nonaktif' }}</span></td><td><button type="button" class="mini" :disabled="saving" @click="setBayiAktif(b)">{{ b.is_active ? 'Nonaktifkan' : 'Aktifkan' }}</button></td></tr>
            </tbody></table></div>
          </section>
        </div>
      </section>

      <!-- JADWAL: ACCORDION DAN MODAL ORIGINAL TETAP BERFUNGSI -->
      <section v-else-if="tab === 'jadwal'" class="workspace-section">
        <div class="workspace-title"><div><span class="eyebrow"><ClipboardList :size="16" /> PELAYANAN IMUNISASI</span><h1>Jadwal Imunisasi Bayi</h1><p>Klik nama bayi untuk membuka jadwal imunisasi dan mencatat pelaksanaan.</p></div><button class="secondary" type="button" :disabled="loading" @click="reload"><RefreshCw :size="16" /> Muat Ulang</button></div>
        <section class="card"><div class="table-heading"><div><h2><ClipboardList :size="20" /> Daftar Jadwal Imunisasi</h2><p class="muted">Jadwal dibuat otomatis berdasarkan tanggal lahir. Konfirmasi sesuai pedoman dan SOP.</p></div><div class="filters"><label class="input-search"><Search :size="16" /><input v-model="search" aria-label="Cari jadwal" placeholder="Cari bayi, kode, atau vaksin..." /></label><select v-model="filterStatus" aria-label="Filter status"><option value="semua">Semua status</option><option value="terjadwal">Terjadwal</option><option value="selesai">Selesai</option><option value="ditunda">Ditunda</option><option value="tidak_hadir">Tidak hadir</option><option value="dibatalkan">Dibatalkan</option></select></div></div>
          <JadwalImunisasiAccordion
            :items="jadwalUntukAccordion"
            :loading-vaksin-id="loadingVaksinId"
            @ubah-checklist="simpanChecklistVaksin"
          ><template #aksi="{ item: r }"><div class="row-actions">
            <button v-if="r.status !== 'selesai' && r.status !== 'dibatalkan'" type="button" class="mini" :disabled="saving" @click="bukaJadwal(r, 'selesai')">Selesai</button>
            <button v-if="r.status !== 'selesai' && r.status !== 'dibatalkan'" type="button" class="mini" :disabled="saving" @click="bukaJadwal(r, 'ditunda')">Jadwal Ulang</button>
            <button v-if="r.status !== 'selesai' && r.status !== 'dibatalkan'" type="button" class="mini" :disabled="saving" @click="bukaJadwal(r, 'tidak_hadir')">Tidak Hadir</button>
          </div></template></JadwalImunisasiAccordion>
        </section>
      </section>

      <section v-else-if="tab === 'riwayat'" class="workspace-section">
        <div class="workspace-title"><div><span class="eyebrow"><History :size="16" /> PELAYANAN IMUNISASI</span><h1>Riwayat Imunisasi</h1><p>Riwayat dibuat otomatis oleh trigger database ketika status atau jadwal berubah.</p></div><button class="secondary" type="button" :disabled="loading" @click="reload"><RefreshCw :size="16" /> Muat Ulang</button></div>
        <section class="card"><h2><History :size="20" /> Riwayat Perubahan Jadwal & Pelayanan</h2><div class="table-scroll"><table><thead><tr><th>Waktu Perubahan</th><th>Bayi</th><th>Status Lama → Baru</th><th>Jadwal Lama → Baru</th><th>Tanggal Pelaksanaan</th><th>Catatan</th></tr></thead><tbody><tr v-if="!riwayat.length"><td colspan="6" class="empty">Belum ada riwayat.</td></tr><tr v-for="h in riwayat" :key="h.id"><td>{{ formatWib(h.diubah_pada) }}</td><td>{{ h.bayi_imunisasi?.nama_bayi || 'Bayi' }}</td><td>{{ statusLabel(h.status_lama) }} → {{ statusLabel(h.status_baru) }}</td><td>{{ formatDate(h.tanggal_jadwal_lama) }} → {{ formatDate(h.tanggal_jadwal_baru) }}</td><td>{{ formatDate(h.tanggal_realisasi) }}</td><td>{{ h.catatan || '—' }}</td></tr></tbody></table></div></section>
      </section>
    </template>

    <div v-if="modalJadwal" class="modal-backdrop" @click.self="!saving && (modalJadwal = null)">
      <form class="modal" @submit.prevent="simpanJadwal">
        <div class="modal-head"><h2>Perbarui Jadwal Imunisasi</h2><button type="button" class="icon-button" aria-label="Tutup" :disabled="saving" @click="modalJadwal = null"><X :size="20" /></button></div>
        <div v-if="error" class="alert error"><AlertCircle :size="17" /> {{ error }}</div>
        <p class="muted">{{ modalJadwal.bayi_imunisasi?.nama_bayi }} · {{ modalJadwal.nama_tahap }}</p>
        <p class="muted">Vaksin: {{ (modalJadwal.jenis_imunisasi || []).join(', ') }}</p>
        <label>Status<select v-model="formJadwal.status" required><option value="selesai">Selesai</option><option value="ditunda">Ditunda / Jadwal Ulang</option><option value="tidak_hadir">Tidak Hadir</option><option value="terjadwal">Terjadwal</option></select></label>
        <label>Tanggal Jadwal<input v-model="formJadwal.tanggal_jadwal" type="date" required /></label>
        <label v-if="formJadwal.status === 'selesai'">Tanggal Pelaksanaan<input v-model="formJadwal.tanggal_realisasi" type="date" :max="tanggalHariIni" required /></label>
        <label>Keterangan Petugas<textarea v-model="formJadwal.catatan" rows="3" maxlength="500" placeholder="Catat alasan perubahan atau tindak lanjut" /></label>
        <button class="primary" :disabled="saving">{{ saving ? 'Menyimpan...' : 'Simpan Perubahan' }}</button>
      </form>
    </div>

    <div v-if="modalSesi" class="modal-backdrop" @click.self="modalSesi = false"><section class="modal" role="dialog" aria-modal="true" aria-label="Informasi sesi rutin"><div class="modal-head"><h2><Settings2 :size="20" /> Informasi Sesi Rutin</h2><button class="icon-button" type="button" aria-label="Tutup" @click="modalSesi = false"><X :size="20" /></button></div><p class="muted">Sesi BCG rutin terjadwal setiap tanggal {{ hariSesi }} atau menyesuaikan akhir bulan. Ini hanya tampilan informasi dan tidak mengubah pengaturan database.</p><div v-for="m in master.filter(x => x.aktif)" :key="m.kode_tahap" class="master-item"><strong>{{ m.nama_tahap }}</strong><small>{{ (m.jenis_imunisasi || []).join(', ') }}</small></div><button class="primary" type="button" @click="modalSesi = false">Tutup</button></section></div>

    <div v-if="detailBayi" class="modal-backdrop" @click.self="detailBayi = null"><section class="modal" role="dialog" aria-modal="true" aria-label="Detail bayi"><div class="modal-head"><h2><Baby :size="20" /> Detail Bayi</h2><button class="icon-button" type="button" aria-label="Tutup" @click="detailBayi = null"><X :size="20" /></button></div><div class="detail-grid"><span>Kode</span><strong>{{ detailBayi.kode_bayi }}</strong><span>Nama Bayi</span><strong>{{ detailBayi.nama_bayi }}</strong><span>Tanggal Lahir</span><strong>{{ formatDate(detailBayi.tanggal_lahir) }}</strong><span>Nama Ibu / Wali</span><strong>{{ detailBayi.nama_ibu }}</strong><span>Status</span><strong>{{ detailBayi.is_active ? 'Aktif' : 'Nonaktif' }}</strong></div><button class="primary" type="button" @click="detailBayi = null; pilihTab('bayi')">Lihat Daftar Bayi <ArrowRight :size="16" /></button></section></div>
  </main>
</template>

<style scoped>
.im-content{width:100%;max-width:1680px;margin:0 auto;padding:24px 28px 48px;box-sizing:border-box;color:#153f35}
.dash-stack{display:grid;gap:18px}
.hero-banner{position:relative;isolation:isolate;display:flex;align-items:center;justify-content:space-between;min-height:156px;overflow:hidden;padding:24px 32px;border-radius:20px;background:linear-gradient(110deg,#e8f8f3,#e5faf4 65%,#c6eee0);border:1px solid #d9eee6}
.hero-copy{position:relative;z-index:1;max-width:700px}.hero-kicker,.eyebrow{display:flex;align-items:center;gap:8px;color:#07835e;font-weight:800;font-size:12px;letter-spacing:.04em}.hero-copy h1{margin:8px 0;font-size:26px;line-height:1.25;color:#123e35}.hero-copy p{margin:0;color:#50766a;font-size:13px;line-height:1.7}.wave{font-size:23px}
.hero-art{position:absolute;right:35px;top:0;bottom:0;width:230px;color:#048b68}.art-circle{position:absolute;border-radius:50%;background:#95ddc5;opacity:.35}.art-circle-one{width:190px;height:190px;right:-10px;top:10px}.art-circle-two{width:90px;height:90px;left:10px;bottom:-20px}.art-shield{position:absolute;right:112px;top:17px;color:#06976c;filter:drop-shadow(0 9px 10px #0b8b6130)}.art-baby{position:absolute;right:16px;bottom:12px;color:#127b69}
.kpi-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:15px}.kpi{position:relative;overflow:hidden;display:flex;gap:13px;align-items:flex-start;min-height:115px;border:1px solid;padding:19px 17px;border-radius:17px;box-shadow:0 6px 15px #17473a08}.kpi-icon{display:grid;place-items:center;width:53px;height:53px;border-radius:15px;flex-shrink:0}.kpi p{font-size:12px;font-weight:750;margin:2px 0 7px}.kpi strong{display:block;font-size:29px;line-height:1.2}.kpi small{display:block;margin-top:10px;font-size:11px;font-weight:700;color:#56786b}.kpi-watermark{position:absolute;right:6px;bottom:7px;opacity:.12;pointer-events:none}.kpi-green{background:linear-gradient(145deg,#fbfffd,#e1f9ec);border-color:#d5f0e2}.kpi-green .kpi-icon{background:#d5f4e2;color:#049667}.kpi-blue{background:linear-gradient(145deg,#fcfeff,#e1f4ff);border-color:#d6eafa}.kpi-blue .kpi-icon{background:#dff1ff;color:#188ecc}.kpi-amber{background:linear-gradient(145deg,#fffef9,#fff4d9);border-color:#f5e8c3}.kpi-amber .kpi-icon{background:#fff0bf;color:#e99a13}.kpi-purple{background:linear-gradient(145deg,#fff,#efeaff);border-color:#e7def8}.kpi-purple .kpi-icon{background:#e8e0ff;color:#7c4ee3}
.dashboard-top-grid{display:grid;grid-template-columns:minmax(0,1.65fr) minmax(220px,.8fr) minmax(260px,1.05fr);gap:15px}.dashboard-bottom-grid{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(320px,1fr);gap:15px}.card{background:#fff;border:1px solid #dceae4;border-radius:18px;padding:21px;min-width:0;box-shadow:0 5px 18px #123d3109}.card-header{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;margin-bottom:17px}.card h2,.modal h2{display:flex;align-items:center;gap:8px;font-size:18px;margin:0;color:#173f34}.card h2 svg,.modal h2 svg{color:#058765}.card-header p,.muted{color:#778e83;font-size:12px;line-height:1.65;margin:7px 0 0}.month-picker{display:flex;align-items:center;gap:5px;padding:7px 9px;border:1px solid #d0e7dc;border-radius:10px;color:#097d5b}.month-picker input{width:124px;font:inherit;border:0;background:transparent;color:#26594a;font-size:12px}
.bar-chart{position:relative;display:flex;align-items:end;justify-content:space-around;gap:8px;height:238px;padding:16px 6px 0}.chart-grid-lines{position:absolute;inset:15px 0 28px;display:flex;flex-direction:column;justify-content:space-between;pointer-events:none}.chart-grid-lines span{border-top:1px solid #e5eeea;width:100%}.bar-col{position:relative;z-index:1;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;flex:1;min-width:0;height:100%}.bar-slot{height:calc(100% - 30px);display:flex;justify-content:flex-end;align-items:center;flex-direction:column;width:100%;position:relative}.bar-value{background:#edf7f2;border-radius:6px;padding:2px 7px;color:#225947;font-size:12px;font-weight:800;margin-bottom:5px}.bar{width:min(55px,80%);border-radius:9px 9px 0 0;min-height:0;transition:height .25s ease;box-shadow:inset 0 8px 15px #ffffff24}.bar-label{display:flex;align-items:center;justify-content:center;height:30px;font-size:10px;font-weight:700;text-align:center;color:#587568}
.quick-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.quick-grid button{display:grid;place-items:center;gap:11px;min-height:105px;background:linear-gradient(145deg,#f8fffc,#e3f8ed);border:1px solid #e0f1e8;border-radius:13px;color:#07694f;cursor:pointer;font-weight:750;font-size:12px;text-align:center}.quick-grid button:hover{background:#d5f2e4;transform:translateY(-1px)}.quick-grid button svg{color:#07936d}
.upcoming-card{display:flex;flex-direction:column}.upcoming-list{flex:1}.upcoming-item{display:flex;gap:9px;align-items:center;padding:11px 0;border-bottom:1px solid #edf2ef}.upcoming-icon{flex-shrink:0;display:grid;place-items:center;width:35px;height:35px;border-radius:50%;color:#088c63;background:#e1f7ed}.upcoming-info{min-width:0;flex:1}.upcoming-info strong{font-size:11px;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.upcoming-info strong span{color:#758f85;font-weight:600}.upcoming-info small{display:block;font-size:10px;color:#7b8f88;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;margin-top:4px}.date-chip{padding:7px 8px;border-radius:8px;background:#e6f8ee;color:#0a7757;font-size:10px;font-weight:700;white-space:nowrap}.text-link{display:flex;align-items:center;justify-content:center;gap:9px;padding:14px 3px 0;margin-top:auto;background:transparent;border:0;color:#07865f;font-size:12px;font-weight:800;cursor:pointer}
.donut-content{display:flex;align-items:center;justify-content:space-evenly;gap:17px}.donut{width:175px;height:175px;aspect-ratio:1;display:grid;place-items:center;border-radius:50%;flex-shrink:0}.donut-hole{width:57%;height:57%;display:flex;align-items:center;justify-content:center;flex-direction:column;background:white;border-radius:50%}.donut-hole strong{font-size:28px}.donut-hole span{font-size:11px;color:#6f8880}.donut-legend{flex:1;min-width:150px}.legend-row{display:flex;align-items:center;gap:8px;border-bottom:1px solid #eef3f0;padding:8px 0;font-size:11px}.legend-color{width:11px;height:11px;border-radius:50%;flex-shrink:0}.legend-row span:nth-child(2){flex:1}.legend-row strong{white-space:nowrap;font-weight:700}
.workspace-section{display:grid;gap:20px}.workspace-title{display:flex;justify-content:space-between;align-items:center;gap:12px}.workspace-title h1{font-size:26px;margin:7px 0 3px}.workspace-title p{margin:0;color:#728b80;font-size:13px}.grid-2{display:grid;grid-template-columns:minmax(300px,.9fr) minmax(0,1.15fr);gap:17px}
.form{display:grid;gap:13px}.form-card{align-self:start}.form label,.modal label{display:grid;gap:6px;font-size:12px;font-weight:750}.form input,.form select,.form textarea,.modal input,.modal select,.modal textarea,.filters select{box-sizing:border-box;width:100%;padding:11px 12px;border:1px solid #d2e3da;border-radius:10px;font:inherit;font-size:13px;color:#173e32;background:#fff}.form .check{display:flex;gap:8px;align-items:flex-start;line-height:1.45}.check input{width:auto;margin-top:2px}.form input:focus,.form select:focus,.form textarea:focus{outline:2px solid #8fdcc0;outline-offset:1px}.primary,.secondary,.mini,.icon-action{display:inline-flex;align-items:center;justify-content:center;gap:7px;border-radius:9px;cursor:pointer;font-weight:750}.primary{padding:11px 14px;background:#078f69;color:white;border:0;font-size:12px}.secondary{padding:10px 12px;background:#fff;color:#087957;border:1px solid #cfe5d9;font-size:12px}.mini{padding:7px 9px;background:#fff;color:#087957;border:1px solid #d4e8de;font-size:11px}.icon-action{padding:7px 9px;background:#fff;color:#07865f;border:1px solid #d4e8de}.primary:hover{background:#047350}.secondary:hover,.mini:hover,.icon-action:hover{background:#edf9f2}
.table-scroll{overflow-x:auto}.table-scroll table{width:100%;border-collapse:collapse;text-align:left;font-size:12px}.table-scroll th{padding:13px 10px;background:#e8f7ee;color:#26594a;font-weight:800}.table-scroll th:first-child{border-radius:8px 0 0 0}.table-scroll th:last-child{border-radius:0 8px 0 0}.table-scroll td{padding:13px 10px;border-bottom:1px solid #edf1ee;vertical-align:middle}.status{display:inline-block;padding:6px 9px;border-radius:99px;font-size:11px;font-weight:750;color:#3978a4;background:#eaf4ff;white-space:nowrap}.status.selesai{color:#087e4f;background:#e1f8ea}.status.ditunda,.status.tidak_hadir{color:#a5730d;background:#fff2df}.status.dibatalkan{color:#a64545;background:#ffe8e8}.table-heading{display:flex;justify-content:space-between;align-items:flex-start;gap:14px;margin-bottom:17px}.filters{display:flex;gap:8px;flex-wrap:wrap}.input-search{display:flex;align-items:center;gap:7px;padding:0 9px;border:1px solid #d4e6db;border-radius:9px;color:#648879}.input-search input{border:0;background:transparent;padding:10px 4px;width:200px;font:inherit;font-size:12px;outline:none}.filters select{width:auto;max-width:190px}.row-actions{display:flex;flex-wrap:wrap;gap:6px}
.alert{display:flex;gap:9px;align-items:center;border-radius:10px;padding:12px 14px;margin-bottom:16px;font-size:13px}.alert.error{background:#fff0f0;color:#a73232}.alert.success{background:#e8fff0;color:#087146}.loading,.empty{padding:24px;text-align:center;color:#6c8b7d;font-size:12px}.loading{display:flex;align-items:center;justify-content:center;gap:10px}.spin{animation:rot 1s linear infinite}@keyframes rot{to{transform:rotate(360deg)}}
.modal-backdrop{position:fixed;inset:0;z-index:1000;background:#102b239c;display:flex;justify-content:center;align-items:center;padding:18px}.modal{display:grid;gap:13px;background:#fff;border-radius:17px;padding:24px;max-width:480px;width:100%;box-sizing:border-box;max-height:90vh;overflow:auto}.modal-head{display:flex;align-items:center;justify-content:space-between}.icon-button{border:0;background:transparent;cursor:pointer;color:#1a5543}.detail-grid{display:grid;grid-template-columns:140px 1fr;gap:10px;font-size:13px}.detail-grid span{color:#6e8779}.master-item{border-bottom:1px solid #edf2ee;padding:9px 0;font-size:12px}.master-item small{display:block;color:#6e8779;margin-top:4px}.clinical-note{padding:13px;border:1px solid #f3dfb9;background:#fff8e9;border-radius:11px;color:#645028;font-size:12px;margin:0}.im-content button:disabled{opacity:.5;cursor:not-allowed}
@media(max-width:1300px){.dashboard-top-grid{grid-template-columns:1.2fr 1fr}.upcoming-card{grid-column:span 2}.upcoming-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 22px}}@media(max-width:1000px){.kpi-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.dashboard-bottom-grid,.grid-2{grid-template-columns:1fr}.dashboard-top-grid{grid-template-columns:1fr 1fr}.chart-card{grid-column:span 2}}@media(max-width:660px){.im-content{padding:14px 12px 30px}.hero-banner{padding:19px;min-height:145px}.hero-art{opacity:.16;right:-30px}.hero-copy h1{font-size:20px}.hero-copy p{font-size:12px}.kpi-grid{gap:9px}.kpi{min-height:104px;padding:13px 10px;gap:8px}.kpi-icon{width:38px;height:38px}.kpi-icon svg{width:21px}.kpi strong{font-size:24px}.kpi p{font-size:11px}.kpi-watermark{display:none}.dashboard-top-grid{grid-template-columns:1fr}.chart-card,.upcoming-card{grid-column:auto}.upcoming-list{display:block}.donut-content{flex-wrap:wrap}.card{padding:16px}.workspace-title{flex-wrap:wrap}.table-heading{flex-wrap:wrap}.input-search input{width:150px}.date-chip{font-size:9px}.card-header{flex-wrap:wrap}}@media(max-width:390px){.kpi-grid{grid-template-columns:1fr}.donut{width:155px;height:155px}}
</style>
