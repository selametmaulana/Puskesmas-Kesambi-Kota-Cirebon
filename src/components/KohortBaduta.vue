<script setup>
import EditorCapaian from './EditorCapaian.vue'
import {nextTick} from 'vue'
const editor=ref(null), pesanAksi=ref('')
async function berubah(asal,baru){
  const posisi=page.value
  rows.value=baru?rows.value.map(r=>r===asal?baru:r):rows.value.filter(r=>r!==asal)
  await nextTick()
  page.value=Math.min(posisi,pages.value)
  error.value=info.value=''
  pesanAksi.value=baru?'Perubahan tersimpan di Supabase.':'Satu catatan dihapus dari Supabase.'
}

import FilterWilayahTanggal from './FilterWilayahTanggal.vue'
import {cocok} from './wilayah.mjs'

import {computed,ref,shallowRef,onMounted,watch} from 'vue'
import {RefreshCw} from 'lucide-vue-next'
const identitas = [
  {
    "huruf": "A",
    "key": "nik_anak",
    "label": "NIK Anak"
  },
  {
    "huruf": "B",
    "key": "nama_anak",
    "label": "Nama Anak"
  },
  {
    "huruf": "C",
    "key": "tanggal_lahir_anak",
    "label": "Tanggal Lahir Anak"
  },
  {
    "huruf": "D",
    "key": "jenis_kelamin_anak",
    "label": "Jenis Kelamin Anak"
  },
  {
    "huruf": "E",
    "key": "nik_ibu_kandung",
    "label": "NIK Ibu Kandung"
  },
  {
    "huruf": "F",
    "key": "nama_ibu_kandung",
    "label": "Nama Ibu Kandung"
  },
  {
    "huruf": "G",
    "key": "nik_wali",
    "label": "NIK Wali"
  },
  {
    "huruf": "H",
    "key": "nama_wali",
    "label": "Nama Wali"
  },
  {
    "huruf": "I",
    "key": "alamat_domisili_individu",
    "label": "Alamat Domisili Individu"
  },
  {
    "huruf": "J",
    "key": "provinsi",
    "label": "Provinsi"
  },
  {
    "huruf": "K",
    "key": "kabupaten_atau_kota",
    "label": "Kabupaten atau Kota"
  },
  {
    "huruf": "L",
    "key": "kecamatan",
    "label": "Kecamatan"
  },
  {
    "huruf": "M",
    "key": "kelurahan_atau_desa",
    "label": "Kelurahan atau Desa"
  },
  {
    "huruf": "N",
    "key": "kode_puskesmas",
    "label": "Kode Puskesmas"
  },
  {
    "huruf": "O",
    "key": "puskesmas",
    "label": "Puskesmas"
  }
]

const layanan = [
  {
    "huruf": "P",
    "key": "nama_antigen",
    "label": "Nama Antigen"
  },
  {
    "huruf": "Q",
    "key": "tanggal_imunisasi",
    "label": "Tanggal Imunisasi"
  },
  {
    "huruf": "R",
    "key": "tanggal_input_data",
    "label": "Tanggal Input Data"
  },
  {
    "huruf": "S",
    "key": "nomor_batch",
    "label": "Nomor Batch"
  },
  {
    "huruf": "T",
    "key": "pos_imunisasi",
    "label": "Pos Imunisasi"
  },
  {
    "huruf": "U",
    "key": "status_imunisasi",
    "label": "Status Imunisasi"
  },
  {
    "huruf": "V",
    "key": "sumber_pencatatan_imunisasi",
    "label": "Sumber Pencatatan Imunisasi"
  }
]

const kolom = [...identitas, ...layanan]
import {nomorWilayah} from './wilayah.mjs'
kolom.push({huruf:'W',key:'rw',label:'RW'},{huruf:'X',key:'rt',label:'RT'})
function tanggal(v){
  if(v instanceof Date) return v.toISOString().slice(0,10)
  let t=String(v).trim()
  if(/^\d{2}[-/]\d{2}[-/]\d{4}$/.test(t)) t=t.split(/[-/]/).reverse().join('-')
  const date=new Date(t+'T00:00:00Z')
  if(!/^\d{4}-\d{2}-\d{2}$/.test(t)||!Number.isFinite(+date)||date.toISOString().slice(0,10)!==t)
    throw Error('Tanggal tidak valid. Gunakan YYYY-MM-DD.')
  return t
}
async function bacaKohort(file){
  if(file.size>16*1024*1024) throw Error('Ukuran maksimal 16 MB.')
  const ExcelJS=(await import('exceljs')).default
  const wb=new ExcelJS.Workbook()
  try{await wb.xlsx.load(await file.arrayBuffer())}catch{throw Error('File .xlsx tidak dapat dibuka.')}
  const norm=v=>String(v).trim().replace(/\s+/g,' ').toLowerCase()
  const sheet=wb.worksheets.find(s=>kolom.slice(0,22).every((c,j)=>norm(s.getCell(1,j+1).value)===norm(c.label)))
  if(!sheet) throw Error('Periksa judul kolom A–V pada baris pertama file capaian Baduta.')
  const ekstra=kolom.slice(-2)
  const judul=ekstra.map(c=>norm(sheet.getCell(c.huruf+'1').value??''))
  if(judul.some(Boolean)&&(judul[0]!=='rw'||judul[1]!=='rt'))throw Error('Gunakan judul W1 RW dan X1 RT atau hapus kedua kolom tambahan.')
  const hariIni=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Jakarta'})
  const rows=[], seen=new Map()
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
        else if(key.startsWith('tanggal'))v=tanggal(v)
        else {
          if(typeof v!=='string'&&typeof v!=='number')throw Error('Gunakan nilai biasa tanpa rumus.')
          if(key.startsWith('nik')&&typeof v!=='string')throw Error('NIK harus berupa teks dari sumber asli agar digit tetap utuh.')
          v=String(v).trim()
          if(key.startsWith('nik'))v=v.replace(/^'/,'').trim()
          if(!v)v=null
        }
        if([16,17].includes(j)&&v&&(v<obj.tanggal_lahir_anak||v>hariIni))throw Error('Tanggal imunisasi harus antara tanggal lahir dan hari ini.')
        if([0,1,2,13,15,16].includes(j)&&!v)throw Error('Kolom wajib kosong.')
        if(j===13&&v!=='1031276')throw Error('Kode puskesmas tidak sesuai Kesambi.')
        obj[key]=['rw','rt'].includes(key)?nomorWilayah(key,v):v
      }catch(e){throw Error(huruf+no+' · '+e.message)}
    })
    const id=JSON.stringify([obj.nik_anak,obj.nama_antigen,obj.tanggal_imunisasi])
    if(seen.has(id))throw Error('Anak, antigen dan tanggal sama di baris '+seen.get(id)+' dan '+no+'.')
    seen.set(id,no)
    rows.push(obj)
  })
  if(!rows.length||rows.length>2000)throw Error('Gunakan 1–2.000 baris per impor.')
  return rows
}

async function unduhBaduta(rows){
  const ExcelJS=(await import('exceljs')).default
  const wb=new ExcelJS.Workbook()
  const ws=wb.addWorksheet('Baduta',{views:[{state:'frozen',xSplit:2,ySplit:1}]})
  for(let j=1;j<=22;j++)ws.getColumn(j).hidden=true
  for(const c of kolom){
    const column=ws.getColumn(c.huruf)
    column.hidden=false
    column.width=(c.huruf>="P")?33:c.key.startsWith('nik')?31:c.huruf==='I'?50:26
    column.numFmt=c.key.startsWith('tanggal')?'yyyy-mm-dd':'@'
    const head=ws.getCell(c.huruf+'1')
    head.value=c.label
    head.font={bold:true,color:{argb:'FFFFFFFF'}}
    head.fill={type:'pattern',pattern:'solid',fgColor:{argb:(c.huruf>="P")?'FF006D62':'FF194459'}}
    head.alignment={vertical:'middle',wrapText:true,indent:1}
    rows.forEach((r,i)=>{
      const cell=ws.getCell(c.huruf+(i+2))
      const v=r[c.key]
      cell.value=v&&c.key.startsWith('tanggal')?new Date(v+'T00:00:00Z'):v??null
      if((c.huruf>="P"))cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFE5F7F2'}}
    })
  }
  ws.getRow(1).height=38
  ws.autoFilter='A1:X1'
  return wb.xlsx.writeBuffer()
}
import {supabase} from '../services/supabase'
function cek(error){
  if(!error)return
  if(['42703','PGRST202','PGRST205','42P01'].includes(error.code))throw Error('Jalankan 10_filter_baduta_wus.sql di Supabase terlebih dahulu.')
  if(error.code==='P1002')throw Error('Periksa tanggal imunisasi. Seluruh impor dibatalkan.')
  if(error.code==='P1001')throw Error('Tanggal lahir berbeda untuk ID yang sudah ada. Seluruh impor dibatalkan.')
  if(error.code==='42501')throw Error('Akses ditolak. Periksa izin petugas.')
  throw Error('Operasi Supabase gagal ('+(error.code||'koneksi')+'). Periksa koneksi dan instalasi SQL.')
}
async function ambil(){
  const izin=await supabase.from('sipero_petugas_kohort').select('user_id').limit(1)
  cek(izin.error)
  if(!izin.data?.length)throw Error('Akun belum diberi akses kohort oleh admin.')
  const hasil=[]
  for(;;){
    let q=supabase.from('sipero_capaian_baduta').select('*',{count:'exact'})
    q=q.order('nik_anak').order('nama_antigen').order('tanggal_imunisasi')
    const {data,error,count}=await q.range(hasil.length,hasil.length+249)
    cek(error)
    hasil.push(...data)
    if(hasil.length>=count)return hasil
    if(!data.length)throw Error('Data berubah, silakan muat ulang.')
  }
}
async function simpan(rows){
    const check=await supabase.from('sipero_capaian_baduta').select(kolom.map(c=>c.key).join(',')).limit(1)
    cek(check.error)
    const {data,error}=await supabase.rpc('sipero_impor_capaian_baduta',{baris:rows})
    cek(error)
    if(data!==rows.length)throw Error('Jumlah tersimpan belum terkonfirmasi. Muat ulang.')
}
import {bulan} from './rekap.mjs'
const rows=shallowRef([]),input=ref(),busy=ref(false),error=ref(''),info=ref('')
const rw=ref(''), rt=ref(''), tanggalFilter=ref('')
function sesuai(r){
  return cocok(r.rw,rw.value)&&cocok(r.rt,rt.value)&&(!tanggalFilter.value||tanggalFilter.value===r.tanggal_imunisasi)
}
const query=ref(''),page=ref(1),mask=ref(true),tahun=ref(''),bln=ref(''),wilayah=ref('')
const years=computed(()=>[...new Set(rows.value.map(r=>r.tanggal_lahir_anak.slice(0,4)))].sort().reverse())
const areas=computed(()=>[...new Set(rows.value.map(r=>r.kelurahan_atau_desa).filter(Boolean))].sort())
const dicari=computed(()=>{
  const q=query.value.trim().toLowerCase()
  return rows.value.filter(r=>sesuai(r)&&(!tahun.value||r.tanggal_lahir_anak.startsWith(tahun.value))&&
    (!wilayah.value||r.kelurahan_atau_desa===wilayah.value)&&
    [r.nik_anak,r.nama_anak,r.kelurahan_atau_desa].some(s=>s?.toLowerCase().includes(q)))
})
const hasil=computed(()=>dicari.value.filter(r=>!bln.value||+r.tanggal_lahir_anak.slice(5,7)===bln.value))
const pages=computed(()=>Math.max(1,Math.ceil(hasil.value.length/10)))
const visible=computed(()=>hasil.value.slice((page.value-1)*10,page.value*10))
watch(hasil,()=>page.value=1)
function reset(){rw.value=rt.value=tanggalFilter.value='';query.value=tahun.value=bln.value=wilayah.value=''}
function isi(r,c){
  const v=r[c.key]
  return !v?'—':mask.value&&c.key.startsWith('nik')?'•••• '+v.slice(-4):v
}
async function run(fn){
  pesanAksi.value='' 
  busy.value=true;error.value='';info.value=''
  try{await fn()}catch(e){error.value=e.message||'Proses gagal. Periksa koneksi.'}finally{busy.value=false}
}
async function load(){rows.value=await ambil()}
onMounted(()=>run(load))
const panel=ref(null)
function tampilkan(){panel.value?.scrollIntoView({block:'start',behavior:'smooth'})}
function pilih(){input.value.click()}
const emit=defineEmits(['periode'])
defineExpose({pilih,ekspor,tampilkan,rows,hasil,busy,error,info})
function impor(e){
  const file=e.target.files[0]
  e.target.value=''
  if(!file)return
  run(async()=>{
    const data=await bacaKohort(file)
    if(!confirm('Simpan '+data.length+' baris capaian Baduta ke Supabase? Baris dengan anak, antigen dan tanggal sama akan diperbarui.'))return
    await simpan(data)
    reset()
    await load()
    const latest=data.slice().sort((a,b)=>b.tanggal_imunisasi.localeCompare(a.tanggal_imunisasi))[0]
    emit('periode',latest)
    info.value=data.length+' baris capaian tersimpan di Supabase.'
    tampilkan()
  })
}
function ekspor(){
  if(!confirm('Unduh '+hasil.value.length+' baris dengan NIK lengkap? Simpan hanya di perangkat yang diizinkan.'))return
  run(async()=>{
    const url=URL.createObjectURL(new Blob([await unduhBaduta(hasil.value)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}))
    const a=document.createElement('a')
    a.href=url
    a.download='Capaian-Baduta.xlsx'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(url),30000)
  })
}
</script>
<template>
<section ref="panel" class="kb" style="scroll-margin-top:105px">
  <div class="bar">
    <div><h2>Data individu capaian Baduta</h2><p>{{ rows.length }} baris tersimpan · 22 kolom · Supabase</p></div>
    <div class="actions">
      <input type="file" ref="input" hidden accept=".xlsx" @change="impor">
      <button type="button" :disabled="busy" @click="run(load)"><RefreshCw :size="15"/> Muat ulang</button>
    </div>
  </div>
  <p v-if="busy" role="status">Memproses data…</p>
  <p v-if="info" role="status" class="done">{{ info }}</p>
  <p v-if="error" role="alert">{{ error }}</p>
  <div class="filters">
    <label>Tahun lahir<select v-model="tahun"><option value="">Semua</option><option v-for="y in years" :key="y">{{ y }}</option></select></label>
    <label>Bulan lahir<select v-model="bln"><option value="">Semua</option><option v-for="(m,j) in bulan" :key="m" :value="j+1">{{ m }}</option></select></label>
    <label>Kelurahan atau desa<select v-model="wilayah"><option value="">Semua</option><option v-for="a in areas" :key="a">{{ a }}</option></select></label>
    <button type="button" @click="reset">Atur ulang</button>
  </div>
  <div class="bar second">
    <strong>{{ hasil.length }} baris sesuai filter</strong>
    <input type="search" v-model="query" placeholder="Cari nama, NIK, atau kelurahan" aria-label="Cari data Baduta">
    <FilterWilayahTanggal v-model:rw="rw" v-model:rt="rt" v-model:tanggal="tanggalFilter"/>
      <label><input type="checkbox" v-model="mask"> Samarkan NIK</label>
  </div>
  <EditorCapaian ref="editor" tab="baduta" :kolom="kolom" @saved="berubah"/>
    <p v-if="pesanAksi" role="status" class="sukses">{{ pesanAksi }}</p>
    <div class="grid" role="region" aria-label="Tabel capaian Baduta" tabindex="0">
    <table><thead><tr><th v-for="c in kolom" :key="c.key"><small>{{ c.huruf }}</small>{{ c.label }}</th></tr></thead>
    <tbody><tr v-for="r in visible" :key="JSON.stringify([r.nik_anak,r.nama_antigen,r.tanggal_imunisasi])"><td v-for="c in kolom" :key="c.key">{{ isi(r,c) }}
          <div v-if="c.huruf==='B'" class="aksi-data">
            <button type="button" :disabled="busy" @click="editor.buka(r,'update')">Update</button>
            <button type="button" :disabled="busy" @click="editor.buka(r,'hapus')">Hapus</button>
          </div>
        </td></tr></tbody></table>
  </div>
  <p v-if="!hasil.length&&!busy&&!error">{{ rows.length?'Tidak ada data yang cocok.':'Belum ada data. Impor file capaian Baduta .xlsx.' }}</p>
  <div class="bar foot"><span>{{ hasil.length }} baris · Halaman {{ page }} dari {{ pages }}</span>
    <div class="actions"><button type="button" :disabled="page===1" @click="page--">Sebelumnya</button><button type="button" :disabled="page>=pages" @click="page++">Berikutnya</button></div>
  </div>
</section>
</template>
<style scoped>
.kb .notice{background:#edf8f6;border-radius:10px;padding:15px;color:#155854}.kb button,.kb select{border:1px solid #c9dcd8;border-radius:8px;background:white;color:#23433e;min-height:42px;padding:8px 12px;display:inline-flex;align-items:center;gap:6px;font:inherit;cursor:pointer}.kb button:disabled{opacity:.55;cursor:default}.kb .filters label:nth-child(3){flex-grow:2;flex-basis:230px}.kb h2,.kb h3{margin:0}.kb p{font-size:13px;color:#516d6c}.kb p[role=alert]{color:#ac2338}.kb button:hover:not(:disabled){border-color:#00867f}
.kb{margin-top:28px;padding-top:24px;border-top:1px solid #dce9e7;min-width:0;max-width:100%}.bar,.actions,.filters{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.bar{justify-content:space-between}.kb .green{background:#00877d;color:white}.filters{margin:22px 0 16px;align-items:end;border-top:1px solid #dfebea;padding-top:18px}.filters label{flex:1 1 135px;font-size:13px;font-weight:600;min-width:0}.filters select{width:100%;margin-top:6px}.second{margin:24px 0 14px}.kb .second h3{margin:0 auto 0 0}.kb input[type=search]{width:265px;max-width:100%;padding:11px;border:1px solid #ccd9df;border-radius:8px}.grid{max-height:500px;overflow:auto;border:1px solid #dbe7e5;border-radius:10px}.kb .grid table{border-collapse:separate;border-spacing:0;width:max-content}.kb .grid :is(td,th){width:182px;max-width:182px;white-space:normal;overflow-wrap:anywhere;padding:11px 14px;border-right:1px solid #e4eeed;background:white}.kb .grid th{background:#e6f5f2;color:#124d47;position:sticky;top:0;z-index:2}.grid small{display:block;color:#43847c;margin-bottom:4px}.grid tr:hover td{background:#f0faf7}.foot{margin-top:14px;font-size:13px}.kb .done{color:#007463}
@container(min-width:650px){.kb .grid :is(th,td):nth-child(-n+2){position:sticky;left:0;z-index:1}.kb .grid :is(th,td):nth-child(2){left:182px}.kb .grid th:nth-child(-n+2){z-index:3}}
.grid .aksi-data{display:flex;gap:5px;flex-wrap:wrap;margin-top:7px}
.grid .aksi-data button{padding:6px 8px;font-size:12px;min-height:34px;border:1px solid #b8ded5;border-radius:7px;background:#f0fbf8;color:#00685a;cursor:pointer}
.grid .aksi-data button:last-child{color:#a62938;background:#fff6f6;border-color:#edc3cc}
.grid .aksi-data button:hover{border-color:currentColor}
p.sukses{color:#00705b}
</style>