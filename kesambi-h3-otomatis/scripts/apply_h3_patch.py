#!/usr/bin/env python3
"""Patch minimal pada proyek Vue yang sebelumnya dibuat, tanpa mengubah file lain.
Jalankan dari root proyek: python3 apply_h3_patch.py .
Membuat cadangan .bak-h3. Jika pola tidak ditemukan, tidak menulis perubahan apa pun.
"""
from pathlib import Path
import sys

root = Path(sys.argv[1] if len(sys.argv) > 1 else '.')
vuepath = root / 'src/views/Pasien.vue'
servicepath = root / 'src/services/pengingatService.js'
if not vuepath.is_file() or not servicepath.is_file():
    sys.exit('ERROR: Jalankan dari root proyek yang berisi src/views/Pasien.vue dan src/services/pengingatService.js')
vue = vuepath.read_text()
service = servicepath.read_text()
if 'autoH3' in vue or 'kirim_otomatis' in service:
    sys.exit('Patch H-3 tampaknya sudah terpasang. Periksa file dahulu agar perubahan tidak dobel.')

def rep(text, before, after, file):
    num = text.count(before)
    if num != 1:
        sys.exit(f'Gagal mem-patch {file}: perlu 1 kemunculan pola, ditemukan {num}. Tidak ada file yang diubah.\nPola: {before[:100]!r}')
    return text.replace(before, after, 1)

vue = rep(vue,
    "const reminderForm = ref({ pasienId: '', tanggalWIB: '', catatan: '' })",
    "const reminderForm = ref({ pasienId: '', tanggalWIB: '', catatan: '', autoH3: false })", 'Vue')
vue = rep(vue,
    "reminderForm.value = { pasienId: row.id, tanggalWIB: '', catatan: '' }",
    "reminderForm.value = { pasienId: row.id, tanggalWIB: '', catatan: '', autoH3: false }", 'Vue')
vue = rep(vue,
    'const { pasienId, tanggalWIB, catatan } = reminderForm.value',
    'const { pasienId, tanggalWIB, catatan, autoH3 } = reminderForm.value', 'Vue')
vue = rep(vue,
    '  reminderSaving.value = true\n  try {\n    await tambahPengingat({ pasienId, jadwalISO: date.toISOString(), catatan: catatan.trim().slice(0, 250) })',
    "  if (autoH3 && date.getTime() - 72 * 60 * 60 * 1000 <= Date.now() + 60_000) {\n    reminderError.value = 'Pengiriman otomatis H-3 hanya dapat diaktifkan jika jadwal pengambilan lebih dari 3 hari ke depan.'\n    return\n  }\n  reminderSaving.value = true\n  try {\n    await tambahPengingat({ pasienId, jadwalISO: date.toISOString(), catatan: catatan.trim().slice(0, 250), otomatisH3: autoH3 })",
    'Vue')
vue = rep(vue,
    "    success.value = 'Jadwal tersimpan di Supabase. Pesan belum terkirim; gunakan tombol WA atau aktifkan integrasi API.'",
    "    success.value = autoH3 ? 'Jadwal H-3 tersimpan di Supabase. Pengiriman otomatis hanya berjalan jika Meta Cloud API dan Supabase Cron aktif.' : 'Jadwal manual tersimpan. Klik Buka WA dan kirim melalui WhatsApp Web.'", 'Vue')
# Versi halaman bisa punya kondisi whatsappUrl yang berbeda.
# Tambahkan guard tepat pada awal fungsi, tanpa bergantung pada kondisi `archived_at`.
vue = rep(vue,
    'function whatsappUrl(reminder) {',
    'function whatsappUrl(reminder) {\n  if (reminder.kirim_otomatis) return null', 'Vue')
vue = rep(vue,
    'function nowInputWIB() {',
    "function h3Preview(localWIB) {\n  if (!localWIB) return ''\n  const d = new Date(localWIB + ':00+07:00')\n  if (Number.isNaN(d.getTime())) return ''\n  return dateTimeWIB(new Date(d.getTime() - 72 * 60 * 60 * 1000).toISOString())\n}\n\nfunction nowInputWIB() {", 'Vue')
vue = rep(vue,
    '<td>{{ dateTimeWIB(r.jadwal_ambil) }}</td>',
    '<td>{{ dateTimeWIB(r.jadwal_ambil) }}\n              <small v-if="r.kirim_otomatis && r.kirim_pada" class="reminder-small">Otomatis H-3: {{ dateTimeWIB(r.kirim_pada) }}</small>\n              <small v-else class="reminder-small">WA manual</small>\n            </td>', 'Vue')
vue = rep(vue,
    '        <label>Catatan internal petugas (tidak ikut dikirim)',
    '        <label class="patient-form-note" style="display:flex;align-items:center;gap:8px">\n          <input v-model="reminderForm.autoH3" type="checkbox" style="width:auto" />\n          Kirim otomatis H-3 melalui WhatsApp Cloud API (hanya bila API sudah aktif)\n        </label>\n        <p v-if="reminderForm.autoH3 && reminderForm.tanggalWIB" class="patient-form-note">Rencana pengiriman: <b>{{ h3Preview(reminderForm.tanggalWIB) }}</b></p>\n        <label>Catatan internal petugas (tidak ikut dikirim)', 'Vue')
vue = rep(vue,
    '        <p class="patient-form-note">Pengingat hanya tersimpan saat tombol Simpan Jadwal ditekan. Klik Buka WA kemudian tekan Kirim di WhatsApp Web; setelah itu konfirmasi manual melalui dashboard.</p>',
    '        <p class="patient-form-note">Mode manual: klik Buka WA lalu Kirim pada WhatsApp Web. Mode otomatis H-3: hanya berjalan melalui Cloud API + Cron, setelah pembatasan Meta dicabut dan pengiriman diaktifkan.</p>', 'Vue')
service = rep(service,
    'jadwal_ambil,catatan_internal,status,',
    'jadwal_ambil,kirim_otomatis,kirim_pada,catatan_internal,status,', 'Service')
service = rep(service,
    'export async function tambahPengingat({ pasienId, jadwalISO, catatan }) {',
    'export async function tambahPengingat({ pasienId, jadwalISO, catatan, otomatisH3 = false }) {', 'Service')
service = rep(service,
    '    catatan_internal: catatan || null',
    '    catatan_internal: catatan || null,\n    kirim_otomatis: otomatisH3', 'Service')

for path, contents in [(vuepath, vue), (servicepath, service)]:
    path.with_name(path.name + '.bak-h3').write_text(path.read_text())
    path.write_text(contents)
print('SUKSES: Pasien.vue dan pengingatService.js ter-patch. Backup .bak-h3 dibuat.')
