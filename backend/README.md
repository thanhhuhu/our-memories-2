# Our Memories API — backend tự làm 🛠️

Backend riêng cho web **Our Memories**, để thay dần Supabase.
**NestJS 12** (TypeScript) + **Drizzle ORM** + **PostgreSQL** (chạy bằng Docker).

> Bước 1–7 (khung dự án, đăng nhập, toàn bộ API, nối frontend, realtime, thông báo, quên mật khẩu) đã xong. Còn lại: lên VPS.

---

## 0. Cài đặt một lần (Windows)

1. **Node.js 24 LTS** (https://nodejs.org) — đi kèm npm 11.
   > Nếu đang dùng Node 22 (npm 10) và `npm install` báo lỗi `Cannot read properties of null (reading 'edgesOut')`,
   > dùng `npx npm@11 install` thay cho `npm install`.
2. **Docker Desktop** (https://www.docker.com/products/docker-desktop/) — mở nó lên trước khi chạy database.
3. Ở **thư mục gốc** của repo chạy `npm install` một lần (frontend). Công cụ `drizzle-kit` có đọc file cấu hình của thư mục cha.

## Chạy backend

```powershell
cd backend
npm install
copy .env.example .env        # PowerShell: Copy-Item .env.example .env
npm run db:up                 # bật PostgreSQL trong Docker
npm run db:migrate            # tạo các bảng
npm run start:dev             # chạy API ở http://localhost:3000 (tự reload khi sửa code)
```

Mở http://localhost:3000/health → thấy `{"status":"ok","database":"up"}` là xong.

| Lệnh | Làm gì |
|---|---|
| `npm run start:dev` | Chạy API, tự khởi động lại khi sửa code |
| `npm test` | Unit test (Vitest) |
| `npm run test:e2e` | Test gọi API thật (cần `db:up`) |
| `npm run lint` | Kiểm tra code |
| `npm run db:up` / `db:down` | Bật / tắt PostgreSQL |
| `npm run db:generate` | Sau khi sửa `src/db/schema.ts`: tạo file migration SQL |
| `npm run db:migrate` | Áp migration vào database |
| `npm run db:studio` | Giao diện xem/sửa dữ liệu trên trình duyệt |

## Cấu trúc

```
backend/
  src/
    main.ts              khởi động app
    app.module.ts        module gốc: Config + Drizzle (+ module của bạn)
    db/schema.ts         ⭐ toàn bộ bảng — giống hệt Supabase để dễ chuyển dữ liệu
    health/              GET /health (mẫu: controller + module + test)
  drizzle/               file migration SQL (tự sinh, nhớ commit)
  test/                  e2e test
  docker-compose.yml     PostgreSQL cho máy dev
```

Mỗi tính năng là **một thư mục module** trong `src/` (giống `health/`): `*.module.ts`, `*.controller.ts` (route),
`*.service.ts` (logic + truy vấn DB), `*.spec.ts` (test). Tạo nhanh: `npx nest g resource chapters --no-spec`.

---

## Lộ trình

Mục tiêu: backend làm được **mọi việc** mà file `src/data/store.tsx` của frontend đang nhờ Supabase làm.
Bảng bên dưới mỗi bước là API cần có — frontend sẽ gọi đúng các đường dẫn này ở bước 6.

### ✅ Bước 1 — Khung dự án *(đã xong)*
NestJS + Drizzle + PostgreSQL, 12 bảng trong `src/db/schema.ts`, `GET /health`, test mẫu.

### ✅ Bước 2 — Đăng nhập (JWT) *(đã xong)*
Code ở `src/auth/`. Thêm `POST /auth/password` `{currentPassword, newPassword}` để đổi mật khẩu.
Đổi mật khẩu sẽ đăng xuất mọi thiết bị khác (cột `users.token_version`), máy đang dùng nhận token mới.

**Quên mật khẩu:** `POST /auth/forgot-password` `{email}` gửi link (dùng một lần, hết hạn sau 30 phút),
`POST /auth/reset-password` `{token, newPassword}` đặt mật khẩu mới.
- Gửi email cần `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` trong `.env`. `APP_URL` là địa chỉ web.
- Chưa có SMTP: khi chạy trên máy mình, link hiện trong cửa sổ đang chạy API. Trên server thật thì không hiện.
- Cách khác, không cần email: `npm run user:password -- email@x.com matkhaumoi`.

Chỉ 2 tài khoản, không cho tự đăng ký.

| API | Mô tả |
|---|---|
| `POST /auth/login` `{email, password}` | Trả `{ accessToken, user }` |
| `GET /auth/me` | Thông tin người đang đăng nhập |

Việc cần làm:
- Script tạo tài khoản: `npm run user:create -- email@x.com matkhau "Anh"` (đọc tham số, băm mật khẩu, insert vào `users`).
- Băm mật khẩu bằng **argon2** hoặc **bcrypt** — tuyệt đối không lưu mật khẩu gốc.
- Ký JWT với `JWT_SECRET` (hết hạn ~30 ngày). Đọc tài liệu `@nestjs/authentication`: https://docs.nestjs.com/security/authentication.md
- Một **guard** chặn mọi route (trừ `/auth/login`, `/health`) nếu thiếu/sai token; gắn `user` vào request.
- Chống dò mật khẩu: `@nestjs/throttler` (vd. 5 lần/phút cho `/auth/login`).

✔️ Xong khi: login đúng → có token; gọi `/auth/me` không token → **401**; có token → thông tin user. Viết test cho cả hai.

### ✅ Bước 3 — Giai đoạn & kỷ niệm (CRUD) *(đã xong)*
| API | Mô tả |
|---|---|
| `GET /chapters` · `POST /chapters` · `PATCH /chapters/:id` · `DELETE /chapters/:id` | Giai đoạn |
| `GET /memories` · `POST /memories` · `PATCH /memories/:id` · `DELETE /memories/:id` | Kỷ niệm (`created_by` = người đăng nhập) |

Việc cần làm: kiểm tra dữ liệu đầu vào bằng **Zod** (`StandardSchemaValidationPipe`, xem https://docs.nestjs.com/application/validation.md);
trả **404** khi không tìm thấy; ngày dạng `YYYY-MM-DD`; `end_date >= start_date`.

✔️ Xong khi: tạo/sửa/xoá được qua Postman/Thunder Client; xoá chapter thì memories của nó cũng mất (cascade).

### ✅ Bước 4 — Ảnh *(đã xong)*
`POST /photos` nhận thêm field `folder` (vd. `snaps/<user id>`). `POST /photos/urls` `{paths}` trả `[{path, url}]`: link có chữ ký,
dùng được 7 ngày, ghép với địa chỉ API ở phía trước. Ảnh nằm trong `backend/uploads` (đổi bằng `UPLOADS_DIR`), **nhớ sao lưu thư mục này**.

| API | Mô tả |
|---|---|
| `POST /photos` (multipart, field `file`) | Lưu ảnh, trả `{ path }` |
| `GET /photos/*path` | Trả ảnh — chỉ cho người đã đăng nhập |
| `DELETE /photos/*path` | Xoá ảnh |

Việc cần làm: lúc đầu lưu vào thư mục `uploads/` trên máy; giới hạn 5 MB, chỉ nhận jpeg/png/webp.
Thêm ảnh thu nhỏ 400px bằng **sharp**. Sau này chuyển sang Cloudflare R2 với `@nestjs/storage` (https://docs.nestjs.com/application/file-storage.md).
Vì thẻ `<img>` không gửi được header, dùng link có chữ ký ngắn hạn (vd. `/photos/x.jpg?sig=...&exp=...`).

✔️ Xong khi: upload rồi mở được ảnh bằng link; không có quyền thì **401/403**.

### ✅ Bước 5 — Phần còn lại *(đã xong)*
Thêm: `GET/POST/DELETE /snaps`, `PUT/DELETE /push-subscriptions`, `GET /bootstrap`.
`PUT /members/me/avatar` nhận `{path}` của ảnh đã tải lên bằng `POST /photos`. Tim chỉ có cho `memory` và `entry`.
Sửa/xoá dòng của người kia → **404**.

| API | Mô tả |
|---|---|
| `GET /members` · `PATCH /members/me` `{name}` · `PUT /members/me/avatar` | Hai người, tên, ảnh đại diện |
| `GET /entries` · `POST /entries` · `PATCH /entries/:id` · `PUT /entries/:date` · `DELETE /entries/:id` | Nhật ký (1 bài/người/ngày; chỉ sửa/xoá bài của mình) |
| `GET /comments` · `POST /comments` `{kind, targetId, body}` · `DELETE /comments/:id` | Bình luận cho `memory` / `entry` / `wish` (chỉ xoá của mình) |
| `PUT /hearts/:kind/:targetId` · `DELETE /hearts/:kind/:targetId` | Thả / bỏ tim |
| `GET /bucket` · `POST /bucket` · `PATCH /bucket/:id` · `DELETE /bucket/:id` | Wishes |
| `POST /bucket/:id/todos` · `PATCH /todos/:id` · `DELETE /todos/:id` | Đồ cần mua |
| `POST /bucket/:id/savings` · `DELETE /savings/:id` | Tiết kiệm (chỉ xoá của mình) |

Mẹo: một endpoint `GET /bootstrap` trả về tất cả dữ liệu một lần — frontend mở app chỉ cần 1 request.

### ✅ Bước 6 — Nối frontend *(đã xong)*
Cách bật: xem mục 8 trong `README.md` ở thư mục gốc.

Thêm "công tắc" ở frontend (`EXPO_PUBLIC_BACKEND=supabase|api`, `EXPO_PUBLIC_API_URL=http://localhost:3000`),
viết bản `store` gọi API của bạn. Nhớ bật **CORS** cho `CORS_ORIGINS` trong `main.ts` (`app.enableCors(...)`).
*(Bước này đụng nhiều vào frontend — có thể nhờ Claude làm phần frontend, bạn tập trung vào backend.)*

### ✅ Bước 7 — Realtime và thông báo đẩy *(đã xong)*
Sau mỗi thay đổi, service gọi `ChangesService.publish()` (`src/changes/`), rồi hai nơi nhận:

- **Realtime** (`src/realtime/`): Socket.IO phát `changed` `{resource, op, row}` tới mọi thiết bị đã đăng nhập, kể cả
  thiết bị khác của người gửi. Token gửi trong `auth.token`, kiểm tra giống như HTTP.
- **Thông báo** (`src/push/`): gửi cho người còn lại, cùng nội dung với bản Supabase (`api/push.js`). `POST /push/test` gửi thử
  tới máy của mình. 8 giờ sáng giờ Việt Nam nhắc ngày kỷ niệm (cần `COUPLE_START_DATE`).

Cần `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` trong `.env`; thiếu khoá thì thông báo tắt, API vẫn chạy.
Tạo khoá: `npx web-push generate-vapid-keys`. **Khi chạy thật phải dùng lại cặp khoá trên Vercel**, nếu không các điện thoại phải bật lại thông báo.

### Bước 8 — Test
Unit test cho service (mock DB như `health.controller.spec.ts`), e2e cho các luồng chính:
login → tạo chapter → tạo memory → bình luận → xoá.

### Bước 9 — Lên VPS
`Dockerfile` cho API + `docker-compose` (API + PostgreSQL + Caddy để có HTTPS), tên miền `api.<tên-miền>`,
sao lưu database mỗi đêm (`pg_dump`). Chuyển dữ liệu từ Supabase (cũng là PostgreSQL) bằng `pg_dump` các bảng `public.*`.

---

## Lưu ý
- **Không commit `backend/.env`** (đã có trong `.gitignore`).
- Sửa `src/db/schema.ts` → luôn chạy `npm run db:generate` rồi `npm run db:migrate`, và **commit thư mục `drizzle/`**.
- Import file trong `src/` phải có đuôi `.js` (dự án dùng ESM), ví dụ `import { x } from './db/schema.js'`.
- NestJS có giám sát tuỳ chọn (Observe). Muốn dùng: `npx @nestjs/observe link` trong thư mục `backend`. Không dùng thì cứ bỏ qua dòng log nhắc nhở.
