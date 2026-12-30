# Menayangkan RackRoom di internet (untuk pemula)

Panduan ini membuat game-mu bisa dibuka siapa saja lewat alamat seperti `https://namamu.github.io/rackroom/`. Gratis. Siapkan waktu sekitar 30 menit, dan kerjakan berurutan.

Kamu tidak perlu bisa coding. Kamu hanya mengklik beberapa tombol dan menyalin beberapa perintah.

## Kenalan dulu dengan istilahnya

| Istilah | Artinya |
|---|---|
| **GitHub** | Situs tempat menyimpan file proyek. |
| **Repo** (repository) | Satu folder proyek di GitHub. |
| **GitHub Pages** | Layanan GitHub yang mengubah isi repo menjadi situs web. |
| **Git** | Program di komputermu yang mengirim file ke GitHub. Sudah terpasang. |
| **Commit** | Menyimpan satu versi proyek, seperti "Save" yang diberi catatan. |
| **Push** | Mengirim versi itu ke GitHub. |
| **PowerShell** | Jendela tempat mengetik perintah. Sudah ada di Windows. |

## Bagian 1: Siapkan akun GitHub

Sudah punya akun? Masuk di <https://github.com>, lalu lanjut ke Bagian 2.

1. Buka <https://github.com/signup>.
2. Isi email, kata sandi, dan **Username**. Username akan menjadi bagian dari alamat situsmu, jadi pilih yang enak dibaca.
3. Buka emailmu dan masukkan kode verifikasi dari GitHub.

**Catat username-mu.** Di panduan ini, setiap tulisan `NAMAMU` harus kamu ganti dengan username itu.

> Lupa username? Klik foto profil di kanan atas GitHub. Username ada di baris paling atas.

## Bagian 2: Ambil alamat email samaran

Git mencatat alamat email di setiap versi yang kamu simpan, dan semua orang bisa melihatnya. GitHub menyediakan alamat samaran supaya email aslimu tidak terlihat.

1. Klik foto profil di kanan atas, lalu **Settings**.
2. Di menu kiri, klik **Emails**.
3. Centang **Keep my email addresses private**.
4. Di dekat centang itu ada alamat yang berakhiran `@users.noreply.github.com`, contohnya `12345678+namamu@users.noreply.github.com`.
5. Salin alamat itu secara lengkap, termasuk angka dan tanda `+`. Tempel dulu di Notepad.

## Bagian 3: Buat repo kosong

1. Buka <https://github.com/new>.
2. Di **Repository name**, ketik `rackroom`.
3. Pilih **Public**. Pada akun gratis, GitHub Pages hanya jalan untuk repo publik.
4. Biarkan pilihan README, .gitignore, dan license **mati atau kosong**. Ini penting: kalau repo-nya berisi file, pengiriman nanti ditolak.
5. Klik **Create repository**.

**Yang harus terlihat:** halaman berisi beberapa contoh perintah, dengan alamat `https://github.com/NAMAMU/rackroom` di atas. Abaikan contoh perintahnya; pakai yang di panduan ini. Biarkan halaman itu terbuka.

> **Public** berarti semua orang bisa membaca file proyek ini, termasuk folder `docs`. File `rackroom-repo.zip` tidak ikut terkirim.

## Bagian 4: Buka PowerShell di folder proyek

1. Tekan tombol **Windows** di keyboard, ketik `powershell`, lalu klik **Windows PowerShell**. Muncul jendela berisi teks.
2. Salin perintah di bawah, klik kanan di jendela itu untuk menempel, lalu tekan **Enter**. Tanda kutipnya harus ikut.

```powershell
cd "C:\Rakhandhiya Fasya Albana\08 Personal Project\Project devops game"
```

**Yang harus terlihat:** baris terakhir sekarang diawali `PS C:\Rakhandhiya Fasya Albana\08 Personal Project\Project devops game>`.

Semua perintah berikutnya dijalankan di jendela yang sama, **satu per satu**: salin, tempel, Enter, tunggu selesai. Kalau jendelanya tertutup, buka lagi dan ulangi perintah `cd` ini.

> Kalau tidak ada tulisan apa pun setelah Enter, biasanya itu berarti berhasil.

## Bagian 5: Perkenalkan dirimu ke Git

Cukup sekali. Ganti isi tanda kutip dengan alamat samaran dari Bagian 2:

```powershell
git config user.email "12345678+namamu@users.noreply.github.com"
```

Lalu nama yang ingin ditampilkan ke publik:

```powershell
git config user.name "Rkhnn"
```

Periksa hasilnya:

```powershell
git config user.email
```

**Yang harus terlihat:** alamat samaranmu. Kalau salah ketik, jalankan lagi perintah pertama dengan alamat yang benar.

## Bagian 6: Simpan versi pertama

Pilih semua file:

```powershell
git add -A
```

Mungkin muncul peringatan `LF will be replaced by CRLF`. Itu tidak masalah.

Simpan sebagai satu versi:

```powershell
git commit -m "RackRoom versi pertama"
```

**Yang harus terlihat:** baris seperti `104 files changed`, lalu daftar panjang `create mode ...`.

## Bagian 7: Kirim ke GitHub

Beri tahu Git ke mana file dikirim. **Ganti `NAMAMU` dulu:**

```powershell
git remote add origin https://github.com/NAMAMU/rackroom.git
```

Periksa alamatnya:

```powershell
git remote -v
```

**Yang harus terlihat:** dua baris berisi alamat repo-mu, dengan username yang benar.

Sekarang kirim:

```powershell
git push -u origin main
```

Biasanya muncul jendela login GitHub:

1. Klik **Sign in with your browser**.
2. Di browser, masuk kalau diminta, lalu setujui permintaan dari **Git Credential Manager**. Itu bagian dari Git di komputermu.
3. Kembali ke PowerShell dan tunggu.

**Yang harus terlihat:** di bagian akhir ada `* [new branch]      main -> main`.

Muat ulang halaman repo di browser. File-file proyekmu sekarang ada di sana.

## Bagian 8: Nyalakan situsnya

1. Di halaman repo, klik **Settings** di deretan menu atas. Ini Settings milik repo, bukan yang ada di foto profil.
2. Di menu kiri, klik **Pages**.
3. Di bawah **Build and deployment**, buka pilihan **Source** dan pilih **GitHub Actions**. Pilihannya tersimpan sendiri. Abaikan saran template di bawahnya.
4. Klik **Actions** di deretan menu atas.
5. Di kiri, klik **Deploy to GitHub Pages**.
6. Di kanan, klik **Run workflow**. Pada kotak kecil yang muncul, klik lagi tombol **Run workflow**.
7. Tunggu beberapa detik, lalu muat ulang halaman. Muncul baris baru paling atas.

Arti tandanya:

- **Kuning berputar**: sedang dikerjakan. Tunggu beberapa menit.
- **Centang hijau**: berhasil, situsmu sudah tayang.
- **Silang merah**: ada yang gagal. Lihat bagian "Kalau ada masalah".

> Baris yang lebih lama mungkin bersilang merah. Itu percobaan otomatis saat kamu mengirim file, ketika Pages belum menyala. Abaikan. Yang penting baris paling atas.

## Bagian 9: Buka situsmu

Alamatnya, dengan `NAMAMU` diganti:

```
https://NAMAMU.github.io/rackroom/
```

Periksa satu per satu:

- [ ] Halaman depan terbuka, gambar dan logonya muncul.
- [ ] Tombol **Main** membuka game.
- [ ] Di terminal game, ketik `pwd` lalu Enter: ada jawabannya.
- [ ] Buka juga dari HP.

Kalau muncul **404**, tunggu lima menit lalu muat ulang. Halaman baru kadang butuh waktu.

**Progresmu yang lama** tersimpan di alamat `localhost`, jadi tidak otomatis pindah. Buka game yang lama → daftar lab → **Cadangan** → unduh file-nya. Lalu buka game di alamat baru → daftar lab → **Cadangan** → pulihkan file itu.

Selesai. Alamat itu sudah bisa kamu bagikan.

## Nanti, kalau ada perubahan

Buka PowerShell, jalankan perintah `cd` dari Bagian 4, lalu tiga perintah ini:

```powershell
git add -A
```

```powershell
git commit -m "Tulis singkat apa yang berubah"
```

```powershell
git push
```

Situs diperbarui sendiri dalam beberapa menit. Kamu tidak perlu mengulang bagian lain. Kalau ada tes yang gagal, versi lama tetap tayang, jadi situsmu tidak rusak.

## Kalau ada masalah

Cari tulisan yang mirip dengan yang kamu lihat.

**Di PowerShell**

| Tulisan yang muncul | Artinya dan solusinya |
|---|---|
| `not a git repository` | Kamu belum berada di folder proyek. Jalankan perintah `cd` dari Bagian 4. |
| `Author identity unknown` atau `Please tell me who you are` | Bagian 5 terlewat. Kerjakan, lalu ulangi Bagian 6. |
| `nothing to commit` | Tidak ada perubahan baru. Versinya sudah tersimpan, lanjut saja. |
| `remote origin already exists` | Alamatnya sudah pernah diisi. Perbaiki dengan `git remote set-url origin https://github.com/NAMAMU/rackroom.git` |
| `Repository not found` | Username atau nama repo salah, atau kamu login dengan akun lain. Periksa dengan `git remote -v`. |
| `src refspec main does not match any` | Belum ada versi yang disimpan. Kerjakan Bagian 6 dulu. |
| `rejected` dan `fetch first` | Repo di GitHub tidak kosong. Kalau repo itu baru dibuat dan isinya hanya README, hapus lewat **Settings** repo, bagian paling bawah, lalu buat lagi seperti Bagian 3. |
| `email privacy restrictions` | Versi tersimpan dengan email aslimu. Ulangi Bagian 5, jalankan `git commit --amend --reset-author --no-edit`, lalu kirim lagi. |
| Jendela login tidak muncul | Lihat apakah jendelanya ada di belakang jendela lain atau di taskbar. |

**Di GitHub**

| Yang terlihat | Solusinya |
|---|---|
| `deploy` merah dengan tulisan `Get Pages site failed` | Source belum **GitHub Actions**. Ulangi Bagian 8 dari nomor 1. |
| `test` merah | Klik baris merah itu, klik `test`, lalu cari baris yang diawali `FAIL`. |
| **Run workflow** tidak ada | Pastikan **Deploy to GitHub Pages** di kiri sudah diklik, dan file proyek sudah terkirim. |

Masih macet? Salin seluruh tulisan error-nya dan kirim ke Claude. Jangan pernah mengirim kata sandi atau kode verifikasi.

## Setelah tayang

Fitur akun pemain masih mati, dan situs berjalan normal tanpanya. Untuk menyalakannya, ikuti [ACCOUNTS.md](ACCOUNTS.md).
