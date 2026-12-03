# Pengingat WhatsApp Otomatis H-3 — Puskesmas Kesambi

**Status:** patch kode & migrasi untuk proyek Vue 3 + Supabase yang sudah dibuat sebelumnya. **Bukan pengiriman yang sudah aktif.** Akun Meta pada screenshot sebelumnya mengalami `131031 (Business Account locked)`, sehingga Meta harus mencabut pembatasan terlebih dahulu.

## Perilaku

- Admin membuat jadwal **pengambilan obat** pada **5 Desember 2026, 09.00 WIB**.
- Jika admin memilih **Kirim otomatis H-3**, `kirim_pada` disimpan sebagai **2 Desember 2026, 09.00 WIB** (72 jam lebih awal).
- Cron memanggil Edge Function tiap menit; Edge Function mengambil antrean `kirim_otomatis=true`, tidak mengambil antrean manual, lalu mengajukan template WhatsApp yang telah disetujui Meta.
- Tidak ada pengiriman dari Vue/WhatsApp Web otomatis. Browser boleh ditutup setelah Cron aktif. Pengiriman dapat tertunda beberapa menit.
- Jadwal manual yang sudah ada tetap manual (default `kirim_otomatis=false`). Pengingat lama **tidak** dikirim otomatis.

## Persiapan

Prasyarat: semua migrasi sebelumnya `01`, `02`, `04`, `06`, `07`, dan `08` sudah terpasang; dua Edge Function pernah dideploy; `private.is_active_super_admin()` dan `public.pengingat_obat` tersedia; proyek lokal Vue menggunakan struktur `src/views/Pasien.vue` dan `src/services/pengingatService.js` dari paket sebelumnya.

Gunakan data fiktif dan nomor penguji yang **memberi persetujuan**. Dapatkan izin Puskesmas sebelum menggunakan data pasien nyata. Pesan tidak boleh berisi diagnosis, nama obat, rekam medis, atau catatan internal petugas.

## Langkah 1: database

Supabase Dashboard → SQL Editor → New query → salin seluruh isi `sql/09_pengingat_otomatis_h3.sql` → Run.

Periksa:

```sql
select id, jadwal_ambil, kirim_pada, kirim_otomatis, status
from public.pengingat_obat order by created_at desc limit 20;
```

Semua pengingat sebelumnya seharusnya `kirim_otomatis=false`, meskipun `kirim_pada` menampilkan nilai H-3 untuk pratinjau.

## Langkah 2: perbarui frontend tanpa menimpa file lain

**Cadangkan proyek dan commit terlebih dahulu.** Skrip ini melakukan perubahan minimal pada kode `Pasien.vue` dan `pengingatService.js` yang sebelumnya dibagikan. File lain tetap.

1. Salin `scripts/apply_h3_patch.py` dari ZIP ke root proyek.
2. Jalankan:

```bash
cd ~/Downloads/puskesmas-kesambi-admin
python3 apply_h3_patch.py .
npm run build
npm run dev
```

Jika source file kamu sudah banyak diubah dan skrip melaporkan pola tidak ditemukan, **jangan paksa penggantian**; kirim source terkini agar perubahan digabung sesuai versimu. Skrip akan berhenti **tanpa mengubah file** bila polanya tidak cocok. Jika berhasil, skrip membuat backup `Pasien.vue.bak-h3` dan `pengingatService.js.bak-h3`.

Pada halaman `/pasien` akan muncul pilihan **Kirim otomatis H-3**. Jika dipilih, jadwal pengambilan harus lebih dari tiga hari dari waktu pembuatan. Setelah disimpan, kolom jadwal menampilkan **Otomatis H-3: [waktu WIB]**. Fitur Buka WA manual disembunyikan untuk pengingat otomatis, agar tidak mengirim dua kali.

## Langkah 3: WhatsApp Cloud API — masih terblokir?

Jika akun Meta masih menampilkan **Account restricted / Business Account locked (131031)**, **BERHENTI DI SINI**. Patch menyimpan jadwal tetapi tidak dapat mengirim WhatsApp. Jangan aktifkan `WA_ENABLED` maupun Cron sebelum pembatasan dicabut.

Setelah bisnis sudah dapat mengirim:

- Gunakan `WA_PHONE_NUMBER_ID` dan Access Token produksi Meta yang valid (token yang pernah terlihat di chat harus dicabut/diganti).
- Pastikan template Utility `pengingat_jadwal_pengambilan` bahasa `id` sudah APPROVED, memiliki **satu variabel `{{1}}`** yang diisi tanggal/jam pengambilan WIB.
- Konfigurasikan `WA_TEMPLATE_NAME`, `WA_TEMPLATE_LANG`, `WA_ACCESS_TOKEN`, `WA_META_APP_SECRET`, `WA_WEBHOOK_VERIFY_TOKEN`, serta webhook `messages`.
- Uji dengan nomor uji sendiri dahulu, termasuk status **delivered**, bukan sekadar `accepted`.
- Tetap `npx supabase secrets set WA_ENABLED=false` sampai semua tes lolos.

## Langkah 4: Cron (terakhir, hanya setelah berhasil mengirim uji)

Kamu **tidak perlu mengubah** file Edge Function `supabase/functions/kirim-pengingat-obat/index.ts` dari paket sebelumnya. SQL 09 mengganti RPC `claim_due_pengingat_obat` yang dipanggil fungsi tersebut, sehingga tanggal kirim menjadi H-3.

Aktifkan `pg_cron` dan `pg_net` di Supabase. Di SQL Editor, simpan URL proyek dan secret API key ke Vault (masukkan nilai sungguhan hanya di dashboard, jangan commit):

```sql
select vault.create_secret('https://PROJECT_REF.supabase.co', 'kesambi_project_url');
select vault.create_secret('sb_secret_...ISI_SECRET_API_KEY...', 'kesambi_cron_secret');
```

Gunakan `sb_secret_...` dari API Keys, **bukan** `sb_publishable_...`. Jangan mengunggah kunci ke frontend atau chat.

Sebelum membuat job baru, cek:

```sql
select jobid, jobname, schedule, active
from cron.job where jobname='kesambi-kirim-pengingat-obat';
```

Jika belum ada job, buka file `05_aktifkan_cron.sql` dari paket integrasi otomatis sebelumnya, aktifkan bagian `cron.schedule` sesudah Vault siap; jadwal `* * * * *` memeriksa setiap menit. Jika job sudah ada, **jangan duplikasi job**. Saat semua izin dan pengujian selesai barulah:

```bash
npx supabase secrets set WA_ENABLED=true
```

## Langkah 5: uji dan pemantauan

Buat jadwal untuk **5 Desember 2026 09.00 WIB** (mulai sebelum 2 Desember 09.00) dengan opsi otomatis H-3. Ini tidak langsung mengirim pada saat penyimpanan.

Di Supabase SQL Editor:

```sql
select id,
       jadwal_ambil at time zone 'Asia/Jakarta' as jadwal_wib,
       kirim_pada at time zone 'Asia/Jakarta' as kirim_wib,
       kirim_otomatis, status, attempts,
       wa_message_id is not null as mendapat_id_meta,
       last_error
from public.pengingat_obat
order by created_at desc limit 20;
```

Pada waktu H-3, Cron memanggil Edge Function, klaim dilakukan atomik menggunakan `FOR UPDATE SKIP LOCKED`, status `diproses` → `diajukan_api` bila Meta menerima permintaan. Status `wa_diterima` diperoleh setelah webhook **delivered**. Jika gagal, cek `last_error` dan logs.

Pengingat tidak terkirim bila pasien diarsipkan, persetujuan dicabut, status pengambilan sudah diubah, pengingat dibatalkan atau telah dikirim manual. Proses timeout yang hasilnya tidak pasti ditandai **perlu_tinjau**, bukan diulang otomatis.

**Batasan:** Jadwal yang dibuat saat waktu H-3 sudah lewat tidak diizinkan untuk mode otomatis. Jika Cron mati lebih dari dua jam, jadwal ditandai kedaluwarsa dan perlu penanganan manual; tidak dilakukan pengiriman terlambat ke pasien.
