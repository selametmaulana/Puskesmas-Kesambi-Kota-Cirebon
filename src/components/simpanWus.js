import {kolom} from './wusExcel.mjs'
import {supabase} from '../services/supabase'
function cek(error){
  if(!error)return
  if(['42703','PGRST202','PGRST205','42P01'].includes(error.code))throw Error('Jalankan 07_capaian_wus.sql di Supabase terlebih dahulu.')
  if(error.code==='P1002')throw Error('Periksa tanggal imunisasi. Seluruh impor dibatalkan.')
  if(error.code==='P1001')throw Error('Tanggal lahir berbeda untuk ID yang sudah ada. Seluruh impor dibatalkan.')
  if(error.code==='42501')throw Error('Akses ditolak. Periksa izin petugas.')
  throw Error('Operasi Supabase gagal ('+(error.code||'koneksi')+'). Periksa koneksi dan instalasi SQL.')
}
export async function ambil(){
  const izin=await supabase.from('sipero_petugas_kohort').select('user_id').limit(1)
  cek(izin.error)
  if(!izin.data?.length)throw Error('Akun belum diberi akses kohort oleh admin.')
  const hasil=[]
  for(;;){
    let q=supabase.from('sipero_capaian_wus').select('*',{count:'exact'})
    q=q.order('nik').order('status_t').order('tanggal_imunisasi')
    const {data,error,count}=await q.range(hasil.length,hasil.length+249)
    cek(error)
    hasil.push(...data)
    if(hasil.length>=count)return hasil
    if(!data.length)throw Error('Data berubah, silakan muat ulang.')
  }
}
export async function simpan(rows){
    const check=await supabase.from('sipero_capaian_wus').select(kolom.map(c=>c.key).join(',')).limit(1)
    cek(check.error)
    const {data,error}=await supabase.rpc('sipero_impor_capaian_wus',{baris:rows})
    cek(error)
    if(data!==rows.length)throw Error('Jumlah tersimpan belum terkonfirmasi. Muat ulang.')
}
