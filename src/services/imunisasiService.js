import { supabase } from './supabase'

export async function listImunisasi() {
  const { data, error } = await supabase.from('layanan_imunisasi')
    .select('id,kode_sasaran,jenis_imunisasi,tanggal_jadwal,status,catatan,created_at')
    .order('tanggal_jadwal', { ascending: true }).limit(300)
  if (error) throw error
  return data ?? []
}
export async function tambahImunisasi(payload) {
  const { error } = await supabase.from('layanan_imunisasi').insert(payload)
  if (error) throw error
}
export async function ubahStatusImunisasi(id, status) {
  const { error } = await supabase.from('layanan_imunisasi')
    .update({ status, updated_at: new Date().toISOString() }).eq('id', id)
  if (error) throw error
}
