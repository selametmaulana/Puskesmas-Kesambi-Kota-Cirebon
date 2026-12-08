
<script setup>
import { computed, ref } from 'vue'
import { ChevronDown, ChevronUp, CalendarDays } from 'lucide-vue-next'

const props = defineProps({
  items: {
    type: Array,
    default: () => []
  }
})

const emit = defineEmits([
  'selesai',
  'jadwal-ulang',
  'tidak-hadir'
])

// Menyimpan ID bayi yang sedang terbuka
const terbuka = ref(new Set())

function toggleBayi(id) {
  const next = new Set(terbuka.value)

  if (next.has(id)) {
    next.delete(id)
  } else {
    next.add(id)
  }

  terbuka.value = next
}

// Kelompokkan seluruh jadwal berdasarkan bayi
const grupBayi = computed(() => {
  const hasil = new Map()

  for (const item of props.items) {
    const bayi = item.bayi || {}

    const id = String(
      item.bayi_id ??
      bayi.id ??
      item.kode_bayi ??
      item.nama_bayi ??
      item.id
    )

    if (!hasil.has(id)) {
      hasil.set(id, {
        id,
        nama:
          item.nama_bayi ??
          bayi.nama_bayi ??
          bayi.nama ??
          '-',
        kode:
          item.kode_bayi ??
          bayi.kode_bayi ??
          bayi.kode ??
          '-',
        jadwal: []
      })
    }

    hasil.get(id).jadwal.push(item)
  }

  return Array.from(hasil.values())
})

function ambilTahap(item) {
  return (
    item.usia_tahap ??
    item.tahap ??
    item.label_tahap ??
    item.usia ??
    '-'
  )
}

function ambilVaksin(item) {
  return (
    item.vaksin ??
    item.nama_vaksin ??
    item.jenis_imunisasi ??
    '-'
  )
}

function ambilTanggal(item) {
  const tanggal =
    item.tanggal_jadwal ??
    item.jadwal_tanggal ??
    item.jadwal ??
    null

  if (!tanggal) return '-'

  // Jangan geser tanggal DATE akibat konversi UTC
  const raw = String(tanggal)
  const date = /^\d{4}-\d{2}-\d{2}$/.test(raw)
    ? new Date(`${raw}T12:00:00`)
    : new Date(raw)

  if (Number.isNaN(date.getTime())) {
    return raw
  }

  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  }).format(date)
}

function ambilStatus(item) {
  return item.status || 'terjadwal'
}


function statusLabel(item) {
  const status = ambilStatus(item)

  const labels = {
    terjadwal: 'Terjadwal',
    selesai: 'Selesai',
    ditunda: 'Ditunda',
    tidak_hadir: 'Tidak Hadir',
    dibatalkan: 'Dibatalkan'
  }

  return labels[status] || status
}

</script>

<template>
  <div class="accordion-table">

    <div v-if="!grupBayi.length" class="empty">
      Belum ada jadwal imunisasi.
    </div>

    <div
      v-for="bayi in grupBayi"
      :key="bayi.id"
      class="bayi-card"
    >

      <!-- BARIS RINGKAS PER BAYI -->
      <button
        type="button"
        class="bayi-header"
        :aria-expanded="terbuka.has(bayi.id)"
        @click="toggleBayi(bayi.id)"
      >
        <div class="bayi-info">
          <div class="bayi-avatar">
            <CalendarDays :size="20" />
          </div>

          <div>
            <strong>{{ bayi.nama }}</strong>
            <small>
              {{ bayi.kode }} ·
              {{ bayi.jadwal.length }} jadwal imunisasi
            </small>
          </div>
        </div>

        <div class="header-right">
          <span class="detail-label">
            {{
              terbuka.has(bayi.id)
                ? 'Tutup Jadwal'
                : 'Lihat Jadwal'
            }}
          </span>

          <ChevronUp
            v-if="terbuka.has(bayi.id)"
            :size="19"
          />
          <ChevronDown
            v-else
            :size="19"
          />
        </div>
      </button>

      <!-- TABEL MUNCUL SAAT DIKLIK -->
      <div
        v-if="terbuka.has(bayi.id)"
        class="jadwal-panel"
      >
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
              <tr
                v-for="(item, index) in bayi.jadwal"
                :key="item.id ?? index"
              >
                <td>{{ ambilTahap(item) }}</td>

                <td>{{ ambilVaksin(item) }}</td>

                <td>{{ ambilTanggal(item) }}</td>

                <td>
                  <span
                    class="status-pill"
                    :class="ambilStatus(item)"
                  >
                    {{ statusLabel(item) }}
                  </span>
                </td>

                <td>
                  <!-- Bisa menampung tombol lama -->
                  <slot name="aksi" :item="item">
                    <div class="aksi">
                      <button
                        type="button"
                        @click="emit('selesai', item)"
                      >
                        Selesai
                      </button>

                      <button
                        type="button"
                        @click="emit('jadwal-ulang', item)"
                      >
                        Jadwal Ulang
                      </button>

                      <button
                        type="button"
                        @click="emit('tidak-hadir', item)"
                      >
                        Tidak Hadir
                      </button>
                    </div>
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
.accordion-table {
  display: grid;
  gap: 12px;
}

.bayi-card {
  background: white;
  border: 1px solid #dbe9e2;
  border-radius: 14px;
  overflow: hidden;
}

.bayi-header {
  width: 100%;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 15px;
  padding: 17px 20px;
  background: #fff;
  border: none;
  text-align: left;
  color: #174638;
  cursor: pointer;
}

.bayi-header:hover {
  background: #f4faf7;
}

.bayi-info {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.bayi-avatar {
  background: #e5f7ed;
  color: #078663;
  padding: 11px;
  border-radius: 11px;
  display: flex;
}

.bayi-info strong {
  display: block;
  font-size: 15px;
}

.bayi-info small {
  display: block;
  font-size: 12px;
  color: #81958c;
  margin-top: 5px;
}

.header-right {
  display: flex;
  align-items: center;
  gap: 7px;
  color: #078663;
  font-weight: 700;
  font-size: 12px;
  white-space: nowrap;
}

.jadwal-panel {
  border-top: 1px solid #e6eee9;
  padding: 12px;
}

.table-scroll {
  max-height: 370px;
  overflow: auto;
}

table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
  text-align: left;
}

thead {
  position: sticky;
  top: 0;
  z-index: 1;
  background: #edf7f1;
}

th {
  color: #52786b;
  padding: 12px;
}

td {
  padding: 13px 12px;
  border-bottom: 1px solid #ebf1ed;
  vertical-align: middle;
}

td:nth-child(2) {
  min-width: 170px;
}

.aksi {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.aksi button {
  border: 1px solid #d3e7db;
  background: white;
  color: #087958;
  border-radius: 8px;
  padding: 8px;
  font-weight: 700;
  font-size: 11px;
  cursor: pointer;
}

.aksi button:hover {
  background: #e6f6ed;
}

.status-pill {
  display: inline-block;
  padding: 6px 10px;
  border-radius: 20px;
  background: #eaf4ff;
  color: #3c7298;
  font-size: 11px;
  white-space: nowrap;
}

.status-pill.selesai {
  background: #e7f8ec;
  color: #18714c;
}

.status-pill.tidak_hadir {
  background: #fff0ee;
  color: #b54436;
}

.status-pill.jadwal_ulang {
  background: #fff5df;
  color: #916310;
}

.empty {
  text-align: center;
  padding: 30px;
  color: #78918a;
}

@media (max-width: 700px) {
  .detail-label {
    display: none;
  }

  .bayi-header {
    padding: 13px;
  }

  .jadwal-panel {
    padding: 8px;
  }

  table {
    min-width: 680px;
  }
}

.status-pill.ditunda {
  background: #fff5df;
  color: #916310;
}

.status-pill.dibatalkan {
  background: #ffe8e8;
  color: #a43c40;
}
</style>
