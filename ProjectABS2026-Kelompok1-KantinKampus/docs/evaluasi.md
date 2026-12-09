# Evaluasi ISO/IEC 25010 — KantinKampus

**Kelompok:** 1  
**Tanggal pengujian:** 9 Desember 2026  
**Lingkungan:** Windows, Docker Desktop, Node.js 24  

Hasil berikut berasal dari pengujian lokal pada satu komputer. Hasil ini tidak mewakili uji beban atau uji produksi. Screenshot terkait tersedia pada [`docs/bukti/`](bukti/).

| Karakteristik | Metode dan hasil aktual | Bukti | Rencana perbaikan |
|---|---|---|---|
| Functional suitability | Alur daftar menu, login, pembuatan pesanan, pemrosesan notifikasi, dan perubahan status oleh admin berhasil. Lima unit test lulus. | [Trace POST /orders](bukti/trace-jaeger-post-orders.png); `npm.cmd test` | Tambahkan test integrasi otomatis yang menjalankan alur penuh melalui Compose. |
| Reliability | Saat `menu-service` dihentikan, tiga percobaan pemesanan menghasilkan 503 dan breaker menjadi `open`. Setelah service dijalankan kembali dan menunggu 11 detik, pesanan berhasil dan breaker menjadi `closed`. | [Bukti circuit breaker dan pemulihan](bukti/resilience-circuit-breaker-recovery.png) | Uji kegagalan broker; pertimbangkan transactional outbox untuk mencegah pesanan tersimpan tanpa event yang terpublikasi. |
| Security | Permintaan order tanpa token ditolak dengan 401; user yang mencoba mengubah status ditolak dengan 403; admin berhasil mengubah status. Secret dan password demo dibaca dari `.env`. | [401 tanpa token](bukti/auth-unauthenticated-order-401.png), [403 untuk user](bukti/auth-user-order-status-403.png), [aksi admin berhasil](bukti/auth-admin-order-status-accepted.png) | Gunakan penyimpanan password ter-hash dan tambahkan rate limiting sebelum penggunaan di luar demo lokal. |
| Maintainability | Lima unit test lulus, ESLint lulus, dan pemeriksaan sintaks service lulus. Kontrak OpenAPI/AsyncAPI, katalog error, dua ADR, changelog, dan workflow CI tersedia. | `npm.cmd test`, `npm.cmd run lint`, berkas dokumentasi proyek | Verifikasi hasil workflow pada repository GitHub dan tambahkan test integrasi serta kontrak. |
| Portability | Aplikasi berhasil dijalankan dengan Docker Compose pada satu komputer Windows. | Pengujian lokal melalui `docker compose up --build` | Belum diuji pada komputer anggota lain atau clone bersih; lakukan uji quickstart lintas perangkat dan catat hasilnya. |

## Catatan observabilitas

Jaeger menampilkan trace `order-service: POST /orders` dengan 15 spans, dua service, dan durasi sekitar 80,55 ms pada satu sampel. Trace memuat span `menu.lookup`, publikasi event, dan pemrosesan notifikasi. Namun, `menu-service` belum tampak sebagai service terpisah pada trace yang disimpan; bukti trace lintas service B → A perlu diperbaiki atau diverifikasi kembali. Nilai durasi tunggal tersebut bukan hasil uji performa.

Contoh log JSON dengan correlation ID yang sama dari beberapa service belum disimpan sebagai bukti.

## Batasan dan status verifikasi

- Hasil hanya mencakup skenario lokal dan satu perangkat; tidak ada uji beban.
- Status workflow CI di GitHub belum diverifikasi pada repository kelompok.
- Pedoman tugas menetapkan 3–4 anggota, sedangkan Kelompok 1 berisi 2 mahasiswa; persetujuan dosen atas pengecualian belum tercatat.
- Nama/NIM dan deskripsi peran tercantum di README. Kesesuaian peran dengan riwayat kontribusi belum diaudit di dokumen ini.
- Quickstart pada komputer anggota lain belum diuji.
