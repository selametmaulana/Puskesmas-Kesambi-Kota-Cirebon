
import { supabase } from './supabase'

// ==========================================
// MEMANGGIL EDGE FUNCTION MANAGE-USERS
// ==========================================

async function manage(body) {
  const { data: sessionData, error: sessionError } =
    await supabase.auth.getSession()

  if (sessionError) throw sessionError

  if (!sessionData.session) {
    throw new Error(
      'Sesi login berakhir. Silakan login kembali sebagai Super Admin.'
    )
  }

  const { data, error } = await supabase.functions.invoke(
    'manage-users',
    { body }
  )

  if (error) {
    let message = error.message ||
      'Gagal menghubungi layanan manajemen user.'

    try {
      const result = await error.context?.json()

      if (result?.error) {
        message = result.error
      }
    } catch {
      // Respons mungkin bukan JSON.
    }

    throw new Error(message)
  }

  if (data?.error) {
    throw new Error(data.error)
  }

  return data
}

// ==========================================
// AMBIL DAFTAR USER
// ==========================================

export async function listStaffUsers() {
  const result = await manage({
    action: 'list'
  })

  return result.users ?? []
}

// ==========================================
// AMBIL DAFTAR USER DAN STATISTIK
// ==========================================

export async function getStaffOverview() {
  return await manage({
    action: 'list'
  })
}

// ==========================================
// UNDANG PETUGAS BARU
// ==========================================

export async function inviteStaffUser({
  nama_lengkap,
  email,
  role
}) {
  return await manage({
    action: 'invite',
    nama_lengkap,
    email,
    role
  })
}

// ==========================================
// SETUJUI / NONAKTIFKAN PETUGAS
// ==========================================

export async function setStaffActive(id, is_active) {
  return await manage({
    action: 'set_active',
    id,
    is_active
  })
}

// ==========================================
// SETUJUI AKUN PETUGAS
// ==========================================

export async function approveStaffUser(id) {
  return await manage({
    action: 'approve',
    id
  })
}

// ==========================================
// NONAKTIFKAN AKUN PETUGAS
// ==========================================

export async function disableStaffUser(id) {
  return await manage({
    action: 'disable',
    id
  })
}
