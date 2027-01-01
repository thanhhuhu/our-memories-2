# Đưa Our Memories lên server

API, PostgreSQL và HTTPS chạy bằng Docker trên một VPS. Web vẫn ở Vercel, cùng địa chỉ như hiện nay, nên hai điện thoại không phải cài lại app.

Chưa có VPS mà muốn thử trên điện thoại: xem [TRIAL.md](TRIAL.md).

## 1. Cần có

- Một VPS Ubuntu, RAM từ 2 GB (lúc build cần nhiều nhất), đã cài [Docker Engine](https://docs.docker.com/engine/install/ubuntu/).
- Một tên miền. Chọn **một** trong hai đường vào:

| | `caddy` | `tunnel` |
|---|---|---|
| Cách hoạt động | Mở cổng 80 và 443, Caddy tự lấy chứng chỉ HTTPS | Cloudflare Tunnel, không mở cổng nào |
| Cần làm | Trỏ bản ghi DNS `api.<tên-miền>` về IP của VPS. Nếu DNS ở Cloudflare, để **DNS only** (đám mây xám) | Tạo tunnel trong Cloudflare, trỏ hostname tới `http://api:3000`, lấy token |

Máy ARM (ví dụ Oracle Cloud Ampere) cũng được: mọi image và thư viện đều có bản arm64. Chưa chạy thử trên máy ARM thật.

Tường lửa của VPS: chỉ mở SSH, và thêm 80, 443 nếu dùng `caddy`. Không mở 5432.

## 2. Chạy lần đầu

```bash
git clone https://github.com/thanhhuhu/our-memories-2
cd our-memories-2/deploy
cp .env.example .env
chmod 600 .env
nano .env                       # điền theo ghi chú trong file
docker compose up -d --build
docker compose ps               # api phải là "healthy"
curl https://api.<tên-miền>/health
```

`DB_PASSWORD` chỉ có tác dụng ở lần chạy đầu tiên. Đổi sau đó trong `.env` thì API không vào được database nữa.

Cập nhật bản mới: `git pull && docker compose up -d --build`. Bảng trong database được cập nhật tự động trước khi API chạy.

## 3. Chép dữ liệu từ Supabase

Thử trên máy của mình trước. Script **chỉ đọc** Supabase và chỉ ghi vào database còn trống. Tạo `backend/.env.supabase.local` (git bỏ qua file này):

```
SUPABASE_DB_URL=            # Supabase → Connect → Session pooler
SUPABASE_URL=               # Project Settings → API
SUPABASE_SERVICE_ROLE_KEY=  # Project Settings → API
```

Trong thư mục `backend`, PowerShell. Ảnh để ngoài OneDrive:

```powershell
node scripts/import-supabase.mjs --database memories_thu --uploads C:\our-memories-thu\uploads

# Chạy API với bản sao này, chỉ trong cửa sổ hiện tại
$env:DATABASE_URL = "postgres://memories:memories@localhost:5432/memories_thu"
$env:UPLOADS_DIR = "C:\our-memories-thu\uploads"
npm run start:dev
```

Đăng nhập bằng email và mật khẩu đang dùng ở app thật. Bản thử không chép danh sách điện thoại nhận thông báo, nên không thể gửi nhầm tới điện thoại thật.

## 4. Ngày chuyển thật

1. Hai người ngừng dùng app.
2. Chạy workflow **Weekly backup** của our_memories và tải bản sao lưu về.
3. Trên VPS, database phải chưa có tài khoản nào. Tạo `deploy/.env.supabase.local` như ở mục 3, `chmod 644` để container đọc được, rồi chạy:

   ```bash
   docker compose run --rm -v ./.env.supabase.local:/app/.env.supabase.local:ro api \
     node scripts/import-supabase.mjs --with-push
   rm .env.supabase.local
   ```

   Hai cột số phải bằng nhau ở mọi bảng, và cuối cùng hiện "Everything is copied."
4. Trên Vercel đặt `EXPO_PUBLIC_BACKEND=api` và `EXPO_PUBLIC_API_URL=https://api.<tên-miền>`, rồi deploy lại.
5. Đăng nhập trên cả hai điện thoại. Thử thêm kỷ niệm có ảnh, gửi snap, nhận thông báo.

**Quay lại Supabase:** đặt `EXPO_PUBLIC_BACKEND=supabase` và deploy lại. Những gì thêm sau lúc chuyển chỉ nằm trên VPS.

Giữ project Supabase thêm khoảng một tháng.

## 5. Sao lưu

`./backup.sh` chép database và ảnh vào `deploy/backups/`, giữ 14 ngày. Đặt lịch lúc 2 giờ sáng giờ Việt Nam bằng `crontab -e` (VPS dùng giờ UTC):

```
0 19 * * * /đường/dẫn/our-memories-2/deploy/backup.sh >> /đường/dẫn/our-memories-2/deploy/backup.log 2>&1
```

**Bản sao nằm cùng VPS thì mất theo VPS.** Cài [rclone](https://rclone.org/install/), chạy `rclone config` để nối tới một nơi khác (Google Drive, Cloudflare R2…), nên bọc thêm lớp mã hoá `crypt`, rồi điền tên remote vào `BACKUP_REMOTE`.

Khôi phục: `./restore.sh backups/db-….dump`. Lệnh này **thay** toàn bộ database hiện tại. Hãy thử khôi phục một lần trước khi xoá Supabase.

Ảnh đã xoá trong app vẫn còn trong bản sao lưu.

## 6. Khi có lỗi

```bash
docker compose logs --tail 100 api
docker compose logs --tail 100 caddy     # hoặc: tunnel
docker compose exec api node scripts/user-password.mjs email@x.com matkhaumoi
```
