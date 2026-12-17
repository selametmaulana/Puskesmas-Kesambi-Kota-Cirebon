<script setup>
defineProps({rw:String,rt:String,tanggal:String})
const emit=defineEmits(['update:rw','update:rt','update:tanggal'])
const pilihan=n=>Array.from({length:n},(_,i)=>String(i+1).padStart(3,'0'))
function buka(e){
  try{e.currentTarget.showPicker?.()}catch{e.currentTarget.focus()}
}
</script>
<template>
  <div class="wilayah-tanggal">
    <select v-for="k in ['rw','rt']" :key="k" :value="k==='rw'?rw:rt"
      :aria-label="'Filter '+k.toUpperCase()" @change="emit('update:'+k,$event.target.value)">
      <option value="">Semua {{k.toUpperCase()}}</option>
      <option v-for="n in pilihan(k==='rw'?7:9)" :key="n" :value="n">{{k.toUpperCase()}} {{n}}</option>
      <option value="-">{{k.toUpperCase()}} belum diisi</option>
    </select>
    <div class="tanggal-layanan">
      <input type="date" aria-label="Tanggal imunisasi" title="Tanggal imunisasi" :value="tanggal"
        @click="buka" @input="emit('update:tanggal',$event.target.value)">
      <button v-if="tanggal" type="button" title="Hapus filter tanggal" aria-label="Hapus filter tanggal" @click="emit('update:tanggal','')">×</button>
    </div>
  </div>
</template>
<style scoped>
.wilayah-tanggal{display:flex;align-items:center;gap:8px;flex-wrap:wrap;max-width:100%}
.wilayah-tanggal select,.tanggal-layanan{height:40px;font:inherit;font-size:13px;color:#243f4b;border:1px solid #c9dcd9;border-radius:8px;background:white;cursor:pointer}
.wilayah-tanggal select{padding:0 6px;max-width:126px}
.tanggal-layanan{display:flex;align-items:center}
.tanggal-layanan input{font:inherit;color:inherit;background:transparent;cursor:pointer;border:0;padding:0 8px;height:100%;width:142px}
.tanggal-layanan button{border:0;background:transparent;color:#00776c;font-size:19px;cursor:pointer;padding:0 9px}
.tanggal-layanan:focus-within{outline:2px solid #008c84}
</style>
