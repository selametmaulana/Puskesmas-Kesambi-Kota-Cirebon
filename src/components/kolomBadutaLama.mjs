const identitas = [
  {
    "label": "NIK Anak",
    "key": "nik_anak",
    "huruf": "A"
  },
  {
    "label": "Nama Anak",
    "key": "nama_anak",
    "huruf": "B"
  },
  {
    "label": "Tanggal Lahir Anak",
    "key": "tanggal_lahir_anak",
    "huruf": "C"
  },
  {
    "label": "Jenis Kelamin Anak",
    "key": "jenis_kelamin_anak",
    "huruf": "D"
  },
  {
    "label": "NIK Ibu Kandung",
    "key": "nik_ibu_kandung",
    "huruf": "E"
  },
  {
    "label": "Nama Ibu Kandung",
    "key": "nama_ibu_kandung",
    "huruf": "F"
  },
  {
    "label": "NIK Wali",
    "key": "nik_wali",
    "huruf": "G"
  },
  {
    "label": "Nama Wali",
    "key": "nama_wali",
    "huruf": "H"
  },
  {
    "label": "Alamat Domisili Individu",
    "key": "alamat_domisili_individu",
    "huruf": "I"
  },
  {
    "label": "Provinsi",
    "key": "provinsi",
    "huruf": "J"
  },
  {
    "label": "Kabupaten atau Kota",
    "key": "kabupaten_atau_kota",
    "huruf": "K"
  },
  {
    "label": "Kecamatan",
    "key": "kecamatan",
    "huruf": "L"
  },
  {
    "label": "Kelurahan atau Desa",
    "key": "kelurahan_atau_desa",
    "huruf": "M"
  },
  {
    "label": "Kode Puskesmas",
    "key": "kode_puskesmas",
    "huruf": "N"
  },
  {
    "label": "Puskesmas",
    "key": "puskesmas",
    "huruf": "O"
  }
]

export const layanan = [
  {
    "huruf": "P",
    "key": "tanggal_dpt_hb_hib_4",
    "label": "Tanggal Imunisasi DPT-HB-Hib 4",
    "indikator": "DPT-HB-Hib - 4"
  },
  {
    "huruf": "V",
    "key": "tanggal_mr_2",
    "label": "Tanggal Imunisasi MR 2",
    "indikator": "MR - 2"
  },
  {
    "huruf": "AB",
    "key": "tanggal_baduta_lengkap",
    "label": "Tanggal Imunisasi Baduta Lengkap",
    "indikator": "IMUNISASI BADUTA LENGKAP - 1"
  },
  {
    "huruf": "AH",
    "key": "tanggal_pcv_3",
    "label": "Tanggal Imunisasi PCV 3",
    "indikator": "PCV - 3"
  }
]
export const kolom = [...identitas,...layanan]
