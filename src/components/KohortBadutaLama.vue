<script setup>
import {computed,ref,shallowRef,onMounted,watch} from 'vue'
import {RefreshCw} from 'lucide-vue-next'
import {kolom,layanan} from './kolomBadutaLama.mjs'
import {bacaKohort} from './badutaLama.mjs'
import {ambil,simpan} from './simpanBadutaLama'
import {unduhBaduta} from './badutaLama.mjs'
import {bulan} from './rekap.mjs'
const rows=shallowRef([]),input=ref(),busy=ref(false),error=ref(''),info=ref('')
const query=ref(''),page=ref(1),mask=ref(true),tahun=ref(''),bln=ref(''),wilayah=ref('')
const years=computed(()=>[...new Set(rows.value.map(r=>r.tanggal_lahir_anak.slice(0,4)))].sort().reverse())
const areas=computed(()=>[...new Set(rows.value.map(r=>r.kelurahan_atau_desa).filter(Boolean))].sort())
const dicari=computed(()=>{
  const q=query.value.trim().toLowerCase()
  return rows.value.filter(r=>(!tahun.value||r.tanggal_lahir_anak.startsWith(tahun.value))&&
    (!wilayah.value||r.kelurahan_atau_desa===wilayah.value)&&
    [r.nik_anak,r.nama_anak,r.kelurahan_atau_desa].some(s=>s?.toLowerCase().includes(q)))
})
const hasil=computed(()=>dicari.value.filter(r=>!bln.value||+r.tanggal_lahir_anak.slice(5,7)===bln.value))
const pages=computed(()=>Math.max(1,Math.ceil(hasil.value.length/10)))
const visible=computed(()=>hasil.value.slice((page.value-1)*10,page.value*10))
watch(hasil,()=>page.value=1)
function reset(){query.value=tahun.value=bln.value=wilayah.value=''}
function isi(r,c){
  const v=r[c.key]
  return !v?'—':mask.value&&c.key.startsWith('nik')?'•••• '+v.slice(-4):v
}
async function run(fn){
  busy.value=true;error.value='';info.value=''
  try{await fn()}catch(e){error.value=e.message||'Proses gagal. Periksa koneksi.'}finally{busy.value=false}
}
async function load(){rows.value=await ambil()}
onMounted(()=>run(load))
const panel=ref(null)
function tampilkan(){panel.value?.scrollIntoView({block:'start',behavior:'smooth'})}
function pilih(){input.value.click()}
defineExpose({pilih,ekspor,tampilkan,rows,hasil,busy,error,info})
function impor(e){
  const file=e.target.files[0]
  e.target.value=''
  if(!file)return
  run(async()=>{
    const data=await bacaKohort(file)
    if(!confirm('Pastikan ini data Baduta. Simpan '+data.length+' baris identitas dan '+data.reduce((n,r)=>n+layanan.filter(c=>r[c.key]).length,0)+' tanggal imunisasi ke Supabase? ID yang sama akan diperbarui. Sel kosong tidak menghapus nilai lama.'))return
    await simpan(data)
    info.value=data.length+' baris berhasil disimpan di Supabase.'
    reset()
    await load()
    const tersimpan=new Map(rows.value.map(r=>[r.nik_anak,r]))
    if(data.some(r=>layanan.some(c=>r[c.key]&&tersimpan.get(r.nik_anak)?.[c.key]!==r[c.key]))){
      info.value=''
      throw Error('Tanggal belum cocok setelah dimuat ulang. Periksa 04_tanggal_baduta.sql.')
    }
    tampilkan()
  })
}
function ekspor(){
  if(!confirm('Unduh '+hasil.value.length+' baris dengan NIK lengkap? Simpan hanya di perangkat yang diizinkan.'))return
  run(async()=>{
    const url=URL.createObjectURL(new Blob([await unduhBaduta(hasil.value)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}))
    const a=document.createElement('a')
    a.href=url
    a.download='Kohort-Baduta.xlsx'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(url),30000)
  })
}
</script>
<template>
<section ref="panel" class="kb" style="scroll-margin-top:105px">
  <div class="bar">
    <div><h2>Data individu kohort Baduta</h2><p>{{ rows.length }} anak tersimpan · 19 kolom · Supabase</p></div>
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
    <strong>{{ hasil.length }} anak sesuai filter</strong>
    <input type="search" v-model="query" placeholder="Cari nama, NIK, atau kelurahan" aria-label="Cari data Baduta">
    <label><input type="checkbox" v-model="mask"> Samarkan NIK</label>
  </div>
  <div class="grid" role="region" aria-label="Tabel kohort Baduta" tabindex="0">
    <table><thead><tr><th v-for="c in kolom" :key="c.key"><small>{{ c.huruf }}</small>{{ c.label }}</th></tr></thead>
    <tbody><tr v-for="r in visible" :key="r.nik_anak"><td v-for="c in kolom" :key="c.key">{{ isi(r,c) }}</td></tr></tbody></table>
  </div>
  <p v-if="!hasil.length&&!busy&&!error">{{ rows.length?'Tidak ada data yang cocok.':'Belum ada data. Impor file kohort Baduta .xlsx.' }}</p>
  <div class="bar foot"><span>{{ hasil.length }} anak · Halaman {{ page }} dari {{ pages }}</span>
    <div class="actions"><button type="button" :disabled="page===1" @click="page--">Sebelumnya</button><button type="button" :disabled="page>=pages" @click="page++">Berikutnya</button></div>
  </div>
</section>
</template>
<style scoped>
.kb .notice{background:#edf8f6;border-radius:10px;padding:15px;color:#155854}.kb button,.kb select{border:1px solid #c9dcd8;border-radius:8px;background:white;color:#23433e;min-height:42px;padding:8px 12px;display:inline-flex;align-items:center;gap:6px;font:inherit;cursor:pointer}.kb button:disabled{opacity:.55;cursor:default}.kb .filters label:nth-child(3){flex-grow:2;flex-basis:230px}.kb h2,.kb h3{margin:0}.kb p{font-size:13px;color:#516d6c}.kb p[role=alert]{color:#ac2338}.kb button:hover:not(:disabled){border-color:#00867f}
.kb{margin-top:28px;padding-top:24px;border-top:1px solid #dce9e7;min-width:0;max-width:100%}.bar,.actions,.filters{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.bar{justify-content:space-between}.kb .green{background:#00877d;color:white}.filters{margin:22px 0 16px;align-items:end;border-top:1px solid #dfebea;padding-top:18px}.filters label{flex:1 1 135px;font-size:13px;font-weight:600;min-width:0}.filters select{width:100%;margin-top:6px}.second{margin:24px 0 14px}.kb .second h3{margin:0 auto 0 0}.kb input[type=search]{width:265px;max-width:100%;padding:11px;border:1px solid #ccd9df;border-radius:8px}.grid{max-height:500px;overflow:auto;border:1px solid #dbe7e5;border-radius:10px}.kb .grid table{border-collapse:separate;border-spacing:0;width:max-content}.kb .grid :is(td,th){width:182px;max-width:182px;white-space:normal;overflow-wrap:anywhere;padding:11px 14px;border-right:1px solid #e4eeed;background:white}.kb .grid th{background:#e6f5f2;color:#124d47;position:sticky;top:0;z-index:2}.grid small{display:block;color:#43847c;margin-bottom:4px}.grid tr:hover td{background:#f0faf7}.foot{margin-top:14px;font-size:13px}.kb .done{color:#007463}
@container(min-width:650px){.kb .grid :is(th,td):nth-child(-n+2){position:sticky;left:0;z-index:1}.kb .grid :is(th,td):nth-child(2){left:182px}.kb .grid th:nth-child(-n+2){z-index:3}}
</style>