<script setup>
import {computed,nextTick,ref,shallowRef,onMounted,watch} from 'vue'
import {RefreshCw,Download,Upload} from 'lucide-vue-next'
import {kolom,bacaBias,unduhBias} from './biasExcel.mjs'
import {ambil,simpan,hapusBias} from './simpanBias'
import {jenis,bulan} from './rekap.mjs'
import FormBias from './FormBias.vue'
import PilihRekap from './PilihRekap.vue'

const form=ref()
const aksi=ref('')
async function tersimpan(r,asal){
  if(!asal){
    await run(async()=>{
      info.value='Data BIAS tersimpan di Supabase.'
      await load()
      terbaru([r])
    })
    return
  }
  const posisi=page.value
  rows.value=rows.value.map(x=>x===asal?r:x)
  if(!filtered.value.includes(r))terbaru([r])
  await nextTick()
  const i=filtered.value.indexOf(r)
  page.value=i<0?Math.min(posisi,pages.value):Math.floor(i/limit)+1
  info.value='';error.value=''
  aksi.value='Perubahan tersimpan di Supabase.'
}
async function hapus(r){
  if(busy.value||!confirm('Hapus permanen satu catatan BIAS?\n'+r.nama_anak+' · NIK •••• '+r.nik_anak.slice(-4)+'\n'+r.nama_antigen+' · '+r.tanggal_imunisasi+'\nCatatan ini tidak dapat dipulihkan dari aplikasi.'))return
  const posisi=page.value
  await run(async()=>{
    await hapusBias(r)
    rows.value=rows.value.filter(x=>x!==r)
    await nextTick()
    page.value=Math.min(posisi,pages.value)
    aksi.value='Satu catatan BIAS dihapus dari Supabase.'
  })
}
const rows=shallowRef([]), busy=ref(false), error=ref(''), info=ref(''), file=ref()
defineExpose({busy})
const now=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Jakarta'})
const year=ref(+now.slice(0,4)), month=ref(+now.slice(5,7)), antigen=ref(jenis.BIAS[4]), source=ref('Semua')
const tanggalFilter=ref('')
const rwFilter=ref(''), rtFilter=ref('')
const angka=n=>Array.from({length:n},(_,i)=>String(i+1).padStart(3,'0'))
const daftarRW=angka(7), daftarRT=angka(9)
const cocok=(nilai,pilihan)=>!pilihan||String(nilai??'').trim().padStart(3,'0')===pilihan
const search=ref(''), mask=ref(true), page=ref(1), limit=10
const unique=a=>[...new Set(a.filter(Boolean))]
const years=computed(()=>unique([year.value,+now.slice(0,4),...rows.value.map(r=>+r.tanggal_imunisasi.slice(0,4))]).sort((a,b)=>b-a))
const sources=computed(()=>unique(['Semua',...rows.value.map(r=>r.sumber_pencatatan_imunisasi)]))
const norm=s=>s.toUpperCase().replace(/[^A-Z0-9]/g,'')
function label(r){
  let n=norm(r.nama_antigen)
  if(n==='HPV1'&&['LAKILAKI','PEREMPUAN'].includes(norm(r.jenis_kelamin_anak||''))) n+=norm(r.jenis_kelamin_anak)
  return jenis.BIAS.find(v=>norm(v)===n) || r.nama_antigen
}
const options=computed(()=>unique([...jenis.BIAS,...rows.value.map(label)]))
function terbaru(list){
  const r=list.slice().sort((a,b)=>b.tanggal_imunisasi.localeCompare(a.tanggal_imunisasi))[0]
  if(r){
    year.value=+r.tanggal_imunisasi.slice(0,4)
    month.value=+r.tanggal_imunisasi.slice(5,7)
    antigen.value=label(r)
  }
  source.value='Semua'
  tanggalFilter.value='';rwFilter.value='';rtFilter.value='';search.value=''
}
const series=computed(()=>{
  const list=bulan.map(()=>[])
  for(const r of rows.value){
    const t=r.tanggal_imunisasi
    if(+t.slice(0,4)===year.value && label(r)===antigen.value && (source.value==='Semua'||r.sumber_pencatatan_imunisasi===source.value)){
      list[+t.slice(5,7)-1].push(r)
    }
  }
  return list.map(records=>{
    const people=new Map()
    for(const r of records){
      const value=norm(r.status_sekolah||'')
      const status=['BERSEKOLAH','SEKOLAH'].includes(value)?1:['TIDAKBERSEKOLAH','TIDAKSEKOLAH'].includes(value)?0:null
      const prev=people.get(r.nik_anak)
      people.set(r.nik_anak,prev!==undefined&&prev!==status?null:status)
    }
    const all=[...people.values()]
    return {records,n:people.size,s:all.filter(v=>v===1).length,t:all.filter(v=>v===0).length,u:all.filter(v=>v===null).length}
  })
})
const current=computed(()=>series.value[month.value-1])
const max=computed(()=>Math.max(1,...series.value.map(v=>v.n)))
function pilihTanggal(e){
  const t=e.target.value
  tanggalFilter.value=t
  if(t){
    const [y,m]=t.split('-').map(Number)
    year.value=y
    month.value=m
  }
}
watch([year,month],([y,m])=>{
  const [ty,tm]=tanggalFilter.value.split('-').map(Number)
  if(ty!==y||tm!==m)tanggalFilter.value=''
})
function bukaKalender(e){
  try{e.currentTarget.showPicker?.()}catch{e.currentTarget.focus()}
}
const filtered=computed(()=>{
  const q=search.value.trim().toLowerCase()
  return current.value.records.filter(r=>
    (!tanggalFilter.value||r.tanggal_imunisasi===tanggalFilter.value)&&cocok(r.rw,rwFilter.value)&&cocok(r.rt,rtFilter.value)&&
    (!q||[r.nama_anak,r.nik_anak,r.nama_sekolah,r.kelurahan_atau_desa,r.rw,r.rt].some(v=>v?.toLowerCase().includes(q))))
})
const pages=computed(()=>Math.max(1,Math.ceil(filtered.value.length/limit)))
const visible=computed(()=>filtered.value.slice((page.value-1)*limit,page.value*limit))
watch(filtered,()=>page.value=1)
function isi(r,c){
  const v=r[c.key]
  return !v?'—':mask.value&&c.key.startsWith('nik')?'•••• '+v.slice(-4):v
}
async function run(fn){
  if(busy.value)return
  aksi.value='';busy.value=true;error.value='';info.value=''
  try{await fn()}catch(e){error.value=e.message||'Operasi BIAS gagal.'}finally{busy.value=false}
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
    const {rows:data,warnings}=await bacaBias(f)
    const warning=warnings.length?'Tanggal input mendahului imunisasi di '+warnings.slice(0,6).join(', ')+(warnings.length>6?' dan lainnya':'')+'. Nilai asli dipertahankan.':''
    if(!confirm([warning,'Simpan '+data.length+' baris BIAS A–AB ke Supabase? Data dengan anak, antigen dan tanggal yang sama akan diperbarui.'].filter(Boolean).join('\n')))return
    await simpan(data)
    info.value=data.length+' baris tersimpan di Supabase. '+warning
    await load()
    terbaru(data)
  })
}
function ekspor(){
  if(!filtered.value.length||!confirm('Unduh '+filtered.value.length+' baris A–AB dengan NIK lengkap? Gunakan perangkat yang diizinkan.'))return
  run(async()=>{
    const bytes=await unduhBias(filtered.value)
    const url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}))
    const link=document.createElement('a')
    link.download='BIAS-'+year.value+'-'+String(month.value).padStart(2,'0')+'.xlsx'
    link.href=url;link.click()
    setTimeout(()=>URL.revokeObjectURL(url),30000)
  })
}
</script>
<template>
  <section class="bias">
    <FormBias ref="form" :rows="rows" @saved="tersimpan"/>
    <div class="head">
      <div><h2>Imunisasi BIAS</h2><p>Supabase · {{ rows.length }} baris tersimpan · Kolom A–AB</p></div>
      <div class="tools">
        <button type="button" class="primary-r" :disabled="busy" @click="form.buka()">+ Tambah data</button>
        <button type="button" :disabled="busy" @click="run(load)"><RefreshCw :size="16"/> Muat ulang</button>
        <button type="button" :disabled="busy" @click="file.click()"><Upload :size="16"/> Impor Excel</button>
        <input ref="file" hidden type="file" accept=".xlsx" @change="impor">
        <button type="button" class="primary-r" :disabled="busy||!filtered.length" @click="ekspor"><Download :size="16"/> Unduh tabel</button>
      </div>
    </div>
    <p v-if="busy" role="status">Memproses data BIAS…</p>
    <p v-if="info" role="status" class="ok">{{ info }}</p>
    <p v-if="error" role="alert">{{ error }}</p>
    <div class="filters-r">
      <h2>Rangkuman</h2>
      <label>Tahun<select v-model="year"><option v-for="y in years" :key="y" :value="y">{{ y }}</option></select></label>
      <label>Bulan<select v-model="month"><option v-for="(m,j) in bulan" :key="m" :value="j+1">{{ m }}</option></select></label>
      <PilihRekap label="Jenis imunisasi" v-model="antigen" :items="options"/>
      <label>Jenis pencatatan<select v-model="source"><option v-for="v in sources" :key="v">{{ v }}</option></select></label>
      <button type="button" @click="terbaru(rows)">Terbaru</button>
    </div>
    <div class="stats-r" aria-live="polite">
      <article v-for="(title,key) in {n:'Angka capaian total',s:'Anak sekolah',t:'Anak tidak sekolah'}" :key="key">
        <div>{{ title }}</div>
        <strong>{{ current.n?current[key].toLocaleString('id-ID'):'—' }} <small>Anak</small></strong>
        <p>{{ antigen }}</p>
      </article>
    </div>
    <p v-if="current.u">{{ current.u }} anak memiliki status sekolah kosong atau berbeda antarcatatan. Anak tersebut hanya dihitung dalam total.</p>
    <p v-else>Jumlah anak unik berdasarkan tanggal imunisasi (T) dan status sekolah (Y). Tanda — berarti belum ada catatan yang cocok.</p>
    <h3>Tren capaian per bulan · {{ year }}</h3>
    <p>{{ antigen }} · {{ source }} · Pilih bulan untuk melihat rincian.</p>
    <div class="scroll-r"><div class="bars-r">
      <button v-for="(v,j) in series" :key="j" type="button" :aria-label="bulan[j]+' '+v.n" :aria-current="month===j+1?'true':undefined" @click="month=j+1">
        <span>{{ v.n||'—' }}</span><i :style="{height:(v.n?Math.max(2,125*v.n/max):0)+'px'}"></i>{{ bulan[j].slice(0,3) }}
      </button>
    </div></div>
    <div class="tools cari"><div><h3>Data individu BIAS</h3><p>{{ filtered.length }} baris · {{ bulan[month-1] }} {{ year }}</p></div>
      <input v-model="search" type="search" placeholder="Cari nama, NIK, sekolah atau desa" aria-label="Cari data BIAS">
      <select v-model="rwFilter" aria-label="Filter RW">
        <option value="">Semua RW</option>
        <option v-for="v in daftarRW" :key="v" :value="v">RW {{ v }}</option>
      </select>
      <select v-model="rtFilter" aria-label="Filter RT">
        <option value="">Semua RT</option>
        <option v-for="v in daftarRT" :key="v" :value="v">RT {{ v }}</option>
      </select>
      <div class="kalender-bias">
        <input type="date" aria-label="Tanggal imunisasi" title="Pilih tanggal imunisasi"
          :value="tanggalFilter" @click="bukaKalender" @input="pilihTanggal">
        <button v-if="tanggalFilter" type="button" aria-label="Hapus filter tanggal"
          title="Hapus filter tanggal" @click="tanggalFilter=''">×</button>
      </div>
      <label><input type="checkbox" v-model="mask"> Samarkan NIK</label>
    </div>
    <p v-if="aksi" role="status" class="ok">{{ aksi }}</p>
    <p v-if="error" role="alert">{{ error }}</p>
    <div class="grid" role="region" tabindex="0" aria-label="Tabel BIAS A–AB">
      <table><thead><tr><th v-for="c in kolom" :key="c.key"><small>{{ c.huruf }}</small>{{ c.label }}</th></tr></thead>
      <tbody><tr v-for="r in visible" :key="JSON.stringify([r.nik_anak,r.nama_antigen,r.tanggal_imunisasi])">
        <td v-for="c in kolom" :key="c.key">{{ isi(r,c) }}
          <div v-if="c.huruf==='B'" class="aksi">
            <button type="button" :disabled="busy" @click="aksi='';form.buka(r)">Update</button>
            <button class="hapus" type="button" :disabled="busy" @click="hapus(r)">Hapus</button>
          </div>
        </td>
      </tr></tbody></table>
    </div>
    <p v-if="!busy&&!error&&!filtered.length">{{ rows.length?'Tidak ada baris yang cocok. Periksa filter atau klik Terbaru.':'Pilih Impor Excel untuk memuat data individu capaian BIAS.' }}</p>
    <div class="tools foot">Halaman {{ page }} dari {{ pages }}
      <button type="button" :disabled="page===1" @click="page--">Sebelumnya</button>
      <button type="button" :disabled="page===pages" @click="page++">Berikutnya</button>
    </div>
  </section>
</template>
<style scoped>
.bias nav,.tools,.head,.filters-r,.hint{display:flex;gap:9px;align-items:center;flex-wrap:wrap}
.bias nav{margin:20px 0 30px}
.bias button,.bias select{font:inherit;color:#243f4b;padding:9px 14px;border:1px solid #ccd9df;border-radius:8px;background:white;cursor:pointer;display:inline-flex;align-items:center;gap:7px;min-height:40px}
.bias button:hover{background:#e6f8f7}
.bias button[aria-pressed=true],.bias .primary-r{background:#008c84;border-color:#008c84;color:white}
.bias button:disabled{opacity:.52;cursor:default}
.head{justify-content:space-between;padding-bottom:18px;border-bottom:1px solid #e0e7eb}
.bias details{margin-top:13px}.bias summary{cursor:pointer;color:#00766f;font-size:13px;font-weight:600}
.bias [role=alert]{color:#ab2633}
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
.bias .hint{margin-top:15px;font-size:12px;flex-wrap:nowrap}.hint svg{flex:none}
.scroll-r{overflow-x:auto;padding:4px 1px 8px;margin-top:12px}
.bars-r{display:flex;gap:4px;min-width:630px;background:repeating-linear-gradient(to top,#edf3f4 0 1px,transparent 1px 42px)}
.bars-r button{background:transparent;flex:1;flex-direction:column;justify-content:end;height:193px;font-size:12px;padding:5px 0;border:none;color:#526d74}
.bars-r i{background:#72d1c4;width:58%;border-radius:5px 5px 0 0}
.bars-r [aria-current]{background:#ebfaf8;color:#00655f;font-weight:700}.bars-r [aria-current] i{background:#008c84}
.bias table{width:100%;border-collapse:collapse;font-size:13px}.bias th,.bias td{text-align:left;padding:10px;border-bottom:1px solid #e3ebed}.bias th{background:#edf8f7}
@container(max-width:880px){.filters-r h2{width:100%}.stats-r{grid-auto-flow:row;grid-template-columns:repeat(2,minmax(0,1fr))}.stats-r article:last-child:nth-child(odd){grid-column:1/-1}}
@container(max-width:560px){.filters-r :deep(.pick),.filters-r :deep(.pick + .pick),.filters-r label:last-child{flex-basis:100%;max-width:none}.bias button{padding:8px 10px}.stats-r{gap:8px}.stats-r article{padding:14px 9px}.stats-r small{font-size:13px}.bias nav{gap:5px}.bars-r button{padding:0}}

.bias{container-type:inline-size;min-width:0}.bias *{box-sizing:border-box}.bias h2,.bias h3{margin:0;color:#173a37}.bias h2{font-size:23px}.bias h3{margin-top:22px}.bias p{font-size:13px;color:#536e74;margin:7px 0}.bias p.ok{color:#006654}.bias p[role=alert]{color:#ae2525}.bias .cari{margin:24px 0 12px}.cari h3{margin:0}.cari>div{margin-right:auto}.cari input[type=search]{width:275px;max-width:100%;padding:11px;border:1px solid #c9dcd9;border-radius:8px}.bias .foot{justify-content:flex-end;margin:14px 0}.bias .filters-r label:last-of-type{flex-basis:185px;max-width:230px}
.bias .grid{overflow:auto;max-height:510px;border:1px solid #dbe7e5;border-radius:12px}
.bias .grid table{width:max-content;border-collapse:separate;border-spacing:0}
.bias .grid :is(th,td){width:182px;max-width:182px;padding:12px 14px;background:white;border-right:1px solid #e4eeed;white-space:normal;overflow-wrap:anywhere;text-align:left}
.bias .grid th{position:sticky;top:0;z-index:2;background:#e6f5f2;color:#134c43}
.grid th small{display:block;color:#47867f;margin-bottom:5px}.bias .grid tr:hover td{background:#f0faf7}
@container(min-width:650px){.bias .grid :is(th,td):nth-child(-n+2){position:sticky;left:0;z-index:1}.bias .grid :is(th,td):nth-child(2){left:182px}.bias .grid th:nth-child(-n+2){z-index:3}}
.bias .aksi{display:flex;gap:5px;flex-wrap:wrap;margin-top:8px}
.bias .aksi button{font-size:12px;min-height:34px;padding:6px 9px;color:#006e61;background:#f3fbf9;border-color:#badfd6}
.bias .aksi .hapus{color:#a32a34;background:#fff6f5;border-color:#ecc4c7}
.bias .aksi button:hover{border-color:currentColor}
.bias .cari{font-size:13px}
.bias .cari input[type=search]{flex:1 1 200px;min-width:0;max-width:310px;font:inherit;height:40px}
.bias .cari select{padding:8px;width:106px}
.bias .cari .kalender-bias{display:flex;align-items:center;border:1px solid #ccd9df;background:white;border-radius:8px;margin:0;height:40px}
.kalender-bias input{border:0;background:transparent;font:inherit;color:#243f4b;cursor:pointer;padding:0 10px;height:100%;width:148px}
.kalender-bias input::-webkit-calendar-picker-indicator{cursor:pointer}
.bias .kalender-bias button{border:0;font-size:20px;min-height:34px;padding:0 9px;color:#00776c}
.kalender-bias:focus-within{outline:2px solid #008c84}
@container(max-width:970px){.cari>div{flex-basis:100%}}
@container(max-width:510px){.bias .cari input[type=search]{flex-basis:100%;max-width:none}.bias .cari select{flex:1}}
</style>
