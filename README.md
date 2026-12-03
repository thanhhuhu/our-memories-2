# Our Memories 💕 — web app

Web app lưu kỷ niệm của hai người, dùng chung trên Android (Chrome) và iPhone (Safari).
Làm bằng Expo + React Native Web + TypeScript, dữ liệu lưu trên **Supabase**, deploy lên **Vercel**.

> 🛠️ **Backend tự làm:** thư mục [`backend/`](backend/README.md) (NestJS + Drizzle + PostgreSQL) — đang tập để thay dần Supabase.
> Hướng dẫn chạy và lộ trình từng bước nằm trong `backend/README.md`. Web hiện vẫn chạy với Supabase như bình thường.


---

## 1. Chạy thử trên máy (Windows)

Cần **Node.js LTS** (https://nodejs.org). Mở thư mục này bằng WebStorm, mở Terminal:

```bash
npm install
npx expo start --web
```

Trình duyệt mở `http://localhost:8081`. Chưa cấu hình Supabase thì app chạy ở **chế độ demo**:
dữ liệu mẫu, chỉ lưu trên trình duyệt này (ảnh trong chế độ demo mất khi tải lại trang).

Xem như trên điện thoại: nhấn **F12 → Ctrl + Shift + M** trong Chrome.

---

## 2. Tạo database Supabase (miễn phí, ~10 phút)

1. Vào https://supabase.com → **Start your project** → tạo project mới (Region: **Singapore** cho nhanh).
2. **SQL Editor → New query** → dán toàn bộ file `supabase/schema.sql` → **Run**.
   Sau đó chạy lần lượt từng file trong `supabase/migrations/` (`002_…`, `003_…`, `004_…`) theo thứ tự số. Chạy lại nhiều lần cũng không sao.
   (Tạo bảng `chapters`, `memories`, kho ảnh `photos` riêng tư và phân quyền chỉ cho hai bạn.)
3. **Authentication → Users → Add user → Create new user**: tạo **2 tài khoản** (email + mật khẩu)
   cho bạn và người yêu. Bật "Auto Confirm User".
4. Quay lại **SQL Editor**, chạy dòng này để cho hai tài khoản vào app:

   ```sql
   insert into public.members (user_id) select id from auth.users on conflict do nothing;
   ```

5. **Authentication → Sign In / Providers**: tắt **Allow new users to sign up** để người lạ không tự đăng ký được.
6. **Project Settings → API Keys**: copy **Project URL** và **Publishable key** (hoặc `anon` key).
7. Trong thư mục project, copy `.env.example` thành `.env` rồi điền:

   ```
   EXPO_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
   EXPO_PUBLIC_SUPABASE_KEY=sb_publishable_xxx
   ```

8. Chạy lại `npx expo start --web` → màn hình đăng nhập hiện ra → đăng nhập bằng tài khoản vừa tạo.

> Lưu ý gói miễn phí: project bị **tạm dừng nếu 1 tuần không ai dùng** (vào dashboard bấm Restore là chạy lại),
> và có **1 GB cho ảnh** — app tự nén ảnh xuống ~200–400 KB/ảnh nên đủ cho vài nghìn ảnh.

---

## 3. Đưa lên mạng bằng Vercel (miễn phí)

1. Đẩy project lên **GitHub** (WebStorm: *Git → GitHub → Share Project on GitHub*). File `.env` **không** bị đẩy lên — đúng như mong muốn.
2. Vào https://vercel.com → đăng nhập bằng GitHub → **Add New → Project** → chọn repo.
3. Mục **Environment Variables**: thêm `EXPO_PUBLIC_SUPABASE_URL` và `EXPO_PUBLIC_SUPABASE_KEY` (giá trị như trong `.env`).
4. Bấm **Deploy**. Cấu hình build đã có sẵn trong `vercel.json`. Xong sẽ có link dạng `https://our-memories-xxx.vercel.app`.
5. Mỗi lần bạn push code mới lên GitHub, Vercel tự cập nhật web.

---

## 4. Cài lên điện thoại như app

- **Android (Chrome):** mở link → menu ⋮ → **Thêm vào màn hình chính / Cài đặt ứng dụng**.
- **iPhone (Safari):** mở link → nút **Chia sẻ** → **Thêm vào Màn hình chính**.

App mở toàn màn hình với icon trái tim, đăng nhập một lần là nhớ. Khi một người thêm kỷ niệm, máy kia tự cập nhật.

---

## Cấu trúc

```
src/
  config.ts             ⭐ tên hai bạn, ngày bắt đầu yêu, chữ cái avatar
  app/                  mỗi file là một màn hình (Expo Router)
    (tabs)/home.tsx     Trang chủ: số ngày bên nhau, kỷ niệm gần đây
    (tabs)/journey.tsx  Timeline các giai đoạn (+ tạo giai đoạn mới)
    (tabs)/diary.tsx    Nhật ký mỗi ngày của hai người
    (tabs)/bucket.tsx   Danh sách việc muốn làm cùng nhau (Wishes)
    wish/[id].tsx       Chi tiết một điều ước: tiết kiệm, đồ cần mua, ghi chú
    search.tsx          Tìm kiếm + "ngày này qua các năm"
    (tabs)/us.tsx       Ảnh đại diện, tên, thống kê, đăng xuất (mở từ avatar ở Trang chủ)
    chapter/[id].tsx    Chi tiết giai đoạn
    memory/[id].tsx     Chi tiết kỷ niệm (vuốt ảnh, xoá)
    new-memory.tsx      Thêm kỷ niệm + chọn ảnh từ thư viện
    new-chapter.tsx     Thêm giai đoạn
  components/           UI dùng chung, màn hình đăng nhập, ô chọn ngày
  data/store.tsx        dữ liệu: Supabase (cloud) hoặc trình duyệt (demo)
  lib/supabase.ts       kết nối Supabase, link ảnh riêng tư
  lib/photos.ts         chọn ảnh, nén, upload
supabase/schema.sql     bảng + bảo mật + kho ảnh
supabase/migrations/    các bản cập nhật database (chạy theo thứ tự số)
public/                 manifest, icon để "Thêm vào màn hình chính"
```

## Ý tưởng làm tiếp

- Sửa kỷ niệm / giai đoạn đã tạo.
- Nhắc ngày kỷ niệm qua email (Supabase Edge Functions + cron).
- Sau này muốn app thật trên App Store / Google Play: cùng code này, build bằng `eas build`.
