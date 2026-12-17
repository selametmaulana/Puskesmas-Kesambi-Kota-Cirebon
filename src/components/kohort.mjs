import { kolom } from './kolomKohort.mjs'
import {jenis} from './rekap.mjs'
export const vaksin = jenis.Bayi
export const dasar = ['HB - 1','BCG - 1','POLIO TETES - 1']
export function kunci(nama){
  const j=dasar.indexOf(nama)
  return j>=0?[kolom[15+j*6].key,kolom[20+j*6].key]:['tgl_'+nama,'asal_'+nama]
}
function tambahan(sheet,norm){
  const header=sheet.getRow(1).values.map(norm)
  return vaksin.filter(n=>!dasar.includes(n)).map(n=>{
    const label=n.replace(' - ',' ').replace('POLIO TETES','POLIO').replace('IMUNISASI DASAR LENGKAP','IDL')
    const posisi=prefix=>[prefix+' Imunisasi '+label,prefix+' '+label].map(x=>header.indexOf(norm(x))).find(j=>j>0)
    const t=posisi('Tanggal'), a=posisi('Sumber Pencatatan')
    if(!t||!a)throw Error('Kolom '+n+' tidak lengkap. Pilih Excel asli A–FU.')
    return {t,a,keys:kunci(n)}
  })
}
function tanggal(v){
  if(v instanceof Date) return v.toISOString().slice(0,10)
  let t=String(v).trim()
  if(/^\d{2}[-/]\d{2}[-/]\d{4}$/.test(t)) t=t.split(/[-/]/).reverse().join('-')
  const date=new Date(t+'T00:00:00Z')
  if(!/^\d{4}-\d{2}-\d{2}$/.test(t)||!Number.isFinite(+date)||date.toISOString().slice(0,10)!==t)
    throw Error('Tanggal tidak valid. Gunakan YYYY-MM-DD.')
  return t
}
export async function bacaKohort(file,lokal=false){
  if(file.size>16*1024*1024) throw Error('Ukuran maksimal 16 MB.')
  const ExcelJS=(await import('exceljs')).default
  const wb=new ExcelJS.Workbook()
  try{await wb.xlsx.load(await file.arrayBuffer())}catch{throw Error('File .xlsx tidak dapat dibuka.')}
  const norm=v=>String(v).trim().replace(/\s+/g,' ').toLowerCase()
  const sheet=wb.worksheets.find(s=>kolom.every((c,j)=>norm(s.getCell(1,j+1).value)===norm(c.label)))
  if(!sheet) throw Error('Periksa judul kolom A–AG pada baris pertama file kohort bayi.')
  const extra=lokal?tambahan(sheet,norm):[]
  const rows=[], seen=new Map()
  sheet.eachRow((row,no)=>{
    if(no===1)return
    const values=kolom.map((_,j)=>row.getCell(j+1).value)
    if(values.every(v=>v==null||String(v).trim()===''))return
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
        if([0,1,2,13].includes(j)&&!v)throw Error('Kolom wajib kosong.')
        if(j===13&&v!=='1031276')throw Error('Kode puskesmas tidak sesuai Kesambi.')
        obj[key]=v
      }catch(e){throw Error(huruf+no+' · '+e.message)}
    })
    if(seen.has(obj.nik_anak))throw Error('ID anak ganda di baris '+seen.get(obj.nik_anak)+' dan '+no+'.')
    seen.set(obj.nik_anak,no)
    for(const {t,a,keys} of extra){
      const v=row.getCell(t).value
      try{obj[keys[0]]=v==null||v===''?null:tanggal(v)}
      catch{throw Error('Tanggal tidak valid di '+row.getCell(t).address)}
      obj[keys[1]]=row.getCell(a).text.trim()||null
    }
    rows.push(obj)
  })
  if(!rows.length||rows.length>2000)throw Error('Gunakan 1–2.000 baris per impor.')
  return rows
}