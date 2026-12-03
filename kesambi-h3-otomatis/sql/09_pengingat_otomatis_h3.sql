-- MIGRASI 09: Pengingat otomatis H-3 (72 jam sebelum jadwal pengambilan, WIB)
-- Dipasang setelah migrasi 01,02,04,06,07,08 dari paket Puskesmas Kesambi.
-- PENTING: Semua jadwal lama tetap MANUAL (kirim_otomatis=false).
-- Tidak mengaktifkan Cron / Cloud API dan tidak mengirim WA dengan menjalankan SQL ini.
BEGIN;

ALTER TABLE public.pengingat_obat
  ADD COLUMN IF NOT EXISTS kirim_otomatis boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS kirim_pada timestamptz;

-- Backfill hanya waktu perhitungan, TIDAK mengaktifkan pengiriman jadwal lama.
UPDATE public.pengingat_obat
SET kirim_pada = jadwal_ambil - interval '72 hours'
WHERE kirim_pada IS DISTINCT FROM (jadwal_ambil - interval '72 hours');

-- Hitung waktu H-3 di server, agar frontend tidak dapat memalsukan waktu kirim.
CREATE OR REPLACE FUNCTION private.hitung_kirim_h3()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.kirim_pada := NEW.jadwal_ambil - interval '72 hours';
  IF NEW.kirim_otomatis THEN
    IF NEW.status <> 'terjadwal' THEN
      RAISE EXCEPTION 'Pengiriman otomatis hanya boleh pada jadwal berstatus terjadwal';
    END IF;
    IF NEW.kirim_pada <= now() + interval '1 minute' THEN
      RAISE EXCEPTION 'Untuk otomatis H-3, tanggal pengambilan harus lebih dari 3 hari dari sekarang';
    END IF;
    IF NEW.manual_sent_at IS NOT NULL OR NEW.manual_chat_opened_at IS NOT NULL THEN
      RAISE EXCEPTION 'Jadwal yang telah diproses manual tidak dapat diubah menjadi otomatis';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_pengingat_h3 ON public.pengingat_obat;
CREATE TRIGGER trg_pengingat_h3
BEFORE INSERT OR UPDATE OF jadwal_ambil,kirim_otomatis
ON public.pengingat_obat
FOR EACH ROW EXECUTE FUNCTION private.hitung_kirim_h3();

ALTER TABLE public.pengingat_obat
  DROP CONSTRAINT IF EXISTS pengingat_h3_valid_check;
ALTER TABLE public.pengingat_obat
  ADD CONSTRAINT pengingat_h3_valid_check
    CHECK (NOT kirim_otomatis OR kirim_pada IS NOT NULL);

-- Hanya Super Admin aktif di RLS 02 yang boleh menambah/ubah opsi ini.
-- Revoke all update column grants dahulu, lalu berikan daftar kolom terbatas.
REVOKE UPDATE ON public.pengingat_obat FROM authenticated;
GRANT INSERT (pasien_id, jadwal_ambil, catatan_internal, kirim_otomatis)
  ON public.pengingat_obat TO authenticated;
GRANT UPDATE (jadwal_ambil, catatan_internal, kirim_otomatis)
  ON public.pengingat_obat TO authenticated;

CREATE INDEX IF NOT EXISTS idx_pengingat_h3_antrian
ON public.pengingat_obat (kirim_pada, id)
WHERE status='terjadwal' AND kirim_otomatis=true;

-- Ganti RPC klaim lama: TIDAK menggunakan jadwal_ambil sebagai waktu kirim lagi.
-- Mengambil hanya pengingat yang secara eksplisit dipilih H-3,
-- tidak pernah mengklaim pengingat WhatsApp manual.
CREATE OR REPLACE FUNCTION public.claim_due_pengingat_obat(batch_size integer DEFAULT 15)
RETURNS TABLE (id uuid, no_wa text, jadwal_ambil timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  -- Jangan otomatis retry pengiriman yang hasilnya tidak pasti.
  UPDATE public.pengingat_obat r
  SET status='perlu_tinjau', last_error='Worker terhenti; cek WhatsApp Manager sebelum tindakan baru'
  WHERE r.status='diproses' AND r.claimed_at < now() - interval '15 minutes';

  -- Jadwal H-3 yang terlewat terlalu jauh tidak boleh dikirim mendadak.
  UPDATE public.pengingat_obat r
  SET status='kedaluwarsa', last_error='Jendela waktu pengingat H-3 terlewat (>2 jam)'
  WHERE r.status='terjadwal' AND r.kirim_otomatis
    AND r.kirim_pada < now() - interval '2 hours';

  RETURN QUERY
  WITH candidates AS (
    SELECT r.id
    FROM public.pengingat_obat r
    JOIN public.pasien p ON p.id=r.pasien_id
    WHERE r.status='terjadwal'
      AND r.kirim_otomatis=true
      AND r.kirim_pada <= now()
      AND r.kirim_pada >= now() - interval '2 hours'
      AND r.jadwal_ambil > now()
      AND r.manual_sent_at IS NULL
      AND r.wa_message_id IS NULL
      AND COALESCE(r.status_pengambilan, 'belum_diambil')='belum_diambil'
      AND p.status='Aktif'
      AND p.archived_at IS NULL
      AND p.wa_opt_in = true
      AND p.no_wa ~ '^62[0-9]{8,13}$'
    ORDER BY r.kirim_pada ASC
    LIMIT LEAST(GREATEST(batch_size,1),15)
    FOR UPDATE OF r SKIP LOCKED
  ), claimed AS (
    UPDATE public.pengingat_obat r
      SET status='diproses', claimed_at=now(), attempts=attempts+1
    FROM candidates c WHERE r.id=c.id
    RETURNING r.id, r.pasien_id, r.jadwal_ambil
  )
  SELECT c.id, p.no_wa, c.jadwal_ambil
  FROM claimed c JOIN public.pasien p ON p.id=c.pasien_id;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_due_pengingat_obat(integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_due_pengingat_obat(integer)
  TO service_role;

-- Hindari pengiriman manual atas jadwal yang dipilih H-3.
CREATE OR REPLACE FUNCTION public.catat_buka_chat_wa(reminder_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF (SELECT auth.uid()) IS NULL OR NOT private.is_active_super_admin() THEN
    RAISE EXCEPTION 'Akses ditolak';
  END IF;
  UPDATE public.pengingat_obat r
  SET manual_chat_opened_at=now(), manual_chat_opened_by=(SELECT auth.uid())
  WHERE r.id=reminder_id AND r.status='terjadwal' AND NOT r.kirim_otomatis
    AND EXISTS (
      SELECT 1 FROM public.pasien p
      WHERE p.id=r.pasien_id AND p.status='Aktif' AND p.archived_at IS NULL
        AND p.wa_opt_in AND p.no_wa IS NOT NULL
    );
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO private.manual_wa_events(pengingat_id,action,actor_id)
  VALUES(reminder_id,'chat_link_clicked',(SELECT auth.uid()));
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.konfirmasi_kirim_manual(reminder_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF (SELECT auth.uid()) IS NULL OR NOT private.is_active_super_admin() THEN
    RAISE EXCEPTION 'Akses ditolak';
  END IF;
  UPDATE public.pengingat_obat r
  SET status='dikirim_manual', manual_sent_at=now(), manual_confirmed_by=(SELECT auth.uid())
  WHERE r.id=reminder_id AND r.status='terjadwal' AND NOT r.kirim_otomatis
    AND r.manual_chat_opened_at IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.pasien p
      WHERE p.id=r.pasien_id AND p.status='Aktif' AND p.archived_at IS NULL
        AND p.wa_opt_in AND p.no_wa IS NOT NULL
    );
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO private.manual_wa_events(pengingat_id,action,actor_id)
  VALUES(reminder_id,'staff_confirmed_sent',(SELECT auth.uid()));
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.catat_buka_chat_wa(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.konfirmasi_kirim_manual(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.catat_buka_chat_wa(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.konfirmasi_kirim_manual(uuid) TO authenticated;
COMMIT;

-- Sesudah migration, verifikasi dengan:
-- SELECT id, jadwal_ambil, kirim_pada, kirim_otomatis, status
-- FROM public.pengingat_obat ORDER BY created_at DESC LIMIT 20;
-- Catatan: kirim_pada untuk jadwal MANUAL hanyalah hasil kalkulasi; tidak mengaktifkan WA.
