# Lil’Daisy Fruits — Cửa hàng Giỏ quà Trái cây & Hệ thống Quản trị

Ứng dụng web thương mại điện tử trọn bộ cho cửa hàng **Lil’Daisy Fruits**, kết hợp **Trang khách hàng (Storefront)**, **Trang quản trị (Admin Web)**, **Backend Node.js (Express)** và **PostgreSQL 16 trên Docker**, đồng bộ dữ liệu thời gian thực 2 chiều qua **Server-Sent Events (SSE)**.

---

## Tính năng chính

### Trang khách hàng (`/`)
- Danh mục **Giỏ quà tặng**, **Hộp quà tặng** và **Trái cây nhập khẩu** kèm bộ lọc dịp tặng / xuất xứ.
- Thiết kế giỏ quà / hộp quà và giỏ hàng tương tác, ghi chú thiệp chúc mừng theo từng sản phẩm.
- Tài khoản khách hàng bảo mật (`scrypt` + phiên `HttpOnly`), luồng OTP đăng ký, quên mật khẩu, đổi số điện thoại và đổi mật khẩu.
- Sổ địa chỉ giao hàng nhiều người nhận (hỗ trợ đặt tặng người thân/bạn bè với tên và SĐT riêng, tích hợp định vị bản đồ).
- Theo dõi tình trạng đơn hàng theo thời gian thực (tự động cập nhật khi cửa hàng duyệt đơn và hẹn giờ giao).
- Gửi góp ý trực tiếp (lưu PostgreSQL và đồng bộ sang Google Sheets).

### Trang quản trị (`/admin-web/`)
- **Đơn hàng:** Nhận đơn mới tức thì qua SSE, xem chi tiết đơn (hiển thị **Người nhận** theo đúng địa chỉ khách đã chọn), duyệt đơn kèm thời gian giao dự kiến và xác nhận giao thành công.
- **Sản phẩm & Danh mục:** Thêm/sửa/ẩn hiện sản phẩm, hỗ trợ tải và tự động tối ưu ảnh `.webp`, quản lý dịp tặng & xuất xứ.
- **Khách hàng:** Thống kê lịch sử mua và tổng chi tiêu theo khách hàng.
- **Góp ý:** Đọc, đánh dấu đã xử lý, xóa và đồng bộ góp ý với Google Sheets.
- **Doanh thu:** Thống kê đơn giao thành công theo ngày/tháng/năm, tìm kiếm nhanh và đẩy báo cáo lên sheet **Doanh thu** trên Google Sheets.

### Backend & Cơ sở dữ liệu
- **Node.js + Express (`backend/`):** REST API có kiểm tra dữ liệu, tính tổng tiền đơn hàng trực tiếp từ PostgreSQL trên server trong giao dịch ACID, và kênh SSE `/api/events`.
- **PostgreSQL 16 (`docker-compose.yml`):** Tự động tạo 9 bảng (`categories`, `products`, `accounts`, `sessions`, `otp_challenges`, `addresses`, `orders`, `order_items`, `feedbacks`) và nạp sẵn 9 danh mục, 36 sản phẩm cùng 4 đơn mẫu khi khởi chạy lần đầu.
- **Adminer (`docker-compose.yml`):** Giao diện web quản lý PostgreSQL tích hợp sẵn trên Docker.

---

## Cấu trúc thư mục

```text
lildaisy-fruits/
├── index.html              # Trang khách hàng (Storefront)
├── src/                    # Mã nguồn JS phía khách hàng (domain, ui, core/ApiClient.js)
├── styles/                 # CSS giao diện khách hàng
├── images/                 # Ảnh sản phẩm (.webp) và nhận diện thương hiệu
├── admin-web/              # Trang quản trị cửa hàng (/admin-web/)
├── backend/
│   ├── src/
│   │   ├── config/         # Đọc biến môi trường (.env)
│   │   ├── db/             # Kết nối pg Pool, schema.sql, migrate & seed
│   │   ├── middleware/     # Xác thực phiên đăng nhập
│   │   ├── realtime/       # SSE Hub đồng bộ thời gian thực
│   │   ├── routes/         # authRoutes, storeRoutes, adminRoutes
│   │   ├── utils/          # Mã hóa scrypt, OTP, DTO mapper
│   │   ├── app.js          # Cấu hình Express app
│   │   └── server.js       # Điểm khởi chạy HTTP server
│   └── tests/              # Kiểm thử tích hợp API + PostgreSQL
├── appscripts/             # Google Apps Script (feedback-to-sheets.gs)
├── docker-compose.yml      # PostgreSQL 16, Adminer và dịch vụ API (profile full)
├── Dockerfile              # Đóng gói Node.js backend
├── .env.example            # Mẫu biến môi trường kèm hướng dẫn chi tiết
└── package.json            # Scripts khởi chạy & kiểm thử
```

---

## Yêu cầu hệ thống

- **Node.js** `>= 20`
- **Docker** & **Docker Compose**

---

## Hướng dẫn cài đặt & khởi chạy

### 1. Cài đặt thư viện & tạo tệp cấu hình `.env`

```powershell
npm install
Copy-Item .env.example .env
```

*(Trên macOS/Linux dùng `cp .env.example .env`. Xem giải thích chi tiết từng biến trong `.env.example`.)*

### 2. Khởi chạy hệ thống

**Cách A — Chạy Database trên Docker + Node.js trực tiếp trên máy (khuyên dùng khi phát triển):**

```powershell
npm run db:up
npm start
```

**Cách B — Chạy trọn bộ cả PostgreSQL, Adminer và Node.js trong Docker:**

```powershell
npm run docker:full
```

---

## Địa chỉ truy cập

- **Trang khách hàng:** http://localhost:3000
- **Trang quản trị (Admin):** http://localhost:3000/admin-web/
- **Healthcheck API:** http://localhost:3000/api/health
- **Quản lý Database (Adminer):** http://localhost:8080
  - **System:** `PostgreSQL`
  - **Server:** `postgres`
  - **Username:** `lildaisy` *(hoặc `POSTGRES_USER` trong `.env`)*
  - **Password:** `lildaisy_secret_2026` *(hoặc `POSTGRES_PASSWORD` trong `.env`)*
  - **Database:** `lildaisy_fruits` *(hoặc `POSTGRES_DB` trong `.env`)*

---

## Các lệnh thường dùng

| Lệnh | Mô tả |
| :--- | :--- |
| `npm run db:up` | Khởi chạy PostgreSQL (cổng `5433`) và Adminer (cổng `8080`) trên Docker |
| `npm run db:down` | Tạm dừng các container PostgreSQL và Adminer |
| `npm run db:migrate` | Chạy migration tạo bảng và nạp dữ liệu mẫu (an toàn khi chạy lại) |
| `npm start` | Khởi chạy server Node.js phục vụ cả Web và API tại cổng `3000` |
| `npm run dev` | Chạy server ở chế độ tự reload khi sửa mã nguồn (`node --watch`) |
| `npm run docker:full` | Build và chạy toàn bộ hệ thống trong Docker |
| `npm test` | Chạy bộ kiểm thử tích hợp API & PostgreSQL (`backend/tests/*.test.js`) |

---

## Sao lưu & khôi phục dữ liệu

- **Sao lưu ra tệp `.sql`:**
  ```powershell
  docker exec lildaisy-postgres pg_dump -U lildaisy lildaisy_fruits > backup_lildaisy.sql
  ```
- **Khôi phục từ tệp `.sql`:**
  ```powershell
  Get-Content backup_lildaisy.sql | docker exec -i lildaisy-postgres psql -U lildaisy -d lildaisy_fruits
  ```
- **Reset dữ liệu về mặc định ban đầu** *(xóa toàn bộ dữ liệu hiện tại trong volume)*:
  ```powershell
  docker compose down -v
  npm run db:up
  npm run db:migrate
  ```
