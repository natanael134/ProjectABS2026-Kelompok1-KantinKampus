# ADR 0001: Memilih RabbitMQ untuk event pesanan

- Status: diterima
- Tanggal: 2026-12-09

## Konteks

`order-service` perlu memberi tahu `notification-service` tanpa membuat permintaan HTTP utama menunggu pemrosesan notifikasi.

## Keputusan

Gunakan RabbitMQ dengan durable queue `kantin.order.created`. Pesan dibuat persistent dan membawa `correlationId`; notification-service mengakui pesan setelah menyimpan notifikasi.

## Konsekuensi

Compose harus menjalankan broker dan health check-nya. Broker menambah satu komponen yang perlu dipelihara, tetapi memungkinkan demonstrasi komunikasi asinkron. Untuk sistem produksi, credentials, retry/DLQ, dan kebijakan retensi perlu ditinjau lebih lanjut.
