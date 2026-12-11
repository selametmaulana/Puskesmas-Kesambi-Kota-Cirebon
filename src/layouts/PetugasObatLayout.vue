
<script setup>
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'

import {
  Pill,
  LayoutDashboard,
  Users,
  LogOut,
  Menu,
  X,
  ShieldCheck
} from 'lucide-vue-next'

import {
  getCurrentRole,
  logoutRole
} from '../store/roleAuth'

const router = useRouter()

const namaPetugas = ref('Petugas Pengingat Obat')
const menuOpen = ref(false)
const loggingOut = ref(false)
const errorMessage = ref('')

// ============================================
// MENU PETUGAS PENGINGAT OBAT
// ============================================

const menuItems = [
  {
    path: '/obat',
    name: 'Dashboard',
    icon: LayoutDashboard
  },
  {
    path: '/obat/pasien',
    name: 'Data Pasien & Pengingat',
    icon: Users
  }
]

// ============================================
// PROFIL PETUGAS
// ============================================

onMounted(async () => {
  try {
    const account = await getCurrentRole()

    if (account?.role === 'petugas_obat') {
      namaPetugas.value =
        account.nama || 'Petugas Pengingat Obat'
    }

  } catch (error) {
    console.error('Gagal mengambil profil:', error)
  }
})

// ============================================
// LOGOUT
// ============================================

async function logout() {
  if (loggingOut.value) return

  loggingOut.value = true
  errorMessage.value = ''

  try {
    await logoutRole()
    await router.replace('/login')

  } catch (error) {
    errorMessage.value =
      error.message || 'Gagal keluar dari akun.'
  } finally {
    loggingOut.value = false
  }
}

function closeMenu() {
  menuOpen.value = false
}
</script>

<template>
  <div class="petugas-layout">

    <!-- SIDEBAR -->
    <aside
      class="sidebar"
      :class="{ open: menuOpen }"
    >

      <!-- BRAND -->
      <div class="sidebar-brand">
        <div class="brand-icon">
          <Pill :size="27" />
        </div>

        <div>
          <h2>SIPERO</h2>
          <p>Petugas Pengingat Obat</p>
        </div>

        <button
          class="close-mobile"
          type="button"
          aria-label="Tutup menu"
          @click="closeMenu"
        >
          <X :size="20" />
        </button>
      </div>

      <!-- USER INFO -->
      <div class="user-profile">
        <div class="profile-avatar">
          <ShieldCheck :size="22" />
        </div>

        <div class="profile-info">
          <strong>{{ namaPetugas }}</strong>
          <small>Petugas Pelayanan Obat</small>
        </div>
      </div>

      <!-- NAVIGATION -->
      <div class="sidebar-label">
        MENU PELAYANAN
      </div>

      <nav class="sidebar-nav">
        <router-link
          v-for="item in menuItems"
          :key="item.path"
          :to="item.path"
          class="nav-link"
          active-class="active"
          exact-active-class="active"
          @click="closeMenu"
        >
          <component
            :is="item.icon"
            :size="19"
          />

          <span>{{ item.name }}</span>
        </router-link>
      </nav>

      <!-- BOTTOM -->
      <div class="sidebar-bottom">
        <button
          type="button"
          class="logout-button"
          :disabled="loggingOut"
          @click="logout"
        >
          <LogOut :size="19" />
          {{ loggingOut ? 'Keluar...' : 'Keluar Akun' }}
        </button>

        <div class="sidebar-footer">
          Puskesmas Kesambi
          <br />
          Kota Cirebon
        </div>
      </div>

    </aside>

    <!-- MOBILE OVERLAY -->
    <button
      v-if="menuOpen"
      type="button"
      class="mobile-overlay"
      aria-label="Tutup navigasi"
      @click="closeMenu"
    ></button>

    <!-- MAIN CONTENT -->
    <div class="main-wrapper">

      <!-- HEADER -->
      <header class="topbar">
        <div class="topbar-left">

          <button
            type="button"
            class="menu-toggle"
            aria-label="Buka menu"
            @click="menuOpen = !menuOpen"
          >
            <Menu :size="23" />
          </button>

          <div>
            <h3>Pelayanan Pengingat Obat</h3>
            <p>
              Puskesmas Kesambi Kota Cirebon
            </p>
          </div>
        </div>

        <div class="topbar-role">
          <ShieldCheck :size="16" />
          Petugas Obat
        </div>
      </header>

      <!-- ERROR -->
      <div
        v-if="errorMessage"
        class="error-message"
        role="alert"
      >
        {{ errorMessage }}
      </div>

      <!-- HALAMAN DASHBOARD / PASIEN -->
      <main class="page-content">
        <router-view />
      </main>

    </div>

  </div>
</template>

<style scoped>
/* =========================
   LAYOUT
========================= */

.petugas-layout {
  display: flex;
  min-height: 100vh;
  background: #f5f9f7;
  color: #173e34;
}

/* =========================
   SIDEBAR
========================= */

.sidebar {
  width: 270px;
  min-height: 100vh;
  background: linear-gradient(
    180deg,
    #075441,
    #064235
  );
  color: white;
  display: flex;
  flex-direction: column;
  padding: 26px 17px;
  box-sizing: border-box;
  flex-shrink: 0;
}

.sidebar-brand {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 30px;
}

.brand-icon {
  width: 46px;
  height: 46px;
  border-radius: 14px;
  background: #158768;
  display: flex;
  align-items: center;
  justify-content: center;
}

.sidebar-brand h2 {
  font-size: 23px;
  margin: 0;
  font-weight: 800;
}

.sidebar-brand p {
  font-size: 11px;
  margin: 4px 0 0;
  color: #b7dfd0;
}

.close-mobile {
  display: none;
}

/* =========================
   PROFILE
========================= */

.user-profile {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 15px 11px;
  background: rgba(255,255,255,.08);
  border-radius: 13px;
  margin-bottom: 29px;
  min-width: 0;
}

.profile-avatar {
  width: 40px;
  height: 40px;
  border-radius: 12px;
  background: #208d70;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.profile-info {
  min-width: 0;
}

.profile-info strong {
  display: block;
  font-size: 12px;
  overflow-wrap: anywhere;
}

.profile-info small {
  color: #b6daca;
  font-size: 11px;
}

/* =========================
   NAVIGATION
========================= */

.sidebar-label {
  color: #a3d0c0;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 1.5px;
  margin: 0 0 12px 13px;
}

.sidebar-nav {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.nav-link {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px;
  border-radius: 11px;
  text-decoration: none;
  color: #e3f9ee;
  font-size: 13px;
  font-weight: 600;
  transition: .2s ease;
}

.nav-link:hover {
  background: rgba(255,255,255,.1);
}

.nav-link.active {
  background: #17876a;
  color: #fff;
}

/* =========================
   SIDEBAR BOTTOM
========================= */

.sidebar-bottom {
  margin-top: auto;
  padding-top: 25px;
}

.logout-button {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px;
  background: transparent;
  color: #f3fffa;
  border: none;
  border-radius: 11px;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.logout-button:hover {
  background: rgba(255,255,255,.12);
}

.logout-button:disabled {
  opacity: .6;
  cursor: wait;
}

.sidebar-footer {
  font-size: 11px;
  line-height: 1.8;
  color: #a6d1c2;
  border-top: 1px solid rgba(255,255,255,.14);
  padding: 18px 13px 0;
  margin-top: 18px;
}

/* =========================
   MAIN
========================= */

.main-wrapper {
  flex: 1;
  min-width: 0;
}

.topbar {
  height: 83px;
  background: white;
  border-bottom: 1px solid #e0ebe5;
  padding: 0 28px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 15px;
}

.topbar-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.topbar h3 {
  margin: 0;
  font-size: 17px;
  color: #194639;
}

.topbar p {
  margin: 5px 0 0;
  color: #7b9389;
  font-size: 12px;
}

.topbar-role {
  display: flex;
  align-items: center;
  gap: 7px;
  background: #eaf8f1;
  color: #078563;
  padding: 9px 13px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
}

.page-content {
  padding: 26px;
  width: 100%;
  box-sizing: border-box;
}

.error-message {
  background: #fff0f0;
  color: #b33434;
  padding: 13px 20px;
  margin: 15px 26px 0;
  border-radius: 10px;
  font-size: 13px;
}

.menu-toggle {
  display: none;
}

.mobile-overlay {
  display: none;
}

/* =========================
   MOBILE
========================= */

@media (max-width: 850px) {
  .sidebar {
    position: fixed;
    z-index: 100;
    top: 0;
    bottom: 0;
    left: 0;
    transform: translateX(-100%);
    transition: transform .25s ease;
    overflow-y: auto;
  }

  .sidebar.open {
    transform: translateX(0);
  }

  .mobile-overlay {
    display: block;
    position: fixed;
    inset: 0;
    z-index: 99;
    background: rgba(0, 0, 0, .45);
    border: 0;
  }

  .menu-toggle,
  .close-mobile {
    display: flex;
    align-items: center;
    justify-content: center;
    border: 0;
    background: transparent;
    color: inherit;
    cursor: pointer;
  }

  .close-mobile {
    margin-left: auto;
  }

  .topbar {
    padding: 0 17px;
  }

  .topbar-role {
    display: none;
  }

  .page-content {
    padding: 15px;
  }
}

@media (max-width: 480px) {
  .topbar h3 {
    font-size: 14px;
  }

  .topbar p {
    font-size: 11px;
  }
}
</style>
