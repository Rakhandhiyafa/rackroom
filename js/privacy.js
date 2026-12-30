/* rackroom — privacy page: Indonesian text, and the parts that depend on js/config.js */
"use strict";
const ID={
  skip:'Langsung ke isi', play:'Main', h:'Apa yang RackRoom ketahui tentangmu', lead:'Kamu bisa bermain tanpa akun. Progresmu lalu tetap di browsermu sendiri. Paling jauh, game ini menghitung lab mana yang dibuka dan diselesaikan, tanpa namamu.',
  off:'Akun dan penghitungan sedang tidak aktif di situs ini, jadi yang berlaku hanya bagian tentang browsermu dan font.',
  h1:'Di browsermu', p1:'Lab yang selesai, XP, waktu ujian, bahasa, dan keadaan lab yang belum selesai disimpan di penyimpanan browser ini. Menghapus data situs akan menghapusnya. Perintah yang kamu ketik tidak pernah dikirim ke mana pun.',
  h2:'Saat bermain tanpa masuk', p2:'Untuk melihat lab mana yang membantu dan mana yang ditinggalkan, game ini menghitung lab. Browsermu mendapat nomor acak, dan server menyimpan nomor itu bersama lab yang kamu buka atau selesaikan, waktunya, dan bahasa yang kamu pakai. Tanpa nama, dan tanpa apa pun yang mengenali perangkatmu.',
  p2b:'Kamu bisa mematikannya di dalam game: buka <b>Akun</b>, lalu hapus centang “Hitung lab yang dibuka browser ini”. Yang sudah dihitung untuk browser ini lalu dihapus. Game ini juga menghormati “Do Not Track” dan Global Privacy Control. Nomor yang tidak terlihat selama 12 bulan akan dihapus.',
  h3:'Saat kamu masuk', p3:'Proses masuk lewat GitHub atau Google. Mereka meneruskan nama, alamat email, nama pengguna, dan alamat foto profilmu; RackRoom tidak pernah melihat kata sandimu. Bersama itu, server menyimpan progresmu: lab yang selesai, XP, waktu ujian, dan shift terbaik, serta lab yang kamu buka.',
  p3b:'Layanan login juga menyimpan catatan teknis saat masuk, seperti waktu, alamat IP, dan jenis browser. Catatan itu dipakai untuk menjaga keamanan akun.',
  h4:'Siapa yang bisa melihatnya', p4:'Hanya pembuat RackRoom, Rkhnn, untuk mengetahui siapa yang mencoba game ini dan sejauh mana mereka bermain. Data tidak dijual, tidak dibagikan untuk iklan, dan di sini tidak ada iklan atau pelacak.',
  p4b:'Perusahaan berikut menjalankan sisi teknisnya: Supabase (login dan database), GitHub (hosting), dan Google (font). Masing-masing menerima alamat IP-mu saat browsermu memuat sesuatu dari sana.',
  h5:'Melihat, memindahkan, dan menghapusnya', l1:'<b>Hapus semuanya:</b> di dalam game, buka Akun dan pilih Hapus akun. Nama, email, progres, dan hitungan labmu langsung dihapus dari server. Catatan teknis dan cadangan milik layanan bisa bertahan sedikit lebih lama.',
  l2:'<b>Bawa progresmu:</b> di daftar lab, Cadangan mengunduh progresmu sebagai file.', l3:'<b>Tetap bermain tanpa akun:</b> keluar dari akun, dan progresmu tetap ada di browser ini.',
  c:'Ada pertanyaan, atau ada data yang ingin diperbaiki? Tulis ke', date:'Terakhir diubah 30 Desember 2026.'
};
pageLang(ID,()=>{
  /* name only the sign-in services that are switched on */
  const via=CLOUD.providers.map(p=>({github:'GitHub',google:'Google'})[p]||p).join(lang==='id'?' atau ':' or '), p3=$('[data-i=p3]'); p3.textContent=p3.textContent.replace(/GitHub (or|atau) Google/,via);
  $('#cloudOff').hidden=!!(CLOUD.url&&CLOUD.key); $('#contact').hidden=!CLOUD.contact; $('#mail').textContent=CLOUD.contact; $('#mail').href='mailto:'+CLOUD.contact;
  $('#region').hidden=!CLOUD.region; $('#region').textContent=(lang==='id'?'Database-nya berada di ':'The database is in ')+CLOUD.region+'.';
});
