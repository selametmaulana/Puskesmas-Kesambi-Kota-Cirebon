
import { createRouter, createWebHistory } from 'vue-router'

// ============================================
// LAYOUT
// ============================================
import MainLayout from '../layouts/MainLayout.vue'
import AuthLayout from '../layouts/AuthLayout.vue'
import ImunisasiLayout from '../layouts/ImunisasiLayout.vue'
import PetugasObatLayout from '../layouts/PetugasObatLayout.vue'

// ============================================
// HALAMAN UTAMA
// ============================================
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

// ============================================
// MANAJEMEN USER DAN IMUNISASI
// ============================================
import ManajemenUser from '../views/ManajemenUser.vue'
import Imunisasi from '../views/Imunisasi.vue'
import BiasSd from '../views/BiasSd.vue'
import AktivasiAkun from '../views/AktivasiAkun.vue'

// ============================================
// AUTENTIKASI ROLE SUPABASE
// ============================================
import { getCurrentRole } from '../store/roleAuth'

// ============================================
// DASHBOARD BERDASARKAN ROLE
// ============================================
const homeByRole = {
  super_admin: 'dashboard',
  petugas_obat: 'dashboard-obat',
  imunisasi: 'imunisasi'
}

// ============================================
// ROUTER
// ============================================
const router = createRouter({
  history: createWebHistory(),

  routes: [
    // ========================================
    // SUPER ADMIN
    // ========================================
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
          meta: {
            title: 'Dashboard'
          }
        },
        {
          path: 'pasien',
          name: 'pasien',
          component: Pasien,
          meta: {
            title: 'Data Pasien'
          }
        },
        {
          path: 'pelayanan',
          name: 'pelayanan',
          component: Pelayanan,
          meta: {
            title: 'Data Pelayanan'
          }
        },
        {
          path: 'pegawai',
          name: 'pegawai',
          component: Pegawai,
          meta: {
            title: 'Data Pegawai'
          }
        },
        {
          path: 'artikel',
          name: 'artikel',
          component: Artikel,
          meta: {
            title: 'Artikel Kesehatan'
          }
        },
        {
          path: 'kegiatan',
          name: 'kegiatan',
          component: Kegiatan,
          meta: {
            title: 'Berita & Kegiatan'
          }
        },
        {
          path: 'jadwal',
          name: 'jadwal',
          component: Jadwal,
          meta: {
            title: 'Jadwal Pelayanan'
          }
        },
        {
          path: 'laporan',
          name: 'laporan',
          component: Laporan,
          meta: {
            title: 'Laporan'
          }
        },
        {
          path: 'pengaturan',
          name: 'pengaturan',
          component: Pengaturan,
          meta: {
            title: 'Pengaturan'
          }
        },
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

    // ========================================
    // PETUGAS PENGINGAT OBAT
    // ========================================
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
          component: Dashboard,
          meta: {
            title: 'Dashboard Pengingat Obat'
          }
        },
        {
          path: 'pasien',
          name: 'pasien-obat',
          component: Pasien,
          meta: {
            title: 'Data Pasien dan Pengingat Obat'
          }
        }
      ]
    },

    // ========================================
    // PELAYANAN IMUNISASI
    // ========================================
    {
      path: '/imunisasi',
      component: ImunisasiLayout,
      meta: {
        requiresAuth: true,
        allowedRoles: [
          'super_admin',
          'imunisasi'
        ]
      },
      children: [
        {
          path: '',
          name: 'imunisasi',
          component: Imunisasi,
          meta: {
            title: 'Pelayanan Imunisasi'
          }
        },

        // BIAS Anak SD / MI
        {
          path: 'bias',
          name: 'bias-sd',
          component: BiasSd,
          meta: {
            title: 'BIAS Anak SD / MI'
          }
        }
      ]
    },

    // ========================================
    // LOGIN
    // ========================================
    {
      path: '/login',
      component: AuthLayout,
      meta: {
        guestOnly: true
      },
      children: [
        {
          path: '',
          name: 'login',
          component: Login,
          meta: {
            title: 'Login SIPERO'
          }
        }
      ]
    },

    // ========================================
    // RESET PASSWORD
    // ========================================
    {
      path: '/reset-password',
      name: 'reset-password',
      component: ResetPassword,
      meta: {
        title: 'Reset Password'
      }
    },

    // ========================================
    // AKTIVASI AKUN
    // ========================================
    {
      path: '/aktivasi-akun',
      name: 'aktivasi-akun',
      component: AktivasiAkun,
      meta: {
        title: 'Aktivasi Akun'
      }
    },

    // ========================================
    // REDIRECT LAMA
    // ========================================
    {
      path: '/auth',
      redirect: '/login'
    },
    {
      path: '/register',
      redirect: '/login'
    },

    // ========================================
    // ROUTE TIDAK DITEMUKAN
    // ========================================
    {
      path: '/:pathMatch(.*)*',
      redirect: '/login'
    }
  ]
})

// ============================================
// NAVIGATION GUARD
// ============================================
router.beforeEach(async (to) => {

  // Reset password dan aktivasi akun
  // dapat dibuka tanpa login biasa.
  if (
    to.path === '/reset-password' ||
    to.path === '/aktivasi-akun'
  ) {
    return true
  }

  const requiresAuth = to.matched.some(
    route => route.meta.requiresAuth === true
  )

  const guestOnly = to.matched.some(
    route => route.meta.guestOnly === true
  )

  if (!requiresAuth && !guestOnly) {
    return true
  }

  // ========================================
  // PERIKSA SESI DAN ROLE
  // ========================================
  let akun = null

  try {
    akun = await getCurrentRole()
  } catch (error) {
    console.error(
      'Gagal memeriksa role pengguna:',
      error
    )
  }

  const halamanUtama = akun
    ? homeByRole[akun.role]
    : null

  // ========================================
  // JIKA SUDAH LOGIN
  // ========================================
  if (guestOnly) {

    if (!akun || !halamanUtama) {
      return true
    }

    return {
      name: halamanUtama,
      replace: true
    }
  }

  // ========================================
  // JIKA BELUM LOGIN
  // ========================================
  if (!akun) {
    return {
      name: 'login',
      query: {
        redirect: to.fullPath
      },
      replace: true
    }
  }

  // ========================================
  // VALIDASI ROLE
  // ========================================
  const bolehMasuk = to.matched.every(
    route => {
      const allowedRoles =
        route.meta.allowedRoles

      if (!Array.isArray(allowedRoles)) {
        return true
      }

      return allowedRoles.includes(
        akun.role
      )
    }
  )

  // ========================================
  // ROLE TIDAK DIIZINKAN
  // ========================================
  if (!bolehMasuk) {

    if (
      !halamanUtama ||
      to.name === halamanUtama
    ) {
      console.error(
        'Akses halaman ditolak:',
        to.fullPath
      )
      return false
    }

    return {
      name: halamanUtama,
      replace: true
    }
  }

  // ========================================
  // HANYA SUPER ADMIN
  // ========================================
  if (
    to.meta.superAdminOnly &&
    akun.role !== 'super_admin'
  ) {
    return {
      name: halamanUtama,
      replace: true
    }
  }

  return true
})

export default router
