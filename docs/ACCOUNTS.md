# Mengaktifkan akun RackRoom

Selama `js/config.js` kosong, situs berjalan tanpa akun dan tidak mengirim apa pun. Ikuti langkah ini untuk menyalakannya. Kira-kira setengah jam, gratis, dan tidak butuh server sendiri.

Deploy situsnya dulu. Login perlu alamat tetap, misalnya `https://namamu.github.io/rackroom/`. Di panduan ini alamat itu disebut **ALAMAT-SITUS**.

## 1. Buat database

1. Daftar di [supabase.com](https://supabase.com) dan buat proyek baru. Pilih region yang dekat, misalnya Singapore. Simpan kata sandi database-nya sendiri; RackRoom tidak memerlukannya.
2. Buka **SQL Editor**, tempel seluruh isi `supabase/schema.sql`, lalu **Run**. File ini aman dijalankan ulang.

## 2. Izinkan alamat situsmu

Buka **Authentication → URL Configuration**:

- **Site URL**: `ALAMAT-SITUS`
- **Redirect URLs**: tambahkan `ALAMAT-SITUS**`, misalnya `https://namamu.github.io/rackroom/**`. Untuk mencoba di komputer sendiri, tambahkan juga `http://localhost:8792/**`.

## 3. Nyalakan login

Buka **Authentication → Sign In / Providers**. Tiap penyedia menampilkan **Callback URL** berbentuk `https://xxxx.supabase.co/auth/v1/callback`. Salin alamat itu untuk langkah berikut. Cukup satu penyedia untuk mulai; GitHub paling cepat.

**GitHub**

1. GitHub → **Settings → Developer settings → OAuth Apps → New OAuth App**.
2. **Homepage URL**: `ALAMAT-SITUS`. **Authorization callback URL**: Callback URL dari Supabase.
3. Buat **client secret**, lalu isi Client ID dan secret itu di Supabase dan aktifkan GitHub.

**Google**

1. [Google Cloud Console](https://console.cloud.google.com) → buat proyek → atur layar persetujuan (nama aplikasi, email, tautan ke `ALAMAT-SITUS/privacy.html`), lalu terbitkan supaya bukan hanya penguji yang bisa masuk.
2. Buat **OAuth client ID** jenis **Web application**. **Authorized redirect URI**: Callback URL dari Supabase.
3. Isi Client ID dan secret di Supabase dan aktifkan Google.

Client secret hanya diisi di Supabase. Jangan pernah menaruhnya di file proyek ini.

## 4. Isi `js/config.js`

```js
const CLOUD={
  url:'https://xxxx.supabase.co',
  key:'sb_publishable_...',            // Settings → API Keys → Publishable key
  providers:['github','google'],       // hapus yang tidak kamu nyalakan
  region:'Singapore',
  contact:'alamat@emailmu'             // tampil di halaman privasi, jadi terlihat semua orang
};
```

Publishable key memang boleh terlihat publik. **Secret key** (`sb_secret_...`) atau `service_role` tidak boleh ada di sini.

Deploy ulang. Tombol **Masuk** muncul di game.

## 5. Jadikan dirimu admin

1. Masuk sekali di game dengan akunmu.
2. Di **SQL Editor**, jalankan dengan emailmu sendiri:

```sql
insert into public.rr_admins select id from auth.users where email = 'emailmu@example.com';
```

3. Buka `ALAMAT-SITUS/admin.html`. Tautannya juga muncul di dialog Akun, hanya untukmu.

## 6. Coba sebelum diumumkan

- [ ] Masuk, selesaikan satu lab, lalu masuk di browser lain: labnya ikut.
- [ ] Keluar: progres tetap ada di browser itu.
- [ ] Masuk dengan akun kedua yang bukan admin, buka `admin.html`: ditolak.
- [ ] Hapus akun kedua itu dari game: hilang dari halaman admin.

## Yang perlu kamu tahu

- **Yang tersimpan di akun**: lab yang selesai, XP, ujian, dan shift terbaik (sekitar 3 KB per pemain). Lab yang belum selesai tetap di browser.
- **Pemain tanpa akun** dihitung dengan nomor acak per browser, bukan per orang. Pemblokir iklan, Do Not Track, atau centang yang dimatikan membuat mereka tidak terhitung.
- **Progres bisa dipalsukan** oleh orang yang paham teknis, karena game berjalan di browser mereka. Jangan jadikan sertifikat atau peringkat sebagai bukti resmi.
- **Paket gratis Supabase** berhenti sementara setelah seminggu tanpa aktivitas dan perlu dibuka lagi dari dashboard. Selama berhenti, game tetap jalan dan progres menunggu di browser. Batasnya 50.000 pemain aktif per bulan dan database 500 MB.
- **Kamu menyimpan nama dan email orang.** Pastikan isi `privacy.html` sesuai kenyataan sebelum diumumkan. Kesesuaiannya dengan UU Pelindungan Data Pribadi belum diperiksa pasal demi pasal.
- **Mematikan akun**: kosongkan `url` dan `key`, lalu deploy ulang.
