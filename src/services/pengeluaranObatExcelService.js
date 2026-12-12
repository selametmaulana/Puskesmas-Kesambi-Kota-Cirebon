import { supabase } from './supabase'

// Laporan Excel hanya berisi daftar pengeluaran obat. Data ini BUKAN bukti
// persetujuan WhatsApp dan TIDAK membuat pengingat secara otomatis.

const HEADERS = [
  'No.', 'Id Pasien', 'Nama Pasien', 'Alamat Lengkap',
  'Daftar Obat', 'NO HP', 'TGL RENCANA PENGAMBILAN OBAT'
]

const normalizeHeader = (s) => String(s ?? '')
  .trim().toLowerCase().replace(/[.\s_\-]+/g, '')

function textCell(cell) {
  if (cell == null) return ''
  if (typeof cell === 'string') return cell.trim()
  if (typeof cell === 'number') return String(cell)
  if (cell instanceof Date) return cell.toISOString().slice(0, 10)
  if (Array.isArray(cell.richText)) return cell.richText.map(x => x.text ?? '').join('').trim()
  if (cell.text != null) return String(cell.text).trim()
  if (cell.result != null) return textCell(cell.result)
  return String(cell).trim()
}

function dateISO(year, month, day) {
  const d = new Date(Date.UTC(year, month - 1, day))
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) {
    throw new Error('Tanggal tidak valid')
  }
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function parseDate(value) {
  if (value == null || String(value).trim() === '') return null
  if (value instanceof Date) {
    return dateISO(value.getUTCFullYear(), value.getUTCMonth() + 1, value.getUTCDate())
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 1 || value > 2958465) throw new Error('Nomor tanggal Excel tidak valid')
    const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(value) * 86400000)
    return dateISO(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate())
  }
  const input = textCell(value)
  let m = input.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (m) return dateISO(Number(m[1]), Number(m[2]), Number(m[3]))
  m = input.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/)
  if (m) return dateISO(Number(m[3]), Number(m[2]), Number(m[1]))
  throw new Error(`Tanggal tidak dikenali: ${input}`)
}

function parsePeriod(sheet) {
  for (let i = 1; i <= Math.min(12, sheet.rowCount); i++) {
    for (let j = 1; j <= 7; j++) {
      const str = textCell(sheet.getRow(i).getCell(j).value)
      const m = str.match(/(?:tanggal\s*:\s*)?(\d{1,2}[-/]\d{1,2}[-/]\d{4})\s*[-–]\s*(\d{1,2}[-/]\d{1,2}[-/]\d{4})/i)
      if (!m) continue
      const mulai = parseDate(m[1])
      const akhir = parseDate(m[2])
      if (mulai > akhir) throw new Error('Rentang tanggal laporan tidak valid.')
      return { mulai, akhir }
    }
  }
  throw new Error('Periode laporan tidak ditemukan. Isi baris "Tanggal : DD-MM-YYYY - DD-MM-YYYY" seperti pada Excel asli.')
}

function normalizePhone(input) {
  const raw = textCell(input)
  if (!raw) return null
  let digits = raw.replace(/\D/g, '')
  if (digits.startsWith('0')) digits = `62${digits.slice(1)}`
  else if (digits.startsWith('8')) digits = `62${digits}`
  if (!/^62\d{8,13}$/.test(digits)) throw new Error('No HP tidak valid (gunakan 08... atau 62...).')
  return digits
}

function parseIdentity(cell) {
  // ID dapat diawali 0000; angka numerik Excel berisiko kehilangan nol/presisi.
  if (typeof cell === 'number') throw new Error('ID Pasien tersimpan sebagai angka Excel. Format kolom ID sebagai Text agar nol awal tidak hilang.')
  const str = textCell(cell)
  if (!/^[0-9A-Za-z-]{1,64}$/.test(str)) throw new Error('ID Pasien harus berupa teks 1–64 karakter (huruf/angka/tanda -).')
  return str
}

export async function bacaLaporanPengeluaranObat(file) {
  if (!file || !/\.xlsx$/i.test(file.name || '')) throw new Error('Pilih file Excel .xlsx yang benar.')
  if (file.size > 8 * 1024 * 1024) throw new Error('Ukuran file maksimal 8 MB.')
  const { default: ExcelJS } = await import('exceljs')
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(new Uint8Array(await file.arrayBuffer()))
  const sheet = wb.worksheets.find(ws => ws.name.toLowerCase().includes('pengeluaran')) || wb.worksheets[0]
  if (!sheet) throw new Error('Sheet pengeluaran obat tidak ditemukan.')

  let headRow = 0
  let cols = []
  for (let i = 1; i <= Math.min(sheet.rowCount, 35); i++) {
    const header = []
    sheet.getRow(i).eachCell({ includeEmpty: true }, (cell, index) => {
      header[index - 1] = normalizeHeader(textCell(cell.value))
    })
    const found = HEADERS.map(h => header.indexOf(normalizeHeader(h)) + 1)
    if (found.every(x => x > 0)) { headRow = i; cols = found; break }
  }
  if (!headRow) throw new Error('Tujuh kolom Excel tidak sesuai. Gunakan laporan asli atau template SIPERO.')

  const periode = parsePeriod(sheet)
  const valid = []
  const invalid = []
  const seen = new Set()

  for (let n = headRow + 1; n <= sheet.rowCount; n++) {
    const r = sheet.getRow(n)
    const values = cols.map(idx => r.getCell(idx).value)
    if (values.every(x => x == null || textCell(x) === '')) continue
    try {
      const id = parseIdentity(values[1])
      const nama = textCell(values[2])
      const alamat = textCell(values[3])
      const obat = textCell(values[4])
      if (nama.length < 2 || nama.length > 160) throw new Error('Nama Pasien harus 2–160 karakter.')
      if (!obat || obat.length > 500) throw new Error('Daftar Obat wajib diisi (maksimal 500 karakter).')
      if (alamat.length > 500) throw new Error('Alamat maksimal 500 karakter.')
      const no_hp = normalizePhone(values[5])
      const tanggal = parseDate(values[6])
      const key = [periode.mulai, id, obat].join('::')
      if (seen.has(key)) throw new Error('Duplikat ID Pasien dan Daftar Obat dalam periode laporan yang sama.')
      seen.add(key)
      valid.push({
        baris: n,
        data: {
          id_pasien_sumber: id,
          nama_pasien: nama,
          alamat_lengkap: alamat || null,
          daftar_obat: obat,
          no_hp,
          tanggal_rencana_pengambilan_obat: tanggal
        }
      })
    } catch (e) {
      invalid.push({ baris: n, alasan: e.message || 'Baris tidak valid.' })
    }
  }
  return { namaFile: file.name, sheet: sheet.name, periode, valid, invalid }
}

export async function listPengeluaranObat() {
  const { data, error } = await supabase
    .from('register_pengeluaran_obat')
    .select('id,id_pasien_sumber,nama_pasien,alamat_lengkap,daftar_obat,no_hp,updated_at,wa_opt_in,wa_opt_in_sumber,tanggal_rencana_pengambilan_obat,periode_awal,periode_akhir,created_at')
    .order('periode_awal', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(1000)
  if (error) throw error
  return data ?? []
}

// Mengubah nomor HP, tanggal rencana dan status persetujuan pada register Excel.
// Tidak menulis tabel pasien/pengingat lama dan tidak mengirim pesan.
export async function simpanRencanaPengeluaranObat(id, payload) {
  const { data, error } = await supabase.rpc('sipero_simpan_rencana_pengeluaran_obat', {
    p_register_id: id,
    p_no_hp: payload.no_hp || null,
    p_tanggal: payload.tanggal || null,
    p_wa_opt_in: payload.wa_opt_in === true,
    p_wa_opt_in_sumber: payload.wa_opt_in_sumber || null
  })
  if (error) throw error
  if (!data?.id) throw new Error('Supabase tidak mengembalikan data rencana yang berhasil disimpan.')
  return data
}

export async function simpanBatchPengeluaranObat(rows, periode, namaFile) {
  const { data, error } = await supabase.rpc('sipero_import_pengeluaran_obat', {
    p_rows: rows,
    p_periode_awal: periode.mulai,
    p_periode_akhir: periode.akhir,
    p_sumber_file: namaFile
  })
  if (error) throw error
  return data
}

function excelSafe(value) {
  const s = String(value ?? '')
  // Mencegah formula injection jika data diekspor lalu dibuka di Excel.
  return /^[=+@\-\t\r]/.test(s.trimStart()) ? `'${s}` : s
}

export async function eksporPengeluaranObat(rows) {
  if (!Array.isArray(rows) || !rows.length) throw new Error('Tidak ada data untuk diekspor.')
  const { default: ExcelJS } = await import('exceljs')
  const wb = new ExcelJS.Workbook()
  const sheet = wb.addWorksheet('Pengeluaran Obat')
  sheet.columns = [
    { header: 'No.', key: 'no', width: 8 },
    { header: 'Id Pasien', key: 'id_pasien_sumber', width: 22, style: { numFmt: '@' } },
    { header: 'Nama Pasien', key: 'nama_pasien', width: 28 },
    { header: 'Alamat Lengkap', key: 'alamat_lengkap', width: 32 },
    { header: 'Daftar Obat', key: 'daftar_obat', width: 42 },
    { header: 'NO HP', key: 'no_hp', width: 20, style: { numFmt: '@' } },
    { header: 'TGL RENCANA PENGAMBILAN OBAT', key: 'tanggal_rencana_pengambilan_obat', width: 28 },
    { header: 'PERIODE LAPORAN', key: 'periode_awal', width: 18 }
  ]
  rows.forEach((r, i) => sheet.addRow({
    no: i + 1,
    id_pasien_sumber: excelSafe(r.id_pasien_sumber),
    nama_pasien: excelSafe(r.nama_pasien),
    alamat_lengkap: excelSafe(r.alamat_lengkap),
    daftar_obat: excelSafe(r.daftar_obat),
    no_hp: excelSafe(r.no_hp),
    tanggal_rencana_pengambilan_obat: r.tanggal_rencana_pengambilan_obat || '',
    periode_awal: r.periode_awal || ''
  }))
  sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
  sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF075441' } }
  sheet.getRow(1).height = 29
  sheet.views = [{ state: 'frozen', ySplit: 1 }]
  sheet.autoFilter = { from: 'A1', to: 'H1' }
  const bytes = await wb.xlsx.writeBuffer()
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `SIPERO_Pengeluaran_Obat_${new Date().toISOString().slice(0, 10)}.xlsx`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}