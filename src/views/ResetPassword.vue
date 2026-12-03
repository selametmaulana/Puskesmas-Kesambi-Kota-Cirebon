<script setup>
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { supabase } from '../services/supabase'
import { ShieldCheck, LockKeyhole, Eye, EyeOff, CheckCircle2, AlertCircle } from 'lucide-vue-next'
import '../assets/pengaturan-superadmin.css'

const router = useRouter()
const checking = ref(true)
const validLink = ref(false)
const saving = ref(false)
const done = ref(false)
const errorMessage = ref('')
const form = reactive({ next: '', confirm: '' })
const show = reactive({ next: false, confirm: false })
let authSubscription = null

const passwordValid = computed(() =>
  form.next.length >= 12 && /[a-z]/.test(form.next) && /[A-Z]/.test(form.next) &&
  /\d/.test(form.next) && /[^A-Za-z0-9]/.test(form.next)
)

onMounted(async () => {
  // Recovery link menghasilkan sesi Supabase yang dipakai hanya untuk mengganti password akun sendiri.
  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY' && session?.user) {
      validLink.value = true
      checking.value = false
    }
  })
  authSubscription = data?.subscription

  // Cadangan bila event recovery sudah selesai diproses saat komponen dimuat.
  const { data: userResult } = await supabase.auth.getUser()
  const hasRecoveryMarker = new URLSearchParams(window.location.search).get('recovery') === '1'
  if (userResult?.user && hasRecoveryMarker) validLink.value = true
  checking.value = false
})

onUnmounted(() => {
  authSubscription?.unsubscribe()
  form.next = ''
  form.confirm = ''
})

async function submitPassword() {
  if (!validLink.value || saving.value) return
  errorMessage.value = ''
  if (!passwordValid.value) {
    errorMessage.value = 'Password minimal 12 karakter, dengan huruf besar, kecil, angka, dan simbol.'
    return
  }
  if (form.next !== form.confirm) {
    errorMessage.value = 'Konfirmasi password tidak sama.'
    return
  }
  saving.value = true
  try {
    const { error } = await supabase.auth.updateUser({ password: form.next })
    if (error) throw error
    form.next = ''
    form.confirm = ''
    done.value = true
    await supabase.auth.signOut()
  } catch (error) {
    errorMessage.value = error?.message || 'Gagal memperbarui password.'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <main class="ks-recovery-page">
    <div class="ks-recovery-card ks-panel">
      <div class="ks-reset-symbol"><ShieldCheck :size="30" /></div>
      <h1>Reset Password Super Admin</h1>
      <p class="ks-reset-lead">Puskesmas Kesambi Kota Cirebon</p>
      <div v-if="checking" class="ks-loading">Memeriksa tautan pemulihan...</div>
      <div v-else-if="done">
        <div class="ks-notice ks-notice-success"><CheckCircle2 :size="20" /> Password berhasil diperbarui. Silakan login kembali menggunakan password baru.</div>
        <button type="button" class="ks-btn ks-btn-primary ks-block" @click="router.replace('/login')">Kembali ke Login</button>
      </div>
      <div v-else-if="!validLink">
        <div class="ks-notice ks-notice-error"><AlertCircle :size="20" /> Tautan pemulihan belum valid atau telah kedaluwarsa. Mintalah tautan baru dari administrator melalui Supabase Auth.</div>
        <button type="button" class="ks-btn ks-btn-outline ks-block" @click="router.replace('/login')">Kembali ke Login</button>
      </div>
      <form v-else class="ks-password-form" @submit.prevent="submitPassword">
        <div v-if="errorMessage" class="ks-notice ks-notice-error" role="alert"><AlertCircle :size="18" /> {{ errorMessage }}</div>
        <label class="ks-field"><span>Password baru</span><span class="ks-input-wrap">
          <input v-model="form.next" :type="show.next ? 'text' : 'password'" autocomplete="new-password" placeholder="Password baru minimal 12 karakter" minlength="12" required />
          <button type="button" @click="show.next = !show.next" :aria-label="show.next ? 'Sembunyikan password' : 'Tampilkan password'"><EyeOff v-if="show.next" :size="18"/><Eye v-else :size="18"/></button>
        </span></label>
        <label class="ks-field"><span>Konfirmasi password baru</span><span class="ks-input-wrap">
          <input v-model="form.confirm" :type="show.confirm ? 'text' : 'password'" autocomplete="new-password" placeholder="Ulangi password baru" minlength="12" required />
          <button type="button" @click="show.confirm = !show.confirm" :aria-label="show.confirm ? 'Sembunyikan konfirmasi' : 'Tampilkan konfirmasi'"><EyeOff v-if="show.confirm" :size="18"/><Eye v-else :size="18"/></button>
        </span></label>
        <p class="ks-helper"><LockKeyhole :size="15"/> Gunakan minimal 12 karakter dengan huruf besar, huruf kecil, angka, dan simbol.</p>
        <button type="submit" class="ks-btn ks-btn-primary ks-block" :disabled="saving || !passwordValid">{{ saving ? 'Menyimpan...' : 'Simpan Password Baru' }}</button>
      </form>
    </div>
  </main>
</template>
