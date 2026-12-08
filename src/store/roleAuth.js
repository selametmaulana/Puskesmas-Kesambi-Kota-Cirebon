
import { supabase } from '../services/supabase'

// ============================================
// MEMBACA ROLE PENGGUNA DARI SUPABASE
// ============================================
export async function getCurrentRole() {
  const {
    data: { user },
    error: userError
  } = await supabase.auth.getUser()

  if (userError) throw userError
  if (!user) return null

  // ==========================================
  // 1. PERIKSA SUPER ADMIN
  // ==========================================
  const {
    data: admin,
    error: adminError
  } = await supabase
    .from('admins')
    .select('id,nama_lengkap,role,status')
    .eq('id', user.id)
    .maybeSingle()

  if (adminError) throw adminError

  if (
    admin?.role === 'super_admin' &&
    admin?.status === 'aktif'
  ) {
    return {
      id: user.id,
      email: user.email,
      nama: admin.nama_lengkap,
      role: 'super_admin'
    }
  }

  // ==========================================
  // 2. PERIKSA PETUGAS
  // ==========================================
  const {
    data: staff,
    error: staffError
  } = await supabase
    .from('app_users')
    .select(`
      id,
      nama_lengkap,
      role,
      is_active,
      approval_status
    `)
    .eq('id', user.id)
    .maybeSingle()

  if (staffError) throw staffError
  if (!staff) return null

  // ==========================================
  // 3. VALIDASI ROLE PETUGAS
  // ==========================================
  const roleValid = [
    'imunisasi',
    'petugas_obat'
  ].includes(staff.role)

  // ==========================================
  // 4. VALIDASI PERSETUJUAN SUPER ADMIN
  // ==========================================
  const akunDisetujui =
    staff.is_active === true &&
    staff.approval_status === 'approved'

  if (!roleValid || !akunDisetujui) {
    return null
  }

  // ==========================================
  // 5. KEMBALIKAN PROFIL SESUAI ROLE
  // ==========================================
  return {
    id: user.id,
    email: user.email,
    nama: staff.nama_lengkap,
    role: staff.role
  }
}

// ============================================
// LOGIN BERDASARKAN ROLE
// ============================================
export async function loginWithRole({
  email,
  password
}) {
  const { error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password
  })

  if (error) throw error

  try {
    const account = await getCurrentRole()

    if (!account) {
      throw new Error(
        'Akun belum memiliki akses aktif atau belum disetujui Super Admin.'
      )
    }

    return account

  } catch (error) {
    await supabase.auth.signOut()
    throw error
  }
}

// ============================================
// LOGOUT
// ============================================
export async function logoutRole() {
  const { error } = await supabase.auth.signOut()

  if (error) throw error
}
