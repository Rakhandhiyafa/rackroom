# Menyalakan akun RackRoom (untuk pemula)

Setelah ini, pemain bisa masuk dengan GitHub dan progresnya ikut ke perangkat lain, dan kamu bisa melihat siapa saja yang bermain. Gratis, sekitar 30 menit. Kerjakan berurutan.

| Istilah | Artinya |
|---|---|
| **Supabase** | Layanan yang menyimpan akun dan progres pemain. |
| **Database** | Tempat data itu disimpan, berbentuk tabel. |
| **SQL** | Bahasa untuk memberi perintah ke database. Kamu hanya menyalin, tidak menulis. |
| **OAuth App** | Pendaftaran di GitHub supaya situsmu boleh memakai "Masuk dengan GitHub". |
| **Client ID** | Nomor pengenal pendaftaran itu. Boleh terlihat. |
| **Client secret** | Kata sandi pendaftaran itu. **Rahasia.** Hanya diisi di Supabase. |

Biarkan tab Supabase dan tab GitHub sama-sama terbuka, karena kamu akan bolak-balik menyalin.

## Bagian 1: Buat proyek Supabase

1. Buka <https://supabase.com/dashboard> dan daftar. Boleh langsung memakai akun GitHub-mu.
2. Buat proyek baru. Kalau diminta membuat *organization* dulu, isi nama bebas dan pilih paket **Free**.
3. Isi formulirnya:
   - Nama proyek: `rackroom`
   - Kata sandi database: buat yang kuat, lalu simpan di tempat aman. RackRoom tidak membutuhkannya.
   - Region: pilih yang dekat, misalnya **Singapore**.
   - Kalau ada pilihan **Data API**, biarkan menyala. Game memakainya.
4. Buat proyeknya dan tunggu beberapa menit sampai siap.

## Bagian 2: Siapkan database

1. Buka <https://github.com/Rakhandhiyafa/rackroom/blob/main/supabase/schema.sql>.
2. Di kanan atas kotak kode, klik ikon salin (**Copy raw file**).
3. Di Supabase, klik **SQL Editor** di menu kiri. Tempel di kotak kosong yang besar.
4. Klik **Run**.
5. Kalau muncul peringatan bahwa perintahnya bisa mengubah atau menghapus data, setujui. Database-mu masih kosong, dan file ini memang mengatur ulang hak akses.

**Yang harus terlihat:** `Success. No rows returned`.

Kalau muncul tulisan merah, jangan lanjut. Salin tulisannya dan kirim ke Claude.

## Bagian 3: Daftarkan situsmu di Supabase

1. Di menu kiri Supabase, klik **Authentication**.
2. Klik **URL Configuration**.
3. Di **Site URL**, ganti isinya dengan ini, lalu simpan:

```
https://rakhandhiyafa.github.io/rackroom/
```

4. Di **Redirect URLs**, tambahkan alamat ini, lalu simpan. Dua bintang di ujungnya harus ikut:

```
https://rakhandhiyafa.github.io/rackroom/**
```

## Bagian 4: Ambil Callback URL

1. Masih di **Authentication**, klik **Sign In / Providers**.
2. Klik **GitHub** di daftar. Bagian itu terbuka.
3. Salin **Callback URL**. Bentuknya `https://xxxx.supabase.co/auth/v1/callback`.

Biarkan halaman ini terbuka.

## Bagian 5: Daftarkan situsmu di GitHub

1. Di tab lain, buka <https://github.com/settings/applications/new>.
2. Isi:
   - **Application name**: `RackRoom`. Nama ini dilihat pemain saat masuk.
   - **Homepage URL**: `https://rakhandhiyafa.github.io/rackroom/`
   - **Authorization callback URL**: tempel Callback URL dari Bagian 4. Bukan alamat situsmu.
   - **Enable Device Flow**: jangan dicentang.
3. Klik **Register application**.
4. Salin **Client ID** ke Supabase, di kolom Client ID bagian GitHub.
5. Kembali ke GitHub, klik **Generate a new client secret**. Salin kodenya sekarang, karena hanya ditampilkan sekali.
6. Tempel di Supabase, di kolom Client Secret.
7. Di Supabase, nyalakan **GitHub enabled**, lalu klik **Save**.

**Client secret jangan dikirim ke siapa pun**, termasuk ke Claude, dan jangan ditaruh di file proyek.

## Bagian 6: Matikan pendaftaran lewat email

Situsmu hanya memakai tombol GitHub. Pendaftaran lewat email dimatikan supaya orang tidak membuat akun asal-asalan.

1. Masih di **Sign In / Providers**, klik **Email**.
2. Matikan, lalu klik **Save**.

Pilihan yang mengizinkan pengguna baru mendaftar (**Allow new users to sign up**) biarkan menyala.

## Bagian 7: Ambil dua nilai untuk game

1. Klik **Connect** di bagian atas halaman proyek Supabase.
2. Salin **Project URL**. Bentuknya `https://xxxx.supabase.co`.
3. Salin **Publishable key**. Awalannya `sb_publishable_`. Kalau tidak ada di sana, buka **Settings → API Keys**.

Kirim keduanya ke Claude, atau isi sendiri di `js/config.js`:

```js
const CLOUD={
  url:'https://xxxx.supabase.co',
  key:'sb_publishable_...',
  providers:['github'],
  region:'Singapore',
  contact:'alamat@emailmu'
};
```

- Dua nilai ini memang boleh terlihat publik. Yang **tidak boleh** adalah kunci berawalan `sb_secret_` atau yang bernama `service_role`.
- `contact` adalah email yang tampil di halaman privasi supaya pemain bisa menghubungimu. Semua orang bisa melihatnya, jadi pakai alamat yang memang untuk umum.

## Bagian 8: Perbarui situs

Buka PowerShell dan jalankan satu per satu:

```powershell
cd "C:\Rakhandhiya Fasya Albana\08 Personal Project\Project devops game"
```

```powershell
git add -A
```

```powershell
git commit -m "Nyalakan akun"
```

```powershell
git push
```

Tunggu sampai baris teratas di <https://github.com/Rakhandhiyafa/rackroom/actions> bercentang hijau.

## Bagian 9: Coba masuk

1. Buka <https://rakhandhiyafa.github.io/rackroom/play.html>. Kalau tombol **Masuk** belum terlihat, muat ulang sekali lagi. Di HP, tombolnya ada di daftar lab, paling bawah.
2. Klik **Masuk → Lanjut dengan GitHub**, lalu setujui.

**Yang harus terlihat:** kamu kembali ke game, dan tombolnya berubah menjadi **Akun**. Di dalamnya tertulis "Tersimpan pukul ...".

## Bagian 10: Jadikan dirimu admin

1. Di Supabase, buka **Authentication → Users**. Akunmu ada di sana. Salin emailnya persis.
2. Buka **SQL Editor**, buat query baru, dan tempel ini dengan emailmu:

```sql
insert into public.rr_admins select id from auth.users where email = 'emailmu@example.com' returning user_id;
```

3. Klik **Run**. **Yang harus terlihat:** satu baris hasil. Kalau kosong, emailnya tidak cocok.
4. Buka <https://rakhandhiyafa.github.io/rackroom/admin.html>.

## Bagian 11: Coba sebelum diumumkan

- [ ] Selesaikan satu lab, lalu masuk di browser lain atau di HP: labnya ikut.
- [ ] Keluar dari akun: progres tetap ada di browser itu.
- [ ] Kalau bisa, minta teman masuk dengan akunnya: dia muncul di halaman admin, dan dia sendiri tidak bisa membuka halaman itu.
- [ ] Minta teman itu memilih **Hapus akun**: dia hilang dari halaman admin.
- [ ] Baca `privacy.html`. Isinya harus sesuai kenyataan.

## Kalau ada masalah

| Yang terlihat | Solusinya |
|---|---|
| Tombol **Masuk** tidak ada | `url` atau `key` di `js/config.js` masih kosong, atau situsnya belum selesai diperbarui. |
| GitHub: `redirect_uri is not associated with this application` | **Authorization callback URL** di GitHub salah. Isinya harus Callback URL dari Supabase. |
| `Unsupported provider: provider is not enabled` | GitHub belum dinyalakan di Supabase, atau belum di-**Save**. |
| Setelah menyetujui, malah ke halaman depan atau `localhost` | **Site URL** atau **Redirect URLs** di Bagian 3 salah. Periksa dua bintang di ujungnya. |
| "Gagal masuk" di game | Biasanya client secret salah salin. Buat yang baru di GitHub, lalu tempel lagi di Supabase. |
| "Akun tidak menerima progresnya" | Bagian 2 belum berhasil. Jalankan ulang; aman diulang. |
| "Tidak ada koneksi" padahal internet lancar | Proyek Supabase mungkin sedang berhenti. Buka dashboard-nya dan jalankan lagi. |
| Halaman admin bilang akunmu bukan admin | Ulangi Bagian 10 dan pastikan muncul satu baris. |

## Yang perlu kamu tahu

- **Yang tersimpan di akun**: lab yang selesai, XP, ujian, dan shift terbaik. Lab yang belum selesai tetap di browser asalnya.
- **Pemain tanpa akun** dihitung per browser dengan nomor acak. Satu orang di HP dan laptop terhitung dua.
- **Progres bisa dipalsukan** oleh orang yang paham teknis. Jangan jadikan bukti resmi.
- **Paket gratis Supabase** berhenti sementara setelah seminggu tanpa aktivitas. Game tetap jalan dan progres menunggu di browser. Batasnya 50.000 pemain aktif per bulan dan database 500 MB.
- **Kamu menyimpan nama dan email orang.** Kesesuaiannya dengan UU Pelindungan Data Pribadi belum diperiksa pasal demi pasal.
- **Mematikan akun**: kosongkan `url` dan `key` di `js/config.js`, lalu ulangi Bagian 8.

## Nanti, kalau ingin menambah Google

1. Buka [Google Cloud Console](https://console.cloud.google.com), buat proyek, lalu buka **Google Auth Platform** dan isi data aplikasinya.
2. Di **Clients**, buat client jenis **Web application**:
   - **Authorized JavaScript origins**: `https://rakhandhiyafa.github.io`
   - **Authorized redirect URIs**: Callback URL yang sama dari Supabase.
3. Tempel Client ID dan Client Secret di Supabase, bagian **Google**, nyalakan, lalu **Save**.
4. Di Google, buka **Audience** dan pastikan aplikasinya tidak terbatas untuk penguji saja.
5. Ubah `js/config.js` menjadi `providers:['github','google']`, lalu ulangi Bagian 8.
