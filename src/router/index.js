
import { createRouter, createWebHistory } from 'vue-router'

// Layout
import MainLayout from '../layouts/MainLayout.vue'
import AuthLayout from '../layouts/AuthLayout.vue'
import ImunisasiLayout from '../layouts/ImunisasiLayout.vue'

// Halaman utama
import Dashboard from '../views/Dashboard.vue'
import Login from '../views/Login.vue'
import Pasien from '../views/Pasien.vue'
import Pelayanan from '../views/Pelayanan.vue'
import Pegawai from '../views/Pegawai.vue'
import Artikel from '../views/Artikel.vue'
import Kegiatan from '../views/Kegiatan.vue'
import Jadwal from '../views/Jadwal.vue'
import Laporan from '../views/Laporan.vue'
import Pengaturan from '../views/Pengaturan.vue'
import ResetPassword from '../views/ResetPassword.vue'

// Halaman manajemen user dan imunisasi
import ManajemenUser from '../views/ManajemenUser.vue'
import Imunisasi from '../views/Imunisasi.vue'
import AktivasiAkun from '../views/AktivasiAkun.vue'
import PetugasObatLayout from '../layouts/PetugasObatLayout.vue'

// Autentikasi berdasarkan role Supabase
import { getCurrentRole } from '../store/roleAuth'

const router = createRouter({
  history: createWebHistory(),

  routes: [
    // ==========================================
    // HALAMAN SUPER ADMIN
    // ==========================================
    {
      path: '/',
      component: MainLayout,
      meta: {
        requiresAuth: true,
        allowedRoles: ['super_admin']
      },
      children: [
        {
          path: '',
          name: 'dashboard',
          component: Dashboard,
          meta: { title: 'Dashboard' }
        },
        {
          path: 'pasien',
          name: 'pasien',
          component: Pasien,
          meta: { title: 'Data Pasien' }
        },
        {
          path: 'pelayanan',
          name: 'pelayanan',
          component: Pelayanan,
          meta: { title: 'Data Pelayanan' }
        },
        {
          path: 'pegawai',
          name: 'pegawai',
          component: Pegawai,
          meta: { title: 'Data Pegawai' }
        },
        {
          path: 'artikel',
          name: 'artikel',
          component: Artikel,
          meta: { title: 'Artikel Kesehatan' }
        },
        {
          path: 'kegiatan',
          name: 'kegiatan',
          component: Kegiatan,
          meta: { title: 'Berita & Kegiatan' }
        },
        {
          path: 'jadwal',
          name: 'jadwal',
          component: Jadwal,
          meta: { title: 'Jadwal Pelayanan' }
        },
        {
          path: 'laporan',
          name: 'laporan',
          component: Laporan,
          meta: { title: 'Laporan' }
        },
        {
          path: 'pengaturan',
          name: 'pengaturan',
          component: Pengaturan,
          meta: { title: 'Pengaturan' }
        },

        // Hanya Super Admin
        {
          path: 'manajemen-user',
          name: 'manajemen-user',
          component: ManajemenUser,
          meta: {
            title: 'Manajemen User',
            superAdminOnly: true
          }
        }
      ]
    },

    // ==========================================
    // HALAMAN KHUSUS PELAYANAN IMUNISASI
    // ==========================================
    {
      path: '/imunisasi',
      component: ImunisasiLayout,
      meta: {
        requiresAuth: true,
        allowedRoles: ['super_admin', 'imunisasi']
      },
      children: [
        {
          path: '',
          name: 'imunisasi',
          component: Imunisasi,
          meta: { title: 'Pelayanan Imunisasi' }
        }
      ]
      
    },

{
  path: '/obat',
  component: PetugasObatLayout,
  meta: {
    requiresAuth: true,
    allowedRoles: ['petugas_obat']
  },
  children: [
    {
      path: '',
      name: 'dashboard-obat',
      component: Dashboard
    },
    {
      path: '/pasien',
      name: 'pasien',
      component: Pasien
    }
  ]
},

    // ==========================================
    // HALAMAN LOGIN
    // ==========================================
    {
      path: '/login',
      component: AuthLayout,
      meta: { guestOnly: true },
      children: [
        {
          path: '',
          name: 'login',
          component: Login
        }
      ]
    },

    // ==========================================
    // HALAMAN PUBLIK AUTENTIKASI
    // ==========================================
    {
      path: '/reset-password',
      name: 'reset-password',
      component: ResetPassword,
      meta: { title: 'Reset Password' }
    },
    {
      path: '/aktivasi-akun',
      name: 'aktivasi-akun',
      component: AktivasiAkun,
      meta: { title: 'Aktivasi Akun' }
    },

    // Redirect lama
    {
      path: '/auth',
      redirect: '/login'
    },
    {
      path: '/register',
      redirect: '/login'
    },

    // Route tidak ditemukan
    {
      path: '/:pathMatch(.*)*',
      redirect: '/'
    }
  ]
})



// ============================================
// NAVIGATION GUARD BERDASARKAN ROLE
// ============================================
router.beforeEach(async (to) => {
  // Halaman pemulihan dan aktivasi harus bisa
  // dibuka tanpa login biasa.
  if (
    to.path === '/reset-password' ||
    to.path === '/aktivasi-akun'
  ) {
    return true
  }

  const requiresAuth = to.meta.requiresAuth === true
  const guestOnly = to.meta.guestOnly === true

  // Route yang tidak membutuhkan autentikasi
  if (!requiresAuth && !guestOnly) {
    return true
  }

  let akun = null

  try {
    akun = await getCurrentRole()
  } catch (error) {
    console.error(
      'Gagal memeriksa role pengguna:',
      error
    )
  }

  // Pengguna yang sudah login
  // tidak perlu membuka halaman login lagi.
  if (guestOnly) {
    if (akun?.role === 'super_admin') {
      return { name: 'dashboard' }
    }

    if (akun?.role === 'imunisasi') {
      return { name: 'imunisasi' }
    }

    return true
  }

  // Belum login atau tidak memiliki akses aktif
  if (!akun) {
    return {
      name: 'login',
      query: { redirect: to.fullPath }
    }
  }

  // Periksa apakah role boleh membuka halaman.
  const allowedRoles = to.meta.allowedRoles

  if (
    Array.isArray(allowedRoles) &&
    !allowedRoles.includes(akun.role)
  ) {
    return {
      name: akun.role === 'imunisasi'
        ? 'imunisasi'
        : 'dashboard'
    }
  }

  // Perlindungan tambahan halaman manajemen user
  if (
    to.meta.superAdminOnly &&
    akun.role !== 'super_admin'
  ) {
    return { name: 'imunisasi' }
  }

  return true
})

export default router
