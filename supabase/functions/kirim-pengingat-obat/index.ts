
import { withSupabase } from 'npm:@supabase/server@1'

const cfg = (name: string) =>
  Deno.env.get(name)?.trim() || ''

const displayWIB = (value: string) =>
  new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).format(new Date(value)) + ' WIB'

export default {
  fetch: withSupabase(
    { auth: 'secret' },
    async (req, ctx) => {

      if (req.method !== 'POST') {
        return Response.json(
          { error: 'Method not allowed' },
          { status: 405 }
        )
      }

      // Cek apakah pengiriman otomatis aktif
      if (cfg('WA_ENABLED') !== 'true') {
        return Response.json({
          enabled: false,
          message: 'Pengiriman otomatis belum diaktifkan.'
        })
      }

      // Konfigurasi OpenWA
      const apiKey = cfg('WA_API_KEY')
      const sessionId = cfg('WA_SESSION_ID')
      const baseUrl = cfg('WA_BASE_URL')
        .replace(/\/+$/, '')

      if (!apiKey || !sessionId || !baseUrl) {
        return Response.json({
          error: 'Konfigurasi OpenWA belum lengkap.'
        }, { status: 503 })
      }

      // Pastikan API menggunakan server yang ditentukan
      if (baseUrl !== 'https://wa.kesling.biz.id') {
        return Response.json({
          error: 'Base URL OpenWA tidak diizinkan.'
        }, { status: 503 })
      }

      // Ambil antrean jadwal pengingat secara atomik
      const {
        data: queue,
        error: claimError
      } = await ctx.supabaseAdmin.rpc(
        'claim_due_pengingat_obat',
        { batch_size: 5 }
      )

      if (claimError) {
        console.error('Gagal mengambil antrean pengingat')

        return Response.json({
          error: 'Gagal mengambil jadwal.'
        }, { status: 500 })
      }

      let submitted = 0
      let errors = 0
      let updateErrors = 0

      for (const item of queue || []) {

        let status = 'perlu_tinjau'
        let messageId: string | null = null

        let detail =
          'Status pengiriman belum pasti. Periksa OpenWA.'

        try {

          const nomor = String(item.no_wa || '').trim()

          if (!/^62[0-9]{8,13}$/.test(nomor)) {
            status = 'gagal'
            detail = 'Nomor WhatsApp tidak valid.'
            errors += 1

          } else {

            // Pesan pengingat tanpa informasi medis sensitif
            const message = `Yth. Bapak/Ibu,

Kami mengingatkan bahwa Anda memiliki jadwal kunjungan ke Puskesmas Kesambi pada:

${displayWIB(item.jadwal_ambil)}

Mohon hadir sesuai jadwal yang telah ditentukan.

Terima kasih.

Puskesmas Kesambi
Kota Cirebon`

            // Kirim pesan menggunakan OpenWA
            const response = await fetch(
              `${baseUrl}/api/sessions/${encodeURIComponent(sessionId)}/messages/send-text`,
              {
                method: 'POST',

                headers: {
                  'X-API-Key': apiKey,
                  'Content-Type': 'application/json'
                },

                body: JSON.stringify({
                  chatId: `${nomor}@c.us`,
                  text: message
                }),

                redirect: 'error',
                signal: AbortSignal.timeout(15000)
              }
            )

            const payload = await response
              .json()
              .catch(() => ({}))

            // API berhasil menerima permintaan
            if (
              response.ok &&
              typeof payload?.messageId === 'string' &&
              payload.messageId.length > 0
            ) {

              status = 'diajukan_api'
              messageId = payload.messageId
              detail = ''
              submitted += 1

            } else if (
              [400, 401, 403, 404, 422, 429]
                .includes(response.status)
            ) {

              status = 'gagal'
              detail = `OpenWA menolak permintaan (HTTP ${response.status})`
              errors += 1

            } else {

              status = 'perlu_tinjau'
              detail = `Respons OpenWA belum pasti (HTTP ${response.status})`
              errors += 1
            }
          }

        } catch {

          // Jangan retry otomatis jika hasil pengiriman
          // belum pasti, untuk mencegah pesan ganda.
          status = 'perlu_tinjau'
          detail = 'Pengiriman belum dapat dipastikan.'
          errors += 1
        }

        // Simpan hasil pengiriman ke database
        const { error: updateError } =
          await ctx.supabaseAdmin
            .from('pengingat_obat')
            .update({
              status,
              wa_message_id: messageId,

              diajukan_at:
                status === 'diajukan_api'
                  ? new Date().toISOString()
                  : null,

              last_error: detail || null
            })
            .eq('id', item.id)
            .eq('status', 'diproses')

        if (updateError) {
          updateErrors += 1
          console.error(
            'Gagal mencatat status jadwal',
            item.id
          )
        }
      }

      return Response.json({
        enabled: true,
        processed: queue?.length || 0,
        submitted,
        errors,
        updateErrors
      })
    }
  )
}
