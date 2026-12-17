import {supabase} from '../services/supabase'
function cek(error){
  if(!error)return
  if(error.code==='P1001')throw Error('Tanggal lahir berbeda untuk ID yang sudah ada. Seluruh impor dibatalkan.')
  if(error.code==='42501')throw Error('Akses ditolak. Periksa izin petugas.')
  throw Error('Operasi Supabase gagal ('+(error.code||'koneksi')+'). Periksa koneksi dan instalasi SQL.')
}
export async function ambil(bayi){
  const izin=await supabase.from('sipero_petugas_kohort').select('user_id').limit(1)
  cek(izin.error)
  if(!izin.data?.length)throw Error('Akun belum diberi akses kohort oleh admin.')
  const hasil=[]
  for(;;){
    let q=supabase.from(bayi?'sipero_kohort_bayi':'sipero_rekap_rutin').select('*',{count:'exact'})
    for(const key of bayi?['nik_anak']:['g','y','m','i','p'])q=q.order(key)
    const {data,error,count}=await q.range(hasil.length,hasil.length+249)
    cek(error)
    hasil.push(...data)
    if(hasil.length>=count)return hasil
    if(!data.length)throw Error('Data berubah, silakan muat ulang.')
  }
}
export async function simpan(rows,bayi){
  if(bayi){
    const {data,error}=await supabase.rpc('sipero_impor_kohort',{baris:rows})
    cek(error)
    if(data!==rows.length)throw Error('Jumlah tersimpan belum terkonfirmasi. Muat ulang.')
  }else{
    const {error}=await supabase.from('sipero_rekap_rutin').upsert(rows,{onConflict:'y,m,g,i,p'})
    cek(error)
  }
}
