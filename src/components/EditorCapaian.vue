<script setup>
import {ref,shallowRef,nextTick} from 'vue'
import {supabase} from '../services/supabase'
import {jenis} from './rekap.mjs'
const props=defineProps({tab:String,kolom:Array})
const emit=defineEmits(['saved'])
const bad=props.tab==='baduta'
const judul=bad?'Baduta':'WUS'
const dialog=ref(), asal=shallowRef(null), data=ref({}),hapus=ref(false),busy=ref(false),error=ref(''),today=ref('')
const nomor=n=>Array.from({length:n},(_,i)=>String(i+1).padStart(3,'0'))
const pilihan={
  rw:nomor(7),rt:nomor(9),nama_antigen:jenis.Baduta,status_t:jenis.WUS,
  jenis_kelamin_anak:['Laki-laki','Perempuan'],sedang_hamil:['Hamil','Tidak Hamil'],
  status_hamil_saat_imunisasi:['HAMIL','TIDAK HAMIL'],
  sumber_pencatatan_imunisasi:['Imunisasi Langsung','Riwayat Imunisasi']
}
const wajib=['nik','nik_anak','nama','nama_anak','tanggal_lahir','tanggal_lahir_anak','kode_puskesmas','tanggal_imunisasi','nama_antigen','status_t']
async function buka(r,aksi){
  asal.value=r
  data.value={...r}
  for(const key of ['rw','rt'])data.value[key]=r[key]?String(r[key]).padStart(3,'0'):''
  hapus.value=aksi==='hapus'
  error.value=''
  today.value=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Jakarta'})
  await nextTick()
  dialog.value.showModal()
  dialog.value.querySelector('.isi').scrollTop=0
  if(hapus.value)dialog.value.querySelector('button[type=button]').focus()
}
defineExpose({buka})
async function submit(){
  if(busy.value)return
  busy.value=true
  error.value=''
  try{
    const nilai={}
    if(!hapus.value){
      for(const {key,label} of props.kolom){
        const v=String(data.value[key]??'').trim()
        if(wajib.includes(key)&&!v)throw Error(label+' wajib diisi.')
        nilai[key]=v||null
      }
      const lahir=nilai.tanggal_lahir_anak||nilai.tanggal_lahir
      if(nilai.tanggal_imunisasi<lahir||nilai.tanggal_imunisasi>today.value)
        throw Error('Tanggal imunisasi harus antara tanggal lahir dan hari ini.')
      if(nilai.tanggal_input_data&&nilai.tanggal_input_data<nilai.tanggal_imunisasi&&!confirm('Tanggal input mendahului imunisasi. Tetap simpan?'))return
    }
    const {data:ok,error:e}=await supabase.rpc('sipero_ubah_'+props.tab,{
      aksi:hapus.value?'hapus':'update',asal:asal.value,nilai:hapus.value?null:nilai
    })
    if(e){
      const pesan={P1003:'Catatan sudah berubah. Tutup lalu muat ulang data.',23505:'Catatan untuk orang, layanan dan tanggal tersebut sudah ada.',42501:'Akses ditolak. Periksa izin petugas.',PGRST202:'Jalankan 11_update_hapus_baduta_wus.sql terlebih dahulu.'}
      throw Error(pesan[e.code]||'Perubahan gagal. Periksa data dan koneksi.')
    }
    if(ok!==true)throw Error('Perubahan belum terkonfirmasi. Muat ulang tabel.')
    emit('saved',asal.value,hapus.value?null:{...asal.value,...nilai})
    dialog.value.close()
  }catch(e){error.value=e.message}finally{busy.value=false}
}
</script>
<template>
  <Teleport to="body">
    <dialog ref="dialog" class="editor-data" aria-labelledby="judul-aksi" @cancel="busy&&$event.preventDefault()" @close="data={};asal=null">
      <form @submit.prevent="submit" autocomplete="off">
        <header><h2 id="judul-aksi">{{ hapus?'Hapus':'Update' }} data {{ judul }}</h2>
          <p v-if="!hapus">* Wajib diisi. Isian opsional yang dikosongkan akan dihapus.</p>
        </header>
        <div class="isi">
          <div v-if="hapus">
            <strong>{{data.nama_anak||data.nama}} · NIK •••• {{(data.nik_anak||data.nik||'').slice(-4)}}</strong>
            <p>{{data.nama_antigen||data.status_t}} · {{data.tanggal_imunisasi}}</p>
            <p>Hapus permanen catatan imunisasi ini? Tindakan ini tidak dapat dibatalkan.</p>
          </div>
          <fieldset v-else :disabled="busy">
            <label v-for="c in kolom" :key="c.key">
              <span><b>{{c.huruf}}</b> {{c.label}}{{wajib.includes(c.key)?' *':''}}</span>
              <select v-if="pilihan[c.key]" v-model="data[c.key]" :name="c.key" :required="wajib.includes(c.key)">
                <option value="">Pilih</option>
                <option v-if="data[c.key]&&!pilihan[c.key].includes(data[c.key])">{{data[c.key]}}</option>
                <option v-for="v in pilihan[c.key]" :key="v">{{v}}</option>
              </select>
              <input v-else v-model="data[c.key]" :name="c.key" :readonly="c.key==='kode_puskesmas'" :required="wajib.includes(c.key)"
                :type="c.key.startsWith('tanggal')?'date':'text'" :max="c.key.startsWith('tanggal')?today:undefined">
            </label>
          </fieldset>
        </div>
        <footer><span v-if="error" role="alert">{{error}}</span>
          <button type="button" :disabled="busy" @click="dialog.close()">Batal</button>
          <button type="submit" :class="{bahaya:hapus}" :disabled="busy">{{busy?'Memproses…':hapus?'Ya, hapus':'Simpan perubahan'}}</button>
        </footer>
      </form>
    </dialog>
  </Teleport>
</template>
<style scoped>
.editor-data{width:min(900px,95vw);max-height:94dvh;border:0;border-radius:18px;margin:auto;padding:0;color:#163835;background:white;font:14px/1.4 system-ui;box-shadow:0 18px 80px #052b2833}
.editor-data::backdrop{background:#042d2b88}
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
button.bahaya{background:#aa2737}</style>
