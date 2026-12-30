# Proof of work: perbaikan dan pengembangan rackroom

Tanggal: 30 Desember 2026. Versi asli tersimpan utuh di `rackroom-repo.zip`.

## Cara membuktikan sendiri

```
node tests/run.js
```

Hasil terakhir: **377 lolos, 0 gagal** ([tests-after.txt](proof/tests-after.txt)). Tes bug yang sama dijalankan ke versi asli dan versi baru:

| | Lolos | Gagal | Output |
|---|---|---|---|
| Versi asli | 1 | 10 | [regression-before.txt](proof/regression-before.txt) |
| Versi baru | 11 | 0 | [regression-after.txt](proof/regression-after.txt) |

## Enam bug

| Bug | Sebelum | Sesudah |
|---|---|---|
| Susunan folder | `index.html` menunjuk ke `js/` dan `css/` yang tidak ada | File di tempat yang benar, workflow deploy juga |
| Lab VLAN | Tidak bisa diselesaikan dari `config-vlan` | Selesai, `interface` diterima dari sub-mode |
| XP farming | 7.625 XP dari satu lab | Tiap objective dibayar sekali; save lama dikoreksi otomatis |
| Objective tanpa bukti | `grep` kosong dianggap bukti | Bukti harus benar-benar tampil di layar |
| Hint bocor antar lab | Hint terbuka ikut ke lab berikutnya | Hint direset per lab |
| Pipe, `&&`, `>` diabaikan | Hanya perintah pertama yang jalan | Didukung, termasuk `\|\|`, `;`, `2>`, glob |

## UI/UX, diukur di browser

| Ukuran | Sebelum | Sesudah |
|---|---|---|
| Awal daftar objective, layar 1440×900 | y = 1099 (di luar layar) | y = 329 |
| Awal daftar objective, HP 375×812 | y = 1183 | y = 392 |
| Lab yang objective-nya terpotong di 1440×900 | lab pertama sudah terpotong (lab lain tidak diukur) | 0 dari 34, dua bahasa |
| Kontras teks terendah | 2,54:1 | minimal 4,5:1, 0 pelanggaran di empat layar yang dicek |
| Output dibacakan screen reader | tidak | `role="log"`, `aria-live` |
| Ukuran huruf input di HP | 13,5px (iOS akan zoom) | 16px |
| Error di console browser | - | 0 |

| Sebelum | Sesudah |
|---|---|
| ![](proof/before-desktop.jpg) | ![](proof/after-desktop.jpg) |
| ![](proof/before-mobile-mission.jpg) | ![](proof/after-mobile-mission.jpg) |
| ![](proof/before-mobile-terminal.jpg) | ![](proof/after-mobile-terminal.jpg) |

## Landing page

`index.html` sekarang landing page, game-nya di `play.html`. Terminal di halaman depan memakai mesin game asli, jadi pengunjung bisa mengetik apa saja. Terminal itu tidak menyentuh progres tersimpan, dan ini dijaga oleh tes.

Menggulir halaman menyalurkan sinyal lewat satu kabel dari terminal ke empat rack. Gerak di dalam game hanya menandai apa yang berubah oleh perintah terakhir.

![](proof/landing.png)

![](proof/landing-roadmap.png)

![](proof/tablet.png)

Dicek di lebar 320 sampai 1920 px dalam dua bahasa: tidak ada yang meluber ke samping, dan tidak ada teks dengan kontras di bawah 4,5:1.

## Kondisi server tersimpan

Setiap lab disimpan di browser sesudah setiap perintah: file, layanan, rute, bukti objective, hint, dan isi terminal. Reload di tengah lab melanjutkan dari titik yang sama.

| Yang diuji | Hasil |
|---|---|
| Reload di tengah jalan pada 32 lab, lalu diselesaikan | Perangkat dan isi terminal identik, semua lab selesai |
| Data simpanan rusak, terpotong, atau dari versi lain | Dibuang, lab mulai bersih |
| Penyimpanan browser penuh atau diblokir | Game tetap jalan |
| Ukuran satu lab selesai | paling besar 12,8 KB; 74,6 KB setelah 300 kali membuka log panjang |

Gambar ini diambil setelah halaman di-reload di tengah lab alerting:

![](proof/after-alerting.jpg)

## Empat seri, 34 lab

| Langkah | SysAdmin | NetEng | Security | DevOps |
|---|---|---|---|---|
| 1 | orientation | router | harden | deploy |
| 2 | netbringup | staticroute | iptables | docker |
| 3 | **permissions** | vlans | **sshkeys** | **compose** |
| 4 | **users** | **intervlan** | **tls** | gitci |
| 5 | **service** | **acl** | **fail2ban** | k8s |
| 6 | diskfull | **dhcpnat** | incident | terraform |
| 7 | **backup** | **ospf** | forensics | **monitoring** |
| 8 | **slow** | **netdebug** | eradicate | **dashboard** |
| 9 | | | | **alerting** |
| 10 | | | | **oncall** |
| Penutup | **ujian** | **ujian** | **ujian** | **ujian** |

Yang tebal adalah 18 lab baru dan empat ujian akhir. Lab OSPF saat satu link dimatikan dan trafik memutar:

![](proof/after-ospf.jpg)

## Fitur lain

| Fitur | Gambar |
|---|---|
| Peta lab dengan empat jalur karier | ![](proof/after-map.jpg) |
| Ringkasan akhir lab | ![](proof/after-summary.jpg) |
| Topologi hidup, paket bergerak saat ping | ![](proof/after-topology.jpg) |
| Pager duty: 11 insiden, SLA, laporan shift | ![](proof/after-pager.jpg) |
| Sandbox: server, dua router, satu switch | ![](proof/after-sandbox.jpg) |
| Sertifikat PNG (nama contoh) | ![](proof/after-certificate.jpg) |
| nano bertanya sebelum membuang perubahan | ![](proof/after-nano.jpg) |

Juga, dari putaran pertama: 5 lab (`diskfull`, `gitci`, `k8s`, `terraform`, `eradicate`), hint tiga tingkat, "did you mean", lab yang ditinggal bisa dilanjutkan, dan Bahasa Indonesia.

## Putaran poles terakhir

- Terminal di landing page, termasuk tombol Jalankan, muat utuh di layar laptop dari 1280×633 ke atas, dalam dua bahasa.
- Roadmap punya navigasi jalur, dan tiap jalur punya tombol yang membuka lab berikutnya yang belum selesai.
- Di HP, gambar di "Isi satu lab" diperbesar sampai teksnya terbaca.
- Di game: target berikutnya ditandai, "Lab berikutnya" menyala saat lab selesai, garis di bawah pangkat menunjukkan jarak ke pangkat berikutnya, dan logo tidak lagi terpotong di HP.
- Workflow deploy menjalankan tes lebih dulu dan hanya menerbitkan file yang dibutuhkan pengunjung.

## Putaran perluasan

| Yang ditambahkan | Bukti |
|---|---|
| Lab dashboard: Grafana digambar dari hasil PromQL sungguhan, termasuk `rate()` | ![](proof/after-dashboard.jpg) |
| Lab on-call: Alertmanager, route ke pager, silence | ![](proof/after-oncall.jpg) |
| Ujian akhir per jalur: gejala saja, tanpa petunjuk | ![](proof/after-exam.jpg) |
| Saran latihan ulang, cadangan progres | ![](proof/after-map.jpg) |

- **Shell**: variabel, `$(...)`, `if`, `for`, `while`, symlink, `xargs`, `dig`, `crontab`, dan lainnya.
- **Offline**: di Edge, situs dibuka sekali, servernya dimatikan, lalu kedua halaman dibuka lagi. Game dan font tetap jalan, dan Edge tidak melaporkan halangan untuk memasangnya sebagai aplikasi.
- **Layar pendek**: di 1024×768, 1280×633, 1280×720, 1280×800, 1366×768, 1440×900, dan 1920×1080, semua target dari 34 lab dan 4 ujian terlihat tanpa scroll, dalam dua bahasa. Kalau tidak muat, briefing yang bisa digulir.
- **Gambar**: tiga gambar landing page turun dari 862 KB menjadi 328 KB.
- **Akun (opsional, mati sampai `js/config.js` diisi)**: masuk dengan GitHub atau Google, progres ikut ke perangkat lain, hapus akun dari dalam game, [halaman admin](proof/admin.png) dan halaman privasi. Aturan akses di `supabase/schema.sql` diuji 26 kali di PostgreSQL sungguhan, dan alur masuk, sinkron, ganti akun, serta hapus akun dicoba di browser dengan pengganti Supabase. Login dan halaman admin sudah dipakai di proyek Supabase asli. Cara menyalakannya: [ACCOUNTS.md](ACCOUNTS.md).
- **Sertifikat baru**: pelat rack dengan cincin yang terisi satu ruas per lab, dan empat kabel jalur yang menyala saat jalurnya lulus ujian ([gambar](proof/certificate.png)). Contoh di landing page digambar oleh kode yang sama dengan nama pengunjung.
- **What you'll learn**: bagian baru di landing page dengan 19 sistem dan alat, masing-masing dengan logo beranimasi dan contoh perintah asli dari lab ([gambar](proof/landing-learn.png)). Tes memutar ulang setiap contoh di game dan membandingkan jawabannya.
- **Pratinjau link**: kedua halaman punya gambar dan teks sendiri. Langkah workflow-nya dijalankan di komputer lokal.

## Yang diuji otomatis

- 34 lab selesai lewat kunci jawabannya, dan juga hanya dengan mengikuti hint di dalam game.
- 11 insiden pager rusak di awal dan pulih dengan perintah yang benar.
- 8.832 perintah aneh di semua lab dan dua bahasa, ditambah 4.770 untuk perintah baru, tanpa exception.
- 33 tes jawaban salah dan perilaku alat untuk lab baru, misalnya `chmod 777`, urutan ACL terbalik, unit tanpa `daemon-reload`, dan alert tanpa `for:`.
- Aturan realisme: tanpa `sudo` ditolak, urutan salah ditolak, trunk tanpa encapsulation ditolak, push sebelum tag ditolak.

Tes ini juga menemukan dua cacat di versi baru sebelum selesai: perintah bernama `__proto__` membuat game crash, dan hint lab static route tidak bisa diikuti apa adanya. Keduanya sudah diperbaiki.

Pada putaran kedua, tes dan cek browser menemukan lima lagi, semua sudah diperbaiki: `curl --cacert` salah membaca URL, data simpanan yang cacat membuat halaman gagal dibuka, baris `# HELP` lolos dari `grep`, `visudo` tanpa nama file menampilkan `undefined`, dan target OSPF kembali kosong saat link dimatikan sesuai instruksi lab.

- Tiap ujian gagal kalau satu langkah dilewati, begitu juga lab dashboard dan on-call.
- 700 query PromQL acak tanpa exception.

Di putaran perluasan, tes menemukan antara lain: `sed` hanya menjalankan perintah pertama dari beberapa, `ls` mengabaikan izin direktori, `rm` gagal pada symlink ke direktori, dan query CPU dengan `irate` ditolak lab dashboard padahal benar. Semua sudah diperbaiki.

## Batasan yang masih ada

- Simpanan ada di satu browser. Menghapus data situs menghapusnya, kecuali sudah diunduh lewat *Cadangan*.
- Sertifikat sekarang butuh ujian akhir. Pemain lama yang sudah "Tersertifikasi" perlu lulus ujian, dan di DevOps juga dua lab baru.
- Ambang pangkat naik karena XP maksimum sekarang 7.775. XP lama tetap, tapi nama pangkat pemain lama bisa turun.
- git, kubectl, dan terraform hanya mencakup kebutuhan lab. Shell belum punya fungsi, array, `case`, atau proses latar.
- PromQL belum punya subquery, `group_left`, dan histogram. Grafana tidak punya antarmuka web, hanya satu dashboard di panel kanan.
- Mode offline hanya aktif di situs HTTPS, jadi baru terasa setelah di-deploy.
- Belum diuji di HP fisik, Safari, Firefox, atau dengan screen reader sungguhan. Semua cek browser memakai Chromium dengan ukuran layar yang diemulasi.
- Workflow deploy belum pernah berjalan di GitHub. Langkah tes, pengumpulan file, dan pratinjau tautannya sudah dijalankan di komputer lokal.
