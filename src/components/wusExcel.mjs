export const kolom = [
  {
    "huruf": "A",
    "label": "NIK",
    "key": "nik"
  },
  {
    "huruf": "B",
    "label": "Nama",
    "key": "nama"
  },
  {
    "huruf": "C",
    "label": "Tanggal Lahir",
    "key": "tanggal_lahir"
  },
  {
    "huruf": "D",
    "label": "Pekerjaan",
    "key": "pekerjaan"
  },
  {
    "huruf": "E",
    "label": "NIK Ibu Kandung",
    "key": "nik_ibu_kandung"
  },
  {
    "huruf": "F",
    "label": "Nama Ibu Kandung",
    "key": "nama_ibu_kandung"
  },
  {
    "huruf": "G",
    "label": "NIK Wali",
    "key": "nik_wali"
  },
  {
    "huruf": "H",
    "label": "Nama Wali",
    "key": "nama_wali"
  },
  {
    "huruf": "I",
    "label": "Status Pernikahan",
    "key": "status_pernikahan"
  },
  {
    "huruf": "J",
    "label": "Sedang Hamil",
    "key": "sedang_hamil"
  },
  {
    "huruf": "K",
    "label": "Tanggal HPHT",
    "key": "tanggal_hpht"
  },
  {
    "huruf": "L",
    "label": "Riwayat Kehamilan",
    "key": "riwayat_kehamilan"
  },
  {
    "huruf": "M",
    "label": "Alamat Domisili Individu",
    "key": "alamat_domisili_individu"
  },
  {
    "huruf": "N",
    "label": "Provinsi",
    "key": "provinsi"
  },
  {
    "huruf": "O",
    "label": "Kabupaten atau Kota",
    "key": "kabupaten_atau_kota"
  },
  {
    "huruf": "P",
    "label": "Kecamatan",
    "key": "kecamatan"
  },
  {
    "huruf": "Q",
    "label": "Kelurahan atau Desa",
    "key": "kelurahan_atau_desa"
  },
  {
    "huruf": "R",
    "label": "Kode Puskesmas",
    "key": "kode_puskesmas"
  },
  {
    "huruf": "S",
    "label": "Puskesmas",
    "key": "puskesmas"
  },
  {
    "huruf": "T",
    "label": "Status T",
    "key": "status_t"
  },
  {
    "huruf": "U",
    "label": "Tanggal Imunisasi",
    "key": "tanggal_imunisasi"
  },
  {
    "huruf": "V",
    "label": "Tanggal Input Data",
    "key": "tanggal_input_data"
  },
  {
    "huruf": "W",
    "label": "Nomor Batch",
    "key": "nomor_batch"
  },
  {
    "huruf": "X",
    "label": "Pos Imunisasi",
    "key": "pos_imunisasi"
  },
  {
    "huruf": "Y",
    "label": "Status Imunisasi",
    "key": "status_imunisasi"
  },
  {
    "huruf": "Z",
    "label": "Sumber Pencatatan Imunisasi",
    "key": "sumber_pencatatan_imunisasi"
  },
  {
    "huruf": "AA",
    "label": "Status Hamil Saat Imunisasi",
    "key": "status_hamil_saat_imunisasi"
  }
]

import {nomorWilayah} from './wilayah.mjs'
kolom.push({huruf:'AB',key:'rw',label:'RW'},{huruf:'AC',key:'rt',label:'RT'})
function tanggal(v){
  if(v instanceof Date) return v.toISOString().slice(0,10)
  let t=String(v).trim()
  if(/^\d{2}[-/]\d{2}[-/]\d{4}$/.test(t)) t=t.split(/[-/]/).reverse().join('-')
  const date=new Date(t+'T00:00:00Z')
  if(!/^\d{4}-\d{2}-\d{2}$/.test(t)||!Number.isFinite(+date)||date.toISOString().slice(0,10)!==t)
    throw Error('Tanggal tidak valid. Gunakan YYYY-MM-DD.')
  return t
}
export async function bacaWus(file){
  if(file.size>16*1024*1024) throw Error('Ukuran maksimal 16 MB.')
  const ExcelJS=(await import('exceljs')).default
  const wb=new ExcelJS.Workbook()
  try{await wb.xlsx.load(await file.arrayBuffer())}catch{throw Error('File .xlsx tidak dapat dibuka.')}
  const norm=v=>String(v).trim().replace(/\s+/g,' ').toLowerCase()
  const sheet=wb.worksheets.find(s=>kolom.slice(0,27).every((c,j)=>norm(s.getCell(1,j+1).value)===norm(c.label)))
  if(!sheet){
    const c=kolom.slice(0,27).find(c=>norm(wb.worksheets[0]?.getCell(c.huruf+'1').value)!==norm(c.label))
    throw Error('Format WUS A–AA tidak sesuai. Periksa '+c.huruf+'1, seharusnya '+c.label+'.')
  }
  const ekstra=kolom.slice(-2)
  const judul=ekstra.map(c=>norm(sheet.getCell(c.huruf+'1').value??''))
  if(judul.some(Boolean)&&(judul[0]!=='rw'||judul[1]!=='rt'))throw Error('Gunakan judul AB1 RW dan AC1 RT atau hapus kedua kolom tambahan.')
  const hariIni=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Jakarta'})
  const rows=[], seen=new Map(), warnings=[]
  sheet.eachRow((row,no)=>{
    if(no===1)return
    const values=kolom.map(c=>row.getCell(c.huruf).value)
    if(values.every(v=>v==null||String(v).trim()===''))return

    if(!judul[0]&&values.slice(-2).some(v=>String(v??'').trim()))throw Error('Lengkapi judul RW dan RT di baris 1.')
    const obj={}
    kolom.forEach(({key,huruf},j)=>{
      let v=values[j]
      try{
        if(v==null||String(v).trim()==='')v=null
        else if(key==='riwayat_kehamilan'&&v instanceof Date)v=tanggal(v)
        else if(key.startsWith('tanggal'))v=tanggal(v)
        else {
          if(typeof v!=='string'&&typeof v!=='number')throw Error('Gunakan nilai wusa tanpa rumus.')
          if(key.startsWith('nik')&&typeof v!=='string')throw Error('NIK harus berupa teks dari sumber asli agar digit tetap utuh.')
          v=String(v).trim()
          if(key.startsWith('nik'))v=v.replace(/^'/,'').trim()
          if(!v)v=null
        }
        if(key==="tanggal_imunisasi"&&v&&(v<obj.tanggal_lahir||v>hariIni))throw Error('Tanggal imunisasi harus antara tanggal lahir dan hari ini.')
        if(['nik','nama','tanggal_lahir','kode_puskesmas','status_t','tanggal_imunisasi'].includes(key)&&!v)throw Error('Kolom wajib diisi.')
        if(key==="kode_puskesmas"&&v!=='1031276')throw Error('Kode puskesmas tidak sesuai Kesambi.')
        obj[key]=['rw','rt'].includes(key)?nomorWilayah(key,v):v
      }catch(e){throw Error(huruf+no+' · '+e.message)}
    })
    const id=JSON.stringify([obj.nik,obj.status_t,obj.tanggal_imunisasi])
    if(seen.has(id))throw Error('NIK, status T dan tanggal sama di baris '+seen.get(id)+' dan '+no+'.')
    seen.set(id,no)
    if(obj.tanggal_input_data && obj.tanggal_input_data<obj.tanggal_imunisasi)warnings.push('V'+no)
    rows.push(obj)
  })
  if(!rows.length||rows.length>2000)throw Error('Gunakan 1–2.000 baris per impor.')
  return {rows,warnings}
}

export async function unduhWus(rows){
  const ExcelJS=(await import('exceljs')).default
  const wb=new ExcelJS.Workbook()
  const ws=wb.addWorksheet('WUS',{views:[{state:'frozen',xSplit:2,ySplit:1}]})
  for(let j=1;j<=27;j++)ws.getColumn(j).hidden=true
  for(const c of kolom){
    const column=ws.getColumn(c.huruf)
    column.hidden=false
    column.width=(c.huruf==="AA"||c.huruf>="T")?33:c.key.startsWith('nik')?31:c.huruf==='M'?50:26
    column.numFmt=c.key.startsWith('tanggal')?'yyyy-mm-dd':'@'
    const head=ws.getCell(c.huruf+'1')
    head.value=c.label
    head.font={bold:true,color:{argb:'FFFFFFFF'}}
    head.fill={type:'pattern',pattern:'solid',fgColor:{argb:(c.huruf==="AA"||c.huruf>="T")?'FF006D62':'FF194459'}}
    head.alignment={vertical:'middle',wrapText:true,indent:1}
    rows.forEach((r,i)=>{
      const cell=ws.getCell(c.huruf+(i+2))
      const v=r[c.key]
      cell.value=v&&c.key.startsWith('tanggal')?new Date(v+'T00:00:00Z'):v??null
      if((c.huruf==="AA"||c.huruf>="T"))cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFE5F7F2'}}
    })
  }
  ws.getRow(1).height=38
  ws.autoFilter='A1:AC1'
  return wb.xlsx.writeBuffer()
}