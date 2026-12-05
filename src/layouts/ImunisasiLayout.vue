<script setup>
import { onMounted, ref } from 'vue'
import { useRouter, RouterView } from 'vue-router'
import { Syringe, LogOut, ShieldCheck, CalendarDays } from 'lucide-vue-next'
import { getCurrentRole, logoutRole } from '../store/roleAuth'

const router = useRouter()
const nama = ref('Petugas Imunisasi')
onMounted(async () => {
  try {
    const account = await getCurrentRole()
    if (account?.nama) nama.value = account.nama
  } catch { /* guard akan menangani error akses */ }
})
async function logout() {
  await logoutRole()
  router.replace('/login')
}
</script>

<template>
  <div class="im-layout">
    <aside class="im-sidebar">
      <div class="im-brand"><Syringe :size="28"/><div><strong>SIPERO</strong><small>Puskesmas Kesambi</small></div></div>
      <div class="im-label">PELAYANAN</div>
      <router-link to="/imunisasi" class="im-link"><CalendarDays :size="19" /> Pelayanan Imunisasi</router-link>
      <div class="im-foot"><ShieldCheck :size="16" /> Akses khusus petugas imunisasi</div>
    </aside>
    <section class="im-main">
      <header class="im-header"><div><strong>Pelayanan Imunisasi</strong><small>Puskesmas Kesambi Kota Cirebon</small></div>
        <div class="im-user"><span>{{ nama }}</span><button @click="logout" title="Keluar"><LogOut :size="19"/></button></div>
      </header>
      <RouterView />
    </section>
  </div>
</template>

<style scoped>
.im-layout{display:flex;min-height:100vh;background:#f6f9f8;color:#153c32;font-family:inherit}.im-sidebar{width:260px;flex-shrink:0;background:linear-gradient(165deg,#065644,#073b32);color:white;padding:28px 16px;box-sizing:border-box;display:flex;flex-direction:column}.im-brand{display:flex;align-items:center;gap:12px;padding:5px 12px 35px}.im-brand strong,.im-brand small{display:block}.im-brand strong{font-size:23px}.im-brand small{opacity:.7;font-size:12px}.im-label{padding:8px 12px;font-size:11px;color:#a5d2c2;font-weight:800;letter-spacing:1.2px}.im-link{display:flex;align-items:center;gap:10px;color:white;text-decoration:none;padding:14px;border-radius:12px;font-weight:700}.im-link.router-link-active{background:#ffffff27}.im-foot{margin-top:auto;display:flex;align-items:center;gap:7px;font-size:12px;color:#b6dace;padding:14px}.im-main{flex:1;min-width:0}.im-header{display:flex;align-items:center;justify-content:space-between;padding:22px 34px;background:white;border-bottom:1px solid #e7eeea}.im-header strong,.im-header small{display:block}.im-header small{color:#81928b;font-size:12px;margin-top:4px}.im-user{display:flex;align-items:center;gap:12px;font-size:13px;font-weight:700}.im-user button{background:#f0f8f4;color:#087f5f;border:0;border-radius:10px;padding:10px;cursor:pointer}@media(max-width:760px){.im-layout{display:block}.im-sidebar{width:100%;padding:10px 16px}.im-brand{padding:5px 10px}.im-label,.im-foot{display:none}.im-link{font-size:13px;padding:8px 10px}.im-header{padding:18px}.im-user span{display:none}}
</style>
