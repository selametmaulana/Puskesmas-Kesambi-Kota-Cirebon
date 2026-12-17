export function cocok(nilai,filter){
  if(!filter)return true
  const s=String(nilai??'').trim()
  return filter==='-'?!s:s.padStart(3,'0')===filter
}
export function nomorWilayah(key,v){
  if(v==null||v==='')return null
  const max=key==='rw'?7:9
  if(!/^[0-9]{1,3}$/.test(v)||+v<1||+v>max)throw Error(key.toUpperCase()+' harus 001–00'+max+'.')
  return String(v).padStart(3,'0')
}
