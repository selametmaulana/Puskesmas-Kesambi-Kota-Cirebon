<script setup>
import { computed, ref } from 'vue'
import { ChevronDown, ChevronUp, CalendarDays } from 'lucide-vue-next'

const props = defineProps({
  items: { type: Array, default: () => [] },
  loadingVaksinId: { type: String, default: null }
})

const emit = defineEmits([
  'selesai', 'jadwal-ulang', 'tidak-hadir', 'ubah-checklist'
])

const terbuka = ref(new Set())

function toggleBayi(id) {
  const berikutnya = new Set(terbuka.value)
  if (berikutnya.has(id)) berikutnya.delete(id)
  else berikutnya.add(id)
  terbuka.value = berikutnya
}

const grupBayi = computed(() => {
  const hasil = new Map()
  for (const item of props.items) {
    const bayi = item.bayi_imunisasi ?? item.bayi ?? {}
    const id = String(item.bayi_id ?? bayi.id ?? item.kode_bayi ?? item.id)

    if (!hasil.has(id)) {
      hasil.set(id, {
        id,
        nama: item.nama_bayi ?? bayi.nama_bayi ?? bayi.nama ?? '-',
        kode: item.kode_bayi ?? bayi.kode_bayi ?? bayi.kode ?? '-',
        jadwal: []
      })
    }
    hasil.get(id).jadwal.push(item)
  }
  return [...hasil.values()]
})

function ambilTahap(item) {
  return item.usia_tahap ?? item.nama_tahap ?? item.tahap ?? '-'
}

function daftarVaksin(item) {
  const sumber = item.jenis_imunisasi ?? item.vaksin ?? item.nama_vaksin ?? []
  if (Array.isArray(sumber)) return sumber.map(v => String(v).trim()).filter(Boolean)
  if (typeof sumber === 'string') return sumber.split(',').map(v => v.trim()).filter(Boolean)
  return []
}

function jenisCheckbox(nama) {
  return ['BCG', 'Polio 1'].includes(String(nama).trim())
}

function adaVaksinAwal(item) {
  return daftarVaksin(item).some(jenisCheckbox)
}

function sudahDicentang(item, nama) {
  return Array.isArray(item.vaksin_tercentang) &&
    item.vaksin_tercentang.includes(nama)
}

function ubahCheckbox(event, item, nama) {
  const dicentang = event.target.checked
  // UI baru berubah setelah penyimpanan Supabase berhasil.
  event.target.checked = sudahDicentang(item, nama)
  emit('ubah-checklist', { item, vaksin: nama, dicentang })
}

function ambilTanggal(item) {
  const tanggal = item.tanggal_jadwal ?? item.jadwal_tanggal ?? item.jadwal
  if (!tanggal) return '-'
  const teks = String(tanggal)
  const tanggalObj = /^\d{4}-\d{2}-\d{2}$/.test(teks)
    ? new Date(`${teks}T12:00:00+07:00`)
    : new Date(teks)
  if (Number.isNaN(tanggalObj.getTime())) return teks
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta', day: 'numeric', month: 'long', year: 'numeric'
  }).format(tanggalObj)
}

function ambilStatus(item) {
  return item.status || 'terjadwal'
}

function statusLabel(item) {
  return ({
    terjadwal: 'Terjadwal',
    selesai: 'Selesai',
    ditunda: 'Ditunda',
    tidak_hadir: 'Tidak Hadir',
    dibatalkan: 'Dibatalkan'
  })[ambilStatus(item)] ?? ambilStatus(item)
}
</script>

<template>
  <div class="accordion-table">
    <div v-if="!grupBayi.length" class="empty">
      Belum ada jadwal imunisasi.
    </div>

    <div v-for="bayi in grupBayi" :key="bayi.id" class="bayi-card">
      <button
        type="button"
        class="bayi-header"
        :aria-expanded="terbuka.has(bayi.id)"
        @click="toggleBayi(bayi.id)"
      >
        <div class="bayi-info">
          <span class="bayi-avatar"><CalendarDays :size="20" /></span>
          <span>
            <strong>{{ bayi.nama }}</strong>
            <small>{{ bayi.kode }} · {{ bayi.jadwal.length }} jadwal imunisasi</small>
          </span>
        </div>
        <span class="header-right">
          {{ terbuka.has(bayi.id) ? 'Tutup Jadwal' : 'Lihat Jadwal' }}
          <ChevronUp v-if="terbuka.has(bayi.id)" :size="17" />
          <ChevronDown v-else :size="17" />
        </span>
      </button>

      <div v-if="terbuka.has(bayi.id)" class="jadwal-panel">
        <div class="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Usia/Tahap</th>
                <th>Vaksin</th>
                <th>Jadwal</th>
                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(item, index) in bayi.jadwal" :key="item.id ?? index">
                <td>{{ ambilTahap(item) }}</td>
                <td>
                  <!-- Sesi awal: hanya BCG dan Polio 1 memakai checkbox. -->
                  <div v-if="adaVaksinAwal(item)" class="vaksin-checks">
                    <template v-for="nama in daftarVaksin(item)" :key="nama">
                      <label v-if="jenisCheckbox(nama)" class="vaksin-check">
                        <input
                          type="checkbox"
                          :checked="sudahDicentang(item, nama)"
                          :disabled="loadingVaksinId !== null || item.status === 'dibatalkan'"
                          @change="ubahCheckbox($event, item, nama)"
                        />
                        <span :class="{ 'sudah-vaksin': sudahDicentang(item, nama) }">
                          {{ nama }}
                        </span>
                      </label>
                      <span v-else class="vaksin-text">{{ nama }}</span>
                    </template>
                    <small v-if="loadingVaksinId === item.id" class="saving">
                      Menyimpan...
                    </small>
                  </div>
                  <!-- Vaksin tahap lain tetap satu baris seperti screenshot. -->
                  <span v-else>{{ daftarVaksin(item).join(', ') || '-' }}</span>
                </td>
                <td>{{ ambilTanggal(item) }}</td>
                <td>
                  <span class="status-pill" :class="ambilStatus(item)">
                    {{ statusLabel(item) }}
                  </span>
                </td>
                <td>
                  <slot name="aksi" :item="item">
                    <div v-if="!['selesai', 'dibatalkan'].includes(item.status)" class="aksi">
                      <button type="button" @click="emit('selesai', item)">Selesai</button>
                      <button type="button" @click="emit('jadwal-ulang', item)">Jadwal Ulang</button>
                      <button type="button" @click="emit('tidak-hadir', item)">Tidak Hadir</button>
                    </div>
                    <span v-else class="kosong">-</span>
                  </slot>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.accordion-table { display: grid; gap: 12px; }
.bayi-card { background: #fff; border: 1px solid #e0ebe5; border-radius: 14px; overflow: hidden; }
.bayi-header { width: 100%; padding: 17px 19px; border: 0; background: white; color: #174638; cursor: pointer; display: flex; align-items: center; justify-content: space-between; gap: 14px; text-align: left; }
.bayi-header:hover { background: #f5faf7; }
.bayi-info { display: flex; align-items: center; gap: 12px; min-width: 0; }
.bayi-avatar { display: inline-flex; padding: 11px; border-radius: 11px; background: #e7f8ee; color: #078663; }
.bayi-info strong { display: block; font-size: 15px; }
.bayi-info small { display: block; font-size: 12px; color: #82968b; margin-top: 4px; }
.header-right { display: inline-flex; align-items: center; gap: 7px; white-space: nowrap; color: #078663; font-size: 12px; font-weight: 700; }
.jadwal-panel { border-top: 1px solid #e9f0eb; padding: 12px; }
.table-scroll { max-height: 370px; overflow: auto; }
table { width: 100%; border-collapse: collapse; text-align: left; font-size: 12px; }
thead { position: sticky; top: 0; z-index: 1; background: #f4f9f6; }
th { text-align: left; color: #5c7c6d; padding: 13px 12px; white-space: nowrap; }
td { padding: 13px 12px; color: #3d574d; border-bottom: 1px solid #edf1ee; vertical-align: middle; }
th:nth-child(1) { width: 22%; }
th:nth-child(2) { width: 30%; }
th:nth-child(3) { width: 17%; }
th:nth-child(4) { width: 10%; }
th:nth-child(5) { width: 21%; }
.vaksin-checks { display: flex; align-items: center; flex-wrap: wrap; gap: 10px 14px; }
.vaksin-check { display: inline-flex; align-items: center; gap: 6px; cursor: pointer; white-space: nowrap; }
.vaksin-check input { width: 16px; height: 16px; margin: 0; accent-color: #098864; cursor: pointer; }
.vaksin-check input:disabled { opacity: .6; cursor: not-allowed; }
.sudah-vaksin { color: #087958; font-weight: 700; }
.vaksin-text { color: #3d574d; }
.saving { color: #078663; }
.status-pill { display: inline-flex; padding: 6px 10px; border-radius: 99px; background: #e8f4ff; color: #40769a; font-size: 11px; white-space: nowrap; }
.status-pill.selesai { background: #e7f8ec; color: #18714c; }
.status-pill.ditunda { background: #fff5df; color: #916310; }
.status-pill.tidak_hadir { background: #fff0ee; color: #b54436; }
.status-pill.dibatalkan { background: #ffe8e8; color: #a43c40; }
.aksi { display: flex; flex-wrap: wrap; gap: 6px; }
.aksi button { background: #fff; border: 1px solid #d7e9df; color: #087958; border-radius: 8px; padding: 7px 9px; font-size: 11px; font-weight: 700; cursor: pointer; }
.aksi button:hover { background: #e8f7ee; }
.kosong { color: #8da49a; }
.empty { text-align: center; padding: 30px; color: #83998f; }
@media (max-width: 760px) {
  .header-right { font-size: 0; }
  .header-right svg { flex-shrink: 0; }
  table { min-width: 780px; }
  .jadwal-panel { padding: 8px; }
}
</style>
