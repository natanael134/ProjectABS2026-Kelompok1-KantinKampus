# KantinKampus

Aplikasi microservices pemesanan makanan kantin untuk tugas akhir TIK3181.

## Anggota Kelompok 1

| Nama | NIM | Peran |
|---|---|---|
| Natanael J. Doodoh | 240211060101 | Koordinator/Arsitek, Backend/Integrasi, Dokumentasi/QA |
| Rafael A.D. Saputra | 220211060139 | Keamanan, DevOps/Observabilitas |

**Repository:** [ProjectABS2026-Kelompok1-KantinKampus](https://github.com/natanael134/ProjectABS2026-Kelompok1-KantinKampus)

> Pedoman tugas menyebut 3–4 anggota per kelompok. Kelompok ini terdiri atas 2 mahasiswa; konfirmasikan persetujuan dosen sebelum pengumpulan.
>
> Pembagian peran ini mengikuti informasi kelompok dan perlu disesuaikan dengan kontribusi aktual serta bukti commit/PR.

## Arsitektur

```mermaid
flowchart LR
  User[Pengguna] --> B[order-service]
  B -->|REST: cek menu| A[menu-service]
  B -->|order.created| Q[(RabbitMQ)]
  Q --> C[notification-service]
  A --> DA[(SQLite menu)]
  B --> DB[(SQLite orders)]
  C --> DC[(SQLite notifications)]
  A -. trace .-> J[Jaeger]
  B -. trace .-> J
  C -. trace .-> J
```

`order-service` adalah API utama. Ia memeriksa menu melalui REST, menyimpan pesanan, lalu menerbitkan event `order.created`. `notification-service` mengonsumsi event itu dan menyimpan notifikasi. Setiap service memiliki file SQLite dan health check masing-masing.

## Menjalankan aplikasi

1. Pasang Docker Desktop dan pastikan Docker berjalan.
2. Salin `.env.example` menjadi `.env` (`Copy-Item .env.example .env` di PowerShell), lalu ubah nilai secret.
3. Dari root repository, jalankan `docker compose up --build`.
4. Buka `http://localhost:8002/health`, `http://localhost:8001/menus`, dan `http://localhost:16686`.
5. Coba alur login dan pemesanan pada [Quickstart](docs/quickstart.md).

Hentikan dengan `Ctrl+C`; untuk menyalakan lagi jalankan `docker compose up`. Data disimpan pada named volumes. Untuk menghapus data demo secara permanen, gunakan `docker compose down -v`.

## Endpoint dan akun demo

- Order API: `http://localhost:8002`
- Menu API: `http://localhost:8001`
- Notification API: `http://localhost:8003`
- RabbitMQ Management: `http://localhost:15672`
- Jaeger: `http://localhost:16686`
- Login demo: gunakan username/password dari `.env` (`user` dan `admin` secara default untuk username).

## Pengembangan dan pengujian

Gunakan Node.js 24 LTS untuk menjalankan test lokal:

```powershell
npm.cmd test
```

Setiap service memiliki `package.json` sendiri dan dependency lock file masing-masing. Jalankan `npm ci` pada folder service setelah clone jika ingin menjalankan service langsung di host. Pengembangan normal dan integrasi disarankan memakai Compose agar alamat service konsisten.

## Dokumentasi

- [Slide presentasi (PDF, maksimal 10 slide)](docs/slide.pdf)
- [Quickstart](docs/quickstart.md)
- [OpenAPI](docs/api/openapi.yaml)
- [AsyncAPI](docs/api/asyncapi.yaml)
- [Katalog error](docs/errors.md)
- [ADR 0001 — RabbitMQ](docs/adr/0001-pemilihan-message-broker.md)
- [ADR 0002 — JWT](docs/adr/0002-strategi-autentikasi.md)
- [Evaluasi ISO/IEC 25010](docs/evaluasi.md)
- [Catatan penggunaan AI](docs/penggunaan-ai.md)
- Screenshot bukti uji: `docs/bukti/`; tambahkan contoh log correlation ID lintas service sebelum dikumpulkan

## Hal-hal yang masih perlu dikonfirmasi

- Konfirmasikan pengecualian jumlah anggota kepada dosen; pedoman menyebut 3–4 anggota, sedangkan kelompok ini berisi 2 mahasiswa.
- Verifikasi workflow CI pada repository GitHub dan pastikan dosen dapat mengakses repository.
- Lengkapi bukti trace lintas service dan log correlation ID.
- Uji quickstart pada komputer anggota lain dan catat hasilnya.
- Siapkan video demo cadangan maksimal 5 menit jika diwajibkan.

Hasil pengujian/evaluasi pada dokumen tidak boleh diklaim sebelum benar-benar diukur.
