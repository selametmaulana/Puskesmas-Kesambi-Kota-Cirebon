<script setup>
import {ref,nextTick,shallowRef} from 'vue'
import {kolom} from './biasExcel.mjs'
import {jenis} from './rekap.mjs'
import {simpan,updateBias} from './simpanBias'

const props=defineProps({rows:Array})
const emit=defineEmits(['saved'])
const asal=shallowRef(null)
const dialog=ref(), data=ref({}), edit=ref(false), busy=ref(false), error=ref(''), today=ref('')
const sections=[
  ['Identitas anak dan sekolah',kolom.slice(0,7)],
  ['Ibu dan wali',kolom.slice(7,11)],
  ['Domisili',[...kolom.slice(11,16),...kolom.slice(26)]],
  ['Puskesmas dan imunisasi',kolom.slice(16,26)]
]
const choices={
  D:['Laki-laki','Perempuan'], S:jenis.BIAS,
  Y:['Bersekolah','Tidak Bersekolah'], Z:['Riwayat Imunisasi','Imunisasi Langsung']
}
const wajib=['A','B','C','Q','S','T']
const locked=c=>c==='Q'
async function buka(r){
  today.value=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Jakarta'})
  asal.value=r
  edit.value=!!r
  error.value=''
  data.value=r?{...r}:{kode_puskesmas:'1031276',puskesmas:'KESAMBI',tanggal_input_data:today.value}
  await nextTick()
  dialog.value.showModal()
  dialog.value.querySelector('.isi').scrollTop=0
}
defineExpose({buka})
async function submit(){
  if(busy.value)return
  busy.value=true
  error.value=''
  try{
    const row={}
    for(const {key,label,huruf} of kolom){
      let v=String(data.value[key]??'').trim()
      if(key.startsWith('nik'))v=v.replace(/^'/,'').trim()
      if(wajib.includes(huruf)&&!v)throw Error(label+' wajib diisi.')
      if(['rw','rt'].includes(key)&&v&&!/^[0-9]{1,3}$/.test(v))throw Error(label+' harus 1–3 digit.')
      row[key]=v||null
    }
    if(row.tanggal_imunisasi<row.tanggal_lahir_anak||row.tanggal_imunisasi>today.value)
      throw Error('Periksa tanggal lahir dan tanggal imunisasi.')
    if(!edit.value&&props.rows.some(r=>r.nik_anak===row.nik_anak&&r.nama_antigen===row.nama_antigen&&r.tanggal_imunisasi===row.tanggal_imunisasi))
      throw Error('Catatan sudah ada. Gunakan Update pada baris tersebut.')
    if(row.tanggal_input_data&&row.tanggal_input_data<row.tanggal_imunisasi&&!confirm('Tanggal input lebih awal dari imunisasi. Tetap simpan?'))return
    if(edit.value)await updateBias(asal.value,row)
    else await simpan([row])
    dialog.value.close()
    emit('saved',row,asal.value)
  }catch(e){error.value=e.message}finally{busy.value=false}
}
</script>
<template>
  <Teleport to="body">
    <dialog ref="dialog" class="form-bias" aria-labelledby="judul-bias" @cancel="busy&&$event.preventDefault()" @close="data={};asal=null">
      <form @submit.prevent="submit" autocomplete="off">
        <header><h2 id="judul-bias">{{ edit?'Update':'Tambah' }} data BIAS</h2>
          <p>* Wajib diisi. RW dan RT boleh kosong. {{ edit?'Mengosongkan isian opsional akan menghapus nilainya.':'' }}</p>
        </header>
        <div class="isi">
          <fieldset v-for="[title,fields] of sections" :key="title" :disabled="busy">
            <legend>{{title}}</legend>
            <label v-for="c of fields" :key="c.key">
              <span><b>{{c.huruf}}</b> {{c.label}}{{wajib.includes(c.huruf)?' *':''}}</span>
              <select v-if="choices[c.huruf]" v-model="data[c.key]" :disabled="locked(c.huruf)" :required="wajib.includes(c.huruf)" :name="c.key">
                <option value="">Pilih</option>
                <option v-if="data[c.key]&&!choices[c.huruf].includes(data[c.key])">{{data[c.key]}}</option>
                <option v-for="v in choices[c.huruf]" :key="v">{{v}}</option>
              </select>
              <input v-else-if="c.key==='rw'||c.key==='rt'" v-model="data[c.key]" :name="c.key" inputmode="numeric" pattern="[0-9]{1,3}" placeholder="Contoh 003" title="Masukkan 1–3 digit">
              <input v-else v-model="data[c.key]" :name="c.key" :readonly="locked(c.huruf)" :required="wajib.includes(c.huruf)"
                :type="c.key.startsWith('tanggal')?'date':'text'" :max="c.key.startsWith('tanggal')?today:undefined"
                :min="c.huruf==='T'?data.tanggal_lahir_anak:undefined">
            </label>
          </fieldset>
        </div>
        <footer><span v-if="error" role="alert">{{ error }}</span>
          <button type="button" :disabled="busy" @click="dialog.close()">Batal</button>
          <button type="submit" :disabled="busy">{{busy?'Menyimpan…':edit?'Simpan perubahan':'Simpan'}}</button>
        </footer>
      </form>
    </dialog>
  </Teleport>
</template>
<style scoped>
.form-bias{width:min(900px,95vw);max-height:94dvh;border:0;border-radius:18px;margin:auto;padding:0;color:#163835;background:white;font:14px/1.4 system-ui;box-shadow:0 18px 80px #052b2833}
.form-bias::backdrop{background:#042d2b88}
form{display:flex;flex-direction:column;max-height:92dvh}
header,footer{padding:16px 22px;background:#f3faf8}
h2,p{margin:0}h2{font-size:21px}p{color:#526662;margin-top:4px}
.isi{overflow:auto;padding:20px;overscroll-behavior:contain}
fieldset{border:0;padding:0;margin:0 0 24px;min-width:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(235px,100%),1fr));gap:14px}
legend{margin-bottom:12px;font-size:16px;font-weight:700;color:#006858}
label{display:grid;gap:6px;min-width:0;align-content:end;font-weight:500;font-size:13px}
b{color:#087e71;margin-right:4px}
input,select,button{box-sizing:border-box;background:white;color:inherit;border:1px solid #c6d8d5;border-radius:8px;font:inherit;padding:10px;min-width:0}
input,select{width:100%;height:43px}
input:read-only,select:disabled{background:#eef3f2}
footer{display:flex;align-items:center;justify-content:flex-end;gap:10px;flex-wrap:wrap}
[role=alert]{color:#a12932;flex:1 1 210px}
button{cursor:pointer;padding:10px 20px}
button[type=submit]{color:white;background:#007e73}
</style>
