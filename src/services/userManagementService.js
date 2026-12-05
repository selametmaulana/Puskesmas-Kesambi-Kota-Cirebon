import { supabase } from './supabase'

async function manage(body) {
  const { data, error } = await supabase.functions.invoke('manage-users', { body })
  if (error) {
    // Pesan dari Edge Function lebih berguna daripada pesan generik 4xx.
    let message = error.message
    try {
      const result = await error.context?.json()
      if (result?.error) message = result.error
    } catch { /* non-JSON error */ }
    throw new Error(message)
  }
  if (data?.error) throw new Error(data.error)
  return data
}

export const listStaffUsers = async () => (await manage({ action: 'list' })).users ?? []
export const inviteStaffUser = async ({ nama_lengkap, email, role }) =>
  await manage({ action: 'invite', nama_lengkap, email, role })
export const setStaffActive = async (id, is_active) =>
  await manage({ action: 'set_active', id, is_active })
