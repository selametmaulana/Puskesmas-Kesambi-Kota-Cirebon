import { supabase } from './supabase'

const TABLE = 'capaian_imunisasi_bayi'

export async function listCapaianImunisasi() {
  const records = []
  const pageSize = 500
  for (let start = 0; ; start += pageSize) {
    const { data, error } = await supabase.from(TABLE)
      .select('*')
      .eq('diarsipkan', false)
      .order('tanggal_imunisasi', { ascending: false })
      .order('id', { ascending: false })
      .range(start, start + pageSize - 1)
    if (error) throw error
    records.push(...(data || []))
    if (!data || data.length < pageSize) return records
  }
}

// ON CONFLICT DO NOTHING agar impor ulang tidak menduplikasi catatan yang sama.
export async function simpanBatchCapaian(records) {
  const { data, error } = await supabase.from(TABLE)
    .upsert(records, { onConflict: 'fingerprint', ignoreDuplicates: true })
    .select('id')
  if (error) throw error
  return (data || []).length
}

export async function ubahCapaianImunisasi(id, changes) {
  const { data, error } = await supabase.from(TABLE)
    .update(changes)
    .eq('id', id)
    .select('id')
  if (error) throw error
  if (!data?.length) throw new Error('Perubahan tidak disimpan. Periksa izin RLS akun.')
}

// Hindari menghapus riwayat klinis permanen; arsipkan agar dapat diaudit.
export async function arsipkanCapaian(id) {
  return ubahCapaianImunisasi(id, { diarsipkan: true })
}
