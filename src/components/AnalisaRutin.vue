<script setup>
import { computed,ref,shallowRef,watch } from 'vue'
import { Download,Upload,Info } from 'lucide-vue-next'
import PilihRekap from './PilihRekap.vue'
import { jenis,bulan,hamil,ringkas } from './rekap.mjs'
import { baca,unduh } from './berkasRekap.js'

import KohortBaduta from './KohortBaduta.vue'
import RadarBaduta from './RadarBaduta.vue'
import CapaianBias from './CapaianBias.vue'
import CapaianWus from './CapaianWus.vue'
const biasRef=ref(null), wusRef=ref(null)
import KohortBayi from './KohortBayi.vue'
import {ambil,simpan} from './simpanRutin'
import KohortBadutaLama from './KohortBadutaLama.vue'
import {layanan} from './kolomBadutaLama.mjs'
const lama=ref(false)
const normal=v=>String(v).toUpperCase().replace(/[^A-Z0-9]/g,'')
function periode(row){
  const label=jenis.Baduta.find(n=>normal(n)===normal(row.nama_antigen))
  if(label)pilihan.value.Baduta=label
  year.value=Number(row.tanggal_imunisasi.slice(0,4))
  month.value=Number(row.tanggal_imunisasi.slice(5,7))
  pencatatan.value='Semua'
}
watch(lama,()=>{pencatatan.value='Semua';edit.value=null;pesan.value=''})
const kohort=ref(null)
const semuaTanggal=computed(()=>kohort.value?.rows??[])
const tahunTanggal=computed(()=>!lama.value?semuaTanggal.value.map(r=>Number(r.tanggal_imunisasi?.slice(0,4))).filter(Boolean):semuaTanggal.value.flatMap(r=>layanan.map(c=>Number(r[c.key]?.slice(0,4))).filter(Boolean)))
const bulanan=computed(()=>{
  const key=layanan.find(c=>c.indikator===item.value)?.key
  const hasil=Array(12).fill(0)
  if(group.value==='Baduta'&&!lama.value){
    const sets=hasil.map(()=>new Set())
    for(const r of semuaTanggal.value){
      if(normal(r.nama_antigen)!==normal(item.value))continue
      if(pencatatan.value!=='Semua'&&r.sumber_pencatatan_imunisasi!==pencatatan.value)continue
      const t=r.tanggal_imunisasi
      if(t&&+t.slice(0,4)===year.value)sets[+t.slice(5,7)-1].add(r.nik_anak)
    }
    return sets.map(s=>s.size)
  }
  if(group.value==='Baduta'&&key&&pencatatan.value==='Semua'){
    for(const r of semuaTanggal.value){
      const t=r[key]
      if(t&&+t.slice(0,4)===year.value)hasil[+t.slice(5,7)-1]++
    }
  }
  return hasil
})
const otomatis=computed(()=>bulanan.value[month.value-1]||null)
const now=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Jakarta'})
const group=ref('Bayi'), year=ref(+now.slice(0,4)), month=ref(+now.slice(5,7))
const pilihan=ref({Bayi:jenis.Bayi[2],Baduta:jenis.Baduta[1],BIAS:jenis.BIAS[4],WUS:'T2+'})
const item=computed(()=>pilihan.value[group.value])
const status=ref(hamil[0]), pencatatan=ref('Semua')
const data=shallowRef([]), file=ref(), busy=ref(false), error=ref('')
const sumber=ref('Supabase')
watch(group,g=>{
  pencatatan.value='Semua'
  if(busy.value)return
  sumber.value='Supabase'; waktu.value=''; data.value=[]
  if(!['Bayi','BIAS','WUS'].includes(g)&&!busy.value)segarkan()
})
const waktu=ref('')
const tahun=computed(()=>Array.from(new Set([year.value,...tahunTanggal.value,...Array.from({length:11},(_,j)=>+now.slice(0,4)-j),...data.value.map(x=>x.y)])).sort((a,b)=>b-a))
const catatan=computed(()=>Array.from(new Set(['Semua',...data.value.filter(x=>x.g===group.value).map(x=>x.p),...semuaTanggal.value.map(x=>x.sumber_pencatatan_imunisasi).filter(Boolean)])))
const k=computed(()=>group.value==='WUS'?hamil.indexOf(status.value):0)
const seri=computed(()=>{
  const rows=data.value.filter(x=>x.y===year.value&&x.g===group.value&&x.p===pencatatan.value)
  return bulan.map((name,j)=>{
    const cards=ringkas(rows.filter(x=>x.m===j+1),group.value,item.value,k.value)
    if(group.value==='Baduta'&&bulanan.value[j]){
      cards[0]={label:'Angka capaian',value:bulanan.value[j],note:'Tanggal layanan · '+item.value}
    }
    return {name,cards,value:cards[k.value?1:0].value}
  })
})
const cards=computed(()=>seri.value[month.value-1].cards)
const edit=ref(null), pesan=ref(''), siap=ref(false)
const cocokRekap=(x,t)=>x.g===t.g&&x.y===t.y&&x.m===t.m&&x.i===t.i&&x.p===t.p
const target=computed(()=>({g:group.value,y:year.value,m:month.value,i:item.value,p:pencatatan.value}))
const langsung=computed(()=>data.value.find(x=>cocokRekap(x,target.value)))
watch(target,()=>{edit.value=null;pesan.value=''})
function bukaRekap(){
  const row=langsung.value
  edit.value={...target.value,n:row?.n??otomatis.value??'',d:row?.d??'',r:row?.r??''}
  pesan.value=''
}
function segarkan(){
  return proses(async()=>{
    siap.value=false
    pesan.value=''
    data.value=await ambil(false)
    siap.value=true
  })
}
function simpanBaduta(){
  const draft=edit.value
  if(!draft||busy.value||!siap.value)return
  const row={...draft}
  for(const key of ['n','d','r']){
    if(row[key]===''&&key!=='n'){row[key]=null;continue}
    if(!Number.isInteger(row[key])||row[key]<0||row[key]>2147483647){
      pesan.value='Isi capaian dan gunakan bilangan bulat mulai dari nol.'
      return
    }
  }
  if(langsung.value&&!confirm('Perbarui rekap bulan ini? Kolom drop out yang dikosongkan akan ditandai belum tersedia.'))return
  pesan.value=''
  return proses(async()=>{
    await simpan([row],false)
    siap.value=false
    data.value=await ambil(false)
    siap.value=true
    const saved=data.value.find(x=>cocokRekap(x,row))
    if(!saved||['n','d','r'].some(k=>saved[k]!==row[k]))throw Error('Nilai belum terkonfirmasi. Muat ulang rekap.')
    edit.value=null
    if(cocokRekap(row,target.value))pesan.value='Rekap tersimpan di Supabase.'
  })
}
const max=computed(()=>Math.max(1,...seri.value.map(x=>x.value??0)))
const fmt=n=>n==null?'—':n.toLocaleString('id-ID')
const unit=computed(()=>group.value==='WUS'?'Orang':'Anak')
async function proses(fn){
  error.value=''
  busy.value=true
  try { await fn() } catch(e) { error.value=e.message||'Gagal memproses berkas.' }
  finally { busy.value=false }
}
async function impor(event){
  const f=event.target.files[0]
  event.target.value=''
  if(!f)return
  await proses(async()=>{
    const rows=await baca(f)
    if(rows.some(x=>x.g==='Bayi'))throw Error('Gunakan tab Bayi untuk file kohort individu. Pisahkan rekap kelompok lainnya.')
    if(!confirm('Simpan '+rows.length+' baris rekap ke Supabase? Rekap dengan kunci sama akan diperbarui.'))return
    await simpan(rows,false)
    const subset=rows.filter(x=>x.g===group.value)
    const first=(subset.length?subset:rows).slice().sort((a,b)=>b.y-a.y||b.m-a.m)[0]
    data.value=await ambil(false)
    group.value=first.g
    year.value=first.y
    month.value=first.m
    pencatatan.value=first.p
    if(!rows.some(x=>x.y===first.y&&x.m===first.m&&x.g===first.g&&x.p===first.p&&x.i===item.value)) pilihan.value[first.g]=first.i
    sumber.value='Supabase · '+rows.length+' baris tersimpan'
    waktu.value=new Date().toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})+' WIB'
  })
}
function ekspor(){
  const g=group.value
  const header=['Kelompok','Tahun','Bulan','Indikator','Pencatatan',...cards.value.map(c=>c.label+' ('+c.note+')')]
  return proses(()=>unduh('Tren-'+g+'-'+year.value,header,seri.value.map(x=>[g,year.value,x.name,item.value,pencatatan.value,...x.cards.map(c=>c.value??null)])))
}
</script>
<template>
  <section class="rutin">
    <h1>Imunisasi Rutin: Dashboard Analisa</h1>
    <nav aria-label="Kelompok imunisasi">
      <button v-for="(_,g) in jenis" :key="g" type="button" :disabled="busy || kohort?.busy || biasRef?.busy || wusRef?.busy" :aria-pressed="group===g" @click="group=g">{{ g }}</button>
    </nav>
    <KohortBayi v-if="group==='Bayi'"/>
    <CapaianBias v-else-if="group==='BIAS'" ref="biasRef"/>
    <CapaianWus v-else-if="group==='WUS'" ref="wusRef"/>
    <template v-else>
    <div v-if="group==='Baduta'" class="tools" style="margin-bottom:16px">
      <button type="button" :disabled="busy||kohort?.busy" :aria-pressed="!lama" @click="lama=false">Capaian A–V</button>
      <button type="button" :disabled="busy||kohort?.busy" :aria-pressed="lama" @click="lama=true">Kohort lama</button>
    </div>
    <div v-if="group==='Baduta'" class="head">
      <div>
        <h2>Imunisasi Baduta</h2>
        <p>Supabase · {{ kohort?.rows.length ?? '—' }} baris · {{ lama?'Kohort lama':'Capaian A–V' }}</p>
      </div>
      <div class="tools">
        <button type="button" :disabled="!kohort || kohort.busy" @click="kohort.pilih()"><Upload :size="16"/>Impor Excel</button>
        <button class="primary-r" type="button" :disabled="!kohort?.hasil.length || kohort.busy" @click="kohort.ekspor()"><Download :size="16"/>Unduh tabel</button>
      </div>
    </div>
    <div v-else class="head">
      <div>
        <h2>Imunisasi {{ group }}</h2>
        <p>Sumber rekap: {{ sumber }}</p>
        <p v-if="waktu">Dimuat pada {{ waktu }}</p>
      </div>
      <div class="tools">
        <button type="button" :disabled="busy" @click="file.click()"><Upload :size="16"/>Impor Excel</button>
        <input ref="file" hidden type="file" accept=".xlsx" @change="impor">
        <button type="button" class="primary-r" :disabled="busy||!seri.some(x=>x.cards.some(c=>c.value!=null))" @click="ekspor"><Download :size="17"/>Unduh tabel</button>
      </div>
    </div>
    <p v-if="busy" role="status">Memproses berkas…</p>
    <p v-if="error" role="alert">{{ error }}</p>
    <div v-if="group==='Baduta'">
      <p v-if="kohort?.busy" role="status">Memproses data kohort…</p>
      <p v-if="kohort?.error" role="alert">{{ kohort.error }}</p>
      <p v-if="kohort?.info" role="status">{{ kohort.info }}</p>
      <button type="button" style="margin-top:10px" @click="kohort?.tampilkan()">Lihat tabel ↓</button>
    </div>
    <div class="filters-r">
      <h2>Rangkuman</h2>
      <label>Tahun<select v-model="year"><option v-for="t in tahun" :key="t" :value="t">{{ t }}</option></select></label>
      <label>Bulan<select v-model="month"><option v-for="(m,j) in bulan" :key="m" :value="j+1">{{ m }}</option></select></label>
      <PilihRekap :key="group" v-model="pilihan[group]" :label="group==='WUS'?'Status T':'Jenis imunisasi'" :items="jenis[group]"/>
      <PilihRekap v-if="group==='WUS'" v-model="status" label="Status kehamilan" :items="hamil"/>
      <label>Jenis pencatatan<select v-model="pencatatan"><option v-for="p in catatan" :key="p">{{ p }}</option></select></label>
    </div>
    <section v-if="group==='Baduta'" class="isian">
      <div class="tools">
        <div style="flex:1 1 230px">
          <b>{{ otomatis?'Capaian dihitung dari tanggal imunisasi':!siap?'Rekap belum dimuat':langsung?'Capaian dari rekap bulanan':'Belum ada data untuk filter ini' }}</b>
          <p><template v-if="!lama">Capaian menghitung anak unik sesuai antigen P, tanggal Q dan sumber V. Jika tidak ada yang cocok, rekap manual digunakan bila tersedia. Drop out memakai laporan bulanan.</template>
          <template v-else-if="pencatatan!=='Semua'">Pilih Semua untuk menghitung tanggal kohort. Pencatatan khusus memakai rekap manual.</template>
          <template v-else>P, V, AB dan AH dihitung per anak sesuai bulan dan jenis. Bila tidak ada tanggal yang cocok, kartu memakai rekap manual jika tersedia. Drop out mengikuti laporan bulanan.</template></p>
        </div>
        <button type="button" :disabled="busy" @click="edit=null;segarkan()">Muat ulang rekap</button>
        <button v-if="!edit" class="primary-r" type="button" :disabled="busy||!siap" @click="bukaRekap">{{ langsung?'Ubah rekap':'Isi rekap bulanan' }}</button>
      </div>
      <form v-if="edit" @submit.prevent="simpanBaduta">
        <h3>{{ bulan[edit.m-1] }} {{ edit.y }} · {{ edit.i }} · {{ edit.p }}</h3>
        <div class="angka">
          <label>Capaian rekap manual<input required type="number" min="0" step="1" max="2147483647" v-model.number="edit.n" :disabled="busy"></label>
          <label>Drop out DPT<input type="number" min="0" step="1" max="2147483647" v-model.number="edit.d" :disabled="busy"></label>
          <label>Drop out MR<input type="number" min="0" step="1" max="2147483647" v-model.number="edit.r" :disabled="busy"></label>
        </div>
        <p>Kosongkan drop out jika datanya belum ada. Isi 0 hanya bila laporan mencatat nol. Perubahan filter menutup formulir.</p>
        <div class="tools" style="margin-top:12px">
          <button class="primary-r" type="submit" :disabled="busy||!siap">Simpan rekap</button>
          <button type="button" :disabled="busy" @click="edit=null;pesan=''">Batal</button>
        </div>
      </form>
      <p v-if="pesan" role="status">{{ pesan }}</p>
    </section>
    <p v-if="group==='Baduta' && otomatis && langsung && langsung.n!==otomatis">Rekap manual mencatat {{ langsung.n }} anak. Kartu dan grafik menampilkan {{ otomatis }} anak dari data individu. Periksa kelengkapan tanggal.</p>
    <div class="stats-r"  aria-live="polite">
      <article v-for="c in cards" :key="c.label+c.note">
        <div>{{ c.label }}</div>
        <strong>{{ fmt(c.value) }} <small>{{ unit }}</small></strong>
        <p>{{ c.note }}</p>
      </article>
    </div>
    <p class="hint"><Info :size="15"/> Tanda — berarti data belum tersedia. Angka 0 berarti sudah tercatat nol.</p>
    <h3>Tren perbandingan cakupan per bulan</h3>
    <p>{{ item }} · {{ year }} · {{ group==='WUS'?status+' · ':'' }}{{ pencatatan }} · {{ unit }}</p>
    <RadarBaduta v-if="group==='Baduta'" :seri="[{nama:item,nilai:seri.map(s=>s.value)}]" :periode="String(year)" :pilih="month" @bulan="v=>month=v||month"/>
    <div v-else class="scroll-r">
      <div class="bars-r">
        <button v-for="(x,j) in seri" :key="x.name" type="button" :aria-label="x.name+' '+fmt(x.value)" :aria-current="j+1===month?'true':undefined" @click="month=j+1">
          <span>{{ fmt(x.value) }}</span>
          <i :style="{height:(x.value?Math.max(2,x.value/max*125):0)+'px'}"></i>
          {{ x.name.slice(0,3) }}
        </button>
      </div>
    </div>
    <details>
      <summary>Lihat tabel bulanan</summary>
      <div class="scroll-r"><table><thead><tr><th>Bulan</th><th v-for="c in cards" :key="c.label+c.note">{{ c.label }} · {{ c.note }}</th></tr></thead>
        <tbody><tr v-for="x in seri" :key="x.name"><td>{{ x.name }}</td><td v-for="c in x.cards" :key="c.label+c.note">{{ fmt(c.value) }}</td></tr></tbody>
      </table></div>
    </details>
    <component v-if="group==='Baduta'" :is="lama?KohortBadutaLama:KohortBaduta" ref="kohort" @periode="periode"/>
    </template>
  </section>
  <div v-show="group==='Bayi'"><slot/></div>
</template>
<style scoped>
.isian{margin:16px 0;padding:16px;border:1px solid #c9e6df;border-radius:12px;background:#f3fbf9}.isian .angka{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(150px,100%),1fr));gap:12px;margin-top:15px}.isian input{display:block;border:1px solid #bfd6d3;border-radius:8px;background:white;color:#193636;padding:10px;width:100%;margin-top:6px;font:inherit}.isian label{font-weight:600}.isian p[role=status]{color:#095853;font-weight:600}

.rutin{container-type:inline-size;min-width:0;background:white;padding:clamp(14px,2.3vw,32px);border:1px solid #e3eaed;border-radius:16px;color:#172e37;font:14px/1.5 system-ui,sans-serif;margin-bottom:20px;overflow-wrap:anywhere}
.rutin *{box-sizing:border-box}
.rutin h1,.rutin h2,.rutin h3{margin:0;letter-spacing:-.025em;line-height:1.25;color:#132d34}
.rutin h1{font-size:clamp(22px,3cqw,29px)}.rutin h2{font-size:23px}.rutin h3{font-size:19px;margin-top:26px}
.rutin p{color:#57707c;font-size:13px;margin:6px 0 0}
.rutin nav,.tools,.head,.filters-r,.hint{display:flex;gap:9px;align-items:center;flex-wrap:wrap}
.rutin nav{margin:20px 0 30px}
.rutin button,.rutin select{font:inherit;color:#243f4b;padding:9px 14px;border:1px solid #ccd9df;border-radius:8px;background:white;cursor:pointer;display:inline-flex;align-items:center;gap:7px;min-height:40px}
.rutin button:hover{background:#e6f8f7}
.rutin button[aria-pressed=true],.rutin .primary-r{background:#008c84;border-color:#008c84;color:white}
.rutin button:disabled{opacity:.52;cursor:default}
.head{justify-content:space-between;padding-bottom:18px;border-bottom:1px solid #e0e7eb}
.rutin details{margin-top:13px}.rutin summary{cursor:pointer;color:#00766f;font-size:13px;font-weight:600}
.rutin [role=alert]{color:#ab2633}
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
.rutin .hint{margin-top:15px;font-size:12px;flex-wrap:nowrap}.hint svg{flex:none}
.scroll-r{overflow-x:auto;padding:4px 1px 8px;margin-top:12px}
.bars-r{display:flex;gap:4px;min-width:630px;background:repeating-linear-gradient(to top,#edf3f4 0 1px,transparent 1px 42px)}
.bars-r button{background:transparent;flex:1;flex-direction:column;justify-content:end;height:193px;font-size:12px;padding:5px 0;border:none;color:#526d74}
.bars-r i{background:#72d1c4;width:58%;border-radius:5px 5px 0 0}
.bars-r [aria-current]{background:#ebfaf8;color:#00655f;font-weight:700}.bars-r [aria-current] i{background:#008c84}
.rutin table{width:100%;border-collapse:collapse;font-size:13px}.rutin th,.rutin td{text-align:left;padding:10px;border-bottom:1px solid #e3ebed}.rutin th{background:#edf8f7}
@container(max-width:880px){.filters-r h2{width:100%}.stats-r{grid-auto-flow:row;grid-template-columns:repeat(2,minmax(0,1fr))}.stats-r article:last-child:nth-child(odd){grid-column:1/-1}}
@container(max-width:560px){.filters-r :deep(.pick),.filters-r :deep(.pick + .pick),.filters-r label:last-child{flex-basis:100%;max-width:none}.rutin button{padding:8px 10px}.stats-r{gap:8px}.stats-r article{padding:14px 9px}.stats-r small{font-size:13px}.rutin nav{gap:5px}.bars-r button{padding:0}}
</style>