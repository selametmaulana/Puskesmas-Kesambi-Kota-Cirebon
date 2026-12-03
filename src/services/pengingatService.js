
import { supabase } from './supabase'

// Mengambil daftar pengingat yang belum dihapus
export async function listPengingat() {
  const { data, error } = await supabase
    .from('pengingat_obat')
    .select(`
      id,
      pasien_id,
      jadwal_ambil,
      kirim_otomatis,
      kirim_pada,
      catatan_internal,
      status,
      attempts,
      created_at,
      manual_chat_opened_at,
      manual_chat_opened_by,
      manual_sent_at,
      manual_confirmed_by,
      status_pengambilan,
      pengambilan_dicatat_at,
      pengambilan_dicatat_oleh,
      catatan_pengambilan
    `)
    .is('deleted_at', null)
    .order('jadwal_ambil', { ascending: false })
    .limit(300)

  if (error) throw error

  return data ?? []
}

// Menambahkan jadwal pengingat obat
export async function tambahPengingat({
  pasienId,
  jadwalISO,
  catatan,
  otomatisH3 = false
}) {
  const { error } = await supabase
    .from('pengingat_obat')
    .insert({
      pasien_id: pasienId,
      jadwal_ambil: jadwalISO,
      catatan_internal: catatan || null,
      kirim_otomatis: otomatisH3
    })

  if (error) throw error
}

// Membatalkan jadwal pengingat
export async function batalkanPengingat(id) {
  const { data, error } = await supabase.rpc(
    'batalkan_pengingat_obat',
    { reminder_id: id }
  )

  if (error) throw error

  if (!data) {
    throw new Error(
      'Jadwal tidak bisa dibatalkan karena statusnya sudah berubah.'
    )
  }
}

// Konfirmasi pengiriman WhatsApp manual
export async function konfirmasiKirimManual(id) {
  const { data, error } = await supabase.rpc(
    'konfirmasi_kirim_manual',
    { reminder_id: id }
  )

  if (error) throw error

  if (!data) {
    throw new Error(
      'Tidak bisa ditandai. Periksa status jadwal dan persetujuan WA.'
    )
  }
}

// Mencatat saat WhatsApp dibuka
// Bukan bukti pesan berhasil terkirim
export async function catatBukaChatWA(id) {
  const { data, error } = await supabase.rpc(
    'catat_buka_chat_wa',
    { reminder_id: id }
  )

  if (error) throw error

  if (!data) {
    throw new Error(
      'Tidak dapat mencatat percobaan membuka chat.'
    )
  }
}

// Mengubah status pengambilan obat
export async function ubahStatusPengambilan(
  id,
  status,
  catatan
) {
  const { data, error } = await supabase.rpc(
    'ubah_status_pengambilan',
    {
      reminder_id: id,
      status_baru: status,
      catatan_baru: catatan || null
    }
  )

  if (error) throw error

  if (!data) {
    throw new Error(
      'Status tidak berubah. Muat ulang data.'
    )
  }
}

// HAPUS PENGINGAT MELALUI SUPABASE RPC
export async function deletePengingat(id) {
  const { data, error } = await supabase.rpc(
    'hapus_pengingat_obat',
    {
      reminder_id: id
    }
  )

  if (error) {
    console.error('Error hapus pengingat:', {
      code: error.code,
      message: error.message,
      details: error.details,
      hint: error.hint
    })

    throw error
  }

  if (!data) {
    throw new Error(
      'Pengingat tidak ditemukan atau sudah dihapus.'
    )
  }

  return data
}
