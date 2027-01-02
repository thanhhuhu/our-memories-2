# Thử trên điện thoại khi chưa có VPS

Cả web, API và database chạy bằng Docker Desktop trên máy của mình. Cloudflare Tunnel đưa chúng lên hai địa chỉ:

| Địa chỉ | Chạy gì |
|---|---|
| `https://thu.congvacun.xyz` | web, mở trên điện thoại |
| `https://api-thu.congvacun.xyz` | API |

App thật vẫn dùng Supabase. **Những gì thêm hoặc sửa ở bản thử không được chuyển sang bản thật.** Máy tính tắt hoặc ngủ thì bản thử cũng tắt.

Địa chỉ này ai biết cũng mở được trang đăng nhập, nhưng phải có tài khoản mới xem được dữ liệu. Thử xong thì tắt (mục 4).

## 1. Cloudflare

Tên miền phải ở trạng thái **Active** trong Cloudflare.

1. **Networking → Tunnels → Create Tunnel**, đặt tên `our-memories-thu`.
2. Ở **Install and Run** không chạy lệnh nào. Chỉ chép token: chuỗi dài bắt đầu bằng `eyJ` ở cuối lệnh. Token là bí mật.
3. Mở tunnel vừa tạo, **Routes → Add route → Published application**, thêm hai dòng:

   | Hostname | Service URL |
   |---|---|
   | `thu` + `congvacun.xyz` | `http://web:80` |
   | `api-thu` + `congvacun.xyz` | `http://api:3000` |

Muốn mở thẳng bằng `congvacun.xyz`: thêm dòng thứ ba, để trống Subdomain, Service URL `http://web:80`. Địa chỉ đó phải có trong `EXTRA_ORIGINS`.

Cloudflare tự tạo bản ghi DNS.

## 2. Chạy

PowerShell, trong thư mục `deploy`:

```powershell
Copy-Item .env.trial.example .env
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"   # chạy hai lần: DB_PASSWORD và JWT_SECRET
notepad .env
docker compose up -d --build --wait
```

Nếu đổi `API_DOMAIN`, `VAPID_PUBLIC_KEY` hoặc `GIPHY_API_KEY` thì phải build lại, vì các giá trị này nằm trong file web.

## 3. Chép dữ liệu

Chỉ đọc Supabase. Dùng lại `backend/.env.supabase.local` ([cách tạo](README.md#3-chép-dữ-liệu-từ-supabase)). **Không thêm `--with-push`**, nếu không bản thử sẽ gửi thông báo tới app thật.

```powershell
docker compose run --rm -v ../backend/.env.supabase.local:/app/.env.supabase.local:ro api node scripts/import-supabase.mjs
```

Mở `https://thu.congvacun.xyz` trên điện thoại và đăng nhập bằng email, mật khẩu của app thật. Muốn thử thông báo trên iPhone thì phải **Thêm vào Màn hình chính** trước. Ai bật thông báo ở cả hai bản sẽ nhận lời nhắc hằng ngày hai lần.

## 4. Tắt

```powershell
docker compose stop      # tắt, giữ dữ liệu. Bật lại: docker compose up -d
docker compose down -v   # xoá hẳn dữ liệu của bản thử
```
