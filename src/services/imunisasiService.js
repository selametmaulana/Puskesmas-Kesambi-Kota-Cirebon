import { supabase } from './supabase'

// Tabel modul baru sengaja terpisah dari layanan_imunisasi dan pasien pengingat obat.
export async function listBayiImunisasi() {
  const { data, error } = await supabase.from('bayi_imunisasi')
    .select('id,kode_bayi,nama_bayi,tanggal_lahir,jenis_kelamin,nama_ibu,no_wa,wa_opt_in,alamat,is_active,created_at')
    .order('created_at', { ascending: false })
    .limit(500)
  if (error) throw error
  return data ?? []
}

export async function tambahBayiImunisasi(payload) {
  // Trigger SQL membuat tujuh jadwal secara atomik saat bayi berhasil di-insert.
  const { data, error } = await supabase.from('bayi_imunisasi')
    .insert(payload)
    .select('id,kode_bayi,nama_bayi,tanggal_lahir')
    .single()
  if (error) throw error
  return data
}

export async function ubahStatusBayi(id, isActive) {
  const { error } = await supabase.from('bayi_imunisasi')
    .update({ is_active: isActive, updated_at: new Date().toISOString() })
    .eq('id', id)
  if (error) throw error
}

export async function listJadwalBayi() {
  const all = []
  const pageSize = 500
  let start = 0
  while (true) {
    const { data, error } = await supabase.from('jadwal_imunisasi_bayi')
      .select(`id,bayi_id,kode_tahap,nama_tahap,usia_bulan,jenis_imunisasi,tanggal_jadwal,status,tanggal_realisasi,catatan,updated_at,
        bayi_imunisasi(id,kode_bayi,nama_bayi,tanggal_lahir,nama_ibu,is_active,no_wa,wa_opt_in)`)
      .order('tanggal_jadwal', { ascending: true })
      .order('id', { ascending: true })
      .range(start, start + pageSize - 1)
    if (error) throw error
    all.push(...(data ?? []))
    if (!data || data.length < pageSize) return all
    start += pageSize
  }
}

export async function listRiwayatImunisasi() {
  const { data, error } = await supabase.from('riwayat_imunisasi_bayi')
    .select(`id,jadwal_id,bayi_id,status_lama,status_baru,tanggal_jadwal_lama,tanggal_jadwal_baru,tanggal_realisasi,catatan,diubah_pada,diubah_oleh,
      bayi_imunisasi(kode_bayi,nama_bayi)`)
    .order('diubah_pada', { ascending: false })
    .limit(500)
  if (error) throw error
  return data ?? []
}

export async function listMasterImunisasi() {
  const { data, error } = await supabase.from('master_jadwal_imunisasi')
    .select('kode_tahap,urutan,nama_tahap,usia_bulan,jenis_imunisasi,aktif,catatan')
    .order('urutan', { ascending: true })
  if (error) throw error
  return data ?? []
}

export async function getPengaturanImunisasi() {
  const { data, error } = await supabase.from('pengaturan_imunisasi_bayi')
    .select('hari_sesi_rutin')
    .eq('id', 1)
    .single()
  if (error) throw error
  return data
}

export async function perbaruiJadwalImunisasi(id, payload) {
  const { data, error } = await supabase.from('jadwal_imunisasi_bayi')
    .update({
      status: payload.status,
      tanggal_jadwal: payload.tanggal_jadwal,
      tanggal_realisasi: payload.tanggal_realisasi,
      catatan: payload.catatan || null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select('id,status,tanggal_jadwal,tanggal_realisasi')
    .single()
  if (error) throw error
  return data
}