// Import/export yang kompatibel dengan ekspor Sehat Indonesiaku (22 kolom).
// npm install exceljs
export const KOLOM_SUMBER = [
  ['NIK Anak', 'nik_anak_sumber'],
  ['Nama Anak', 'nama_anak'],
  ['Tanggal Lahir Anak', 'tanggal_lahir_anak'],
  ['Jenis Kelamin Anak', 'jenis_kelamin_anak'],
  ['NIK Ibu Kandung', 'nik_ibu_kandung'],
  ['Nama Ibu Kandung', 'nama_ibu_kandung'],
  ['NIK Wali', 'nik_wali'],
  ['Nama Wali', 'nama_wali'],
  ['Alamat Domisili Individu', 'alamat_domisili_individu'],
  ['Provinsi', 'provinsi'],
  ['Kabupaten atau Kota', 'kabupaten_kota'],
  ['Kecamatan', 'kecamatan'],
  ['Kelurahan atau Desa', 'kelurahan_desa'],
  ['Kode Puskesmas', 'kode_puskesmas'],
  ['Puskesmas', 'puskesmas'],
  ['Nama Antigen', 'nama_antigen'],
  ['Tanggal Imunisasi', 'tanggal_imunisasi'],
  ['Tanggal Input Data', 'tanggal_input_data'],
  ['Nomor Batch', 'nomor_batch'],
  ['Pos Imunisasi', 'pos_imunisasi'],
  ['Status Imunisasi', 'status_imunisasi'],
  ['Sumber Pencatatan Imunisasi', 'sumber_pencatatan_imunisasi']
]
const KOLOM_TANGGAL = new Set(['tanggal_lahir_anak', 'tanggal_imunisasi', 'tanggal_input_data'])
const KOLOM_IDENTITAS = new Set(['nik_anak_sumber', 'nik_ibu_kandung', 'nik_wali', 'kode_puskesmas'])
const MAX_ROWS = 5000
const MAX_FILE_BYTES = 7 * 1024 * 1024

async function getExcelJS() {
  const mod = await import('exceljs')
  return mod.default ?? mod
}

function selTeks(cell) {
  const value = cell?.value
  if (value === null || value === undefined) return ''
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  if (typeof value === 'object') {
    if ('formula' in value || 'sharedFormula' in value) throw new Error('Formula Excel tidak diizinkan pada data pasien.')
    if (typeof value.text === 'string') return value.text.trim()
    if (Array.isArray(value.richText)) return value.richText.map(x => x.text || '').join('').trim()
    throw new Error('Jenis sel Excel tidak didukung; ubah menjadi teks atau tanggal.')
  }
  return String(value).trim()
}

function tanggalISO(cell) {
  const v = cell?.value
  if (v === null || v === undefined || v === '') return null
  if (v instanceof Date) return v.toISOString().slice(0, 10)
  if (typeof v === 'number') {
    // Serial tanggal Excel; hanya untuk kolom tanggal.
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000)
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10)
  }
  const s = selTeks(cell)
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s
  const m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/)
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
  throw new Error(`Tanggal tidak dikenali: ${s.slice(0, 20)}`)
}

function isValidISO(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false
  const date = new Date(value + 'T12:00:00Z')
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function nikValid(nik) {
  return /^\d{16}$/.test(String(nik ?? ''))
}

export function cekBaris(record) {
  if (!record.nama_anak || !record.tanggal_lahir_anak || !record.jenis_kelamin_anak || !record.nama_antigen || !record.tanggal_imunisasi) {
    throw new Error('Nama, tanggal lahir, jenis kelamin, antigen dan tanggal imunisasi wajib terisi.')
  }
  if (record.nama_anak.length > 180) throw new Error('Nama Anak terlalu panjang.')
  if (!isValidISO(record.tanggal_lahir_anak) || !isValidISO(record.tanggal_imunisasi)) throw new Error('Tanggal lahir/imunisasi tidak valid.')
  if (record.tanggal_input_data && !isValidISO(record.tanggal_input_data)) throw new Error('Tanggal input tidak valid.')
  if (record.tanggal_lahir_anak > record.tanggal_imunisasi) throw new Error('Tanggal imunisasi lebih awal dari tanggal lahir.')
  if (!['Laki-laki', 'Perempuan'].includes(record.jenis_kelamin_anak)) throw new Error('Jenis kelamin tidak sesuai sumber.')
  return record
}

function amanDariFormula(s) {
  const text = String(s ?? '')
  return /^[\s]*[=+@\-]/.test(text) ? '\'' + text : text
}

async function fingerprintRecord(record) {
  // Identitas satu baris capaian. Tidak memuat informasi berkas/nomor baris.
  const str = JSON.stringify(KOLOM_SUMBER.map(([, col]) => String(record[col] ?? '').trim().normalize('NFC')))
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str))
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('')
}

export async function bacaExcelCapaian(file) {
  if (!file || !/\.xlsx$/i.test(file.name)) throw new Error('Gunakan file .xlsx dari Sehat Indonesiaku.')
  if (file.size > MAX_FILE_BYTES) throw new Error('File maksimal 7 MB.')
  const ExcelJS = await getExcelJS()
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(new Uint8Array(await file.arrayBuffer()))
  const sheet = workbook.worksheets.find(s => {
    const h = selTeks(s.getRow(1).getCell(1)).toLowerCase()
    return h === 'nik anak'
  })
  if (!sheet) throw new Error('Sheet dengan header NIK Anak tidak ditemukan.')
  if (sheet.rowCount > MAX_ROWS + 1) throw new Error(`Maksimal ${MAX_ROWS} baris data per Excel.`)
  const headers = KOLOM_SUMBER.map((v, i) => selTeks(sheet.getRow(1).getCell(i + 1)).toLowerCase().replace(/\s+/g, ' '))
  if (headers.some((h, i) => h !== KOLOM_SUMBER[i][0].toLowerCase())) {
    throw new Error('Susunan kolom berbeda. Gunakan file 22 kolom seperti ekspor Sehat Indonesiaku.')
  }

  const valid = []
  const gagal = []
  const warnings = { nik_anak_tidak_valid: 0, nik_ibu_tidak_valid: 0, ibu_tidak_ada: 0 }
  const hashes = new Set()
  for (let r = 2; r <= sheet.rowCount; r++) {
    const row = sheet.getRow(r)
    if (KOLOM_SUMBER.every((_, i) => row.getCell(i + 1).value == null || row.getCell(i + 1).value === '')) continue
    try {
      const obj = {}
      for (let i = 0; i < KOLOM_SUMBER.length; i++) {
        const [, key] = KOLOM_SUMBER[i]
        const cell = row.getCell(i + 1)
        let v = KOLOM_TANGGAL.has(key) ? tanggalISO(cell) : selTeks(cell)
        // Apostrof depan merupakan penanda teks dari file asal,
        // bukan digit NIK. Nilai digit asli tetap dipertahankan.
        if (KOLOM_IDENTITAS.has(key)) {
          if (typeof cell.value === 'number' && key.startsWith('nik_')) {
            throw new Error('NIK berbentuk angka Excel (presisi mungkin hilang); ubah sumber menjadi teks.')
          }
          v = String(v || '').replace(/^'+/, '').trim()
        }
        obj[key] = v || null
      }
      cekBaris(obj)
      obj.fingerprint = await fingerprintRecord(obj)
      if (hashes.has(obj.fingerprint)) {
        gagal.push({ baris: r, alasan: 'Duplikat persis dalam file yang sama.' })
        continue
      }
      hashes.add(obj.fingerprint)
      if (obj.nik_anak_sumber && !nikValid(obj.nik_anak_sumber)) warnings.nik_anak_tidak_valid++
      if (obj.nik_ibu_kandung && !nikValid(obj.nik_ibu_kandung)) warnings.nik_ibu_tidak_valid++
      if (!obj.nama_ibu_kandung) warnings.ibu_tidak_ada++
      valid.push({ baris: r, data: obj })
    } catch (e) {
      gagal.push({ baris: r, alasan: e.message || 'Baris tidak valid.' })
    }
  }
  if (!valid.length && !gagal.length) throw new Error('Tidak ada data pada Excel.')
  return { valid, gagal, warnings }
}

function unduhBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

export async function eksporExcelCapaian(rows, filename = 'SIPERO_Capaian_Imunisasi_Bayi.xlsx') {
  const ExcelJS = await getExcelJS()
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet('Data Capaian Bayi', { views: [{ state: 'frozen', ySplit: 1, xSplit: 2 }] })
  sheet.addRow(KOLOM_SUMBER.map(([label]) => label))
  sheet.columns = KOLOM_SUMBER.map(([name, key]) => ({ header: name, key, width: ['nama_anak', 'nama_ibu_kandung', 'nama_wali', 'alamat_domisili_individu', 'sumber_pencatatan_imunisasi'].includes(key) ? 34 : 22 }))
  sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
  sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF087D61' } }
  for (const i of [1, 5, 7, 14]) sheet.getColumn(i).numFmt = '@'
  for (const record of rows) {
    const output = {}
    for (const [, col] of KOLOM_SUMBER) output[col] = amanDariFormula(record[col] || '')
    sheet.addRow(output)
  }
  sheet.autoFilter = { from: 'A1', to: 'V1' }
  const buffer = await workbook.xlsx.writeBuffer()
  unduhBlob(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), filename)
}

export function unduhLaporanGagal(gagal) {
  const data = [['Baris', 'Alasan'], ...gagal.map(x => [x.baris, x.alasan])]
  const csv = '\ufeff' + data.map(cols => cols.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n')
  unduhBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), 'SIPERO_Errors_Import.csv')
}
