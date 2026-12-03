<script setup>
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'
import {
  UserRound, KeyRound, ShieldCheck, Mail, Eye, EyeOff,
  CheckCircle2, AlertCircle, RefreshCw, LockKeyhole,
  Send, Info, BadgeCheck
} from 'lucide-vue-next'
import { supabase } from '../services/supabase'
import '../assets/pengaturan-superadmin.css'

const loading = ref(true)
const loadError = ref('')
const authUser = ref(null)
const adminProfile = ref(null)
const activeTab = ref('akun')

const password = reactive({ current: '', next: '', confirm: '' })
const show = reactive({ current: false, next: false, confirm: false })
const savingPassword = ref(false)
const passwordError = ref('')
const passwordSuccess = ref('')
const sendingRecovery = ref(false)
const recoveryError = ref('')
const recoverySuccess = ref('')

const displayName = computed(() => adminProfile.value?.nama_lengkap || 'Super Admin Kesambi')
const displayEmail = computed(() => authUser.value?.email || '—')
const isActiveAdmin = computed(() => (
  adminProfile.value?.role === 'super_admin' &&
  String(adminProfile.value?.status || '').toLowerCase() === 'aktif'
))
const initials = computed(() => displayName.value.split(/\s+/).map(v => v[0]).filter(Boolean).slice(0, 2).join('').toUpperCase() || 'SA')
const strongPassword = computed(() =>
  password.next.length >= 12 &&
  /[a-z]/.test(password.next) &&
  /[A-Z]/.test(password.next) &&
  /\d/.test(password.next) &&
  /[^A-Za-z0-9]/.test(password.next)
)
const newPasswordChecks = computed(() => [
  { label: 'Minimal 12 karakter', done: password.next.length >= 12 },
  { label: 'Huruf besar dan kecil', done: /[A-Z]/.test(password.next) && /[a-z]/.test(password.next) },
  { label: 'Angka', done: /\d/.test(password.next) },
  { label: 'Simbol', done: /[^A-Za-z0-9]/.test(password.next) }
])

async function loadAdmin() {
  loading.value = true
  loadError.value = ''
  try {
    const { data: userData, error: userError } = await supabase.auth.getUser()
    if (userError) throw userError
    if (!userData?.user) throw new Error('Sesi login tidak ditemukan. Silakan login ulang.')
    authUser.value = userData.user

    const { data: admin, error: adminError } = await supabase
      .from('admins')
      .select('id,nama_lengkap,email,role,status')
      .eq('id', userData.user.id)
      .maybeSingle()
    if (adminError) throw adminError
    if (!admin) throw new Error('Profil Super Admin tidak ditemukan atau tidak dapat diakses. Periksa RLS tabel admins.')
    adminProfile.value = admin
  } catch (error) {
    loadError.value = error?.message || 'Gagal memuat profil Super Admin.'
    authUser.value = null
    adminProfile.value = null
  } finally {
    loading.value = false
  }
}

function clearPasswordFields() {
  password.current = ''
  password.next = ''
  password.confirm = ''
  show.current = false
  show.next = false
  show.confirm = false
}

async function changePassword() {
  if (savingPassword.value) return
  passwordError.value = ''
  passwordSuccess.value = ''

  if (!isActiveAdmin.value || !authUser.value?.email) {
    passwordError.value = 'Hanya Super Admin aktif yang dapat mengubah password.'
    return
  }
  if (!password.current) {
    passwordError.value = 'Masukkan password saat ini.'
    return
  }
  if (!strongPassword.value) {
    passwordError.value = 'Password baru harus memenuhi semua syarat keamanan.'
    return
  }
  if (password.next !== password.confirm) {
    passwordError.value = 'Konfirmasi password baru tidak sama.'
    return
  }
  if (password.current === password.next) {
    passwordError.value = 'Password baru tidak boleh sama dengan password saat ini.'
    return
  }

  savingPassword.value = true
  try {
    // Verifikasi ulang password lama di Supabase Auth; jangan mencocokkan password di browser.
    const { data: signedIn, error: verifyError } = await supabase.auth.signInWithPassword({
      email: authUser.value.email,
      password: password.current
    })
    if (verifyError) throw new Error('Verifikasi password saat ini gagal: ' + verifyError.message)
    if (signedIn?.user?.id !== authUser.value.id) {
      throw new Error('Akun tidak cocok. Perubahan password dibatalkan.')
    }

    // Ubah password akun Supabase Auth, BUKAN tabel public.admins/localStorage.
    const { error: updateError } = await supabase.auth.updateUser({
      password: password.next,
      current_password: password.current
    })
    if (updateError) throw updateError

    clearPasswordFields()
    passwordSuccess.value = 'Password Super Admin berhasil diperbarui. Gunakan password baru saat login berikutnya.'
  } catch (error) {
    passwordError.value = error?.message || 'Tidak berhasil mengubah password.'
  } finally {
    savingPassword.value = false
  }
}

async function sendRecoveryEmail() {
  if (sendingRecovery.value) return
  recoveryError.value = ''
  recoverySuccess.value = ''
  if (!isActiveAdmin.value || !authUser.value?.email) {
    recoveryError.value = 'Akun Super Admin aktif diperlukan.'
    return
  }
  if (!window.confirm(`Kirim tautan reset password ke email ${authUser.value.email}?`)) return

  sendingRecovery.value = true
  try {
    const redirectTo = `${window.location.origin}/reset-password?recovery=1`
    const { error } = await supabase.auth.resetPasswordForEmail(authUser.value.email, { redirectTo })
    if (error) throw error
    recoverySuccess.value = 'Permintaan dikirim. Jika email dapat menerima pesan, silakan periksa inbox dan folder spam.'
  } catch (error) {
    recoveryError.value = error?.message || 'Gagal meminta email pemulihan.'
  } finally {
    sendingRecovery.value = false
  }
}

onMounted(loadAdmin)
onUnmounted(clearPasswordFields)
</script>

<template>
  <div class="ks-settings">
    <header class="ks-page-head">
      <div>
        <span class="ks-eyebrow"><ShieldCheck :size="15" /> KEAMANAN AKUN</span>
        <h1>Pengaturan Super Admin</h1>
        <p>Kelola profil dan keamanan akun administrator Puskesmas Kesambi Kota Cirebon.</p>
      </div>
      <button class="ks-btn ks-btn-plain" type="button" :disabled="loading" @click="loadAdmin">
        <RefreshCw :size="17" :class="{ 'ks-spinning': loading }" /> Muat ulang
      </button>
    </header>

    <div v-if="loading" class="ks-panel ks-loading">Memuat profil Super Admin dari Supabase...</div>
    <div v-else-if="loadError" class="ks-notice ks-notice-error" role="alert">
      <AlertCircle :size="20" /> <span>{{ loadError }}</span>
      <button type="button" class="ks-text-action" @click="loadAdmin">Coba lagi</button>
    </div>
    <template v-else>
      <div class="ks-profile-card">
        <div class="ks-avatar">{{ initials }}</div>
        <div class="ks-profile-copy">
          <h2>{{ displayName }}</h2>
          <p>{{ displayEmail }}</p>
          <span class="ks-chip" :class="isActiveAdmin ? 'ks-chip-ok' : 'ks-chip-warn'">
            <BadgeCheck :size="14" /> {{ isActiveAdmin ? 'Super Admin Aktif' : 'Akun Tidak Aktif / Tidak Berwenang' }}
          </span>
        </div>
      </div>

      <nav class="ks-tabs" aria-label="Menu pengaturan Super Admin">
        <button type="button" :class="{ 'ks-tab-active': activeTab === 'akun' }" @click="activeTab = 'akun'">
          <UserRound :size="18" /> Profil Akun
        </button>
        <button type="button" :class="{ 'ks-tab-active': activeTab === 'password' }" @click="activeTab = 'password'">
          <KeyRound :size="18" /> Password & Keamanan
        </button>
      </nav>

      <section v-if="activeTab === 'akun'" class="ks-panel">
        <div class="ks-section-head">
          <span class="ks-square-icon"><UserRound :size="21" /></span>
          <div>
            <h2>Informasi Super Admin</h2>
            <p>Data profil ditampilkan langsung dari Supabase.</p>
          </div>
        </div>
        <div class="ks-info-grid">
          <div class="ks-info-item"><span>Nama lengkap</span><strong>{{ displayName }}</strong></div>
          <div class="ks-info-item"><span>Email login</span><strong>{{ displayEmail }}</strong></div>
          <div class="ks-info-item"><span>Hak akses</span><strong>{{ adminProfile.role === 'super_admin' ? 'Super Admin' : adminProfile.role }}</strong></div>
          <div class="ks-info-item"><span>Status akun</span><strong>{{ adminProfile.status }}</strong></div>
        </div>
        <p class="ks-helper"><Info :size="16" /> Perubahan identitas/role akun dikelola oleh administrator berwenang melalui Supabase; password dapat diubah di tab Keamanan.</p>
      </section>

      <template v-else>
        <div v-if="!isActiveAdmin" class="ks-notice ks-notice-error">
          <AlertCircle :size="18" /> Profil kamu tidak memiliki status Super Admin aktif. Perubahan password dari halaman ini dinonaktifkan.
        </div>
        <section class="ks-panel">
          <div class="ks-section-head">
            <span class="ks-square-icon"><LockKeyhole :size="22" /></span>
            <div>
              <h2>Ubah Password</h2>
              <p>Masukkan password lama dan buat password baru yang kuat.</p>
            </div>
          </div>
          <div v-if="passwordError" class="ks-notice ks-notice-error" role="alert"><AlertCircle :size="18" /> {{ passwordError }}</div>
          <div v-if="passwordSuccess" class="ks-notice ks-notice-success" role="status"><CheckCircle2 :size="18" /> {{ passwordSuccess }}</div>
          <form class="ks-password-form" autocomplete="off" @submit.prevent="changePassword">
            <label class="ks-field">
              <span>Password saat ini</span>
              <span class="ks-input-wrap">
                <input v-model="password.current" :type="show.current ? 'text' : 'password'" autocomplete="current-password" placeholder="Masukkan password yang digunakan saat login" required :disabled="!isActiveAdmin || savingPassword" />
                <button type="button" :aria-label="show.current ? 'Sembunyikan password lama' : 'Tampilkan password lama'" @click="show.current = !show.current">
                  <EyeOff v-if="show.current" :size="19" /><Eye v-else :size="19" />
                </button>
              </span>
            </label>
            <label class="ks-field">
              <span>Password baru</span>
              <span class="ks-input-wrap">
                <input v-model="password.next" :type="show.next ? 'text' : 'password'" autocomplete="new-password" placeholder="Minimal 12 karakter" required minlength="12" :disabled="!isActiveAdmin || savingPassword" />
                <button type="button" :aria-label="show.next ? 'Sembunyikan password baru' : 'Tampilkan password baru'" @click="show.next = !show.next">
                  <EyeOff v-if="show.next" :size="19" /><Eye v-else :size="19" />
                </button>
              </span>
            </label>
            <div class="ks-rule-grid" aria-label="Persyaratan password baru">
              <span v-for="rule in newPasswordChecks" :key="rule.label" :class="{ 'ks-rule-done': rule.done }">
                <CheckCircle2 :size="15" /> {{ rule.label }}
              </span>
            </div>
            <label class="ks-field">
              <span>Konfirmasi password baru</span>
              <span class="ks-input-wrap">
                <input v-model="password.confirm" :type="show.confirm ? 'text' : 'password'" autocomplete="new-password" placeholder="Ulangi password baru" required minlength="12" :disabled="!isActiveAdmin || savingPassword" />
                <button type="button" :aria-label="show.confirm ? 'Sembunyikan konfirmasi' : 'Tampilkan konfirmasi'" @click="show.confirm = !show.confirm">
                  <EyeOff v-if="show.confirm" :size="19" /><Eye v-else :size="19" />
                </button>
              </span>
            </label>
            <div class="ks-form-actions">
              <button type="button" class="ks-btn ks-btn-plain" :disabled="savingPassword" @click="clearPasswordFields">Bersihkan</button>
              <button type="submit" class="ks-btn ks-btn-primary" :disabled="!isActiveAdmin || savingPassword">
                <LockKeyhole :size="17" /> {{ savingPassword ? 'Menyimpan...' : 'Simpan Password Baru' }}
              </button>
            </div>
          </form>
        </section>
        <section class="ks-panel ks-recovery-panel">
          <div class="ks-section-head">
            <span class="ks-square-icon ks-square-icon-soft"><Mail :size="22" /></span>
            <div>
              <h2>Reset Password lewat Email</h2>
              <p>Alternatif jika ingin membuat password baru melalui tautan email pemulihan.</p>
            </div>
          </div>
          <div v-if="recoveryError" class="ks-notice ks-notice-error" role="alert"><AlertCircle :size="18" /> {{ recoveryError }}</div>
          <div v-if="recoverySuccess" class="ks-notice ks-notice-success" role="status"><CheckCircle2 :size="18" /> {{ recoverySuccess }}</div>
          <p class="ks-helper">Tautan akan dikirim ke <strong>{{ displayEmail }}</strong>. Pastikan halaman <code>/reset-password</code> sudah didaftarkan di router dan URL Supabase Auth.</p>
          <button type="button" class="ks-btn ks-btn-outline" :disabled="!isActiveAdmin || sendingRecovery" @click="sendRecoveryEmail">
            <Send :size="17" /> {{ sendingRecovery ? 'Mengirim...' : 'Kirim Tautan Reset Password' }}
          </button>
        </section>
      </template>
    </template>
  </div>
</template>
