# Katalog error

Semua error API memakai `Content-Type: application/problem+json` dan bentuk RFC 9457: `type`, `title`, `status`, `detail`, dan `instance`.

| Status | Type | Makna |
|---|---|---|
| 400 | `invalid-json` / `invalid-order` | JSON atau data pesanan tidak valid |
| 401 | `unauthorized` / `invalid-credentials` | Token tidak ada/tidak valid atau login gagal |
| 403 | `forbidden` | Peran tidak berhak melakukan operasi |
| 404 | `about:blank` / `order-not-found` | Resource tidak ditemukan |
| 409 | `invalid-status-transition` | Perubahan status tidak diizinkan |
| 422 | `menu-item-not-found` / `menu-unavailable` | Menu tidak ada atau tidak tersedia |
| 503 | `menu-service-unavailable` / `broker-unavailable` | Service menu tidak tersedia, circuit breaker terbuka, atau broker gagal menerima event |
| 500 | `about:blank` | Kesalahan internal; detail sensitif tidak dikirim |

Setiap respons juga menyertakan `x-correlation-id` untuk membantu penelusuran log.
