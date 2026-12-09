# ADR 0002: JWT dan otorisasi berbasis peran

- Status: diterima
- Tanggal: 2026-12-09

## Konteks

Endpoint perubahan data harus memerlukan token dan membedakan pengguna biasa dari admin.

## Keputusan

`order-service` memvalidasi login demo dari environment, menerbitkan JWT berdurasi satu jam, dan menerapkan peran `user`/`admin`. Secret dan kredensial disediakan melalui `.env`, bukan source code.

## Konsekuensi

Demo lokal mudah dijalankan tanpa service identitas terpisah. Ini bukan sistem akun produksi: password demo perlu diganti, penyimpanan password seharusnya memakai hash, dan validasi token lintas-service perlu dirancang jika service lain kelak menerima JWT langsung.
