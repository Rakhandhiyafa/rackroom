/* ============================================================================
   rackroom — landing page
   English lives in index.html, Indonesian in ID_TEXT below. The page only reads
   the game's save (progress lamps, "continue"), and writes nothing but the language.
   landing-console.js runs the terminal, landing-motion.js moves things.
============================================================================ */
"use strict";
const ID_TEXT = {
  skip: "Langsung ke isi",
  sample: "Contoh",
  cert_try: "Coba dengan namamu",
  nav_learn: "Yang dipelajari",
  nav_road: "Roadmap",
  nav_lab: "Isi satu lab",
  nav_more: "Selain lab",
  nav_faq: "Tanya jawab",
  play: "Main",
  h1: "Jalankan ruang server tanpa merusak yang asli.",
  lead: "RackRoom adalah game di browser untuk belajar Linux, jaringan, keamanan, dan DevOps. Kamu mengetik perintah sungguhan, dan servernya menjawab seperti server asli, lengkap dengan pesan error.",
  start: "Mulai shift pertamamu",
  see: "Lihat 34 lab",
  free: "Gratis, tidak perlu akun, tanpa instalasi.",
  s0: "Server offline",
  s1: "Trunk ditolak",
  s2: "Login diserang",
  s3: "Rilis bermasalah",
  run: "Jalankan",
  again: "Mulai lagi",
  full: "Mainkan lab lengkapnya",
  rec: "Ini game-nya langsung. Tekan Enter untuk memakai perintah yang disarankan, atau ketik apa saja dan lihat jawaban servernya.",
  no_h: "Game ini menolak dengan alasan yang sama seperti server asli.",
  no_p: "Kebanyakan tutorial menunjukkan perintah yang berhasil. Di pekerjaan nyata, kamu lebih sering bertemu yang gagal. RackRoom menolaknya dengan pesan aslinya, dan kamu yang mencari tahu sebabnya.",
  no1: "Kamu mengubah kartu jaringan tanpa <code>sudo</code>.",
  no2: "Web server-nya sudah terpasang. Belum ada yang menjalankannya.",
  no3: "File-nya sudah diperbaiki, tapi sistem masih memakai salinan lama.",
  no4: "Password dimatikan sebelum kuncimu berfungsi. Kamu terkunci di luar.",
  learn_h: "Yang akan kamu pelajari",
  learn_p: "Ini sistem dan alat yang ditiru di lab. Pilih satu untuk melihat perintah dari lab-nya, dan apa jawaban game-nya.",
  learn_own: "Nama dan logo produk adalah milik pemiliknya masing-masing.",
  lg_os: "Sistem operasi",
  lg_net: "Perangkat jaringan",
  lg_sec: "Web dan keamanan",
  lg_dev: "Build dan rilis",
  lg_mon: "Monitoring",
  lg_go: "Kerjakan di lab",
  t_linux: "Sistem yang dipakai sebagian besar server. Kamu mengurus file, izin akses, user, proses, dan disk.",
  t_ubuntu: "web-01 adalah server Ubuntu 24.04. Kamu memasang software dengan apt dan mencari pengaturannya di tempat Ubuntu menyimpannya.",
  t_bash: "Shell tempat kamu mengetik. Kamu merangkai perintah kecil dengan pipe, memakai variabel dan loop, dan menjadwalkan script dengan cron.",
  t_systemd: "Menyalakan layanan dan menghidupkannya lagi setelah crash. Kamu memperbaiki unit file, lalu mematikan layanannya untuk membuktikan ia hidup kembali.",
  t_router: "Cisco IOS, lengkap dengan mode dan perintah singkatnya. Kamu memasang rute statis, OSPF, access list, DHCP, dan NAT.",
  t_switch: "Kamu membagi satu switch menjadi beberapa VLAN, membawanya lewat trunk, dan menghubungkannya dengan router.",
  t_nginx: "Web server di sebagian besar lab. Kamu menyalakannya, menguji konfigurasinya, dan mengarahkan pengunjung ke HTTPS.",
  t_openssl: "Membuat dan membaca sertifikat. Kamu membuat satu untuk web-01 dan memeriksa nama siapa yang tertulis di dalamnya.",
  t_ssh: "Cara masuk ke server yang jauh. Kamu mengganti password dengan kunci, dengan urutan yang tidak membuatmu terkunci di luar.",
  t_firewall: "Firewall milik Linux. Di sini kamu menulis aturannya sendiri, dan di lab lain memakai ufw, versi yang lebih sederhana.",
  t_fail2ban: "Membaca log login dan memblokir alamat yang terus menebak password, tanpa ikut memblokir kantormu sendiri.",
  t_git: "Kamu memperbaiki bug di branch tersendiri, memeriksa perbedaannya, lalu commit dan push.",
  t_pytest: "Menjalankan tes untuk aplikasi Python kecil. Kamu membaca kenapa sebuah tes gagal sebelum menyentuh kodenya.",
  t_docker: "Mengemas aplikasi beserta semua kebutuhannya. Kamu membuat, menjalankan, dan mengirim image, lalu menjalankan aplikasi dan database-nya dengan Compose.",
  t_k8s: "Menjaga beberapa salinan aplikasi tetap hidup. Kamu menambah jumlahnya, merilis versi yang rusak, dan mengembalikannya tanpa terasa oleh pengunjung.",
  t_terraform: "Menuliskan server dalam file. Kamu membaca rencananya sebelum ada yang berubah, lalu membuktikan tidak ada yang bergeser.",
  t_prometheus: "Mengumpulkan angka dari setiap server. Kamu bertanya dengan PromQL, misalnya halaman mana yang sedang gagal.",
  t_grafana: "Mengubah angka itu menjadi dashboard. Kamu memperbaiki dashboard yang kosong, lalu yang menampilkan data keliru.",
  t_alertmanager: "Menentukan siapa yang dibangunkan. Kamu mengirim alert mendesak ke pager dan sisanya ke chat, dan membisukan pekerjaan terencana.",
  road_h: "Empat jalur, masing-masing dengan ujian akhir",
  road_p: "Tiap jalur adalah seri, dari langkah pertama sampai masalah yang kamu pecahkan sendiri. Ikuti urutannya atau buka lab mana saja, karena setiap lab dimulai dari kondisi yang sudah ditentukan. Ujian di akhir jalur hanya memberi gejala, tanpa petunjuk. Lampu menyala menandai lab yang sudah kamu selesaikan di browser ini.",
  go: "Mulai jalur ini",
  after: "Setelah jalur ini kamu bisa",
  done: "selesai",
  lab_h: "Apa yang terjadi di dalam satu lab",
  st1h: "Baca situasinya",
  st1: "Briefing singkat menjelaskan apa yang salah dan apa yang harus berfungsi di akhir. Mencari perintahnya adalah bagianmu.",
  st2h: "Ketik jalan keluarnya",
  st2: "Rack dan peta jaringan bereaksi pada setiap perubahan. Pipe, <code>&amp;&amp;</code>, Tab, dan <code>nano</code> bisa dipakai.",
  st3h: "Buktikan",
  st3: "Target tercapai kalau server benar-benar dalam kondisi itu, atau buktinya sudah tampil di layarmu.",
  st4h: "Berhenti kapan saja",
  st4: "File, layanan, dan isi konsol disimpan setelah setiap perintah. Tutup tabnya, lanjutkan nanti.",
  hint_h: "Buntu? Minta bantuan secukupnya.",
  hint_p: "Ketik <code>hint</code> sampai tiga kali: petunjuk arah, lalu perintahnya, lalu jawaban lengkap. Jawaban lengkap menurunkan target itu dari 25 menjadi 15 XP.",
  more_h: "Kalau lab sudah terasa mudah",
  pager_h: "Pager duty",
  pager_p: "Tiga insiden diambil acak dari <span>11 insiden</span>, masing-masing empat menit, tanpa briefing yang memberi tahu penyebabnya. Di akhir ada laporan shift.",
  pager_a: "Ambil satu shift",
  sand_h: "Sandbox",
  sand_p: "Satu server Linux, dua router, dan satu switch, tanpa penilaian. Rusak, ulangi, dan coba hal yang membuatmu penasaran dari sebuah lab.",
  sand_a: "Buka sandbox",
  cert_h: "Sertifikat",
  cert_p: "Selesaikan satu jalur penuh, lulus ujian akhirnya, dan unduh sertifikat dengan namamu. Isinya catatan lab yang kamu selesaikan, bukan sertifikasi terakreditasi.",
  faq_h: "Tanya jawab",
  q1: "Apakah harus punya pengalaman?",
  a1: "Tidak. Lab SysAdmin pertama dimulai dari mencari tahu kamu sedang di mana dan file apa saja yang ada. Kalau sudah paham Linux, mulai dari jalur mana pun.",
  q2: "Bisakah komputerku rusak?",
  a2: "Tidak. Semua server, router, dan jaringan disimulasikan di dalam tab browser. Yang kamu ketik tidak sampai ke mesinmu atau ke internet.",
  q3: "Progresku disimpan di mana?",
  priv: "Privasi",
  ask_h: "Simpan progresmu?",
  ask_p: "Kalau kamu masuk, lab, XP, dan ujianmu ikut ke setiap perangkat. Sebagai tamu, semuanya tetap di browser ini. Kamu tetap bisa masuk nanti tanpa kehilangan apa pun.",
  ask_guest: "Main sebagai tamu",
  ask_terms: "Dengan akun, kami menyimpan nama, email, dan progresmu. Untuk tamu, kami hanya menghitung lab, tanpa nama.",
  me_h: "Profilmu",
  me_p: "Masuk untuk melihat statistik dan progresmu, dan menyimpannya di setiap perangkat.",
  me_terms: "Kami menyimpan nama, email, dan progresmu.",
  me_admin: "Halaman admin",
  me_out: "Keluar",
  a3b: "Atau masuk di dalam game. Lab yang selesai, XP, dan ujianmu lalu tersimpan di akun dan ikut ke setiap perangkat.",
  a3: "Di browser ini, di perangkat ini. Kamu tidak perlu akun, tetapi menghapus data situs juga menghapus progres. Supaya aman atau untuk pindah perangkat, unduh file cadangan dari daftar lab dan pulihkan di sana.",
  q4: "Seberapa mirip dengan aslinya?",
  a4: "Perintah, urutan, dan pesan error mengikuti alat aslinya, tapi ini simulator. Game ini mengenal perintah yang dibutuhkan lab, bukan semua opsinya. Shell-nya punya variabel, loop, dan pipe, tapi bukan bash lengkap. Sebelum bekerja sungguhan, berlatihlah juga di mesin asli.",
  q5: "Bisa dimainkan di HP?",
  a5: "Bisa. Panelnya menjadi tab, dan ada baris tombol tambahan di bawah terminal. Untuk lab yang panjang, keyboard asli lebih nyaman.",
  q6: "Tersedia dalam bahasa apa?",
  a6: "Indonesia dan Inggris untuk antarmuka, briefing, dan petunjuk. Keluaran perintah tetap berbahasa Inggris, seperti di server asli.",
  q7: "Bisa dimainkan tanpa koneksi?",
  a7: "Bisa. Buka game-nya sekali saat online; setelah itu game juga bisa dibuka offline. Kebanyakan browser bisa memasangnya seperti aplikasi lewat kolom alamat atau menu bagikan.",
  last_h: "web-01 sedang offline. Keyboard ada di tanganmu.",
  foot: "Open source dengan lisensi MIT. RackRoom adalah simulator dan tidak berafiliasi dengan Cisco, Canonical, atau proyek lain yang ditirunya.",
  l_sys: "Jaga server Linux tetap sehat: online, rapi, dan bisa dipulihkan. Mulai dari sini kalau terminal masih baru buatmu.",
  c_sys0: "menyambungkan server kosong ke jaringan",
  c_sys1: "memberi orang dan layanan akses seperlunya saja",
  c_sys2: "mencari tahu kenapa server penuh, lambat, atau mati",
  c_sys3: "memulihkan backup dan membuktikan hasilnya",
  n_orientation: "Shift pertama: orientasi",
  d_orientation: "Kenali server yang masih asing tanpa mengubah apa pun.",
  n_netbringup: "Sambungkan server ke jaringan",
  d_netbringup: "Beri alamat, hidupkan link, tambahkan rute.",
  n_permissions: "Siapa yang boleh membaca file ini?",
  d_permissions: "Lindungi file password agar hanya web server yang bisa membacanya.",
  n_users: "Satu masuk, satu keluar",
  d_users: "Tambah rekan dengan satu hak sudo. Kunci akun yang sudah keluar.",
  n_service: "Layanan yang tahan crash",
  d_service: "Perbaiki layanan rusak agar hidup lagi sendiri setelah crash.",
  n_diskfull: "Disk penuh jam 3 pagi",
  d_diskfull: "Cari log yang memenuhi disk dan cegah agar tidak terulang.",
  n_backup: "Backup yang sudah pernah dipulihkan",
  d_backup: "Arsipkan, jadwalkan, pulihkan, lalu buktikan salinannya sama.",
  n_slow: "Kenapa lambat sekali?",
  d_slow: "Lacak beban tinggi sampai ke jadwal penyebabnya.",
  l_net: "Router dan switch lewat konsol bergaya Cisco, dari antarmuka pertama sampai tiga router yang memperbaiki rutenya sendiri.",
  c_net0: "mengonfigurasi router dan switch dari nol",
  c_net1: "memisahkan departemen dan menghubungkannya dengan sengaja",
  c_net2: "membuat kantor online dengan DHCP dan NAT",
  c_net3: "melacak koneksi rusak layer demi layer",
  n_router: "Konfigurasi router inti",
  d_router: "Beri nama, atur alamat port, simpan konfigurasinya.",
  n_staticroute: "Rute statis antara dua kantor",
  d_staticroute: "Hubungkan dua kantor, satu rute di tiap sisi.",
  n_vlans: "VLAN dan trunk di switch",
  d_vlans: "Pisahkan satu switch per departemen dan buat uplink-nya.",
  n_intervlan: "Routing antar VLAN",
  d_intervlan: "Buat antar departemen saling terhubung lewat router.",
  n_acl: "Tamu hanya boleh membuka situs",
  d_acl: "Buka situs untuk tamu dan tutup sisanya.",
  n_dhcpnat: "Alamat masuk, internet keluar",
  d_dhcpnat: "Bagikan alamat dan pakai satu IP publik bersama.",
  n_ospf: "Biarkan router saling bicara: OSPF",
  d_ospf: "Tiga router mencari jalan memutar saat link putus.",
  n_netdebug: "Tiga kerusakan, satu ping",
  d_netdebug: "Perbaiki koneksi yang rusak di tiga tempat.",
  l_sec: "Tutup pintunya dulu, lalu hadapi orang yang sudah terlanjur masuk. Perintah dasar Linux akan membantu di sini.",
  c_sec0: "membatasi server ke port dan login yang diperlukan",
  c_sec1: "menyajikan situs lewat HTTPS",
  c_sec2: "membaca serangan di log dan menghentikannya",
  c_sec3: "membersihkan sisa pembobolan dan membuktikan hasilnya",
  n_harden: "Amankan server",
  d_harden: "Izinkan dua port, tolak login root, tanpa mengunci diri sendiri.",
  n_iptables: "Firewall manual: iptables",
  d_iptables: "Susun aturan dengan urutan yang tidak mengunci dirimu.",
  n_sshkeys: "Kunci, bukan password",
  d_sshkeys: "Beralih ke login dengan kunci, lalu matikan password.",
  n_tls: "Enkripsi: HTTPS untuk nginx",
  d_tls: "Buat sertifikat dan alihkan HTTP biasa.",
  n_fail2ban: "Blokir bot secara otomatis",
  d_fail2ban: "Blokir penyerang tanpa ikut memblokir kantor sendiri.",
  n_incident: "Insiden: brute force SSH",
  d_incident: "Temukan alamat penyerang di log dan blokir.",
  n_forensics: "Forensik pembobolan",
  d_forensics: "Susun ulang kronologi pembobolan dari empat sumber.",
  n_eradicate: "Bersihkan sisa pembobolan",
  d_eradicate: "Hapus backdoor dan akun gelap, lalu buktikan.",
  l_dev: "Dari satu web server sampai rilis, infrastruktur sebagai kode, dan alert. Perintah dasar Linux akan membantu di sini.",
  c_dev0: "mengemas aplikasi dan merilisnya lewat pipeline",
  c_dev1: "merilis di Kubernetes dan rollback dengan aman",
  c_dev2: "menuliskan server sebagai kode",
  c_dev3: "tahu ada gangguan sebelum pengguna tahu",
  n_deploy: "Deploy layanan web",
  d_deploy: "Pasang nginx, jalankan, dan lihat halamannya merespons.",
  n_docker: "Kontainer dan rilis lewat CI",
  d_docker: "Uji, buat image, jalankan, lalu push.",
  n_compose: "Dua kontainer, satu file",
  d_compose: "Hubungkan aplikasi web ke database dan jaga datanya.",
  n_gitci: "Perbaiki pipeline yang merah",
  d_gitci: "Cari tes yang gagal, perbaiki di branch, sampai hijau.",
  n_k8s: "Rilis, rusak, rollback",
  d_k8s: "Rilis versi rusak, lalu rollback tanpa downtime.",
  n_terraform: "Infrastruktur sebagai kode",
  d_terraform: "Tulis server sebagai kode dan buktikan tidak ada drift.",
  n_monitoring: "Tahu lebih dulu daripada pengguna",
  d_monitoring: "Buat Prometheus memantau server, melewati firewall.",
  n_alerting: "Alert yang layak membangunkanmu",
  d_alerting: "Tulis alert, matikan server, lihat alert-nya menyala.",
  n_dashboard: "Dashboard yang jujur",
  d_dashboard: "Perbaiki dashboard Grafana dengan rate() dan temukan halaman yang gagal.",
  n_oncall: "Bangunkan orang yang tepat",
  d_oncall: "Arahkan alert ke pager, adakan latihan, silence pekerjaan terencana."
};
/* texts that exist only in script: [English, Indonesian] */
const TXT = {
  close: ['Close','Tutup'],
  scenes: ['Choose a situation','Pilih situasi'], console: ['Console output','Keluaran konsol'], map: ['Network map','Peta jaringan'], hint_l: ['Example of the three hint steps','Contoh tiga tahap petunjuk'],
  lab_alt: ['The game during the monitoring lab: briefing and objectives on the left, the terminal in the middle, network map and server rack on the right.','Tampilan game di lab monitoring: briefing dan target di kiri, terminal di tengah, peta jaringan dan rack di kanan.'],
  pager_alt: ['Pager duty: a countdown and score above an incident, with the terminal next to it.','Pager duty: hitung mundur dan skor di atas sebuah insiden, dengan terminal di sebelahnya.'],
  cert_alt: ['Sample certificate with an example name, the finished tracks and a ring with 34 filled segments.','Contoh sertifikat dengan nama contoh, jalur yang selesai, dan cincin berisi 34 segmen.'],
  hint_btn: ['Ask for a hint','Minta petunjuk'], hint_reset: ['Show from the start','Lihat dari awal'], your_name: ['Your name here','Namamu di sini'],
  menu: ['Menu','Menu'], jump: ['Go to a track','Pilih jalur'], labsN: ['{n} labs','{n} lab'], replay: ['Play it again','Mainkan lagi'], name_ph: ['Type a name','Ketik nama'],
  cert_title: ['Certificate of completion','Sertifikat penyelesaian'], cert_n: ['{n} labs','{n} lab'], cert_t: ['exam {t}','ujian {t}'], cert_unit: ['labs completed','lab selesai'],
  cert_line: ['completed every lab in these tracks and passed their final exams in RackRoom, a datacenter simulator.','menyelesaikan semua lab di jalur-jalur ini dan lulus ujian akhirnya di RackRoom, simulator datacenter.'],
  offline: ['The live server did not load here. The suggested commands still work, and the full game does too.','Server langsungnya tidak termuat di sini. Perintah yang disarankan tetap jalan, begitu juga game lengkapnya.'],
  cont: ['Continue: ','Lanjutkan: '], tally: ['{a} of {n} finished','{a} dari {n} selesai'],
  goals: [
    ['web-01 has a network card but no address. Get it to reach its gateway.','web-01 punya kartu jaringan tapi belum punya alamat. Buat server ini bisa menjangkau gateway.'],
    ['The uplink has to carry every VLAN. The switch refuses the obvious command.','Uplink harus membawa semua VLAN. Switch menolak perintah yang tampaknya paling jelas.'],
    ['Someone is guessing passwords on web-01. Find the address and cut it off.','Ada yang menebak password di web-01. Temukan alamatnya dan putuskan aksesnya.'],
    ['Version 1.1 was just released and one pod does not start. Get back to a healthy state.','Versi 1.1 baru dirilis dan satu pod tidak mau hidup. Kembalikan ke kondisi sehat.']],
  wins: [
    ['web-01 answers. The full lab also gives it a route out.','web-01 sudah merespons. Di lab lengkapnya, server ini juga diberi rute keluar.'],
    ['The trunk is up. The full lab adds the VLANs and the access ports.','Trunk sudah aktif. Lab lengkapnya menambahkan VLAN dan access port.'],
    ['Blocked. In the forensics lab you find out what they did inside.','Terblokir. Di lab forensik, kamu mencari tahu apa yang ia lakukan di dalam.'],
    ['Three healthy pods again, and the old ones never stopped serving.','Tiga pod sehat lagi, dan yang lama tidak pernah berhenti melayani.']]
};

const SAVE='rackroom.save.v1', $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const readSave=()=>{ try{ return JSON.parse(localStorage.getItem(SAVE))||{}; }catch(e){ return {}; } };
let lang='en'; const L=pair=>pair[lang==='id'?1:0];
const EN_TEXT={}; $$('[data-i]').forEach(e=>{ EN_TEXT[e.dataset.i]=e.innerHTML; });

/* ------------------------------- language ------------------------------- */
function applyLang(l){
  lang=l==='id'?'id':'en'; document.documentElement.lang=lang;
  $$('[data-i]').forEach(e=>{ e.innerHTML=(lang==='id'?ID_TEXT:EN_TEXT)[e.dataset.i]; });
  $$('[data-i-label]').forEach(e=>e.setAttribute('aria-label',L(TXT[e.dataset.iLabel])));
  $$('[data-i-alt]').forEach(e=>{ e.alt=L(TXT[e.dataset.iAlt]); });
  $$('#lang button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.lang===lang)));
  showProgress(); document.dispatchEvent(new CustomEvent('rr:lang'));
}
function chooseLang(l){
  const s=readSave(); if(!s.v&&!s.completed) s.v=2;                 // an old v1 save keeps its shape, the game migrates it
  s.lang=l; try{ localStorage.setItem(SAVE,JSON.stringify(s)); }catch(e){ /* storage blocked: the choice lasts for this visit */ }
  applyLang(l);
}

if(CLOUD.url&&CLOUD.key) $$('[data-cloud]').forEach(e=>{ e.hidden=false; });

/* --------------------------- what you'll learn -------------------------- */
/* Without this script every example is on the page and the logos are links to them.
   With it, one example shows at a time: beside the shelves, or under the chosen shelf on a narrow screen. */
{ const bench=$('#bench'), techs=$('#techs'), links=$$('.shelf a'), narrow=matchMedia('(max-width:1000px)'); let cur=links[0];
  const place=()=>{ if(narrow.matches) cur.closest('.shelf').after(techs); else bench.append(techs); };
  const choose=a=>{
    const top=a.getBoundingClientRect().top; cur=a; links.forEach(l=>{ if(l===a) l.setAttribute('aria-current','true'); else l.removeAttribute('aria-current'); });
    $$('.tech').forEach(t=>t.classList.toggle('now','#'+t.id===a.getAttribute('href'))); place();
    const moved=a.getBoundingClientRect().top-top; if(moved) scrollBy({top:moved,behavior:'instant'});      // the logo stays under the finger
  };
  /* on a narrow screen the example opens under the shelf: bring it into view, but keep the logo on screen */
  const reveal=a=>{ const under=techs.getBoundingClientRect().bottom-innerHeight+16, room=a.getBoundingClientRect().top-$('.top').offsetHeight-8; if(narrow.matches&&under>0&&room>0) scrollBy({top:Math.min(under,room)}); };
  links.forEach(a=>{ const t=$(a.getAttribute('href')), logo=a.querySelector('svg').cloneNode(true); t.querySelector('h3').prepend(logo);
    a.onclick=e=>{ e.preventDefault(); choose(a); reveal(a); document.dispatchEvent(new CustomEvent('rr:tech',{detail:{link:a,logo}})); }; });
  bench.classList.add('live'); choose(cur); narrow.addEventListener('change',place); }

/* ------------------------------- progress ------------------------------- */
/* account: labs finished in the account, from profile.js */
function showProgress(account){
  const s=readSave(), done=new Set([...(Array.isArray(s.completed)?s.completed:[]),...(account||[])]);
  $$('.cabinet li').forEach(li=>{ const ok=done.has(li.dataset.lab); li.classList.toggle('done',ok); li.querySelector('.ok').hidden=!ok; });
  $$('.track').forEach(tr=>{ const n=tr.querySelectorAll('.done').length, all=tr.querySelectorAll('.cabinet li').length, p=tr.querySelector('.tally'); p.hidden=!n; p.textContent=L(TXT.tally).replace('{a}',n).replace('{n}',all);
    const jump=$(`.jump a[href="#${tr.id}"]`); jump.lastElementChild.textContent=n?n+'/'+all:L(TXT.labsN).replace('{n}',all); jump.style.setProperty('--p',n/all);
    const go=tr.querySelector('.go'), next=tr.querySelector('.cabinet li:not(.done)')||tr.querySelector('.cabinet li'); go.href='play.html#'+next.dataset.lab;
    if(n) go.firstElementChild.textContent=n===all?L(TXT.replay):L(TXT.cont)+next.querySelector('b').textContent; });
  const open=$$('.cabinet li').find(li=>li.dataset.lab===s.open), begun=open&&(done.size||Object.keys(s.awards||{}).length);
  if(begun) $$('[data-cta]').forEach(a=>{ a.firstElementChild.textContent=L(TXT.cont)+open.querySelector('b').textContent; });
}

$$('#lang button').forEach(b=>{ b.onclick=()=>chooseLang(b.dataset.lang); });
const startLang=()=>applyLang(readSave().lang||(/^id\b/i.test(navigator.language||'')?'id':'en'));
startLang();
window.addEventListener('pageshow',e=>{ if(e.persisted) applyLang(readSave().lang||lang); });   // back from the game: refresh the lamps
