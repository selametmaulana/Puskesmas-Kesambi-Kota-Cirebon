import {kolom,layanan} from './kolomBadutaLama.mjs'
function tanggal(v){
  if(v instanceof Date) return v.toISOString().slice(0,10)
  let t=String(v).trim()
  if(/^\d{2}[-/]\d{2}[-/]\d{4}$/.test(t)) t=t.split(/[-/]/).reverse().join('-')
  const date=new Date(t+'T00:00:00Z')
  if(!/^\d{4}-\d{2}-\d{2}$/.test(t)||!Number.isFinite(+date)||date.toISOString().slice(0,10)!==t)
    throw Error('Tanggal tidak valid. Gunakan YYYY-MM-DD.')
  return t
}
export async function bacaKohort(file){
  if(file.size>16*1024*1024) throw Error('Ukuran maksimal 16 MB.')
  const ExcelJS=(await import('exceljs')).default
  const wb=new ExcelJS.Workbook()
  try{await wb.xlsx.load(await file.arrayBuffer())}catch{throw Error('File .xlsx tidak dapat dibuka.')}
  const norm=v=>String(v).trim().replace(/\s+/g,' ').toLowerCase()
  const sheet=wb.worksheets.find(s=>kolom.slice(0,15).every((c,j)=>norm(s.getCell(1,j+1).value)===norm(c.label)))
  if(!sheet) throw Error('Periksa judul kolom A–O pada baris pertama file kohort Baduta.')
  const hariIni=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Jakarta'})
  const headers=layanan.map(c=>norm(sheet.getCell(c.huruf+'1').value??''))
  const lama=headers.every(x=>!x)
  if(!lama)layanan.forEach((c,i)=>{
    const alias=c.huruf==='AB'?['tanggal ibl 1','tanggal imunisasi baduta lengkap 1','tanggal imunisasi baduta lengkap - 1']:[]
    if(headers[i]!==norm(c.label)&&!alias.includes(headers[i]))throw Error('Periksa '+c.huruf+'1. Judul yang diharapkan '+c.label+'.')
  })
  const rows=[], seen=new Map()
  sheet.eachRow((row,no)=>{
    if(no===1)return
    const values=kolom.map(c=>row.getCell(c.huruf).value)
    if(values.every(v=>v==null||String(v).trim()===''))return
    if(lama&&values.slice(15).some(v=>v!=null&&v!==''))throw Error('Periksa judul kolom P, V, AB dan AH.')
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
        if(j>=15&&v&&(v<obj.tanggal_lahir_anak||v>hariIni))throw Error('Tanggal imunisasi harus antara tanggal lahir dan hari ini.')
        if([0,1,2,13].includes(j)&&!v)throw Error('Kolom wajib kosong.')
        if(j===13&&v!=='1031276')throw Error('Kode puskesmas tidak sesuai Kesambi.')
        obj[key]=v
      }catch(e){throw Error(huruf+no+' · '+e.message)}
    })
    if(seen.has(obj.nik_anak))throw Error('ID anak ganda di baris '+seen.get(obj.nik_anak)+' dan '+no+'.')
    seen.set(obj.nik_anak,no)
    rows.push(obj)
  })
  if(!rows.length||rows.length>2000)throw Error('Gunakan 1–2.000 baris per impor.')
  return rows
}

export async function unduhBaduta(rows){
  const ExcelJS=(await import('exceljs')).default
  const wb=new ExcelJS.Workbook()
  const ws=wb.addWorksheet('Baduta',{views:[{state:'frozen',xSplit:2,ySplit:1}]})
  for(let j=1;j<=34;j++)ws.getColumn(j).hidden=true
  for(const c of kolom){
    const column=ws.getColumn(c.huruf)
    column.hidden=false
    column.width=c.indikator?33:c.key.startsWith('nik')?31:c.huruf==='I'?50:26
    column.numFmt=c.key.startsWith('tanggal')?'yyyy-mm-dd':'@'
    const head=ws.getCell(c.huruf+'1')
    head.value=c.label
    head.font={bold:true,color:{argb:'FFFFFFFF'}}
    head.fill={type:'pattern',pattern:'solid',fgColor:{argb:c.indikator?'FF006D62':'FF194459'}}
    head.alignment={vertical:'middle',wrapText:true,indent:1}
    rows.forEach((r,i)=>{
      const cell=ws.getCell(c.huruf+(i+2))
      const v=r[c.key]
      cell.value=v&&c.key.startsWith('tanggal')?new Date(v+'T00:00:00Z'):v??null
      if(c.indikator)cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFE5F7F2'}}
    })
  }
  ws.getRow(1).height=38
  ws.autoFilter='A1:AH1'
  return wb.xlsx.writeBuffer()
}
