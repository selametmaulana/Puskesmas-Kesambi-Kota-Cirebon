// SIPERO: Edge Function manajemen akun. Jangan panggil auth.admin di Vue.
import { createClient } from 'npm:@supabase/supabase-js@2'

const supabaseUrl = Deno.env.get('SUPABASE_URL')!
const secretKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || Deno.env.get('SUPABASE_SECRET_KEY')!
const appSiteUrl = (Deno.env.get('APP_SITE_URL') || 'https://puskesmas-kesambi-kota-cirebon.vercel.app').replace(/\/$/, '')
const allowedOrigins = new Set([
  'http://localhost:5173',
  'https://puskesmas-kesambi-kota-cirebon.vercel.app',
])

const admin = createClient(supabaseUrl, secretKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

function cors(origin: string | null): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': origin && allowedOrigins.has(origin) ? origin : appSiteUrl,
    'Vary': 'Origin',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  }
}
function json(value: unknown, status: number, origin: string | null) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { ...cors(origin), 'Content-Type': 'application/json; charset=utf-8' },
  })
}

Deno.serve(async (request) => {
  const origin = request.headers.get('origin')
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors(origin) })
  if (request.method !== 'POST') return json({ error: 'Metode tidak diizinkan' }, 405, origin)
  // Pemeriksaan origin adalah pertahanan tambahan, bukan pengganti JWT.
  if (origin && !allowedOrigins.has(origin)) return json({ error: 'Origin tidak diizinkan' }, 403, origin)
  const bearer = request.headers.get('authorization') || ''
  const token = bearer.startsWith('Bearer ') ? bearer.slice(7) : ''
  if (!token) return json({ error: 'Sesi login tidak ditemukan' }, 401, origin)

  const { data: { user }, error: authError } = await admin.auth.getUser(token)
  if (authError || !user) return json({ error: 'Sesi login tidak valid' }, 401, origin)

  const { data: superAdmin, error: checkError } = await admin
    .from('admins').select('id').eq('id', user.id)
    .eq('role', 'super_admin').eq('status', 'aktif').maybeSingle()
  if (checkError) return json({ error: 'Gagal memeriksa hak akses admin' }, 500, origin)
  if (!superAdmin) return json({ error: 'Hanya Super Admin aktif yang berwenang' }, 403, origin)

  let body: Record<string, unknown>
  try { body = await request.json() } catch { return json({ error: 'JSON tidak valid' }, 400, origin) }

  
if (body.action === 'list') {
  const [list, total, approved, pending] =
    await Promise.all([
      admin.from('app_users')
        .select(`
          id,
          nama_lengkap,
          email,
          role,
          is_active,
          approval_status,
          created_at
        `)
        .order('created_at', { ascending: false })
        .limit(200),

      admin.from('app_users')
        .select('id', { count: 'exact', head: true }),

      admin.from('app_users')
        .select('id', { count: 'exact', head: true })
        .eq('approval_status', 'approved')
        .eq('is_active', true),

      admin.from('app_users')
        .select('id', { count: 'exact', head: true })
        .eq('approval_status', 'pending')
    ])

  const failure = [
    list.error,
    total.error,
    approved.error,
    pending.error
  ].find(Boolean)

  if (failure) {
    return json({ error: failure.message }, 500, origin)
  }

  return json({
    users: list.data || [],
    stats: {
      total: total.count ?? 0,
      approved: approved.count ?? 0,
      pending: pending.count ?? 0
    }
  }, 200, origin)
}


  if (body.action === 'invite') {
    const nama = String(body.nama_lengkap || '').trim()
    const email = String(body.email || '').trim().toLowerCase()
    const role = String(body.role || '')
    if (nama.length < 2 || nama.length > 120 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !['imunisasi', 'petugas_obat'].includes(role)) {
      return json({ error: 'Nama, email, atau role tidak valid.' }, 400, origin)
    }
    const { data: invitation, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo: `${appSiteUrl}/aktivasi-akun`,
      data: { nama_lengkap: nama },
    })
    if (inviteError || !invitation.user) {
      return json({ error: inviteError?.message || 'Gagal membuat undangan' }, 400, origin)
    }
    const { error: profileError } =
  await admin.from('app_users').upsert({
    id: invitation.user.id,
    nama_lengkap: nama,
    email,
    role,
    is_active: false,
    approval_status: 'pending',
    updated_at: new Date().toISOString()
  }, { onConflict: 'id' })
    if (profileError) {
      // Jangan mengembalikan akun sebagai sukses saat profil role belum tersimpan.
      // Undangan sudah ada; tanpa profil ini staf tidak mendapat akses.
      return json({ error: 'Undangan telah dibuat, tetapi profil role gagal disimpan. Periksa database sebelum mengundang ulang.' }, 500, origin)
    }
    return json({ ok: true, message: 'Undangan sudah diminta untuk dikirim ke email petugas.' }, 200, origin)
  }

  if (body.action === 'set_active') {
    const id = String(body.id || '')
    const active = body.is_active
    if (!/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(id) || typeof active !== 'boolean') {
      return json({ error: 'ID atau status tidak valid' }, 400, origin)
    }
    const { data, error } = await admin.from('app_users')
      .update({ is_active: active, updated_at: new Date().toISOString() })
      .eq('id', id).select('id').maybeSingle()
    if (error) return json({ error: error.message }, 500, origin)
    if (!data) return json({ error: 'User tidak ditemukan' }, 404, origin)
    return json({ ok: true }, 200, origin)
  }


if (
  body.action === 'approve' ||
  body.action === 'disable'
) {
  const id = String(body.id || '')

  const uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

  if (!uuidPattern.test(id)) {
    return json({ error: 'ID petugas tidak valid' }, 400, origin)
  }

  const approve = body.action === 'approve'

  const { data: target, error: targetError } =
    await admin.from('app_users')
      .select('id,role')
      .eq('id', id)
      .maybeSingle()

  if (targetError) {
    return json({ error: targetError.message }, 500, origin)
  }

  if (!target || !['imunisasi', 'petugas_obat'].includes(target.role)) {
    return json({ error: 'Petugas tidak ditemukan' }, 404, origin)
  }

  const { data, error } =
    await admin.from('app_users')
      .update({
        is_active: approve,
        approval_status: approve ? 'approved' : 'rejected',
        approved_at: approve ? new Date().toISOString() : null,
        approved_by: approve ? user.id : null,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select('id')
      .single()

  if (error) {
    return json({ error: error.message }, 500, origin)
  }

  return json({
    ok: true,
    id: data.id,
    message: approve
      ? 'Akun petugas disetujui.'
      : 'Akses petugas dinonaktifkan.'
  }, 200, origin)
}


  return json({ error: 'Aksi tidak dikenal' }, 400, origin)
})

