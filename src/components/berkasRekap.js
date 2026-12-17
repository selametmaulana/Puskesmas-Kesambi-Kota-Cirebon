import { kolom, validasi } from './rekap.mjs'
async function buku(){
  const ExcelJS=(await import('exceljs')).default
  return new ExcelJS.Workbook()
}
export async function baca(file){
  if(file.size>8000000) throw Error('Ukuran maksimum 8 MB.')
  const wb=await buku()
  await wb.xlsx.load(await file.arrayBuffer())
  const sheet=wb.getWorksheet('Rekap')
  if(!sheet||kolom.some((v,j)=>sheet.getCell(1,j+1).value!==v)) throw Error('Periksa judul kolom pada lembar Rekap.')
  const rows=[]
  sheet.eachRow((row,n)=>{
    if(n===1)return
    const values=kolom.map((_,j)=>row.getCell(j+1).value)
    if(values.slice(5).some(x=>x!=null&&x!=='')) rows.push([n,values])
  })
  if(!rows.length)throw Error('Isi Total untuk minimal satu baris.')
  return validasi(rows)
}
export async function unduh(nama,header,rows){
  const wb=await buku()
  const sheet=wb.addWorksheet('Rekap',{views:[{state:'frozen',ySplit:1}]})
  sheet.addRow(header)
  sheet.addRows(rows)
  sheet.columns.forEach(c=>{
    let width=12
    c.eachCell(cell=>{width=Math.min(55,Math.max(width,cell.text.length+5))})
    c.width=width
  })
  sheet.getRow(1).eachCell(c=>{
    c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF007D76'}}
    c.font={bold:true,color:{argb:'FFFFFFFF'}}
  })
  sheet.getRow(1).height=24
  sheet.autoFilter='A1:'+sheet.getCell(1,header.length).address
  const url=URL.createObjectURL(new Blob([await wb.xlsx.writeBuffer()],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}))
  const link=document.createElement('a')
  link.href=url
  link.download=nama+'.xlsx'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}
