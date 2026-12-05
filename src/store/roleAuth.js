import { supabase } from '../services/supabase'

/** Membaca role langsung dari database, bukan localStorage atau input pengguna. */
export async function getCurrentRole() {
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) return null

  const { data: admin, error: adminError } = await supabase
    .from('admins').select('id,nama_lengkap,role,status')
    .eq('id', user.id).maybeSingle()
  if (adminError) throw adminError
  if (admin?.role === 'super_admin' && admin?.status === 'aktif') {
    return { id: user.id, email: user.email, nama: admin.nama_lengkap, role: 'super_admin' }
  }

  const { data: staff, error: staffError } = await supabase
    .from('app_users').select('nama_lengkap,role,is_active').eq('id', user.id).maybeSingle()
  if (staffError) throw staffError
  if (staff?.is_active && staff.role === 'imunisasi') {
    return { id: user.id, email: user.email, nama: staff.nama_lengkap, role: 'imunisasi' }
  }
  return null
}

export async function loginWithRole({ email, password }) {
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw error
  let account
  try { account = await getCurrentRole() } catch (e) {
    await supabase.auth.signOut()
    throw e
  }
  if (!account) {
    await supabase.auth.signOut()
    throw new Error('Akun belum memiliki akses aktif. Hubungi Super Admin.')
  }
  return account
}

export async function logoutRole() {
  const { error } = await supabase.auth.signOut()
  if (error) throw error
}
