<script setup>
import {computed,ref,shallowRef,onMounted,watch} from 'vue'
import {Upload,Download,RefreshCw} from 'lucide-vue-next'
import {kolom} from './kolomKohort.mjs'
import RadarBayi from './RadarBayi.vue'
import {bacaKohort,vaksin,dasar,kunci} from './kohort.mjs'
import {ambil,simpan} from './simpanRutin'
import {unduh} from './berkasRekap'
import {bulan} from './rekap.mjs'
const rows=shallowRef([]),input=ref(),busy=ref(false),error=ref(''),info=ref('')
const query=ref(''),page=ref(1),mask=ref(true),tahun=ref(''),bln=ref(''),jenis=ref(''),asal=ref('')
const lokal=shallowRef(null),excel=ref()
const aktif=computed(()=>lokal.value??rows.value)
const daftar=computed(()=>lokal.value?vaksin:dasar)
const belum=computed(()=>jenis.value!==''&&!daftar.value.includes(jenis.value))
const pilihan=computed(()=>jenis.value?[jenis.value]:daftar.value)
const tanggal=nama=>kunci(nama)[0]
const sumber=nama=>kunci(nama)[1]
const years=computed(()=>[...new Set(aktif.value.flatMap(r=>daftar.value.map(n=>r[tanggal(n)]?.slice(0,4))).filter(Boolean))].sort().reverse())
const sources=computed(()=>[...new Set(aktif.value.flatMap(r=>daftar.value.map(n=>r[sumber(n)])).filter(Boolean))].sort())
const dicari=computed(()=>aktif.value.filter(r=>[r.nik_anak,r.nama_anak,r.kelurahan_atau_desa].some(s=>s?.toLowerCase().includes(query.value.trim().toLowerCase()))))
function cocok(r,n,m=bln.value){
  const t=r[tanggal(n)]
  return t&&(!tahun.value||t.slice(0,4)===tahun.value)&&(!m||+t.slice(5,7)===m)&&(!asal.value||r[sumber(n)]===asal.value)
}
const hasil=computed(()=>belum.value?[]:dicari.value.filter(r=>
  (!jenis.value&&!tahun.value&&!bln.value&&!asal.value)||pilihan.value.some(n=>cocok(r,n))))
const pages=computed(()=>Math.max(1,Math.ceil(hasil.value.length/10)))
const visible=computed(()=>hasil.value.slice((page.value-1)*10,page.value*10))
watch(hasil,()=>page.value=1)
const seri=computed(()=>{
  const nama=jenis.value?[jenis.value]:dasar
  return nama.map(n=>{
    const nilai=Array(12).fill(0)
    for(const r of dicari.value)if(cocok(r,n,0))nilai[+r[tanggal(n)].slice(5,7)-1]++
    return {nama:n,nilai}
  })
})
const kartu=computed(()=>jenis.value?[{nama:jenis.value,n:hasil.value.length}]:
  [{nama:'Total anak',n:hasil.value.length},...seri.value.map(s=>({nama:s.nama,n:bln.value?s.nilai[bln.value-1]:s.nilai.reduce((a,b)=>a+b,0)}))])
function lihat(e){
  const f=e.target.files[0]
  e.target.value=''
  if(!f)return
  run(async()=>{
    const data=await bacaKohort(f,true)
    lokal.value=data
    asal.value=tahun.value=bln.value=''
  })
}
function kembali(){lokal.value=null;reset();run(load)}
function reset(){query.value=tahun.value=bln.value=jenis.value=asal.value=''}
function isi(r,c){
  const v=r[c.key]
  return !v?'—':mask.value&&c.key.startsWith('nik')?'•••• '+v.slice(-4):v
}
async function run(fn){
  busy.value=true;error.value='';info.value=''
  try{await fn()}catch(e){error.value=e.message||'Proses gagal. Periksa koneksi.'}finally{busy.value=false}
}
async function load(){rows.value=await ambil(true)}
onMounted(()=>run(load))
function impor(e){
  const file=e.target.files[0]
  e.target.value=''
  if(!file)return
  run(async()=>{
    const data=await bacaKohort(file)
    if(!confirm('Simpan '+data.length+' baris A–AG ke Supabase? ID yang sama akan diperbarui. Sel kosong tidak menghapus nilai lama.'))return
    await simpan(data,true)
    info.value=data.length+' baris berhasil disimpan di Supabase.'
    reset()
    await load()
  })
}
function ekspor(){
  if(!confirm('Unduh '+hasil.value.length+' baris dengan NIK lengkap? Simpan hanya di perangkat yang diizinkan.'))return
  run(()=>unduh('Kohort-Bayi',kolom.map(c=>c.label),hasil.value.map(r=>kolom.map(c=>r[c.key]))))
}
</script>
<template>
<section class="kb">
  <div class="bar">
    <div><h2>Imunisasi Bayi</h2><p>{{ lokal?'Analisis Excel lokal · Tidak disimpan':'Kohort individu · Supabase · Kolom A–AG' }}</p></div>
    <div class="actions">
      <input type="file" ref="input" hidden accept=".xlsx" @change="impor">
      <input type="file" ref="excel" hidden accept=".xlsx" @change="lihat">
      <button type="button" :disabled="busy" @click="excel.click()">Analisis Excel lengkap</button>
      <button v-if="lokal" type="button" :disabled="busy" @click="kembali">Kembali ke Supabase</button>
      <button v-else type="button" :disabled="busy" @click="run(load)"><RefreshCw :size="15"/> Muat ulang</button>
      <button type="button" :disabled="busy" v-if="!lokal" @click="input.click()"><Upload :size="16"/> Impor Excel</button>
      <button class="green" type="button" :disabled="busy||!hasil.length" @click="ekspor"><Download :size="16"/> Unduh tabel</button>
    </div>
  </div>
  <p v-if="busy" role="status">Memproses data…</p>
  <p v-if="info" role="status" class="done">{{ info }}</p>
  <p v-if="error" role="alert">{{ error }}</p>
  <div class="filters">
    <label>Tahun<select v-model="tahun"><option value="">Semua</option><option v-for="y in years" :key="y">{{ y }}</option></select></label>
    <label>Bulan<select v-model="bln"><option value="">Semua</option><option v-for="(m,j) in bulan" :key="m" :value="j+1">{{ m }}</option></select></label>
    <label>Jenis imunisasi<select v-model="jenis"><option value="">Semua</option><option v-for="v in vaksin" :key="v" :value="v">{{ v }}</option></select></label>
    <label>Sumber pencatatan<select v-model="asal"><option value="">Semua</option><option v-for="a in sources" :key="a">{{ a }}</option></select></label>
    <button type="button" @click="reset">Atur ulang</button>
  </div>
  <p v-if="belum" class="notice" role="status">Data {{ jenis }} berada di luar kolom A–AG. Klik <b>Analisis Excel lengkap</b> dan pilih file kohort asli A–FU untuk melihat diagram tanpa mengunggah data.</p>
  <template v-else>
    <div class="summary">
      <article v-for="c in kartu" :key="c.nama">{{ c.nama }}<strong>{{ (busy||error)&&!aktif.length?'—':c.n }}</strong></article>
    </div>
    <p v-if="!jenis">Diagram membandingkan tiga jenis A–AG. Pilih satu jenis untuk melihat tren khusus. HB - 1 menggunakan kolom HB0.</p>
    <p v-if="lokal" class="notice">Analisis lokal memakai file yang dipilih. Tabel dan unduhan tetap A–AG. Data lokal hilang saat keluar dari tab Bayi.</p>
    <RadarBayi v-if="aktif.length" :seri="seri" :periode="tahun" :pilih="bln" @bulan="bln=$event"/>
  </template>
  <div v-if="!belum">
  <div class="bar second">
    <h3>Data individu kohort bayi</h3>
    <input type="search" v-model="query" placeholder="Cari nama, NIK, atau kelurahan" aria-label="Cari data bayi">
    <label><input type="checkbox" v-model="mask"> Samarkan NIK</label>
  </div>
  <div class="grid" role="region" aria-label="Tabel kohort bayi" tabindex="0">
    <table><thead><tr><th v-for="c in kolom" :key="c.key"><small>{{ c.huruf }}</small>{{ c.label }}</th></tr></thead>
    <tbody><tr v-for="r in visible" :key="r.nik_anak"><td v-for="c in kolom" :key="c.key">{{ isi(r,c) }}</td></tr></tbody></table>
  </div>
  <p v-if="!hasil.length&&!busy&&!error&&!belum">{{ aktif.length?'Tidak ada data yang cocok.':'Belum ada data. Impor file kohort bayi .xlsx.' }}</p>
  <div class="bar foot"><span>{{ hasil.length }} anak · Halaman {{ page }} dari {{ pages }}</span>
    <div class="actions"><button type="button" :disabled="page===1" @click="page--">Sebelumnya</button><button type="button" :disabled="page>=pages" @click="page++">Berikutnya</button></div>
  </div>
</div>
</section>
</template>
<style scoped>
.kb .notice{background:#edf8f6;border-radius:10px;padding:15px;color:#155854}.kb button,.kb select{border:1px solid #c9dcd8;border-radius:8px;background:white;color:#23433e;min-height:42px;padding:8px 12px;display:inline-flex;align-items:center;gap:6px;font:inherit;cursor:pointer}.kb button:disabled{opacity:.55;cursor:default}.kb .filters label:nth-child(3){flex-grow:2;flex-basis:230px}.kb h2,.kb h3{margin:0}.kb p{font-size:13px;color:#516d6c}.kb p[role=alert]{color:#ac2338}.kb button:hover:not(:disabled){border-color:#00867f}
.kb{min-width:0;max-width:100%}.bar,.actions,.filters{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.bar{justify-content:space-between}.kb .green{background:#00877d;color:white}.filters{margin:22px 0 16px;align-items:end;border-top:1px solid #dfebea;padding-top:18px}.filters label{flex:1 1 135px;font-size:13px;font-weight:600;min-width:0}.filters select{width:100%;margin-top:6px}.summary{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(145px,100%),1fr));gap:12px}.summary article{padding:16px;border:1px solid #deebe9;box-shadow:0 2px 5px #1436380b;border-radius:12px;color:#44615f}.summary strong{display:block;font-size:30px;color:#10493e}.second{margin:24px 0 14px}.kb .second h3{margin:0 auto 0 0}.kb input[type=search]{width:265px;max-width:100%;padding:11px;border:1px solid #ccd9df;border-radius:8px}.grid{max-height:500px;overflow:auto;border:1px solid #dbe7e5;border-radius:10px}.kb .grid table{border-collapse:separate;border-spacing:0;width:max-content}.kb .grid :is(td,th){width:182px;max-width:182px;white-space:normal;overflow-wrap:anywhere;padding:11px 14px;border-right:1px solid #e4eeed;background:white}.kb .grid th{background:#e6f5f2;color:#124d47;position:sticky;top:0;z-index:2}.grid small{display:block;color:#43847c;margin-bottom:4px}.grid tr:hover td{background:#f0faf7}.foot{margin-top:14px;font-size:13px}.kb .done{color:#007463}
@container(min-width:650px){.kb .grid :is(th,td):nth-child(-n+2){position:sticky;left:0;z-index:1}.kb .grid :is(th,td):nth-child(2){left:182px}.kb .grid th:nth-child(-n+2){z-index:3}}
</style>
