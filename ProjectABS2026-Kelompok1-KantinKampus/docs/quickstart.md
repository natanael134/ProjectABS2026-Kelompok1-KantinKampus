# Quickstart

## Prasyarat

- Docker Desktop berjalan.
- Port `8001`, `8002`, `8003`, `15672`, `16686`, dan `4318` tersedia.
- `.env` dibuat dari `.env.example`; gunakan nilai lokal yang berbeda dari akun pribadi/produksi.

## Menjalankan

1. Dari root repository, jalankan `Copy-Item .env.example .env` di PowerShell.
2. Ganti `JWT_SECRET`, password demo, dan password RabbitMQ.
3. Jalankan `docker compose up --build`.
4. Tunggu health check selesai, lalu kunjungi `http://localhost:8002/health`.
5. Ikuti alur di bawah untuk login, membuat pesanan, dan melihat event yang diproses.

## Login dan membuat pesanan

PowerShell:

```powershell
$login = Invoke-RestMethod -Method Post http://localhost:8002/auth/login `
  -ContentType "application/json" `
  -Body '{"username":"user","password":"change-this-user-password"}'
$token = $login.token
$headers = @{ Authorization = "Bearer $token" }
Invoke-RestMethod -Method Post http://localhost:8002/orders `
  -Headers $headers -ContentType "application/json" `
  -Body '{"items":[{"menuId":"nasi-goreng","quantity":1},{"menuId":"es-teh","quantity":2}]}'
Start-Sleep -Seconds 1
Invoke-RestMethod http://localhost:8003/notifications
```

Sesuaikan password dengan nilai `DEMO_USER_PASSWORD` di `.env`. Login admin menggunakan `DEMO_ADMIN_USERNAME` dan `DEMO_ADMIN_PASSWORD`; hanya admin yang dapat mengubah status pesanan atau melihat status circuit breaker.

## Uji otorisasi

- `POST /orders` tanpa token harus memberi `401` dan `application/problem+json`.
- Login sebagai user lalu `PATCH /orders/{id}/status` harus memberi `403`.
- Login sebagai admin lalu gunakan body `{"status":"accepted"}` untuk mengubah status pesanan.

## Uji ketahanan

1. Matikan Service A: `docker compose stop menu-service`.
2. Kirim pesanan sebagai user. Service B tetap hidup, melakukan retry terbatas, lalu memberi `503` Problem Details jika menu tidak tersedia.
3. Ulangi pemesanan agar circuit breaker terbuka; periksa `GET /health` atau login admin dan buka `GET /resilience`.
4. Nyalakan Service A: `docker compose start menu-service`.
5. Tunggu masa reset breaker (10 detik), lalu coba lagi; breaker melakukan probe dan menutup kembali saat Service A pulih.

## Trace dan log

- Buka Jaeger di `http://localhost:16686`, pilih service `order-service`, lalu cari trace setelah membuat pesanan.
- Trace memuat lookup REST ke `menu-service` bila OpenTelemetry berhasil mengekspor ke Jaeger.
- Log JSON dapat dilihat dengan `docker compose logs order-service menu-service notification-service`.
- `x-correlation-id` dikirim pada respons API dan diteruskan ke event RabbitMQ. Untuk uji manual, kirim header `x-correlation-id: demo-abs-001`.
