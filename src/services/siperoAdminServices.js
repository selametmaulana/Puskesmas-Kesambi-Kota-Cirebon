
import { supabase } from './supabase'

async function callAdmin(action, payload = {}) {
  const { data, error } = await supabase.functions.invoke(
    'manage-users',
    {
      body: { action, ...payload }
    }
  )

  if (error) {
    let message = error.message

    try {
      const response = await error.context?.json()
      if (response?.error) message = response.error
    } catch {
      // Gunakan pesan bawaan jika respons bukan JSON.
    }

    throw new Error(message)
  }

  if (data?.error) {
    throw new Error(data.error)
  }

  return data
}

export function loadUsers() {
  return callAdmin('list')
}

export function approveUser(id) {
  return callAdmin('approve', { id })
}

export function disableUser(id) {
  return callAdmin('disable', { id })
}

export function inviteStaff(payload) {
  return callAdmin('invite', payload)
}
