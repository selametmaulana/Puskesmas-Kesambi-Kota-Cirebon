<script setup>
import {computed,ref} from 'vue'
import {bulan} from './rekap.mjs'
const props=defineProps({seri:Array,periode:String,pilih:[String,Number],lahir:Boolean})
const emit=defineEmits(['bulan'])
const warna=['#00796f','#da6915','#5555be']
const hover=ref(null)
const total=computed(()=>bulan.map((_,m)=>props.seri.reduce((a,x)=>a+x.nilai[m],0)))
const fokus=computed(()=>hover.value??(props.pilih?props.pilih-1:total.value.indexOf(Math.max(...total.value))))
const step=computed(()=>Math.max(1,Math.ceil(Math.max(...props.seri.flatMap(x=>x.nilai))/4)))
function xy(j,r){
  return [210+r*Math.sin(j*Math.PI/6),201-r*Math.cos(j*Math.PI/6)]
}
const titik=(j,n)=>xy(j,n*36/step.value)
const bentuk=arr=>arr.map((n,j)=>titik(j,n).join(',')).join(' ')
function klik(j){emit('bulan',props.pilih===j+1?'':j+1)}
</script>
<template>
<section class="radar">
  <div class="title"><h3>{{ lahir?'Sebaran bulan lahir':'Tren imunisasi per bulan' }}</h3><span>{{ periode || 'Gabungan semua tahun' }}</span></div>
  <div class="layout">
    <svg viewBox="0 0 420 402" role="group" aria-label="Diagram laba-laba jumlah anak per bulan">
      <polygon v-for="n in [4,3,2,1]" :key="n" :points="bentuk(Array(12).fill(n*step))" :fill="n%2?'#fff':'#f4f9f9'" stroke="#cddfdf"/>
      <line v-for="(_,j) in bulan" :key="j" x1="210" y1="201" :x2="xy(j,144)[0]" :y2="xy(j,144)[1]" :stroke="j===fokus?'#008479':'#d2e2e1'" :stroke-width="j===fokus?2:1"/>
      <text v-for="n in 4" :key="n" x="218" :y="198-n*36" font-size="11" fill="#536c72">{{ n*step }}</text>
      <g v-for="(s,i) in seri" :key="s.nama">
        <polygon v-if="s.nilai.every(v=>v!=null)" :points="bentuk(s.nilai)" :fill="warna[i]" fill-opacity=".11" :stroke="warna[i]" stroke-width="2.5" stroke-linejoin="round"/>
        <template v-for="(v,j) in s.nilai" :key="j">
        <line v-if="v!=null && s.nilai[(j+1)%12]!=null" :x1="titik(j,v)[0]" :y1="titik(j,v)[1]" :x2="titik(j+1,s.nilai[(j+1)%12])[0]" :y2="titik(j+1,s.nilai[(j+1)%12])[1]" :stroke="warna[i]" stroke-width="2.5"/>
        <circle v-if="v" :cx="titik(j,v)[0]" :cy="titik(j,v)[1]" :r="j===fokus?5:3.5" :fill="warna[i]" stroke="white"/></template>
      </g>
      <circle cx="210" cy="201" r="3" fill="#597378"/>
      <g v-for="(m,j) in bulan" :key="m" class="axis" role="button" tabindex="0" :aria-label="m+' '+seri.map(s=>s.nama+' '+(s.nilai[j]??'belum ada data')).join(', ')" :aria-pressed="pilih===j+1"
        @mouseenter="hover=j" @mouseleave="hover=null" @focus="hover=j" @blur="hover=null" @click="klik(j)" @keydown.enter.prevent="klik(j)" @keydown.space.prevent="klik(j)">
        <polygon :points="'210,201 '+xy(j-.5,160).join(',')+' '+xy(j+.5,160).join(',')" fill="transparent"/>
        <g :transform="'translate('+xy(j,177).join(',')+')'">
          <rect x="-25" y="-16" width="50" height="32" rx="10" :fill="fokus===j?'#00796f':'transparent'"/>
          <text text-anchor="middle" y="5" font-size="15" font-weight="600" :fill="fokus===j?'white':'#315052'">{{ m.slice(0,3) }}</text>
        </g>
      </g>
    </svg>
    <aside>
      <small>JUMLAH ANAK</small><h4>{{ bulan[fokus] }}</h4>
      <div v-for="(s,i) in seri" :key="s.nama" class="series"><i :style="{background:warna[i]}"></i><span>{{ s.nama }}</span><b>{{ s.nilai[fokus] ?? '—' }}</b></div>
      <p v-if="!total.some(Boolean)">{{ lahir?'Belum ada data kelahiran.':'Belum ada capaian positif untuk periode ini.' }}</p>
      <p v-if="!lahir">Klik bulan untuk melihat rangkuman. Tanda — berarti belum ada rekap.</p><p v-else>Pilih bulan pada diagram untuk menyaring tabel. Pilih lagi untuk melihat semua bulan.</p>
    </aside>
  </div>
  <details><summary>Rincian 12 bulan</summary>
    <div class="scroll"><table><thead><tr><th>Bulan</th><th v-for="s in seri" :key="s.nama">{{ s.nama }}</th></tr></thead>
    <tbody><tr v-for="(m,j) in bulan" :key="m"><td>{{ m }}</td><td v-for="s in seri" :key="s.nama">{{ s.nilai[j] ?? '—' }}</td></tr></tbody></table></div>
  </details>
</section>
</template>
<style scoped>
.radar{margin:22px 0;padding:clamp(10px,2vw,22px);border:1px solid #dce9e7;border-radius:16px;background:white;container-type:inline-size}.title,.series{display:flex;align-items:center;gap:10px}.title{justify-content:space-between;flex-wrap:wrap}.title h3{margin:0;font-size:19px}.title span{font-size:13px;color:#087568;background:#eaf7f3;border-radius:20px;padding:5px 12px}.layout{display:grid;grid-template-columns:1.6fr 1fr;align-items:center;gap:16px}svg{width:100%;max-width:485px;margin:auto;display:block}.axis{cursor:pointer}.axis:focus-visible rect{stroke:#154e49;stroke-width:2}aside{background:#f5faf9;border-radius:14px;padding:19px;min-width:0}small{font-size:11px;font-weight:700;letter-spacing:1px;color:#55726d}h4{margin:5px 0 14px;font-size:23px}.series{border-top:1px solid #dce9e7;padding:11px 0;font-size:13px}.series i{width:11px;height:11px;border-radius:50%;flex:none}.series b{margin-left:auto;font-size:20px}.radar p{font-size:13px;color:#556f72;line-height:1.5}.scroll{overflow:auto}summary{cursor:pointer;color:#00796f;font-weight:600}table{border-collapse:collapse;width:100%;font-size:13px}td,th{text-align:left;padding:8px;border-bottom:1px solid #e0ece9}@container(max-width:610px){.layout{grid-template-columns:1fr;gap:0}aside{margin-bottom:12px}}
</style>
