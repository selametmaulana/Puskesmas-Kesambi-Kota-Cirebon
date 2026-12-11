// Pustaka Excel diimpor saat diperlukan agar dashboard tidak berat.
// Install: npm install exceljs

export const KOLOM_EXCEL = [
  'NIK Anak', 'Nama Anak', 'Tanggal Lahir Anak',
  'Jenis Kelamin Anak', 'NIK Ibu Kandung',
  'Nama Ibu Kandung', 'Alamat'
]

async function exceljs() {
  const module = await import('exceljs')
  return module.default ?? module
}

function valueText(cell) {
  if (!cell || cell.value == null) return ''
  const val = cell.value
  if (typeof val === 'object' && !(val instanceof Date)) {
    if (typeof val.text === 'string') return val.text.trim()
    if (Array.isArray(val.richText)) return val.richText.map(r => r.text).join('').trim()
    // Jangan evaluasi formula dari Excel tidak tepercaya.
    if ('formula' in val || 'sharedFormula' in val) {
      throw new Error('Formula Excel tidak diperbolehkan pada data identitas.')
    }
  }
  return String(val).trim()
}

function nikText(cell, nama) {
  if (cell?.value == null || cell.value === '') return null
  // Excel menghilangkan presisi NIK 16 digit apabila disimpan sebagai NUMBER.
  if (typeof cell.value === 'number') {
    throw new Error(`${nama} harus disimpan sebagai TEKS, bukan angka Excel (16 digit berisiko berubah).`)
  }
  const hasil = valueText(cell).replace(/\s/g, '')
  if (!/^\d{16}$/.test(hasil)) {
    throw new Error(`${nama} harus 16 digit angka.`)
  }
  return hasil
}

function dateCell(cell) {
  const val = cell?.value
  if (val instanceof Date) {
    return [val.getUTCFullYear(), String(val.getUTCMonth() + 1).padStart(2, '0'), String(val.getUTCDate()).padStart(2, '0')].join('-')
  }
  const raw = valueText(cell)
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw
  const match = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/)
  if (match) return `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}`
  throw new Error('Tanggal lahir harus berupa tanggal Excel, YYYY-MM-DD, atau DD/MM/YYYY.')
}

function validDate(iso) {
  const match = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return false
  const d = new Date(`${iso}T12:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso
}

function normalisasiKelamin(raw) {
  const a = raw.toLowerCase().trim()
  if (['l', 'laki-laki', 'laki laki', 'pria'].includes(a)) return 'Laki-laki'
  if (['p', 'perempuan', 'wanita'].includes(a)) return 'Perempuan'
  throw new Error('Jenis kelamin harus Laki-laki / Perempuan (atau L / P).')
}

export function formatBarisBayi(row, sekarang) {
  const { nik_anak, nik_ibu_kandung, nama_bayi, nama_ibu, tanggal_lahir, jenis_kelamin, alamat } = row
  if (!nama_bayi || nama_bayi.length < 2 || nama_bayi.length > 120) throw new Error('Nama Anak harus 2–120 karakter.')
  if (!nama_ibu || nama_ibu.length < 2 || nama_ibu.length > 120) throw new Error('Nama Ibu Kandung harus 2–120 karakter.')
  if (!validDate(tanggal_lahir) || tanggal_lahir < '2000-01-01' || tanggal_lahir > sekarang) throw new Error('Tanggal lahir tidak valid atau di masa depan.')
  if (alamat && alamat.length > 300) throw new Error('Alamat maksimal 300 karakter.')
  if (nik_anak && !/^\d{16}$/.test(nik_anak)) throw new Error('NIK Anak harus 16 digit.')
  if (nik_ibu_kandung && !/^\d{16}$/.test(nik_ibu_kandung)) throw new Error('NIK Ibu harus 16 digit.')
  if (!['Laki-laki', 'Perempuan'].includes(jenis_kelamin)) throw new Error('Jenis kelamin tidak valid.')
  return row
}

export async function bacaExcelBayi(file, sekarang) {
  if (!/\.xlsx$/i.test(file.name)) throw new Error('Gunakan file .xlsx, bukan .xls/.csv.')
  if (file.size > 5 * 1024 * 1024) throw new Error('Ukuran file maksimal 5 MB.')
  const ExcelJS = await exceljs()
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(new Uint8Array(await file.arrayBuffer()))
  const sheet = workbook.getWorksheet('Data Bayi') ?? workbook.worksheets[0]
  if (!sheet) throw new Error('Sheet Data Bayi tidak ditemukan.')

  const header = KOLOM_EXCEL.map((_, i) => valueText(sheet.getRow(1).getCell(i + 1)).toLowerCase())
  if (header.some((h, i) => h !== KOLOM_EXCEL[i].toLowerCase())) {
    throw new Error('Kolom Excel tidak cocok. Gunakan Template Excel SIPERO.')
  }

  const valid = []
  const gagal = []
  // Batasi input untuk mencegah workbook terlalu besar / tidak terkendali.
  if (sheet.rowCount > 3001) throw new Error('Maksimal 3.000 baris per file.')
  for (let i = 2; i <= sheet.rowCount; i++) {
    const row = sheet.getRow(i)
    if (KOLOM_EXCEL.every((_, n) => row.getCell(n + 1).value == null || row.getCell(n + 1).value === '')) continue
    try {
      const item = formatBarisBayi({
        nik_anak: nikText(row.getCell(1), 'NIK Anak'),
        nama_bayi: valueText(row.getCell(2)),
        tanggal_lahir: dateCell(row.getCell(3)),
        jenis_kelamin: normalisasiKelamin(valueText(row.getCell(4))),
        nik_ibu_kandung: nikText(row.getCell(5), 'NIK Ibu Kandung'),
        nama_ibu: valueText(row.getCell(6)),
        alamat: valueText(row.getCell(7)) || null
      }, sekarang)
      valid.push({ nomorBaris: i, data: item })
    } catch (e) {
      gagal.push({ baris: i, alasan: e.message })
    }
  }
  if (!valid.length && !gagal.length) throw new Error('File Excel tidak berisi data.')
  return { valid, gagal }
}

// Cegah Excel formula injection pada ekspor nama/alamat bermasalah.
function selAman(v) {
  const s = String(v ?? '')
  return /^[\s]*[=+@\-]/.test(s) ? `'${s}` : s
}

function unduhBlob(blob, nama) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nama
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

export async function eksporExcelBayi(rows, namaFile = 'SIPERO_Data_Bayi.xlsx') {
  const ExcelJS = await exceljs()
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet('Data Bayi', { views: [{ state: 'frozen', ySplit: 1 }] })
  sheet.addRow(KOLOM_EXCEL)
  sheet.columns = [22, 32, 23, 23, 22, 32, 42].map(width => ({ width }))
  sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
  sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF087E60' } }
  sheet.getColumn(1).numFmt = '@'
  sheet.getColumn(5).numFmt = '@'
  for (const r of rows) {
    sheet.addRow([
      r.nik_anak || '', selAman(r.nama_bayi), r.tanggal_lahir || '',
      r.jenis_kelamin || '', r.nik_ibu_kandung || '', selAman(r.nama_ibu), selAman(r.alamat)
    ])
  }
  sheet.autoFilter = { from: 'A1', to: 'G1' }
  const buf = await workbook.xlsx.writeBuffer()
  unduhBlob(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), namaFile)
}

export function eksporKesalahanImpor(errors) {
  const escaped = v => `"${String(v ?? '').replace(/"/g, '""')}"`
  const rows = [['Baris', 'Alasan'], ...errors.map(e => [e.baris, e.alasan])]
  const csv = '\ufeff' + rows.map(r => r.map(escaped).join(';')).join('\r\n')
  unduhBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), 'SIPERO_Hasil_Import_Gagal.csv')
}