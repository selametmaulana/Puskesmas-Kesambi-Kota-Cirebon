<script setup>
import { computed, onMounted, ref } from 'vue'
import {
  Syringe, Baby, CalendarDays, CheckCircle2, AlertCircle,
  ClipboardList, History, Plus, RefreshCw, X, Clock3, Settings2
} from 'lucide-vue-next'
import {
  listBayiImunisasi, tambahBayiImunisasi, ubahStatusBayi,
  listJadwalBayi, listRiwayatImunisasi,
  listMasterImunisasi, getPengaturanImunisasi, perbaruiJadwalImunisasi
} from '../services/imunisasiBayiService'
import JadwalImunisasiAccordion from '../components/JadwalImunisasiAccordion.vue'

const tab = ref('dashboard')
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
const search = ref('')
const modalJadwal = ref(null)
const today = () => new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit'
}).format(new Date())
const tanggalHariIni = ref(today())
const emptyBayi = () => ({
  kode_bayi: '', nama_bayi: '', tanggal_lahir: '', jenis_kelamin: '',
  nama_ibu: '', no_wa: '', wa_opt_in: false, alamat: ''
})
const formBayi = ref(emptyBayi())
const formJadwal = ref({
  status: 'selesai', tanggal_jadwal: '', tanggal_realisasi: '', catatan: ''
})

function formatDate(value) {
  if (!value) return '—'
  const d = new Date(`${String(value).slice(0, 10)}T12:00:00+07:00`)
  if (Number.isNaN(d.getTime())) return '—'
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta', day: 'numeric', month: 'long', year: 'numeric'
  }).format(d)
}
function formatWib(value) {
  if (!value) return '—'
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta', day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit'
  }).format(new Date(value)) + ' WIB'
}
function normalizeWa(value) {
  let number = String(value || '').replace(/\D/g, '')
  if (number.startsWith('0')) number = '62' + number.slice(1)
  else if (number.startsWith('8')) number = '62' + number
  return number || null
}
function statusLabel(value) {
  return ({ terjadwal: 'Terjadwal', selesai: 'Selesai', ditunda: 'Ditunda',
    tidak_hadir: 'Tidak hadir', dibatalkan: 'Dibatalkan' })[value] || value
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
    bayi.value = listBayi
    jadwal.value = listJadwal
    riwayat.value = listRiwayat
    master.value = listMaster
    hariSesi.value = settings.hari_sesi_rutin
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
  .slice(0, 12))
const selesai = computed(() => jadwal.value.filter(x => x.status === 'selesai'))
const tampilJadwal = computed(() => {
  const q = search.value.toLocaleLowerCase('id-ID').trim()
  return jadwal.value.filter(x => {
    const matchesStatus = filterStatus.value === 'semua' || x.status === filterStatus.value
    const text = `${x.bayi_imunisasi?.kode_bayi || ''} ${x.bayi_imunisasi?.nama_bayi || ''} ${x.nama_tahap} ${(x.jenis_imunisasi || []).join(' ')}`.toLocaleLowerCase('id-ID')
    return matchesStatus && (!q || text.includes(q))
  })
})


const jadwalUntukAccordion = computed(() =>
  tampilJadwal.value.map(r => ({
    ...r,

    // Data bayi dari relasi Supabase
    bayi_id:
      r.bayi_id ?? r.bayi_imunisasi?.id,

    nama_bayi:
      r.bayi_imunisasi?.nama_bayi ?? 'Bayi',

    kode_bayi:
      r.bayi_imunisasi?.kode_bayi ?? '—',

    // Data tahapan dan vaksin
    usia_tahap: r.nama_tahap,

    vaksin: (r.jenis_imunisasi || []).join(', ')
  }))
)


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
      alamat: f.alamat.trim() || null,
    })
    formBayi.value = emptyBayi()
    await reload()
    success.value = `Data ${created.kode_bayi} tersimpan. Jadwal imunisasi otomatis sudah dibuat.`
    tab.value = 'jadwal'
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
    catatan: row.catatan || '',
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
      catatan: f.catatan.trim(),
    })
    modalJadwal.value = null
    await reload()
    success.value = 'Status/tanggal jadwal diperbarui dan tindakan dicatat di riwayat.'
  } catch (e) {
    error.value = e.message || 'Gagal menyimpan perubahan jadwal.'
  } finally { saving.value = false }
}

onMounted(reload)
</script>

<template>
  <main class="im-content">
    <header class="heading">
      <div>
        <span class="eyebrow"><Syringe :size="16" /> PELAYANAN IMUNISASI • SIPERO</span>
        <h1>Manajemen Imunisasi Bayi</h1>
        <p>Input bayi baru lahir, buat jadwal berdasarkan usia secara otomatis, dan catat realisasi imunisasi.</p>
      </div>
      <button class="secondary" :disabled="loading" @click="reload"><RefreshCw :size="16" /> Muat Ulang</button>
    </header>

    <p class="clinical-note"><AlertCircle :size="18" /> Jadwal ini adalah rencana operasional. Jenis dan waktu pemberian vaksin wajib dikonfirmasi oleh petugas sesuai pedoman Kemenkes dan SOP Puskesmas.</p>
    <div v-if="error" class="alert error" role="alert"><AlertCircle :size="17" /> {{ error }}</div>
    <div v-if="success" class="alert success" role="status"><CheckCircle2 :size="17" /> {{ success }}</div>

    <nav class="tabs" aria-label="Menu imunisasi">
      <button :class="{ selected: tab === 'dashboard' }" @click="tab = 'dashboard'"><CalendarDays :size="17"/> Dashboard</button>
      <button :class="{ selected: tab === 'bayi' }" @click="tab = 'bayi'"><Baby :size="17"/> Data Bayi</button>
      <button :class="{ selected: tab === 'jadwal' }" @click="tab = 'jadwal'"><ClipboardList :size="17"/> Jadwal Imunisasi</button>
      <button :class="{ selected: tab === 'riwayat' }" @click="tab = 'riwayat'"><History :size="17"/> Riwayat</button>
    </nav>

    <p v-if="loading" class="loading">Memuat data imunisasi dari Supabase...</p>

    <template v-else>
      <section v-if="tab === 'dashboard'" class="section-stack">
        <div class="stats">
          <div class="stat"><Baby :size="22"/><small>Total Bayi</small><strong>{{ bayi.length }}</strong></div>
          <div class="stat"><CalendarDays :size="22"/><small>Jadwal Hari Ini</small><strong>{{ jumlahHariIni }}</strong></div>
          <div class="stat"><AlertCircle :size="22"/><small>Perlu Tindak Lanjut</small><strong>{{ terlambat.length }}</strong></div>
          <div class="stat"><CheckCircle2 :size="22"/><small>Jadwal Selesai</small><strong>{{ selesai.length }}</strong></div>
        </div>
        <div class="grid-2">
          <section class="card">
            <h2><Clock3 :size="19" /> Jadwal Mendatang</h2>
            <p class="muted">Pengingat H-3 dapat diaktifkan pada tahap integrasi WhatsApp resmi.</p>
            <div v-if="!mendatang.length" class="empty">Belum ada jadwal mendatang.</div>
            <div v-for="r in mendatang" :key="r.id" class="schedule-item">
              <div><strong>{{ r.bayi_imunisasi?.nama_bayi || 'Bayi' }}</strong><small>{{ r.nama_tahap }} · {{ (r.jenis_imunisasi || []).join(', ') }}</small></div>
              <span>{{ formatDate(r.tanggal_jadwal) }}</span>
            </div>
          </section>
          <section class="card">
            <h2><Settings2 :size="19" /> Tahapan Jadwal Otomatis</h2>
            <p class="muted">Sesi BCG menggunakan tanggal {{ hariSesi }} tiap bulan (menyesuaikan hari terakhir bulan).</p>
            <div v-for="m in master.filter(x => x.aktif)" :key="m.kode_tahap" class="master-item">
              <strong>{{ m.nama_tahap }}</strong><small>{{ m.jenis_imunisasi.join(', ') }}</small>
            </div>
          </section>
        </div>
      </section>

      <section v-else-if="tab === 'bayi'" class="grid-2">
        <section class="card">
          <h2><Plus :size="19" /> Tambah Bayi Baru Lahir</h2>
          <form class="form" @submit.prevent="simpanBayi">
            <label>Kode Bayi *<input v-model="formBayi.kode_bayi" maxlength="40" required placeholder="BY-001" /></label>
            <label>Nama Bayi *<input v-model="formBayi.nama_bayi" maxlength="120" required placeholder="Nama bayi" /></label>
            <label>Tanggal Lahir *<input v-model="formBayi.tanggal_lahir" type="date" required :max="tanggalHariIni" /></label>
            <label>Jenis Kelamin *<select v-model="formBayi.jenis_kelamin" required>
              <option value="" disabled>Pilih jenis kelamin</option><option>Laki-laki</option><option>Perempuan</option>
            </select></label>
            <label>Nama Ibu / Wali *<input v-model="formBayi.nama_ibu" maxlength="120" required placeholder="Nama orang tua/wali" /></label>
            <label>No. WA Orang Tua (opsional)<input v-model="formBayi.no_wa" type="tel" maxlength="18" placeholder="081234567890" /></label>
            <label class="check"><input v-model="formBayi.wa_opt_in" type="checkbox" /> Orang tua telah memberikan persetujuan menerima pesan pengingat WhatsApp.</label>
            <label>Alamat (opsional)<textarea v-model="formBayi.alamat" rows="2" maxlength="300" placeholder="Alamat singkat" /></label>
            <button class="primary" :disabled="saving"><Plus :size="17" /> {{ saving ? 'Menyimpan...' : 'Simpan Bayi & Buat Jadwal Otomatis' }}</button>
          </form>
        </section>
        <section class="card">
          <h2><Baby :size="19" /> Daftar Bayi</h2>
          <p class="muted">Tanggal lahir tidak dapat diedit langsung karena sudah digunakan untuk membentuk jadwal. Koreksi data harus melalui prosedur petugas.</p>
          <div class="table-scroll"><table><thead><tr><th>Kode</th><th>Nama Bayi</th><th>Tanggal Lahir</th><th>Nama Ibu</th><th>Status</th><th>Aksi</th></tr></thead>
            <tbody>
              <tr v-if="!bayi.length"><td colspan="6">Belum ada data bayi.</td></tr>
              <tr v-for="b in bayi" :key="b.id"><td>{{ b.kode_bayi }}</td><td><strong>{{ b.nama_bayi }}</strong></td><td>{{ formatDate(b.tanggal_lahir) }}</td><td>{{ b.nama_ibu }}</td><td>{{ b.is_active ? 'Aktif' : 'Nonaktif' }}</td>
                <td><button class="mini" :disabled="saving" @click="setBayiAktif(b)">{{ b.is_active ? 'Nonaktifkan' : 'Aktifkan' }}</button></td></tr>
            </tbody></table></div>
        </section>
      </section>

      
<section v-else-if="tab === 'jadwal'" class="card">

<!-- HEADER JADWAL -->
<div class="table-heading">
  <div>
    <h2>
      <ClipboardList :size="19" />
      Daftar Jadwal Imunisasi Bayi
    </h2>

    <p class="muted">
      Klik nama bayi untuk melihat seluruh jadwal
      imunisasinya. Konfirmasi pelaksanaan oleh petugas.
    </p>
  </div>

  <!-- FILTER -->
  <div class="filters">
    <input
      v-model="search"
      aria-label="Cari jadwal"
      placeholder="Cari bayi, kode, atau vaksin..."
    />

    <select
      v-model="filterStatus"
      aria-label="Filter status"
    >
      <option value="semua">Semua status</option>
      <option value="terjadwal">Terjadwal</option>
      <option value="selesai">Selesai</option>
      <option value="ditunda">Ditunda</option>
      <option value="tidak_hadir">Tidak hadir</option>
      <option value="dibatalkan">Dibatalkan</option>
    </select>
  </div>
</div>

<!-- ACCORDION JADWAL IMUNISASI -->
<JadwalImunisasiAccordion
  :items="jadwalUntukAccordion"
>
  <!-- TOMBOL AKSI DARI KODE LAMA -->
  <template #aksi="{ item: r }">
    <div class="row-actions">

      <button
        v-if="
          r.status !== 'selesai' &&
          r.status !== 'dibatalkan'
        "
        type="button"
        class="mini"
        :disabled="saving"
        @click="bukaJadwal(r, 'selesai')"
      >
        Selesai
      </button>

      <button
        v-if="
          r.status !== 'selesai' &&
          r.status !== 'dibatalkan'
        "
        type="button"
        class="mini"
        :disabled="saving"
        @click="bukaJadwal(r, 'ditunda')"
      >
        Jadwal Ulang
      </button>

      <button
        v-if="
          r.status !== 'selesai' &&
          r.status !== 'dibatalkan'
        "
        type="button"
        class="mini"
        :disabled="saving"
        @click="bukaJadwal(r, 'tidak_hadir')"
      >
        Tidak Hadir
      </button>

    </div>
  </template>
</JadwalImunisasiAccordion>

</section>


      <section v-else-if="tab === 'riwayat'" class="card">
        <h2><History :size="19" /> Riwayat Perubahan Jadwal & Pelayanan</h2>
        <p class="muted">Riwayat dibuat otomatis oleh trigger database ketika status atau jadwal berubah.</p>
        <div class="table-scroll"><table><thead><tr><th>Waktu Perubahan</th><th>Bayi</th><th>Status Lama → Baru</th><th>Jadwal Lama → Baru</th><th>Tanggal Pelaksanaan</th><th>Catatan</th></tr></thead>
          <tbody><tr v-if="!riwayat.length"><td colspan="6">Belum ada riwayat.</td></tr>
            <tr v-for="h in riwayat" :key="h.id"><td>{{ formatWib(h.diubah_pada) }}</td><td>{{ h.bayi_imunisasi?.nama_bayi || 'Bayi' }}</td>
              <td>{{ statusLabel(h.status_lama) }} → {{ statusLabel(h.status_baru) }}</td>
              <td>{{ formatDate(h.tanggal_jadwal_lama) }} → {{ formatDate(h.tanggal_jadwal_baru) }}</td>
              <td>{{ formatDate(h.tanggal_realisasi) }}</td><td>{{ h.catatan || '—' }}</td></tr>
          </tbody></table></div>
      </section>
    </template>

    <div v-if="modalJadwal" class="modal-backdrop" @click.self="!saving && (modalJadwal = null)">
      <form class="modal" @submit.prevent="simpanJadwal">
        <div v-if="error" class="alert error" role="alert"><AlertCircle :size="16" /> {{ error }}</div>
        <div class="modal-head"><h2>Perbarui Jadwal Imunisasi</h2><button type="button" class="icon-button" aria-label="Tutup" :disabled="saving" @click="modalJadwal=null"><X :size="20" /></button></div>
        <p class="muted">{{ modalJadwal.bayi_imunisasi?.nama_bayi }} · {{ modalJadwal.nama_tahap }}</p>
        <p class="muted">Vaksin: {{ (modalJadwal.jenis_imunisasi || []).join(', ') }}</p>
        <label>Status<select v-model="formJadwal.status" required><option value="selesai">Selesai</option><option value="ditunda">Ditunda / Jadwal Ulang</option><option value="tidak_hadir">Tidak Hadir</option><option value="terjadwal">Terjadwal</option></select></label>
        <label>Tanggal Jadwal<input v-model="formJadwal.tanggal_jadwal" type="date" required /></label>
        <label v-if="formJadwal.status === 'selesai'">Tanggal Pelaksanaan<input v-model="formJadwal.tanggal_realisasi" type="date" :max="tanggalHariIni" required /></label>
        <label>Keterangan Petugas<textarea v-model="formJadwal.catatan" rows="3" maxlength="500" placeholder="Catat alasan perubahan atau tindak lanjut" /></label>
        <button class="primary" :disabled="saving">{{ saving ? 'Menyimpan...' : 'Simpan Perubahan' }}</button>
      </form>
    </div>
  </main>
</template>

<style scoped>
.im-content{max-width:1450px;margin:0 auto;padding:28px 32px;color:#17453a}.heading{display:flex;align-items:flex-start;justify-content:space-between;gap:18px;margin-bottom:18px}.heading h1{font-size:30px;margin:7px 0}.heading p,.muted{color:#728a80;font-size:13px;line-height:1.65}.eyebrow{display:flex;align-items:center;gap:6px;font-size:12px;font-weight:800;color:#0b906a}.clinical-note{display:flex;gap:9px;align-items:flex-start;background:#fff8e9;border:1px solid #f3dfb9;padding:13px 15px;border-radius:12px;font-size:13px;line-height:1.6;margin:0 0 18px}.tabs{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:20px}.tabs button{border:1px solid #d6e7dc;background:white;border-radius:10px;padding:11px 15px;display:flex;gap:7px;align-items:center;font-weight:700;color:#467464;cursor:pointer}.tabs button.selected{background:#078968;color:white;border-color:#078968}.section-stack{display:grid;gap:20px}.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:14px}.stat{border:1px solid #d8ebe0;background:#edf9f3;border-radius:16px;padding:20px;display:grid;gap:8px}.stat small{color:#56786a}.stat strong{font-size:29px}.grid-2{display:grid;grid-template-columns:minmax(300px,0.85fr) minmax(0,1.15fr);gap:18px}.card{background:#fff;border:1px solid #e0ebe5;border-radius:18px;padding:23px;min-width:0}.card h2,.modal h2{font-size:19px;margin:0 0 14px;display:flex;align-items:center;gap:7px}.form,.modal{display:grid;gap:13px}.form label,.modal label{display:grid;gap:6px;font-size:13px;font-weight:700}.form input,.form select,.form textarea,.modal input,.modal select,.modal textarea,.filters input,.filters select{box-sizing:border-box;width:100%;font:inherit;font-size:13px;background:#fff;color:#204f40;border:1px solid #cbded4;border-radius:10px;padding:11px 12px}.form .check{display:flex;align-items:flex-start;gap:9px;line-height:1.6}.form .check input{width:auto;margin-top:4px}.primary{display:inline-flex;align-items:center;justify-content:center;gap:7px;background:#078b67;border:0;border-radius:10px;padding:12px 15px;color:white;font-weight:700;cursor:pointer}.secondary,.mini{background:#fff;border:1px solid #d0e4d8;border-radius:10px;color:#06785c;padding:10px 12px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:7px}.mini{font-size:11px;padding:7px 9px}.table-scroll{overflow-x:auto}.table-scroll table{width:100%;border-collapse:collapse;text-align:left;font-size:12px}.table-scroll td,.table-scroll th{padding:12px 9px;border-bottom:1px solid #e8eee9;vertical-align:top}.table-scroll th{background:#f4f9f6;color:#607f71}.table-scroll td small{display:block;color:#7c9086;margin-top:5px}.table-heading{display:flex;justify-content:space-between;gap:20px;align-items:flex-start;margin-bottom:12px}.filters{display:flex;gap:8px;min-width:260px}.filters input{min-width:180px}.filters select{min-width:145px}.row-actions{display:flex;gap:6px;flex-wrap:wrap}.status{background:#eaf4ff;color:#3574ad;padding:5px 9px;border-radius:99px;white-space:nowrap}.status.selesai{background:#e0f8ea;color:#087c4b}.status.ditunda,.status.tidak_hadir{background:#fff2df;color:#aa671a}.status.dibatalkan{background:#ffe8e8;color:#a43c40}.schedule-item,.master-item{display:flex;align-items:start;justify-content:space-between;gap:12px;padding:12px 0;border-bottom:1px solid #eef2f0;font-size:12px}.schedule-item div,.master-item{min-width:0}.schedule-item small,.master-item small{display:block;color:#75877c;margin-top:5px;line-height:1.5}.master-item{display:block}.schedule-item span{white-space:nowrap;color:#0a7856}.alert{display:flex;align-items:center;gap:8px;padding:12px 15px;border-radius:11px;margin-bottom:16px}.alert.error{background:#fff0f0;color:#a63838}.alert.success{background:#e8fff2;color:#0b764e}.empty,.loading{text-align:center;color:#819a90;padding:28px}.modal-backdrop{position:fixed;inset:0;z-index:1000;background:#10291b99;display:flex;justify-content:center;align-items:center;padding:18px}.modal{background:white;border-radius:18px;padding:24px;max-width:460px;width:100%;box-sizing:border-box;max-height:90vh;overflow:auto}.modal-head{display:flex;justify-content:space-between;align-items:center}.icon-button{border:0;background:none;cursor:pointer}button:disabled{opacity:.55;cursor:not-allowed}@media(max-width:1020px){.grid-2{grid-template-columns:1fr}.stats{grid-template-columns:repeat(2,1fr)}.table-heading{flex-wrap:wrap}}@media(max-width:640px){.im-content{padding:18px}.heading{flex-wrap:wrap}.stats{grid-template-columns:1fr 1fr}.card{padding:15px}.filters{flex-wrap:wrap}.schedule-item{flex-wrap:wrap}}
</style>
