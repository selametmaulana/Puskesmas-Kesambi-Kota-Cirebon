export const jenis = {
  Bayi: ['BCG - 1','DPT-HB-Hib - 1','DPT-HB-Hib - 2','DPT-HB-Hib - 3','HB - 1',
    'HEKSAVALEN - 1','HEKSAVALEN - 2','HEKSAVALEN - 3','IMUNISASI DASAR LENGKAP - 1',
    'IPV - 1','IPV - 2','IPV - 3','JE - 1','MR - 1','PCV - 1','PCV - 2',
    'POLIO TETES - 1','POLIO TETES - 2','POLIO TETES - 3','POLIO TETES - 4',
    'ROTA - 1','ROTA - 2','ROTA 2 DOSIS - 1','ROTA 2 DOSIS - 2','ROTA - 3'],
  Baduta: ['DPT-HB-Hib - 4','IMUNISASI BADUTA LENGKAP - 1','MR - 2','PCV - 3'],
  BIAS: ['DT - 1','HPV - 1 - LAKI - LAKI','HPV - 1 - PEREMPUAN','HPV - 2',
    'IMUNISASI BIAS LENGKAP - 1','MR - 1','Td - 1','Td - 2','Td - 3'],
  WUS: ['T - 1','T - 2','T2+','T - 3','T - 4','T - 5','Td']
}
export const hamil = ['WUS - Semua','Ibu Hamil','WUS - Tidak Hamil']
export const bulan = 'Januari Februari Maret April Mei Juni Juli Agustus September Oktober November Desember'.split(' ')
export const kolom = ['Tahun','Bulan','Kelompok','Indikator','Pencatatan','Total','Sekolah','Ibu Hamil','Left out BCG','Drop out DPT','Drop out MR']
export function validasi(rows) {
  const keys = new Set()
  return rows.map(([nomor, values])=>{
    const [y,m,g,i,p,n,s,h,b,d,r] = values.map(x=>typeof x==='string'?x.trim():x)
    function cek(ok,msg){ if(!ok) throw Error('Baris '+nomor+' · '+msg) }
    cek(Number.isInteger(y)&&y>=1900&&y<=2100&&Number.isInteger(m)&&m>=1&&m<=12,'Periksa tahun dan bulan.')
    cek(Object.hasOwn(jenis,g)&&jenis[g].includes(i),'Kelompok atau indikator tidak sesuai daftar.')
    cek(typeof p==='string'&&p.length>0&&p.length<=60,'Isi jenis pencatatan.')
    const key=JSON.stringify([y,m,g,i,p.toLowerCase()])
    cek(!keys.has(key),'Rekap ganda untuk periode, kelompok, indikator dan pencatatan yang sama.')
    keys.add(key)
    const angka=x=>Number.isSafeInteger(x)&&x>=0
    cek(angka(n)&&[s,h,b,d,r].every(x=>x==null||angka(x)),'Gunakan bilangan bulat mulai dari nol.')
    cek(g==='BIAS'?angka(s)&&s<=n:s==null,'Kolom Sekolah wajib khusus BIAS dan maksimal sebesar Total.')
    cek(g==='WUS'?angka(h)&&h<=n:h==null,'Kolom Ibu Hamil wajib khusus WUS dan maksimal sebesar Total.')
    cek((g==='Bayi'||b==null)&&(['Bayi','Baduta'].includes(g)||(d==null&&r==null)),'Periksa kolom left out dan drop out.')
    return {y,m,g,i,p,n,s,h,b,d,r}
  })
}
export function ringkas(data,g,i,k){
  const a=data.find(x=>x.i===i)
  const card=(label,value,note=i)=>({label,value,note})
  if(g==='BIAS') return [card('Angka capaian total',a?.n),card('Anak sekolah',a?.s),card('Anak tidak sekolah',a?a.n-a.s:null)]
  if(g==='WUS'){
    const td=data.find(x=>x.i==='Td')
    const pair=(x,label)=>[card(label,x?.n,hamil[0]),card(label,x?(k===2?x.n-x.h:x.h):null,hamil[k||1])]
    const result=pair(a,i==='Td'?'Penyuntikan Td WUS':'Status '+i+' WUS')
    return i==='Td'?result:result.concat(pair(td,'Penyuntikan Td WUS'))
  }
  return [card('Angka capaian',a?.n),...(g==='Bayi'?[card('Left out BCG',a?.b,'Rekap bulanan')]:[]),
    card('Drop out DPT',a?.d,'Rekap bulanan'),card('Drop out MR',a?.r,'Rekap bulanan')]
}
