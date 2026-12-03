function buatFormSMD() {
  const f = FormApp.create('SURVEY MAWAS DIRI (SMD) KELURAHAN KESAMBI TAHUN 2026');
  f.setDescription('Survey ini digunakan untuk pemetaan kesehatan keluarga berbasis ILP dan Posyandu Siklus Hidup. Mohon mengisi sesuai kondisi nyata agar intervensi kesehatan dapat tepat sasaran.');
  f.setProgressBar(true).setConfirmationMessage('Terima kasih telah mengisi Survey Mawas Diri Kelurahan Kesambi Tahun 2026.').setPublishingSummary(false);
  const yn = ['Ya','Tidak'];
  const single = (q, a=yn, required=true) => f.addMultipleChoiceItem().setTitle(q).setChoiceValues(a).setRequired(required);
  const check = (q,a,other=false,required=true) => {const i=f.addCheckboxItem().setTitle(q).setChoiceValues(a).setRequired(required); if(other)i.showOtherOption(true);return i;};
  const short = q => f.addTextItem().setTitle(q).setRequired(true);
  const page = title => f.addPageBreakItem().setTitle(title);
  f.addSectionHeaderItem().setTitle('IDENTITAS KELUARGA');
  short('Email').setValidation(FormApp.createTextValidation().requireTextIsEmail().build());
  short('Nama Kepala Keluarga'); short('Alamat (RT)'); short('Alamat (RW)');
  short('Jumlah anggota keluarga yang tinggal serumah').setValidation(FormApp.createTextValidation().requireTextMatchesPattern("^[1-9][0-9]*$").build());
  check('Komposisi anggota keluarga berdasarkan kelompok usia',['0–59 bulan','5–9 tahun','10–18 tahun','19–59 tahun','≥60 tahun']);
  check('Anggota keluarga dengan kondisi khusus',['Ibu hamil','Ibu menyusui','Disabilitas','Penyakit kronis (DM/HT/jantung/asma/dll)','Perokok','Perokok pasif','Tidak ada kondisi khusus']);
  const gates=[], questions=[], sections=[];
  function group(title, prompt, build) {
    gates.push(page('PENYARING – '+title));
    questions.push(f.addMultipleChoiceItem().setTitle(prompt).setRequired(true));
    sections.push(page(title));
    build();
  }
  group('BAYI & BALITA (0–59 BULAN)','Apakah ada bayi atau balita berusia 0–59 bulan dalam keluarga?',()=>{
    single('Anak memiliki KIA/KMS dan dibawa ke Posyandu?');
    single('Frekuensi kunjungan Posyandu 3 bulan terakhir',['3 kali','2 kali','1 kali','Tidak pernah']);
    single('Imunisasi lengkap sesuai usia?');
    single('ASI eksklusif untuk bayi <6 bulan?',['Ya','Tidak','Tidak Relevan']);
    single('Ada tanda stunting/kurang gizi?',['Ya','Tidak','Tidak Tahu']);
    single('Pernah ISPA/diare 3 bulan terakhir?');
  });
  group('ANAK USIA SEKOLAH & REMAJA (5–18 TAHUN)','Apakah ada anggota keluarga berusia 5–18 tahun?',()=>{
    single('Mengikuti kegiatan UKS/Posyandu Remaja?');
    single('Durasi paparan layar (gadget) per hari',['< 2 jam','2–4 jam','> 4 jam']);
    single('Aktivitas fisik ≥60 menit/hari?');
    single('Riwayat perundungan (bullying)',['Ya','Tidak','Tidak Tahu']);
    single('Menerima edukasi kesehatan reproduksi?',['Ya','Tidak','Tidak Tahu']);
  });
  group('IBU HAMIL & MENYUSUI','Apakah ada ibu hamil atau ibu menyusui dalam keluarga?',()=>{
    check('Status anggota keluarga',['Ibu hamil','Ibu menyusui']);
    const a=['Ya','Tidak','Tidak Relevan'];
    single('Rutin ANC minimal 6 kali? (Bumil)',a);
    single('Mengonsumsi TTD/Fe? (Bumil)',a);
    single('Mengalami keluhan bahaya kehamilan? (Bumil)',a);
    single('Mengikuti kelas ibu hamil? (Bumil)',a);
    single('Memberikan ASI eksklusif? (Busui)',a);
    single('Pernah mendapat konseling menyusui? (Busui)',a);
  });
  group('DEWASA (19–59 TAHUN) – PTM','Apakah ada anggota keluarga berusia 19–59 tahun?',()=>{
    single('Pemeriksaan tekanan darah 3 bulan terakhir');
    single('Ada anggota keluarga yang merokok?',['Ya','Tidak','Merokok di luar rumah']);
    check('Aktivitas fisik keluarga',['Jalan kaki','Senam','Olahraga teratur','Tidak ada aktivitas'],true);
    check('Riwayat penyakit tidak menular',['Hipertensi','Diabetes','Jantung','Kolesterol tinggi','Tidak ada'],true);
    single('Stres berat / kurang tidur?');
  });
  group('LANSIA (≥60 TAHUN)','Apakah ada anggota keluarga berusia 60 tahun atau lebih?',()=>{
    single('Lansia rutin datang ke Posyandu Lansia?');
    single('Pemeriksaan PTM rutin dilakukan?');
    single('Kesulitan aktivitas harian?');
    single('Mengonsumsi obat teratur?',['Ya','Tidak','Tidak Relevan']);
    single('Pernah jatuh dalam 6 bulan terakhir?');
  });
  const env=page('LINGKUNGAN SEHAT');
  single('Memiliki jamban sehat?');
  check('Sumber air bersih dan air minum',['PDAM','Sumur','Air isi ulang'],true);
  single('Melakukan 3M (menguras, menutup, mendaur ulang)?');
  single('Pengelolaan sampah rumah tangga',['Dibakar','Dibuang ke TPS','Dikubur','Dipilah (organik/anorganik)']);
  single('Ventilasi & pencahayaan rumah',['Baik','Cukup','Buruk']);
  page('KESIAPSIAGAAN & RELASI SOSIAL');
  single('Mengetahui nomor kontak darurat kesehatan?');
  single('Memiliki rencana menghadapi bencana?');
  single('Aktif dalam kegiatan sosial (PKK, Posyandu, RT/RW)?');
  questions.forEach((q,i)=>q.setChoices([q.createChoice('Ya',sections[i]),q.createChoice('Tidak',gates[i+1]||env)]));
  // Alur normal setelah bagian kategori adalah bagian penyaring berikutnya.
  // Tidak perlu mengatur PageBreakItem.setGoToPage: default lanjut ke bagian berikutnya.
  Logger.log('LINK EDIT: '+f.getEditUrl());
  Logger.log('LINK RESPONDEN: '+f.getPublishedUrl());
}
