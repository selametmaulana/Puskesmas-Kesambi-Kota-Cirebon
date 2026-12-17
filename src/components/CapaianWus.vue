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
import {RefreshCw,Download,Upload} from 'lucide-vue-next'
import {kolom,bacaWus,unduhWus} from './wusExcel.mjs'
import {ambil,simpan} from './simpanWus'
import {jenis,bulan,hamil} from './rekap.mjs'
import PilihRekap from './PilihRekap.vue'

const rows=shallowRef([]), busy=ref(false), error=ref(''), info=ref(''), file=ref()
defineExpose({busy})
const now=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Jakarta'})
const year=ref(+now.slice(0,4)), month=ref(+now.slice(5,7)), statusT=ref('T2+'), source=ref('Semua')
const rw=ref(''), rt=ref(''), tanggalFilter=ref('')
function sesuai(r){
  return cocok(r.rw,rw.value)&&cocok(r.rt,rt.value)&&(!tanggalFilter.value||tanggalFilter.value===r.tanggal_imunisasi)
}
function pilihTanggal(t){
  tanggalFilter.value=t
  if(t){
    year.value=+t.slice(0,4)
    month.value=+t.slice(5,7)
  }
}
watch([year,month],([y,m])=>{
  const t=tanggalFilter.value
  if(t&&(y!==+t.slice(0,4)||m!==+t.slice(5,7)))tanggalFilter.value=''
})
const search=ref(''), mask=ref(true), page=ref(1), limit=10
const unique=a=>[...new Set(a.filter(Boolean))]
const years=computed(()=>unique([year.value,+now.slice(0,4),...rows.value.map(r=>+r.tanggal_imunisasi.slice(0,4))]).sort((a,b)=>b-a))
const sources=computed(()=>unique(['Semua',...rows.value.map(r=>r.sumber_pencatatan_imunisasi)]))
const pregnancy=ref(hamil[0])
const norm=s=>(s||'').toUpperCase().replace(/[^A-Z0-9+]/g,'')
const label=r=>jenis.WUS.find(v=>norm(v)===norm(r.status_t))||r.status_t
const options=computed(()=>unique(['Semua',...jenis.WUS,...rows.value.map(label)]))
function kelompok(r){
  const nilai=norm(r.status_hamil_saat_imunisasi)
  if(['HAMIL','IBUHAMIL','YA'].includes(nilai))return hamil[1]
  if(['TIDAKHAMIL','TIDAK'].includes(nilai))return hamil[2]
  return null
}
function terbaru(list){
  const r=list.slice().sort((a,b)=>b.tanggal_imunisasi.localeCompare(a.tanggal_imunisasi))[0]
  if(r){
    year.value=+r.tanggal_imunisasi.slice(0,4)
    month.value=+r.tanggal_imunisasi.slice(5,7)
    statusT.value=label(r)
  }
  pregnancy.value=hamil[0]
  source.value='Semua'
  rw.value=rt.value=tanggalFilter.value=search.value=''
}
const pembanding=computed(()=>pregnancy.value===hamil[0]?hamil[1]:pregnancy.value)
const hitung=arr=>new Set(arr.map(r=>r.nik)).size
const series=computed(()=>{
  const list=bulan.map(()=>[])
  for(const r of rows.value){
    const t=r.tanggal_imunisasi
    if(+t.slice(0,4)===year.value && (source.value==='Semua'||r.sumber_pencatatan_imunisasi===source.value))
      list[+t.slice(5,7)-1].push(r)
  }
  return list.map(data=>{
    const sesuai=r=>kelompok(r)===pembanding.value
    const selected=data.filter(r=>statusT.value==='Semua'||label(r)===statusT.value)
    const td=data.filter(r=>label(r)==='Td')
    const records=pregnancy.value===hamil[0]?selected:selected.filter(sesuai)
    const total=arr=>arr.length?hitung(arr):null
    const bagian=arr=>arr.some(kelompok)?hitung(arr.filter(sesuai)):null
    return {records,n:hitung(records),all:total(selected),part:bagian(selected),td:total(td),tdPart:bagian(td)}
  })
})
const cards=computed(()=>{
  const judul=statusT.value==='Semua'?'Semua status WUS':'Status '+statusT.value+' WUS'
  return [[judul,'all',hamil[0]],[judul,'part',pembanding.value],
          ['Penyuntikan Td WUS','td',hamil[0]],['Penyuntikan Td WUS','tdPart',pembanding.value]]
})
const current=computed(()=>series.value[month.value-1])
const max=computed(()=>Math.max(1,...series.value.map(v=>v.n)))
const filtered=computed(()=>{
  const q=search.value.trim().toLowerCase()
  return current.value.records.filter(r=>sesuai(r)&&(!q||[r.nama,r.nik,r.puskesmas,r.kelurahan_atau_desa].some(v=>v?.toLowerCase().includes(q))))
})
const pages=computed(()=>Math.max(1,Math.ceil(filtered.value.length/limit)))
const visible=computed(()=>filtered.value.slice((page.value-1)*limit,page.value*limit))
watch(filtered,()=>page.value=1)
function isi(r,c){
  const v=r[c.key]
  return !v?'—':mask.value&&c.key.startsWith('nik')?'•••• '+v.slice(-4):v
}
async function run(fn){
  pesanAksi.value='' 
  if(busy.value)return
  busy.value=true;error.value='';info.value=''
  try{await fn()}catch(e){error.value=e.message||'Operasi WUS gagal.'}finally{busy.value=false}
}
async function load(){
  const first=!rows.value.length
  rows.value=await ambil()
  if(first)terbaru(rows.value)
}
onMounted(()=>run(load))
function impor(e){
  const f=e.target.files[0]
  e.target.value=''
  if(!f)return
  run(async()=>{
    const {rows:data,warnings}=await bacaWus(f)
    const warning=warnings.length?'Tanggal input mendahului imunisasi di '+warnings.slice(0,6).join(', ')+(warnings.length>6?' dan lainnya':'')+'. Nilai asli dipertahankan.':''
    if(!confirm([warning,'Simpan '+data.length+' baris WUS A–AC ke Supabase? Data dengan NIK, status T dan tanggal yang sama akan diperbarui.'].filter(Boolean).join('\n')))return
    await simpan(data)
    info.value=data.length+' baris tersimpan di Supabase. '+warning
    await load()
    terbaru(data)
  })
}
function ekspor(){
  if(!filtered.value.length||!confirm('Unduh '+filtered.value.length+' baris A–AC dengan NIK lengkap? Gunakan perangkat yang diizinkan.'))return
  run(async()=>{
    const bytes=await unduhWus(filtered.value)
    const url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}))
    const link=document.createElement('a')
    link.download='WUS-'+year.value+'-'+String(month.value).padStart(2,'0')+'.xlsx'
    link.href=url;link.click()
    setTimeout(()=>URL.revokeObjectURL(url),30000)
  })
}
</script>
<template>
  <section class="wus">
    <div class="head">
      <div><h2>Imunisasi WUS</h2><p>Supabase · {{ rows.length }} baris tersimpan · Kolom A–AC</p></div>
      <div class="tools">
        <button type="button" :disabled="busy" @click="run(load)"><RefreshCw :size="16"/> Muat ulang</button>
        <button type="button" :disabled="busy" @click="file.click()"><Upload :size="16"/> Impor Excel</button>
        <input ref="file" hidden type="file" accept=".xlsx" @change="impor">
        <button type="button" class="primary-r" :disabled="busy||!filtered.length" @click="ekspor"><Download :size="16"/> Unduh tabel</button>
      </div>
    </div>
    <p v-if="busy" role="status">Memproses data WUS…</p>
    <p v-if="info" role="status" class="ok">{{ info }}</p>
    <p v-if="error" role="alert">{{ error }}</p>
    <div class="filters-r">
      <h2>Rangkuman</h2>
      <label>Tahun<select v-model="year"><option v-for="y in years" :key="y" :value="y">{{ y }}</option></select></label>
      <label>Bulan<select v-model="month"><option v-for="(m,j) in bulan" :key="m" :value="j+1">{{ m }}</option></select></label>
      <PilihRekap label="Status T" v-model="statusT" :items="options"/>
      <label>Status kehamilan<select v-model="pregnancy"><option v-for="v in hamil" :key="v">{{ v }}</option></select></label>
      <label>Jenis pencatatan<select v-model="source"><option v-for="v in sources" :key="v">{{ v }}</option></select></label>
      <button type="button" @click="terbaru(rows)">Terbaru</button>
    </div>
    <div class="stats-r" aria-live="polite">
      <article v-for="[title,key,group] in cards" :key="key">
        <div>{{ title }}</div>
        <strong>{{ current[key]?.toLocaleString('id-ID') ?? '—' }} <small>Orang</small></strong>
        <p>{{ group }}</p>
      </article>
    </div>
    <p>Jumlah orang unik berdasarkan tanggal imunisasi (U). Status kehamilan saat imunisasi (AA) menentukan kelompok pembanding, grafik dan tabel. Kartu Td hanya menghitung catatan Td. Tanda — berarti data belum tersedia.</p>
    <h3>Tren capaian per bulan · {{ year }}</h3>
    <p>{{ statusT }} · {{ pregnancy }} · {{ source }} · Pilih bulan untuk melihat rincian.</p>
    <div class="scroll-r"><div class="bars-r">
      <button v-for="(v,j) in series" :key="j" type="button" :aria-label="bulan[j]+' '+v.n" :aria-current="month===j+1?'true':undefined" @click="month=j+1">
        <span>{{ v.n||'—' }}</span><i :style="{height:(v.n?Math.max(2,125*v.n/max):0)+'px'}"></i>{{ bulan[j].slice(0,3) }}
      </button>
    </div></div>
    <div class="tools cari"><div><h3>Data individu WUS</h3><p>{{ filtered.length }} baris · {{ bulan[month-1] }} {{ year }}</p></div>
      <input v-model="search" type="search" placeholder="Cari nama, NIK, puskesmas atau desa" aria-label="Cari data WUS">
      <FilterWilayahTanggal v-model:rw="rw" v-model:rt="rt" :tanggal="tanggalFilter" @update:tanggal="pilihTanggal"/>
      <label><input type="checkbox" v-model="mask"> Samarkan NIK</label>
    </div>
    <EditorCapaian ref="editor" tab="wus" :kolom="kolom" @saved="berubah"/>
    <p v-if="pesanAksi" role="status" class="sukses">{{ pesanAksi }}</p>
    <div class="grid" role="region" tabindex="0" aria-label="Tabel WUS A–AC">
      <table><thead><tr><th v-for="c in kolom" :key="c.key"><small>{{ c.huruf }}</small>{{ c.label }}</th></tr></thead>
      <tbody><tr v-for="r in visible" :key="JSON.stringify([r.nik,r.status_t,r.tanggal_imunisasi])">
        <td v-for="c in kolom" :key="c.key">{{ isi(r,c) }}
          <div v-if="c.huruf==='B'" class="aksi-data">
            <button type="button" :disabled="busy" @click="editor.buka(r,'update')">Update</button>
            <button type="button" :disabled="busy" @click="editor.buka(r,'hapus')">Hapus</button>
          </div>
        </td>
      </tr></tbody></table>
    </div>
    <p v-if="!busy&&!error&&!filtered.length">{{ rows.length?'Tidak ada baris yang cocok. Periksa filter atau klik Terbaru.':'Pilih Impor Excel untuk memuat data individu capaian WUS.' }}</p>
    <div class="tools foot">Halaman {{ page }} dari {{ pages }}
      <button type="button" :disabled="page===1" @click="page--">Sebelumnya</button>
      <button type="button" :disabled="page===pages" @click="page++">Berikutnya</button>
    </div>
  </section>
</template>
<style scoped>
.wus nav,.tools,.head,.filters-r,.hint{display:flex;gap:9px;align-items:center;flex-wrap:wrap}
.wus nav{margin:20px 0 30px}
.wus button,.wus select{font:inherit;color:#243f4b;padding:9px 14px;border:1px solid #ccd9df;border-radius:8px;background:white;cursor:pointer;display:inline-flex;align-items:center;gap:7px;min-height:40px}
.wus button:hover{background:#e6f8f7}
.wus button[aria-pressed=true],.wus .primary-r{background:#008c84;border-color:#008c84;color:white}
.wus button:disabled{opacity:.52;cursor:default}
.head{justify-content:space-between;padding-bottom:18px;border-bottom:1px solid #e0e7eb}
.wus details{margin-top:13px}.wus summary{cursor:pointer;color:#00766f;font-size:13px;font-weight:600}
.wus [role=alert]{color:#ab2633}
.filters-r{margin:25px 0 21px;align-items:end;gap:14px;font-size:13px;font-weight:500}
.filters-r h2{margin-right:auto;padding-bottom:7px}
.filters-r label{flex:1 1 105px;min-width:0;max-width:180px}
.filters-r label:last-child{flex-basis:132px}
.filters-r select{display:block;margin-top:7px;width:100%;min-height:43px;padding:8px}
.filters-r :deep(.pick){flex:2 1 245px}
.filters-r :deep(.pick + .pick){flex:1 1 165px}
.stats-r{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:14px}
.stats-r article,.bars-r{box-shadow:0 3px 9px #1238460e,0 1px 2px #12384618;border:1px solid #e3ebed;border-radius:14px;padding:20px 15px}
.stats-r article{text-align:center;display:flex;flex-direction:column;justify-content:space-between;gap:10px}
.stats-r article div{text-align:left;font-weight:550}
.stats-r strong{font-size:clamp(33px,5cqw,56px);letter-spacing:-.04em;line-height:1.2;color:#0c2027;font-variant-numeric:tabular-nums}
.stats-r small{font-size:16px;font-weight:500;letter-spacing:0}
.wus .hint{margin-top:15px;font-size:12px;flex-wrap:nowrap}.hint svg{flex:none}
.scroll-r{overflow-x:auto;padding:4px 1px 8px;margin-top:12px}
.bars-r{display:flex;gap:4px;min-width:630px;background:repeating-linear-gradient(to top,#edf3f4 0 1px,transparent 1px 42px)}
.bars-r button{background:transparent;flex:1;flex-direction:column;justify-content:end;height:193px;font-size:12px;padding:5px 0;border:none;color:#526d74}
.bars-r i{background:#72d1c4;width:58%;border-radius:5px 5px 0 0}
.bars-r [aria-current]{background:#ebfaf8;color:#00655f;font-weight:700}.bars-r [aria-current] i{background:#008c84}
.wus table{width:100%;border-collapse:collapse;font-size:13px}.wus th,.wus td{text-align:left;padding:10px;border-bottom:1px solid #e3ebed}.wus th{background:#edf8f7}
@container(max-width:880px){.filters-r h2{width:100%}.stats-r{grid-auto-flow:row;grid-template-columns:repeat(2,minmax(0,1fr))}.stats-r article:last-child:nth-child(odd){grid-column:1/-1}}
@container(max-width:560px){.filters-r :deep(.pick),.filters-r :deep(.pick + .pick),.filters-r label:last-child{flex-basis:100%;max-width:none}.wus button{padding:8px 10px}.stats-r{gap:8px}.stats-r article{padding:14px 9px}.stats-r small{font-size:13px}.wus nav{gap:5px}.bars-r button{padding:0}}

.wus{container-type:inline-size;min-width:0}.wus *{box-sizing:border-box}.wus h2,.wus h3{margin:0;color:#173a37}.wus h2{font-size:23px}.wus h3{margin-top:22px}.wus p{font-size:13px;color:#536e74;margin:7px 0}.wus p.ok{color:#006654}.wus p[role=alert]{color:#ae2525}.wus .cari{margin:24px 0 12px}.cari h3{margin:0}.cari>div{margin-right:auto}.cari input[type=search]{width:275px;max-width:100%;padding:11px;border:1px solid #c9dcd9;border-radius:8px}.wus .foot{justify-content:flex-end;margin:14px 0}.wus .filters-r label:last-of-type{flex-basis:185px;max-width:230px}
.wus .grid{overflow:auto;max-height:510px;border:1px solid #dbe7e5;border-radius:12px}
.wus .grid table{width:max-content;border-collapse:separate;border-spacing:0}
.wus .grid :is(th,td){width:182px;max-width:182px;padding:12px 14px;background:white;border-right:1px solid #e4eeed;white-space:normal;overflow-wrap:anywhere;text-align:left}
.wus .grid th{position:sticky;top:0;z-index:2;background:#e6f5f2;color:#134c43}
.grid th small{display:block;color:#47867f;margin-bottom:5px}.wus .grid tr:hover td{background:#f0faf7}
@container(min-width:650px){.wus .grid :is(th,td):nth-child(-n+2){position:sticky;left:0;z-index:1}.wus .grid :is(th,td):nth-child(2){left:182px}.wus .grid th:nth-child(-n+2){z-index:3}}
.grid .aksi-data{display:flex;gap:5px;flex-wrap:wrap;margin-top:7px}
.grid .aksi-data button{padding:6px 8px;font-size:12px;min-height:34px;border:1px solid #b8ded5;border-radius:7px;background:#f0fbf8;color:#00685a;cursor:pointer}
.grid .aksi-data button:last-child{color:#a62938;background:#fff6f6;border-color:#edc3cc}
.grid .aksi-data button:hover{border-color:currentColor}
p.sukses{color:#00705b}
</style>
