
import { withSupabase } from 'npm:@supabase/server@1'

// ============================================
// SIPERO - PUSKESMAS KESAMBI KOTA CIREBON
// PENGIRIMAN PENGINGAT OBAT VIA OPENWA
// ============================================

// Membaca konfigurasi dari Supabase Secrets
const cfg = (name: string) =>
  Deno.env.get(name)?.trim() || ''

// ============================================
// FORMAT TANGGAL DAN WAKTU WIB
// ============================================

const displayWIB = (value: string) => {
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).format(new Date(value)) + ' WIB'
}

// ============================================
// SALAM OTOMATIS BERDASARKAN WAKTU WIB
// ============================================

function getSalamWIB(): string {
  const jam = Number(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      hourCycle: 'h23'
    }).format(new Date())
  )

  if (jam >= 4 && jam < 11) {
    return 'Selamat pagi'
  }

  if (jam >= 11 && jam < 15) {
    return 'Selamat siang'
  }

  if (jam >= 15 && jam < 18) {
    return 'Selamat sore'
  }

  return 'Selamat malam'
}


// ============================================
// TEMPLATE PESAN WHATSAPP SI ELING
// ============================================

function buatPesanPengingat(
  jadwalAmbil: string
): string {

  const salam = getSalamWIB()

  const tanggal = new Date(jadwalAmbil)

  // Format hari dan tanggal
  const hariTanggal = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  }).format(tanggal)

  // Format jam dan menit WIB
  const waktu = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).format(tanggal).replace(':', '.')

  return `${salam}, Bapak/Ibu.

PENGINGAT JADWAL KUNJUNGAN – PUSKESMAS KESAMBI

Hari/Tanggal: ${hariTanggal}

Waktu: Pukul ${waktu} WIB

Lokasi: Puskesmas Kesambi, Kota Cirebon

Mohon hadir tepat waktu dan membawa persyaratan yang diperlukan. Jika jadwal berubah atau sudah berkunjung, silakan konfirmasi ke petugas.

Info & Konfirmasi (Chat Only):
WA: *+62 821-1762-1859*

Terima kasih.

Pesan otomatis – SI ELING (Sistem Informasi Elektronik Pengingat) Puskesmas Kesambi`
}

// ============================================
// EDGE FUNCTION UTAMA
// ============================================

export default {
  fetch: withSupabase(
    { auth: 'secret' },

    async (req, ctx) => {

      // ======================================
      // 1. VALIDASI REQUEST
      // ======================================

      if (req.method !== 'POST') {
        return Response.json(
          {
            error: 'Method not allowed'
          },
          {
            status: 405
          }
        )
      }

      // ======================================
      // 2. CEK PENGIRIMAN OTOMATIS
      // ======================================

      if (cfg('WA_ENABLED') !== 'true') {
        return Response.json({
          enabled: false,
          message:
            'Pengiriman WhatsApp otomatis belum diaktifkan.'
        })
      }

      // ======================================
      // 3. KONFIGURASI OPENWA
      // ======================================

      const apiKey = cfg('WA_API_KEY')

      const sessionId = cfg('WA_SESSION_ID')

      const baseUrl = cfg('WA_BASE_URL')
        .replace(/\/+$/, '')

      if (!apiKey || !sessionId || !baseUrl) {
        return Response.json(
          {
            error:
              'Konfigurasi OpenWA belum lengkap.'
          },
          {
            status: 503
          }
        )
      }

      // Hanya izinkan gateway yang digunakan
      // oleh Puskesmas Kesambi.
      if (
        baseUrl !== 'https://wa.kesling.biz.id'
      ) {
        return Response.json(
          {
            error:
              'Base URL OpenWA tidak diizinkan.'
          },
          {
            status: 503
          }
        )
      }

      // ======================================
      // 4. AMBIL ANTREAN PENGINGAT
      // ======================================

      const {
        data: queue,
        error: claimError
      } = await ctx.supabaseAdmin.rpc(
        'claim_due_pengingat_obat',
        {
          batch_size: 5
        }
      )

      if (claimError) {
        console.error(
          'Gagal mengambil antrean pengingat:',
          claimError.message
        )

        return Response.json(
          {
            error:
              'Gagal mengambil jadwal pengingat.'
          },
          {
            status: 500
          }
        )
      }

      // ======================================
      // 5. STATISTIK PENGIRIMAN
      // ======================================

      let submitted = 0
      let errors = 0
      let updateErrors = 0

      // ======================================
      // 6. PROSES SETIAP JADWAL
      // ======================================

      for (const item of queue || []) {

        let status = 'perlu_tinjau'

        let messageId: string | null = null

        let detail =
          'Status pengiriman belum pasti. Periksa OpenWA.'

        try {

          // ==================================
          // VALIDASI NOMOR WHATSAPP
          // ==================================

          const nomor = String(
            item.no_wa || ''
          ).trim()

          if (
            !/^62[0-9]{8,13}$/.test(nomor)
          ) {

            status = 'gagal'

            detail =
              'Nomor WhatsApp tidak valid.'

            errors += 1

          } else {

            // ==================================
            // VALIDASI TANGGAL JADWAL
            // ==================================

            const tanggal = new Date(
              item.jadwal_ambil
            )

            if (
              !Number.isFinite(tanggal.getTime())
            ) {
              throw new Error(
                'Tanggal jadwal tidak valid.'
              )
            }

            // ==================================
            // BUAT PESAN WHATSAPP
            // ==================================

            const message = buatPesanPengingat(
              item.jadwal_ambil
            )

            // ==================================
            // KIRIM MENGGUNAKAN OPENWA
            // ==================================

            const response = await fetch(
              `${baseUrl}/api/sessions/${encodeURIComponent(sessionId)}/messages/send-text`,
              {
                method: 'POST',

                headers: {
                  'X-API-Key': apiKey,
                  'Content-Type':
                    'application/json'
                },

                body: JSON.stringify({
                  chatId: `${nomor}@c.us`,
                  text: message
                }),

                redirect: 'error',

                signal:
                  AbortSignal.timeout(15000)
              }
            )

            // ==================================
            // BACA RESPONS OPENWA
            // ==================================

            const payload = await response
              .json()
              .catch(() => ({}))

            // API menerima permintaan
            // dengan messageId.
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
              [
                400,
                401,
                403,
                404,
                422,
                429
              ].includes(response.status)
            ) {

              // ==================================
              // OPENWA MENOLAK PERMINTAAN
              // ==================================

              status = 'gagal'

              detail =
                `OpenWA menolak permintaan (HTTP ${response.status})`

              errors += 1

            } else {

              // ==================================
              // RESPONS BELUM PASTI
              // ==================================

              status = 'perlu_tinjau'

              detail =
                `Respons OpenWA belum pasti (HTTP ${response.status})`

              errors += 1
            }
          }

        } catch (error) {

          // ====================================
          // PENANGANAN ERROR
          // ====================================

          console.error(
            'Pengiriman pengingat belum dapat dipastikan:',
            error instanceof Error
              ? error.name
              : 'UnknownError'
          )

          // Tidak mengirim ulang otomatis jika
          // hasil request belum dapat dipastikan.
          // Ini mencegah pengiriman pesan ganda.
          status = 'perlu_tinjau'

          detail =
            'Pengiriman belum dapat dipastikan. Perlu pemeriksaan petugas.'

          errors += 1
        }

        // ======================================
        // 7. SIMPAN STATUS KE SUPABASE
        // ======================================

        const {
          error: updateError
        } = await ctx.supabaseAdmin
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
            'Gagal mencatat status jadwal:',
            updateError.message
          )
        }
      }

      // ======================================
      // 8. HASIL EKSEKUSI
      // ======================================

      return Response.json({
        enabled: true,

        processed: queue?.length || 0,

        submitted,

        errors,

        updateErrors,

        message:
          'Proses antrean pengingat obat selesai.'
      })
    }
  )
}
