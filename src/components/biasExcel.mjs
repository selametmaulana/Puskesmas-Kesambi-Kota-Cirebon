export const kolom = [
  {
    "huruf": "A",
    "label": "NIK Anak",
    "key": "nik_anak"
  },
  {
    "huruf": "B",
    "label": "Nama Anak",
    "key": "nama_anak"
  },
  {
    "huruf": "C",
    "label": "Tanggal Lahir Anak",
    "key": "tanggal_lahir_anak"
  },
  {
    "huruf": "D",
    "label": "Jenis Kelamin Anak",
    "key": "jenis_kelamin_anak"
  },
  {
    "huruf": "E",
    "label": "Pekerjaan",
    "key": "pekerjaan"
  },
  {
    "huruf": "F",
    "label": "Nama Sekolah",
    "key": "nama_sekolah"
  },
  {
    "huruf": "G",
    "label": "Jenjang Pendidikan",
    "key": "jenjang_pendidikan"
  },
  {
    "huruf": "H",
    "label": "NIK Ibu Kandung",
    "key": "nik_ibu_kandung"
  },
  {
    "huruf": "I",
    "label": "Nama Ibu Kandung",
    "key": "nama_ibu_kandung"
  },
  {
    "huruf": "J",
    "label": "NIK Wali",
    "key": "nik_wali"
  },
  {
    "huruf": "K",
    "label": "Nama Wali",
    "key": "nama_wali"
  },
  {
    "huruf": "L",
    "label": "Alamat Domisili Individu",
    "key": "alamat_domisili_individu"
  },
  {
    "huruf": "M",
    "label": "Provinsi",
    "key": "provinsi"
  },
  {
    "huruf": "N",
    "label": "Kabupaten atau Kota",
    "key": "kabupaten_atau_kota"
  },
  {
    "huruf": "O",
    "label": "Kecamatan",
    "key": "kecamatan"
  },
  {
    "huruf": "P",
    "label": "Kelurahan atau Desa",
    "key": "kelurahan_atau_desa"
  },
  {
    "huruf": "Q",
    "label": "Kode Puskesmas",
    "key": "kode_puskesmas"
  },
  {
    "huruf": "R",
    "label": "Puskesmas",
    "key": "puskesmas"
  },
  {
    "huruf": "S",
    "label": "Nama Antigen",
    "key": "nama_antigen"
  },
  {
    "huruf": "T",
    "label": "Tanggal Imunisasi",
    "key": "tanggal_imunisasi"
  },
  {
    "huruf": "U",
    "label": "Tanggal Input Data",
    "key": "tanggal_input_data"
  },
  {
    "huruf": "V",
    "label": "Nomor Batch",
    "key": "nomor_batch"
  },
  {
    "huruf": "W",
    "label": "Pos Imunisasi",
    "key": "pos_imunisasi"
  },
  {
    "huruf": "X",
    "label": "Status Imunisasi",
    "key": "status_imunisasi"
  },
  {
    "huruf": "Y",
    "label": "Status Sekolah",
    "key": "status_sekolah"
  },
  {
    "huruf": "Z",
    "label": "Sumber Pencatatan Imunisasi",
    "key": "sumber_pencatatan_imunisasi"
  },
  {huruf:'AA',label:'RW',key:'rw'},
  {huruf:'AB',label:'RT',key:'rt'}
]

function tanggal(v){
  if(v instanceof Date) return v.toISOString().slice(0,10)
  let t=String(v).trim()
  if(/^\d{2}[-/]\d{2}[-/]\d{4}$/.test(t)) t=t.split(/[-/]/).reverse().join('-')
  const date=new Date(t+'T00:00:00Z')
  if(!/^\d{4}-\d{2}-\d{2}$/.test(t)||!Number.isFinite(+date)||date.toISOString().slice(0,10)!==t)
    throw Error('Tanggal tidak valid. Gunakan YYYY-MM-DD.')
  return t
}
export async function bacaBias(file){
  if(file.size>16*1024*1024) throw Error('Ukuran maksimal 16 MB.')
  const ExcelJS=(await import('exceljs')).default
  const wb=new ExcelJS.Workbook()
  try{await wb.xlsx.load(await file.arrayBuffer())}catch{throw Error('File .xlsx tidak dapat dibuka.')}
  const norm=v=>String(v).trim().replace(/\s+/g,' ').toLowerCase()
  const asli=kolom.slice(0,26)
  const sheet=wb.worksheets.find(s=>asli.every((c,j)=>norm(s.getCell(1,j+1).value)===norm(c.label)))
  if(!sheet){
    const c=asli.find(c=>norm(wb.worksheets[0]?.getCell(c.huruf+'1').value)!==norm(c.label))
    throw Error('Format BIAS A–Z tidak sesuai. Periksa '+c.huruf+'1, seharusnya '+c.label+'.')
  }
  const tambahan=kolom.slice(26)
  const lengkap=tambahan.every(c=>norm(sheet.getCell(c.huruf+'1').value)===norm(c.label))
  if(!lengkap && tambahan.some(c=>norm(sheet.getCell(c.huruf+'1').value??'')))
    throw Error('Periksa judul AA1 (RW) dan AB1 (RT), atau gunakan berkas lama A–Z.')
  const hariIni=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Jakarta'})
  const rows=[], seen=new Map(), warnings=[]
  sheet.eachRow((row,no)=>{
    if(no===1)return
    const values=kolom.map(c=>row.getCell(c.huruf).value)
    if(values.every(v=>v==null||String(v).trim()===''))return

    if(!lengkap && values.slice(26).some(v=>String(v??'').trim()))throw Error('Isi judul AA1 dengan RW dan AB1 dengan RT.')
    const obj={}
    kolom.forEach(({key,huruf},j)=>{
      let v=values[j]
      try{
        if(v==null||String(v).trim()==='')v=null
        else if(key.startsWith('tanggal'))v=tanggal(v)
        else {
          if(typeof v!=='string'&&typeof v!=='number')throw Error('Gunakan nilai biasa tanpa rumus.')
          if(key.startsWith('nik')&&typeof v!=='string')throw Error('NIK harus berupa teks dari sumber asli agar digit tetap utuh.')
          v=String(v).trim()
          if(key.startsWith('nik'))v=v.replace(/^'/,'').trim()
          if(!v)v=null
        }
        if(['rw','rt'].includes(key)&&v&&!/^[0-9]{1,3}$/.test(v))throw Error('Gunakan 1–3 digit.')
        if(key==="tanggal_imunisasi" &&v&&(v<obj.tanggal_lahir_anak||v>hariIni))throw Error('Tanggal imunisasi harus antara tanggal lahir dan hari ini.')
        if(['nik_anak','nama_anak','tanggal_lahir_anak','kode_puskesmas','nama_antigen','tanggal_imunisasi'].includes(key)&&!v)throw Error('Kolom wajib diisi.')
        if(key==="kode_puskesmas"&&v!=='1031276')throw Error('Kode puskesmas tidak sesuai Kesambi.')
        obj[key]=v
      }catch(e){throw Error(huruf+no+' · '+e.message)}
    })
    const id=JSON.stringify([obj.nik_anak,obj.nama_antigen,obj.tanggal_imunisasi])
    if(seen.has(id))throw Error('Anak, antigen dan tanggal sama di baris '+seen.get(id)+' dan '+no+'.')
    seen.set(id,no)
    if(obj.tanggal_input_data && obj.tanggal_input_data<obj.tanggal_imunisasi)warnings.push('U'+no)
    rows.push(obj)
  })
  if(!rows.length||rows.length>2000)throw Error('Gunakan 1–2.000 baris per impor.')
  return {rows,warnings}
}

export async function unduhBias(rows){
  const ExcelJS=(await import('exceljs')).default
  const wb=new ExcelJS.Workbook()
  const ws=wb.addWorksheet('BIAS',{views:[{state:'frozen',xSplit:2,ySplit:1}]})
  for(let j=1;j<=28;j++)ws.getColumn(j).hidden=true
  for(const c of kolom){
    const column=ws.getColumn(c.huruf)
    column.hidden=false
    column.width=(c.huruf.length>1||c.huruf>="S")?33:c.key.startsWith('nik')?31:c.huruf==='I'?50:26
    column.numFmt=c.key.startsWith('tanggal')?'yyyy-mm-dd':'@'
    const head=ws.getCell(c.huruf+'1')
    head.value=c.label
    head.font={bold:true,color:{argb:'FFFFFFFF'}}
    head.fill={type:'pattern',pattern:'solid',fgColor:{argb:(c.huruf.length>1||c.huruf>="S")?'FF006D62':'FF194459'}}
    head.alignment={vertical:'middle',wrapText:true,indent:1}
    rows.forEach((r,i)=>{
      const cell=ws.getCell(c.huruf+(i+2))
      const v=r[c.key]
      cell.value=v&&c.key.startsWith('tanggal')?new Date(v+'T00:00:00Z'):v??null
      if((c.huruf.length>1||c.huruf>="S"))cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFE5F7F2'}}
    })
  }
  ws.getRow(1).height=38
  ws.autoFilter='A1:AB1'
  return wb.xlsx.writeBuffer()
}