import { supabase } from './supabase'

// Seluruh akses mengikuti RLS bayi_imunisasi yang SUDAH ada.
// Jangan pernah memakai SERVICE_ROLE_KEY di frontend.
const cols = 'id,kode_bayi,nik_anak,nama_bayi,tanggal_lahir,jenis_kelamin,nik_ibu_kandung,nama_ibu,alamat,no_wa,wa_opt_in,is_active,created_at'

export async function listBayiIdentitas() {
  const hasil = []
  const ukuran = 500
  for (let awal = 0; ; awal += ukuran) {
    const { data, error } = await supabase
      .from('bayi_imunisasi')
      .select(cols)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(awal, awal + ukuran - 1)
    if (error) throw error
    hasil.push(...(data || []))
    if (!data || data.length < ukuran) return hasil
  }
}

export async function perbaruiIdentitasBayi(id, payload) {
  // Tanggal lahir dan kode bayi SENGAJA tidak boleh berubah di sini:
  // keduanya dipakai pemicu pembentukan jadwal otomatis.
  const whitelist = [
    'nik_anak', 'nama_bayi', 'jenis_kelamin', 'nik_ibu_kandung',
    'nama_ibu', 'alamat', 'no_wa', 'wa_opt_in'
  ]
  const changes = Object.fromEntries(
    Object.entries(payload).filter(([key]) => whitelist.includes(key))
  )
  const { error } = await supabase.from('bayi_imunisasi')
    .update({ ...changes, updated_at: new Date().toISOString() })
    .eq('id', id)
  if (error) throw error
}

// Trigger Supabase otomatis membuat jadwal untuk setiap baris.
// 25 data / transaksi agar kegagalan mudah dilokalisasi.
export async function imporBatchBayi(items) {
  const { error } = await supabase.from('bayi_imunisasi').insert(items)
  if (error) throw error
}