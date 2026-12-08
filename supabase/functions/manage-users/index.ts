
import { createClient } from 'npm:@supabase/supabase-js@2'

// ==========================================
// 1. KONFIGURASI SUPABASE
// ==========================================

const supabaseUrl = Deno.env.get('SUPABASE_URL')!

const secretKey =
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ||
  Deno.env.get('SUPABASE_SECRET_KEY')!

const appSiteUrl = (
  Deno.env.get('APP_SITE_URL') ||
  'https://puskesmas-kesambi-kota-cirebon.vercel.app'
).replace(/\/+$/, '')

const allowedOrigins = new Set([
  'http://localhost:5173',
  'https://puskesmas-kesambi-kota-cirebon.vercel.app'
])

const admin = createClient(supabaseUrl, secretKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
})

// ==========================================
// 2. CORS DAN RESPONS JSON
// ==========================================

function cors(origin: string | null): Record<string, string> {
  return {
    'Access-Control-Allow-Origin':
      origin && allowedOrigins.has(origin)
        ? origin
        : appSiteUrl,
    'Access-Control-Allow-Headers':
      'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin'
  }
}

function json(
  value: unknown,
  status: number,
  origin: string | null
) {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      ...cors(origin),
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  })
}

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const allowedRoles = ['imunisasi', 'petugas_obat']

// ==========================================
// 3. EDGE FUNCTION UTAMA
// ==========================================

Deno.serve(async (request) => {
  const origin = request.headers.get('origin')

  if (request.method === 'OPTIONS') {
    return new Response('ok', {
      headers: cors(origin)
    })
  }

  if (request.method !== 'POST') {
    return json(
      { error: 'Metode tidak diizinkan.' },
      405,
      origin
    )
  }

  if (origin && !allowedOrigins.has(origin)) {
    return json(
      { error: 'Origin tidak diizinkan.' },
      403,
      origin
    )
  }

  try {
    // ======================================
    // 4. VERIFIKASI TOKEN LOGIN
    // ======================================

    const authorization =
      request.headers.get('authorization') || ''

    const token = authorization.startsWith('Bearer ')
      ? authorization.slice(7).trim()
      : ''

    if (!token) {
      return json(
        { error: 'Sesi login tidak ditemukan.' },
        401,
        origin
      )
    }

    const {
      data: { user },
      error: authError
    } = await admin.auth.getUser(token)

    if (authError || !user) {
      return json(
        { error: 'Sesi login tidak valid.' },
        401,
        origin
      )
    }

    // ======================================
    // 5. VALIDASI SUPER ADMIN
    // ======================================

    const {
      data: superAdmin,
      error: checkError
    } = await admin
      .from('admins')
      .select('id')
      .eq('id', user.id)
      .eq('role', 'super_admin')
      .eq('status', 'aktif')
      .maybeSingle()

    if (checkError) {
      return json(
        { error: 'Gagal memeriksa hak akses Super Admin.' },
        500,
        origin
      )
    }

    if (!superAdmin) {
      return json(
        { error: 'Hanya Super Admin aktif yang berwenang.' },
        403,
        origin
      )
    }

    // ======================================
    // 6. VALIDASI REQUEST
    // ======================================

    let body: Record<string, unknown>

    try {
      const parsed = await request.json()

      if (
        !parsed ||
        typeof parsed !== 'object' ||
        Array.isArray(parsed)
      ) {
        return json(
          { error: 'Format request tidak valid.' },
          400,
          origin
        )
      }

      body = parsed
    } catch {
      return json(
        { error: 'JSON tidak valid.' },
        400,
        origin
      )
    }

    // ======================================
    // 7. DAFTAR DAN STATISTIK PETUGAS
    // ======================================

    if (body.action === 'list') {
      const [list, total, approved, pending] =
        await Promise.all([
          admin
            .from('app_users')
            .select(`
              id,
              nama_lengkap,
              email,
              role,
              is_active,
              approval_status,
              approved_at,
              approved_by,
              created_at
            `)
            .order('created_at', { ascending: false })
            .limit(200),

          admin
            .from('app_users')
            .select('id', {
              count: 'exact',
              head: true
            }),

          admin
            .from('app_users')
            .select('id', {
              count: 'exact',
              head: true
            })
            .eq('approval_status', 'approved')
            .eq('is_active', true),

          admin
            .from('app_users')
            .select('id', {
              count: 'exact',
              head: true
            })
            .eq('approval_status', 'pending')
        ])

      const failure = [
        list.error,
        total.error,
        approved.error,
        pending.error
      ].find(Boolean)

      if (failure) {
        return json(
          { error: failure.message },
          500,
          origin
        )
      }

      return json({
        users: list.data ?? [],
        stats: {
          total: total.count ?? 0,
          approved: approved.count ?? 0,
          pending: pending.count ?? 0
        }
      }, 200, origin)
    }

    // ======================================
    // 8. UNDANG PETUGAS BARU
    // ======================================

    if (body.action === 'invite') {
      const nama = String(
        body.nama_lengkap || ''
      ).trim()

      const email = String(
        body.email || ''
      ).trim().toLowerCase()

      const role = String(body.role || '')

      if (
        nama.length < 2 ||
        nama.length > 120 ||
        email.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        !allowedRoles.includes(role)
      ) {
        return json(
          { error: 'Nama, email, atau role tidak valid.' },
          400,
          origin
        )
      }

      // Periksa apakah email sudah ada dalam tabel petugas.
      const {
        data: existingProfile,
        error: existingError
      } = await admin
        .from('app_users')
        .select('id,approval_status')
        .eq('email', email)
        .maybeSingle()

      if (existingError) {
        return json(
          { error: existingError.message },
          500,
          origin
        )
      }

      if (existingProfile) {
        return json(
          {
            error:
              'Email sudah terdaftar sebagai petugas. Periksa status akun sebelum mengundang kembali.'
          },
          409,
          origin
        )
      }

      // Kirim undangan melalui Supabase Auth.
      const {
        data: invitation,
        error: inviteError
      } = await admin.auth.admin.inviteUserByEmail(
        email,
        {
          redirectTo:
            `${appSiteUrl}/aktivasi-akun`,
          data: {
            nama_lengkap: nama
          }
        }
      )

      if (inviteError || !invitation?.user) {
        return json(
          {
            error:
              inviteError?.message ||
              'Gagal membuat undangan.'
          },
          400,
          origin
        )
      }

      // Akun baru tidak langsung aktif.
      const { error: profileError } = await admin
        .from('app_users')
        .upsert({
          id: invitation.user.id,
          nama_lengkap: nama,
          email,
          role,
          is_active: false,
          approval_status: 'pending',
          approved_at: null,
          approved_by: null,
          updated_at: new Date().toISOString()
        }, {
          onConflict: 'id'
        })

      if (profileError) {
        console.error(
          'Gagal menyimpan profil petugas:',
          profileError.message
        )

        return json(
          {
            error:
              'Undangan berhasil dibuat, tetapi profil petugas gagal disimpan. Periksa Supabase sebelum mengundang ulang.'
          },
          500,
          origin
        )
      }

      return json({
        ok: true,
        message:
          'Undangan petugas berhasil diproses. Akun menunggu persetujuan Super Admin.'
      }, 200, origin)
    }

    // ======================================
    // 9. SETUJUI ATAU NONAKTIFKAN PETUGAS
    // ======================================
    //
    // Kompatibel dengan frontend lama:
    // set_active + is_active true/false
    //
    // Frontend baru:
    // approve atau disable
    //
    // Semua aksi memperbarui dua kolom:
    // is_active dan approval_status.
    // ======================================

    if (
      body.action === 'approve' ||
      body.action === 'disable' ||
      body.action === 'set_active'
    ) {
      const id = String(body.id || '')

      if (!uuidPattern.test(id)) {
        return json(
          { error: 'ID petugas tidak valid.' },
          400,
          origin
        )
      }

      let approve: boolean

      if (body.action === 'set_active') {
        if (typeof body.is_active !== 'boolean') {
          return json(
            { error: 'Status aktif harus boolean.' },
            400,
            origin
          )
        }

        approve = body.is_active
      } else {
        approve = body.action === 'approve'
      }

      // Pastikan target benar-benar akun petugas.
      const {
        data: target,
        error: targetError
      } = await admin
        .from('app_users')
        .select('id,role,is_active,approval_status')
        .eq('id', id)
        .maybeSingle()

      if (targetError) {
        return json(
          { error: targetError.message },
          500,
          origin
        )
      }

      if (!target || !allowedRoles.includes(target.role)) {
        return json(
          { error: 'Akun petugas tidak ditemukan.' },
          404,
          origin
        )
      }

      // Sinkronisasi status akun.
      const newStatus = approve
        ? 'approved'
        : 'rejected'

      const { data, error: updateError } =
        await admin
          .from('app_users')
          .update({
            is_active: approve,
            approval_status: newStatus,
            approved_at: approve
              ? new Date().toISOString()
              : null,
            approved_by: approve
              ? user.id
              : null,
            updated_at: new Date().toISOString()
          })
          .eq('id', id)
          .select(`
            id,
            nama_lengkap,
            role,
            is_active,
            approval_status
          `)
          .maybeSingle()

      if (updateError) {
        return json(
          { error: updateError.message },
          500,
          origin
        )
      }

      if (!data) {
        return json(
          { error: 'Akun tidak ditemukan saat diperbarui.' },
          404,
          origin
        )
      }

      return json({
        ok: true,
        message: approve
          ? 'Akun petugas berhasil disetujui.'
          : 'Akun petugas berhasil dinonaktifkan.',
        user: data
      }, 200, origin)
    }

    // ======================================
    // 10. AKSI TIDAK DIKENAL
    // ======================================

    return json(
      { error: 'Aksi tidak dikenal.' },
      400,
      origin
    )

  } catch (error) {
    console.error('manage-users error:', error)

    return json(
      { error: 'Terjadi kesalahan pada server.' },
      500,
      origin
    )
  }
})
