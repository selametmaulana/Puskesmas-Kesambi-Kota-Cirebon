<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { supabase } from '../services/supabase'
import { getCurrentRole } from '../store/roleAuth'
import { ShieldCheck, LockKeyhole } from 'lucide-vue-next'

const router = useRouter()
const password = ref('')
const confirm = ref('')
const busy = ref(false)
const error = ref('')
const ready = ref(false)

async function verify() {
  const { data } = await supabase.auth.getUser()
  ready.value = Boolean(data?.user)
}
onMounted(async () => {
  await verify()
  // Sesi dari URL undangan kadang baru tersedia setelah klien memproses callback.
  const { data: listener } = supabase.auth.onAuthStateChange(() => {
    setTimeout(() => { void verify() }, 0)
  })
  // Vue will unmount this component when router navigation changes.
  // Listener is disposed in onUnmounted below.
  cleanup = () => listener.subscription.unsubscribe()
})
let cleanup = () => {}
onUnmounted(() => cleanup())

async function save() {
  if (busy.value) return
  error.value = ''
  if (password.value.length < 12) { error.value = 'Password minimal 12 karakter.'; return }
  if (password.value !== confirm.value) { error.value = 'Konfirmasi password tidak sama.'; return }
  busy.value = true
  try {
    const { data } = await supabase.auth.getUser()
    if (!data?.user) throw new Error('Sesi undangan belum valid. Buka tautan terbaru dari email.')
    const { error: updateError } = await supabase.auth.updateUser({ password: password.value })
    if (updateError) throw updateError
    const account = await getCurrentRole()
    await router.replace(account?.role === 'imunisasi' ? '/imunisasi' : account?.role === 'super_admin' ? '/' : '/login')
  } catch (e) { error.value = e.message || 'Aktivasi akun gagal.' }
  finally { busy.value = false }
}
</script>

<template>
  <main class="activation"><form class="activation-card" @submit.prevent="save">
    <div class="icon"><ShieldCheck :size="26"/></div>
    <h1>Aktivasi Akun SIPERO</h1>
    <p>Selamat datang, petugas Puskesmas Kesambi. Tetapkan password akun yang sudah diundang Super Admin.</p>
    <div v-if="error" class="error">{{ error }}</div>
    <div v-if="!ready" class="error">Sesi undangan belum terbaca. Buka tautan undangan dari email; halaman ini tidak dapat digunakan lewat alamat biasa.</div>
    <label>Password Baru <input type="password" v-model="password" minlength="12" autocomplete="new-password" required placeholder="Minimal 12 karakter" /></label>
    <label>Konfirmasi Password <input type="password" v-model="confirm" minlength="12" autocomplete="new-password" required placeholder="Ulangi password baru" /></label>
    <button :disabled="busy || !ready"><LockKeyhole :size="16"/> {{ busy ? 'Menyimpan...' : 'Aktivasi Akun' }}</button>
    <router-link to="/login">Kembali ke Login</router-link>
  </form></main>
</template>
<style scoped>
.activation{min-height:100vh;background:linear-gradient(135deg,#06483c,#13a379);display:flex;align-items:center;justify-content:center;padding:22px}.activation-card{background:#fff;border-radius:22px;box-shadow:0 18px 60px #083b3050;padding:34px;max-width:420px;width:100%;display:grid;gap:16px;color:#153c34}.activation-card .icon{color:#0b8865}.activation-card h1{margin:0;font-size:25px}.activation-card p{color:#6b8179;line-height:1.6;margin:0;font-size:13px}.activation-card label{display:grid;gap:7px;font-size:13px;font-weight:700}.activation-card input{border:1px solid #cfe4d9;border-radius:11px;padding:13px}.activation-card button{display:flex;align-items:center;justify-content:center;gap:9px;padding:13px;background:#078d69;color:white;border:0;border-radius:10px;font-weight:700;cursor:pointer}.activation-card button:disabled{opacity:.55}.activation-card a{color:#078060;text-align:center;font-size:13px}.error{padding:10px;background:#fff0f0;color:#ad3434;border-radius:9px;font-size:12px}
</style>
