<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import {
  GraduationCap, School, UsersRound, CalendarDays, CheckCircle2,
  CirclePlus, ClipboardList, RefreshCw, Search, AlertCircle,
  ShieldCheck, Syringe, X, CalendarClock, Clock3
} from 'lucide-vue-next'
import { supabase } from '../services/supabase'
import { getCurrentRole } from '../store/roleAuth'

const route = useRoute()
const loading = ref(true)
const saving = ref(false)
const error = ref('')
const success = ref('')
const siswa = ref([])
const jadwal = ref([])
const role = ref(null)
const cari = ref(typeof route.query.q === 'string' ? route.query.q : '')
const filterStatus = ref('semua')
const modal = ref(null)
const catatan = ref('')
const tanggalBaru = ref('')

const bisaTulis = computed(() => role.value === 'imunisasi')
const hariIni = () => new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit'
}).format(new Date())

const formSiswaKosong = () => ({
  kode_siswa: '', nama_siswa: '', tanggal_lahir: '', jenis_kelamin: '',
  nama_sekolah: '', kelas: 1, nama_wali: ''
})
const formJadwalKosong = () => ({
  siswa_id: '', jenis_vaksin: '', tanggal_jadwal: ''
})
const formSiswa = ref(formSiswaKosong())
const formJadwal = ref(formJadwalKosong())
const pilihanVaksin = ['MR', 'DT', 'Td', 'HPV']

// Data BIAS berada pada tabel tersendiri; tidak menyentuh imunisasi bayi.
async function ambilSemua(namaTabel, kolom, urut) {
  const result = []
  const ukuran = 500
  for (let mulai = 0; ; mulai += ukuran) {
    const { data, error: dbError } = await supabase
      .from(namaTabel)
      .select(kolom)
      .order(urut, { ascending: namaTabel === 'bias_jadwal' })
      .range(mulai, mulai + ukuran - 1)
    if (dbError) throw dbError
    const chunk = data ?? []
    result.push(...chunk)
    if (chunk.length < ukuran) break
  }
  return result
}

async function muatData() {
  loading.value = true
  error.value = ''
  try {
    const [profil, daftarSiswa, daftarJadwal] = await Promise.all([
      getCurrentRole(),
      ambilSemua('bias_siswa', '*', 'created_at'),
      ambilSemua('bias_jadwal', `
        id, siswa_id, jenis_vaksin, tanggal_jadwal, status,
        tanggal_realisasi, catatan, created_at,
        bias_siswa (id, kode_siswa, nama_siswa, nama_sekolah, kelas, is_active)
      `, 'tanggal_jadwal')
    ])
    role.value = profil?.role ?? null
    siswa.value = daftarSiswa
    jadwal.value = daftarJadwal
  } catch (e) {
    error.value = e?.message || 'Gagal memuat data BIAS dari Supabase.'
  } finally {
    loading.value = false
  }
}

const jumlahSekolah = computed(() => new Set(
  siswa.value.filter(s => s.is_active).map(s => s.nama_sekolah.trim().toLocaleLowerCase('id-ID'))
).size)
const jumlahAktif = computed(() => jadwal.value.filter(x => ['terjadwal', 'ditunda'].includes(x.status)).length)
const jumlahSelesai = computed(() => jadwal.value.filter(x => x.status === 'selesai').length)
const persenSelesai = computed(() => jadwal.value.length
  ? Math.round(jumlahSelesai.value / jadwal.value.length * 1000) / 10
  : 0)
const siswaAktif = computed(() => siswa.value.filter(x => x.is_active))
const daftarTerfilter = computed(() => {
  const q = cari.value.toLocaleLowerCase('id-ID').trim()
  return jadwal.value.filter(j => {
    const s = j.bias_siswa || {}
    const cocok = [s.kode_siswa, s.nama_siswa, s.nama_sekolah, s.kelas,
      j.jenis_vaksin, j.tanggal_jadwal].join(' ').toLocaleLowerCase('id-ID').includes(q)
    return cocok && (filterStatus.value === 'semua' || j.status === filterStatus.value)
  })
})

function formatTanggal(value) {
  if (!value) return '—'
  const dt = new Date(`${String(value).slice(0, 10)}T12:00:00+07:00`)
  if (Number.isNaN(dt.getTime())) return '—'
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta', day: 'numeric', month: 'long', year: 'numeric'
  }).format(dt)
}
function labelStatus(s) {
  return ({ terjadwal: 'Terjadwal', selesai: 'Selesai', ditunda: 'Ditunda',
    tidak_hadir: 'Tidak Hadir', dibatalkan: 'Dibatalkan' })[s] || s
}
function pesanError(e, fallback) {
  if (e?.code === '23505') return 'Kode siswa atau jadwal yang sama sudah terdaftar.'
  if (e?.code === '42501') return 'Akses ditolak. Pastikan role imunisasi disetujui dan RLS BIAS sudah diterapkan.'
  return e?.message || fallback
}

async function tambahSiswa() {
  if (saving.value || !bisaTulis.value) return
  error.value = ''; success.value = ''
  const f = formSiswa.value
  if (f.nama_siswa.trim().length < 2 || f.kode_siswa.trim().length < 2 ||
    !f.nama_sekolah.trim() || !['Laki-laki', 'Perempuan'].includes(f.jenis_kelamin) ||
    !Number.isInteger(Number(f.kelas)) || Number(f.kelas) < 1 || Number(f.kelas) > 6 ||
    (f.tanggal_lahir && f.tanggal_lahir > hariIni())) {
    error.value = 'Periksa kode, nama, jenis kelamin, sekolah, kelas, dan tanggal lahir siswa.'
    return
  }
  saving.value = true
  try {
    const { error: dbError } = await supabase.from('bias_siswa').insert({
      kode_siswa: f.kode_siswa.trim().toUpperCase(),
      nama_siswa: f.nama_siswa.trim(),
      tanggal_lahir: f.tanggal_lahir || null,
      jenis_kelamin: f.jenis_kelamin,
      nama_sekolah: f.nama_sekolah.trim(),
      kelas: Number(f.kelas),
      nama_wali: f.nama_wali.trim() || null
    })
    if (dbError) throw dbError
    formSiswa.value = formSiswaKosong()
    await muatData()
    success.value = 'Data siswa BIAS berhasil disimpan.'
  } catch (e) {
    error.value = pesanError(e, 'Gagal menyimpan siswa.')
  } finally { saving.value = false }
}

async function buatJadwal() {
  if (saving.value || !bisaTulis.value) return
  error.value = ''; success.value = ''
  const f = formJadwal.value
  const sasaran = siswaAktif.value.find(s => s.id === f.siswa_id)
  if (!sasaran || !pilihanVaksin.includes(f.jenis_vaksin) || !f.tanggal_jadwal) {
    error.value = 'Pilih siswa aktif, vaksin, dan tanggal pelaksanaan yang valid.'
    return
  }
  saving.value = true
  try {
    const { error: dbError } = await supabase.from('bias_jadwal').insert({
      siswa_id: f.siswa_id,
      jenis_vaksin: f.jenis_vaksin,
      tanggal_jadwal: f.tanggal_jadwal,
      status: 'terjadwal'
    })
    if (dbError) throw dbError
    formJadwal.value = formJadwalKosong()
    await muatData()
    success.value = 'Jadwal imunisasi BIAS berhasil dibuat.'
  } catch (e) {
    error.value = pesanError(e, 'Gagal membuat jadwal BIAS.')
  } finally { saving.value = false }
}

function bukaTindakan(item, status) {
  if (!bisaTulis.value || saving.value) return
  if (status === 'selesai' && item.tanggal_jadwal > hariIni()) {
    error.value = 'Tidak dapat menandai Selesai sebelum tanggal jadwal.'
    return
  }
  if (status === 'tidak_hadir' && item.tanggal_jadwal >= hariIni()) {
    error.value = 'Tidak Hadir hanya dapat dicatat setelah tanggal jadwal terlewati.'
    return
  }
  error.value = ''
  modal.value = { item, status }
  catatan.value = ''
  tanggalBaru.value = item.tanggal_jadwal
}

async function simpanTindakan() {
  if (!modal.value || !bisaTulis.value || saving.value) return
  error.value = ''; success.value = ''
  const { item, status } = modal.value
  const alasan = catatan.value.trim()
  if (status !== 'selesai' && alasan.length < 5) {
    error.value = 'Masukkan keterangan minimal 5 karakter.'
    return
  }
  if (status === 'ditunda' && (!/^\d{4}-\d{2}-\d{2}$/.test(tanggalBaru.value) ||
    tanggalBaru.value <= item.tanggal_jadwal)) {
    error.value = 'Tanggal jadwal ulang harus setelah jadwal sebelumnya.'
    return
  }
  saving.value = true
  try {
    const { data, error: dbError } = await supabase.from('bias_jadwal')
      .update({
        status,
        tanggal_jadwal: status === 'ditunda' ? tanggalBaru.value : item.tanggal_jadwal,
        tanggal_realisasi: status === 'selesai' ? hariIni() : null,
        catatan: alasan || null
      })
      .eq('id', item.id)
      .select('id')
      .maybeSingle()
    if (dbError) throw dbError
    if (!data) throw new Error('Jadwal tidak ditemukan atau hak perubahan tidak tersedia.')
    modal.value = null
    await muatData()
    success.value = `Status imunisasi berhasil diubah menjadi ${labelStatus(status)}.`
  } catch (e) {
    error.value = pesanError(e, 'Gagal mengubah status imunisasi.')
  } finally { saving.value = false }
}

watch(() => route.query.q, q => {
  if (typeof q === 'string') cari.value = q
})
onMounted(muatData)
</script>

<template>
  <main class="bias-page">
    <section class="hero">
      <div class="hero-badge"><GraduationCap :size="34" /></div>
      <div class="hero-text">
        <div class="eyebrow">PELAYANAN IMUNISASI · SIPERO</div>
        <h1>BIAS Anak SD / MI</h1>
        <p>Kelola data siswa, jadwal, dan pencatatan Bulan Imunisasi Anak Sekolah (BIAS) di wilayah kerja Puskesmas Kesambi.</p>
      </div>
      <div class="hero-art" aria-hidden="true"><School :size="72" /><ShieldCheck :size="40" /></div>
      <button class="refresh" type="button" :disabled="loading" @click="muatData"><RefreshCw :size="16" /> Muat Ulang</button>
    </section>

    <div v-if="error" class="notice error" role="alert"><AlertCircle :size="18" /> {{ error }}</div>
    <div v-if="success" class="notice success" role="status"><CheckCircle2 :size="18" /> {{ success }}</div>
    <div v-if="!bisaTulis && !loading" class="notice info"><ShieldCheck :size="18" /> Mode hanya lihat: pengelolaan BIAS tersedia untuk Petugas Imunisasi yang sudah disetujui.</div>

    <div class="stats">
      <article class="stat mint"><div class="stat-icon"><UsersRound :size="27" /></div><div><p>Total Siswa</p><strong>{{ siswa.length }}</strong><small>Data siswa terdaftar</small></div></article>
      <article class="stat blue"><div class="stat-icon"><School :size="27" /></div><div><p>Total Sekolah</p><strong>{{ jumlahSekolah }}</strong><small>Sekolah dengan siswa aktif</small></div></article>
      <article class="stat amber"><div class="stat-icon"><CalendarDays :size="27" /></div><div><p>Jadwal Aktif</p><strong>{{ jumlahAktif }}</strong><small>Terjadwal atau ditunda</small></div></article>
      <article class="stat purple"><div class="stat-icon"><CheckCircle2 :size="27" /></div><div><p>Imunisasi Selesai</p><strong>{{ jumlahSelesai }}</strong><small>{{ persenSelesai }}% dari seluruh jadwal</small></div></article>
    </div>

    <div class="forms-grid">
      <section class="panel">
        <h2><CirclePlus :size="23" /> Tambah Data Siswa SD</h2>
        <form class="student-form" @submit.prevent="tambahSiswa">
          <label>Kode Siswa <em>*</em><input v-model.trim="formSiswa.kode_siswa" required maxlength="40" placeholder="Contoh: SD-001" :disabled="!bisaTulis || saving" /></label>
          <label>Nama Siswa <em>*</em><input v-model.trim="formSiswa.nama_siswa" required minlength="2" maxlength="120" placeholder="Nama lengkap siswa" :disabled="!bisaTulis || saving" /></label>
          <label>Tanggal Lahir<input v-model="formSiswa.tanggal_lahir" type="date" :max="hariIni()" :disabled="!bisaTulis || saving" /></label>
          <label>Jenis Kelamin <em>*</em><select v-model="formSiswa.jenis_kelamin" required :disabled="!bisaTulis || saving"><option value="" disabled>Pilih jenis kelamin</option><option>Laki-laki</option><option>Perempuan</option></select></label>
          <label>Nama Sekolah <em>*</em><input v-model.trim="formSiswa.nama_sekolah" required maxlength="150" placeholder="Nama SD / MI" :disabled="!bisaTulis || saving" /></label>
          <label>Kelas <em>*</em><select v-model.number="formSiswa.kelas" required :disabled="!bisaTulis || saving"><option v-for="k in 6" :key="k" :value="k">Kelas {{ k }}</option></select></label>
          <label class="full">Nama Orang Tua / Wali<input v-model.trim="formSiswa.nama_wali" maxlength="120" placeholder="Nama wali (opsional)" :disabled="!bisaTulis || saving" /></label>
          <button class="primary full" type="submit" :disabled="!bisaTulis || saving"><CirclePlus :size="17" /> {{ saving ? 'Menyimpan...' : 'Simpan Data Siswa' }}</button>
        </form>
      </section>

      <section class="panel">
        <h2><CalendarDays :size="23" /> Jadwalkan Imunisasi BIAS</h2>
        <p class="subtext">Pilih siswa dan jenis vaksin berdasarkan ketentuan program BIAS yang berlaku.</p>
        <form class="schedule-form" @submit.prevent="buatJadwal">
          <label>Pilih Siswa <em>*</em><select v-model="formJadwal.siswa_id" required :disabled="!bisaTulis || saving"><option value="" disabled>Pilih siswa</option><option v-for="s in siswaAktif" :key="s.id" :value="s.id">{{ s.nama_siswa }} — {{ s.nama_sekolah }} (Kelas {{ s.kelas }})</option></select></label>
          <label>Jenis Imunisasi <em>*</em><select v-model="formJadwal.jenis_vaksin" required :disabled="!bisaTulis || saving"><option value="" disabled>Pilih vaksin</option><option v-for="v in pilihanVaksin" :key="v" :value="v">{{ v }}</option></select></label>
          <label>Tanggal Pelaksanaan <em>*</em><input v-model="formJadwal.tanggal_jadwal" type="date" required :disabled="!bisaTulis || saving" /></label>
          <button class="primary full" type="submit" :disabled="!bisaTulis || saving"><CalendarDays :size="17" /> {{ saving ? 'Menyimpan...' : 'Buat Jadwal BIAS' }}</button>
        </form>
        <div class="clinical-note"><AlertCircle :size="18" /> Jadwal dan jenis vaksin harus dikonfirmasi oleh petugas menurut kebijakan Kemenkes terbaru dan SOP Puskesmas. Sistem tidak menentukan vaksin berdasarkan kelas secara otomatis.</div>
      </section>
    </div>

    <section class="panel listing">
      <div class="table-title">
        <div><h2><ClipboardList :size="23" /> Daftar Jadwal BIAS SD</h2><p class="subtext">Data siswa, sekolah, vaksin, tanggal pelaksanaan, dan status imunisasi.</p></div>
        <div class="filters"><div class="search"><Search :size="17" /><input v-model="cari" aria-label="Cari jadwal BIAS" placeholder="Cari siswa, sekolah, atau vaksin..." /></div><select v-model="filterStatus" aria-label="Filter status"><option value="semua">Semua Status</option><option value="terjadwal">Terjadwal</option><option value="selesai">Selesai</option><option value="ditunda">Ditunda</option><option value="tidak_hadir">Tidak Hadir</option><option value="dibatalkan">Dibatalkan</option></select></div>
      </div>
      <div class="table-scroll"><table><thead><tr><th>No.</th><th>Nama Siswa</th><th>Sekolah / Kelas</th><th>Jenis Vaksin</th><th>Tanggal Pelaksanaan</th><th>Status</th><th>Aksi</th></tr></thead><tbody>
        <tr v-if="loading"><td colspan="7" class="empty">Memuat jadwal BIAS...</td></tr>
        <tr v-else-if="!daftarTerfilter.length"><td colspan="7" class="empty">Belum ada jadwal sesuai pencarian.</td></tr>
        <tr v-for="(j, i) in (loading ? [] : daftarTerfilter)" :key="j.id">
          <td>{{ i + 1 }}</td>
          <td><strong>{{ j.bias_siswa?.nama_siswa || 'Siswa tidak ditemukan' }}</strong><small>{{ j.bias_siswa?.kode_siswa || '—' }}</small></td>
          <td><strong>{{ j.bias_siswa?.nama_sekolah || '—' }}</strong><small>Kelas {{ j.bias_siswa?.kelas || '—' }}</small></td>
          <td>{{ j.jenis_vaksin }}</td><td>{{ formatTanggal(j.tanggal_jadwal) }}</td>
          <td><span class="pill" :class="j.status">{{ labelStatus(j.status) }}</span></td>
          <td><div v-if="bisaTulis && !['selesai', 'dibatalkan'].includes(j.status)" class="actions"><button type="button" :disabled="saving" @click="bukaTindakan(j,'selesai')">Selesai</button><button type="button" :disabled="saving" @click="bukaTindakan(j,'ditunda')">Jadwal Ulang</button><button type="button" :disabled="saving" @click="bukaTindakan(j,'tidak_hadir')">Tidak Hadir</button></div><span v-else class="muted">—</span></td>
        </tr>
      </tbody></table></div>
    </section>

    <div v-if="modal" class="modal-backdrop" @click.self="!saving && (modal = null)">
      <form class="modal" @submit.prevent="simpanTindakan">
        <div class="modal-title"><h2><Syringe :size="21" /> Perbarui Jadwal BIAS</h2><button type="button" class="close" :disabled="saving" @click="modal=null" aria-label="Tutup"><X :size="20" /></button></div>
        <p>{{ modal.item.bias_siswa?.nama_siswa }} · {{ modal.item.jenis_vaksin }} · {{ labelStatus(modal.status) }}</p>
        <label v-if="modal.status === 'ditunda'">Tanggal Jadwal Baru <em>*</em><input v-model="tanggalBaru" type="date" :min="modal.item.tanggal_jadwal" required /></label>
        <label>Keterangan {{ modal.status !== 'selesai' ? '*' : '(opsional)' }}<textarea v-model="catatan" rows="3" maxlength="500" placeholder="Catatan pelaksanaan atau alasan perubahan" /></label>
        <button class="primary" type="submit" :disabled="saving">{{ saving ? 'Menyimpan...' : 'Simpan Perubahan' }}</button>
      </form>
    </div>
  </main>
</template>

<style scoped>
.bias-page{max-width:1550px;margin:0 auto;padding:24px 26px 44px;display:grid;gap:17px;color:#173f35;box-sizing:border-box}
.hero{min-height:142px;background:linear-gradient(100deg,#e7faf5 0%,#d9f5ed 66%,#c8efdf 100%);border:1px solid #d6eee5;border-radius:19px;padding:25px 24px;display:flex;align-items:center;gap:19px;position:relative;overflow:hidden;box-sizing:border-box}
.hero::after{content:'';position:absolute;width:290px;height:240px;right:75px;top:-75px;border-radius:50%;background:#ffffff55;pointer-events:none}
.hero-badge{flex-shrink:0;width:64px;height:64px;background:#fff9;border-radius:16px;display:grid;place-items:center;color:#008965;z-index:1}
.hero-text{flex:1;z-index:1;max-width:640px}.eyebrow{font-size:10px;letter-spacing:1px;color:#0b906b;font-weight:850}.hero h1{font-size:30px;margin:6px 0}.hero p{font-size:13px;color:#4d776a;line-height:1.6;margin:0}.hero-art{position:relative;z-index:1;display:flex;align-items:center;gap:13px;color:#148e70;background:#eafff380;border-radius:24px;padding:13px 19px}.hero-art svg:last-child{color:#15af83}.refresh{position:relative;z-index:1;background:#fff;border:1px solid #cce5db;color:#067d5d;padding:10px 12px;border-radius:11px;display:flex;gap:8px;align-items:center;white-space:nowrap;cursor:pointer;font-weight:750}
.stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:13px}.stat{min-width:0;border-radius:17px;padding:21px 17px;display:flex;align-items:flex-start;gap:14px;border:1px solid #dfebe7;box-shadow:0 7px 18px #174b3210}.stat.mint{background:linear-gradient(130deg,#f3fcf7,#d6f6e8)}.stat.blue{background:linear-gradient(130deg,#f0f9ff,#d5efff)}.stat.amber{background:linear-gradient(130deg,#fffdf4,#fff0bf)}.stat.purple{background:linear-gradient(130deg,#fbf8ff,#e8dffe)}.stat-icon{padding:12px;border-radius:14px;background:#ffffffaa;color:#04976e}.stat.blue .stat-icon{color:#169fdb}.stat.amber .stat-icon{color:#efa000}.stat.purple .stat-icon{color:#9152eb}.stat p{margin:1px 0 5px;font-size:12px;font-weight:750}.stat strong{font-size:30px;display:block;line-height:1.15}.stat small{font-size:11px;color:#4f8875;display:block;margin-top:7px}
.forms-grid{display:grid;grid-template-columns:1.1fr 1fr;gap:14px;align-items:stretch}.panel{border:1px solid #e0ebe6;border-radius:17px;background:#fff;box-shadow:0 6px 18px #174b3210;padding:21px;min-width:0}.panel h2{display:flex;align-items:center;gap:10px;margin:0 0 15px;font-size:19px}.panel h2 svg{color:#03916b}.subtext{color:#748b82;font-size:12px;line-height:1.6;margin:-6px 0 17px}.student-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:11px 15px}.student-form .full{grid-column:1/-1}.schedule-form{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.schedule-form .full{grid-column:1/-1}.student-form label,.schedule-form label,.modal label{font-size:12px;font-weight:750;display:flex;flex-direction:column;gap:6px;min-width:0}.student-form em,.schedule-form em,.modal em{color:#d04444;font-style:normal}.student-form input,.student-form select,.schedule-form input,.schedule-form select,.modal input,.modal textarea,.filters input,.filters select{border:1px solid #cfdfd8;background:#fff;border-radius:9px;min-width:0;width:100%;box-sizing:border-box;padding:10px 11px;font:inherit;color:#214f40;font-size:12px}.student-form input:focus,.student-form select:focus,.schedule-form input:focus,.schedule-form select:focus,.filters input:focus,.modal textarea:focus{outline:2px solid #12a87e44;border-color:#04966b}.primary{display:flex;align-items:center;justify-content:center;gap:8px;background:linear-gradient(90deg,#009265,#008762);border:0;color:white;border-radius:10px;padding:12px 15px;font:inherit;font-weight:800;font-size:13px;cursor:pointer}.primary:hover{filter:brightness(.95)}.primary:disabled,button:disabled{opacity:.55;cursor:not-allowed}.clinical-note{display:flex;align-items:flex-start;gap:10px;margin-top:17px;background:#fff5dd;border:1px solid #ffebc1;border-radius:11px;padding:13px;font-size:12px;line-height:1.6;color:#6b5932}.clinical-note svg{flex-shrink:0;color:#ae7805}
.table-title{display:flex;align-items:flex-start;justify-content:space-between;gap:15px;margin-bottom:15px}.table-title h2{margin:0 0 10px}.filters{display:flex;gap:10px;align-items:center}.filters .search{display:flex;align-items:center;gap:8px;background:#f6faf8;border:1px solid #dbeae4;border-radius:10px;padding:0 9px;color:#32836d}.search input{border:0;background:transparent;width:240px}.search input:focus{outline:0}.filters select{width:155px}.table-scroll{overflow-x:auto}table{width:100%;border-collapse:collapse;text-align:left;font-size:12px}th{background:#dff6ec;color:#2d6552;font-weight:800;white-space:nowrap}td,th{padding:12px 10px;border-bottom:1px solid #e9f0eb;vertical-align:middle}td strong{font-size:12px}td small{display:block;margin-top:4px;color:#7a9387;font-size:11px}.actions{display:flex;gap:6px;flex-wrap:wrap}.actions button{border:1px solid #cadfd3;background:white;color:#067753;padding:7px 9px;border-radius:8px;font-size:11px;white-space:nowrap;cursor:pointer}.actions button:hover{background:#ecfaf1}.pill{border-radius:99px;display:inline-block;padding:6px 10px;font-size:11px;font-weight:750;white-space:nowrap;background:#deefff;color:#2875a8}.pill.selesai{background:#e1f7e5;color:#168150}.pill.ditunda,.pill.tidak_hadir{background:#fff2d6;color:#a26712}.pill.dibatalkan{background:#ffe5e5;color:#ab3e42}.muted{color:#9caea6}.empty{text-align:center;color:#809689;padding:30px}.notice{display:flex;gap:9px;align-items:center;padding:13px;border-radius:11px;font-size:12px}.notice.error{color:#a82d38;background:#fff1f2}.notice.success{color:#087f54;background:#e8f9ef}.notice.info{color:#557567;background:#eef5f1}
.modal-backdrop{position:fixed;z-index:1200;inset:0;background:#122d2590;display:flex;align-items:center;justify-content:center;padding:18px}.modal{display:grid;gap:17px;background:#fff;border-radius:18px;padding:24px;width:100%;max-width:460px;box-sizing:border-box}.modal-title{display:flex;align-items:center;justify-content:space-between}.modal-title h2{font-size:18px;margin:0;display:flex;align-items:center;gap:8px}.modal-title svg{color:#078e6c}.modal>p{margin:0;font-size:12px;color:#617b70}.close{border:0;background:transparent;cursor:pointer}
@media(max-width:1260px){.forms-grid{grid-template-columns:1fr}.schedule-form{grid-template-columns:repeat(3,minmax(0,1fr))}.hero-art{display:none}.stats{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:760px){.bias-page{padding:15px;gap:14px}.hero{align-items:flex-start;flex-wrap:wrap;padding:17px}.hero h1{font-size:23px}.hero-badge{width:45px;height:45px}.refresh{margin-left:auto}.stats{gap:9px}.stat{padding:15px 10px;gap:7px}.stat strong{font-size:25px}.stat-icon{padding:7px}.panel{padding:15px}.table-title{flex-wrap:wrap}.filters{width:100%;flex-wrap:wrap}.filters .search{flex:1;min-width:190px}.search input{width:100%}.schedule-form{grid-template-columns:1fr}.schedule-form .full{grid-column:auto}table{min-width:930px}}
@media(max-width:480px){.student-form{grid-template-columns:1fr}.student-form .full{grid-column:auto}.stats{grid-template-columns:repeat(2,minmax(0,1fr))}.stat p{font-size:11px}}
</style>
