<script setup>
import { onMounted, ref, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  ShieldPlus, LayoutDashboard, Syringe, Baby, CalendarDays,
  History, LogOut, Menu, X, Search, UserRound,
  MapPin, ChevronDown, Bell,GraduationCap
} from 'lucide-vue-next'
import { getCurrentRole, logoutRole } from '../store/roleAuth'

const route = useRoute()
const router = useRouter()
const nama = ref('Petugas Imunisasi')
const menuOpen = ref(false)
const loggingOut = ref(false)
const error = ref('')
const pencarian = ref('')

const tabAktif = computed(() => {
  if (route.name === 'bias-sd') {
    return 'bias'
  }

  const value = route.query.tab

  return typeof value === 'string'
    ? value
    : 'dashboard'
})


const menuPelayanan = [
  {
    tab: 'bayi',
    label: 'Data Bayi',
    icon: Baby
  },
  {
    tab: 'bias',
    label: 'BIAS Anak SD',
    icon: GraduationCap
  },
  {
    tab: 'jadwal',
    label: 'Jadwal Imunisasi',
    icon: CalendarDays
  },
  {
    tab: 'riwayat',
    label: 'Riwayat Imunisasi',
    icon: History
  }
]

function bukaTab(tab) {
  menuOpen.value = false

  if (tab === 'bias') {
    router.push({ name: 'bias-sd' })
    return
  }

  router.push({
    name: 'imunisasi',
    query: { tab }
  })
}


function cariJadwal() {
  const q = pencarian.value.trim()
  menuOpen.value = false
  router.push({ name: 'imunisasi', query: { tab: 'jadwal', ...(q ? { search: q } : {}) } })
}

async function keluar() {
  if (loggingOut.value) return
  loggingOut.value = true
  error.value = ''
  try {
    await logoutRole()
    await router.replace({ name: 'login' })
  } catch (e) {
    error.value = e.message || 'Gagal keluar dari akun.'
  } finally {
    loggingOut.value = false
  }
}

onMounted(async () => {
  try {
    const account = await getCurrentRole()
    if (account?.nama) nama.value = account.nama
  } catch (e) {
    console.error('Gagal mengambil profil petugas:', e)
  }
})
</script>

<template>
  <div class="app-shell">
    <aside class="sidebar" :class="{ open: menuOpen }">
      <div class="brand">
        <div class="brand-symbol"><ShieldPlus :size="29" :stroke-width="2.4" /></div>
        <div><strong>SIPERO</strong><small>Puskesmas Kesambi<br />Kota Cirebon</small></div>
        <button type="button" class="close-menu" aria-label="Tutup menu" @click="menuOpen = false"><X :size="21" /></button>
      </div>

      <nav class="side-nav" aria-label="Menu imunisasi">
        <button type="button" class="side-link main-menu" :class="{ active: tabAktif === 'dashboard' }" @click="bukaTab('dashboard')"><LayoutDashboard :size="18" /> Dashboard</button>
        <span class="group-label">PELAYANAN</span>
        <div class="group-heading"><Syringe :size="18" /> Pelayanan Imunisasi <ChevronDown :size="16" /></div>
        <button v-for="m in menuPelayanan" :key="m.tab" type="button" class="side-link nested" :class="{ active: tabAktif === m.tab }" @click="bukaTab(m.tab)">
          <component :is="m.icon" :size="17" /> {{ m.label }}
        </button>
      </nav>

      <div class="sidebar-footer"><MapPin :size="18" /><span>Puskesmas Kesambi<br />Kota Cirebon</span></div>
    </aside>

    <button v-if="menuOpen" class="mobile-backdrop" type="button" aria-label="Tutup menu" @click="menuOpen = false"></button>

    <div class="content-area">
      <header class="topbar">
        <div class="topbar-title">
          <button type="button" class="mobile-toggle" aria-label="Buka menu" @click="menuOpen = true"><Menu :size="22" /></button>
          <div><h2>Dashboard Imunisasi</h2><p>Pelayanan Imunisasi Bayi</p></div>
        </div>
        <div class="topbar-right">
          <form class="top-search" @submit.prevent="cariJadwal"><Search :size="18" /><input v-model="pencarian" aria-label="Cari bayi dan jadwal" placeholder="Cari bayi, kode, atau vaksin..." /><button type="submit" aria-label="Cari"><Search :size="16" /></button></form>
          <button type="button" class="notice-button" title="Lihat jadwal imunisasi" aria-label="Lihat jadwal imunisasi" @click="bukaTab('jadwal')"><Bell :size="21" /></button>
          <div class="account"><span class="avatar"><UserRound :size="22" /></span><div class="account-text"><strong>{{ nama }}</strong><small>Petugas Imunisasi</small></div></div>
          <button class="logout" type="button" title="Keluar" :disabled="loggingOut" @click="keluar"><LogOut :size="19" /></button>
        </div>
      </header>
      <div v-if="error" class="layout-error" role="alert">{{ error }}</div>
      <RouterView />
    </div>
  </div>
</template>

<style scoped>
.app-shell{display:flex;min-height:100vh;background:#f5faf8;font-family:inherit;color:#153f34}
.sidebar{width:244px;min-height:100vh;position:sticky;top:0;flex-shrink:0;display:flex;flex-direction:column;box-sizing:border-box;padding:25px 14px 19px;color:#f7fff9;background:linear-gradient(174deg,#045341 0%,#00644d 70%,#075743 100%)}
.brand{display:flex;align-items:center;gap:12px;padding:0 7px 33px;border-bottom:1px solid #ffffff25}.brand-symbol{width:49px;height:49px;border-radius:14px;background:#158966;display:grid;place-items:center;box-shadow:0 2px 12px #032e2550}.brand strong{font-size:23px;line-height:1}.brand small{display:block;margin-top:5px;color:#c9ebda;font-size:11px;line-height:1.45}.close-menu{display:none}
.side-nav{display:flex;flex-direction:column;gap:6px;padding-top:23px}.side-link{width:100%;display:flex;align-items:center;gap:11px;min-height:43px;padding:11px 12px;border:0;border-radius:11px;color:#eaf9f1;font:inherit;font-size:12px;font-weight:700;text-align:left;background:transparent;cursor:pointer}.side-link:hover,.side-link.active{background:#118d6c}.group-label{font-size:10px;letter-spacing:1px;color:#b5dfcc;margin:26px 0 6px 11px;font-weight:800}.group-heading{display:flex;align-items:center;gap:10px;font-size:12px;font-weight:750;padding:8px 11px}.group-heading svg:last-child{margin-left:auto}.side-link.nested{padding-left:23px}.sidebar-footer{margin-top:auto;padding:15px 9px;display:flex;gap:10px;align-items:center;border-top:1px solid #ffffff28;font-size:11px;line-height:1.6}.sidebar-footer svg{flex-shrink:0}.content-area{flex:1;min-width:0}.topbar{height:74px;display:flex;justify-content:space-between;align-items:center;gap:15px;padding:0 28px;background:#fff;border-bottom:1px solid #e2eee8}.topbar-title h2{font-size:20px;margin:0;color:#143e33}.topbar-title p{font-size:12px;color:#6e867b;margin:5px 0 0}.topbar-right{display:flex;align-items:center;gap:15px}.top-search{display:flex;align-items:center;gap:10px;padding:9px 12px;background:#f7faf9;border:1px solid #dceae5;border-radius:11px;color:#678579}.top-search input{width:230px;border:0;background:transparent;font:inherit;font-size:12px;color:#153d31;outline:0}.top-search button{background:none;border:0;cursor:pointer;color:#46816b;display:grid;place-items:center}.notice-button,.logout{display:grid;place-items:center;cursor:pointer;border:0;background:#f1f8f4;color:#0d7859;width:38px;height:38px;border-radius:50%}.account{display:flex;align-items:center;gap:9px;padding-left:12px;border-left:1px solid #e6eee9}.avatar{width:40px;height:40px;border-radius:50%;background:#c7f2ed;display:grid;place-items:center;color:#158b80}.account-text strong{font-size:12px;display:block;max-width:130px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.account-text small{font-size:11px;color:#7a9286}.mobile-toggle{display:none}.mobile-backdrop{display:none}.layout-error{padding:11px 22px;background:#fee9e9;color:#a53636;font-size:13px}
@media(max-width:1120px){.top-search input{width:135px}.topbar{padding:0 16px}}@media(max-width:850px){.sidebar{position:fixed;z-index:101;transform:translateX(-100%);transition:transform .2s ease;top:0;bottom:0;left:0;overflow-y:auto}.sidebar.open{transform:translateX(0)}.mobile-backdrop{display:block;position:fixed;inset:0;z-index:100;background:#0007;border:0}.mobile-toggle,.close-menu{display:grid;place-items:center;border:0;background:transparent;cursor:pointer;color:inherit}.close-menu{margin-left:auto}.topbar-title{display:flex;align-items:center;gap:8px}.topbar{height:70px}.topbar-right{gap:7px}.account-text{display:none}}@media(max-width:550px){.top-search{display:none}.topbar-title h2{font-size:16px}.topbar-title p{font-size:11px}.account{padding-left:0;border:0}.avatar{width:34px;height:34px}.notice-button{width:33px;height:33px}}

</style>
