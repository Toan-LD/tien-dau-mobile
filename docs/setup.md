# Hướng dẫn cài đặt (những việc chủ project tự làm)

Làm theo thứ tự từ trên xuống. Phần nào xong thì đánh dấu ✅.

> **Không dán Client Secret, mật khẩu database hay access token vào chat.** Những thứ này chỉ dán vào Supabase Dashboard hoặc vào terminal khi CLI hỏi.

---

## Phần 1. Cài Docker

Supabase CLI cần Docker để lấy schema từ server về (lệnh `db pull` chạy một Postgres tạm trong Docker để so sánh).

Trên Fedora:

```bash
sudo dnf install moby-engine
sudo systemctl enable --now docker
sudo usermod -aG docker $USER
```

Sau đó **đăng xuất rồi đăng nhập lại** (hoặc khởi động lại máy) để quyền nhóm `docker` có hiệu lực. Kiểm tra:

```bash
docker run --rm hello-world
```

Thấy dòng `Hello from Docker!` là được.

---

## Phần 2. Cài Supabase CLI và nối repo với project

Chạy trong thư mục `tien-dau-mobile`:

```bash
# 1. Cài CLI cho riêng project này (thêm vào devDependencies)
npm install supabase --save-dev

# 2. Đăng nhập. Lệnh này mở trình duyệt để bạn đăng nhập tài khoản Supabase.
npx supabase login

# 3. Tạo thư mục supabase/ trong repo.
#    Nếu nó hỏi "Generate VS Code settings for Deno?", trả lời N.
npx supabase init

# 4. Nối repo với project trên server
npx supabase link --project-ref <PROJECT_REF>
```

**`<PROJECT_REF>` lấy ở đâu:** mở project trên Supabase Dashboard, đường link sẽ có dạng `https://supabase.com/dashboard/project/abcdxyz...`. Đoạn `abcdxyz...` chính là project ref. Bạn cũng có thể vào **Project Settings → General → Project ID**.

Khi `link` hỏi **database password**, nhập mật khẩu bạn đặt lúc tạo project. Nếu quên thì vào **Project Settings → Database → Reset database password** để đặt lại.

---

## Phần 3. Tạo file `.env.local`

Tạo file `.env.local` ở thư mục gốc `tien-dau-mobile/` (file này đã nằm trong `.gitignore`, không bị commit):

```dotenv
EXPO_PUBLIC_SUPABASE_URL=https://<PROJECT_REF>.supabase.co
EXPO_PUBLIC_SUPABASE_KEY=<PUBLISHABLE_KEY>
```

**Lấy URL và key:** trên Dashboard bấm nút **Connect** ở đầu trang project, hoặc vào **Project Settings → API Keys**.

- Dùng **Publishable key** (bắt đầu bằng `sb_publishable_...`). Nếu project chỉ có key kiểu cũ thì dùng **anon key**.
- **Tuyệt đối không dùng Secret key / service_role key** trong app. Key đó bỏ qua mọi bảo mật.

---

## Phần 4. Tạo OAuth Client trên Google Cloud

1. Vào <https://console.cloud.google.com>, tạo project mới (ví dụ tên `tien-dau`).
2. Tìm **Google Auth Platform** ở ô tìm kiếm, bấm **Get started** rồi điền:
   - App name: `Tiền Đâu`, User support email: Gmail của bạn
   - Audience: **External**
   - Contact email: Gmail của bạn → đồng ý điều khoản → **Create**
3. Vào mục **Audience → Test users → Add users**, thêm **Gmail mà bạn sẽ dùng để đăng nhập app**. Khi app còn ở chế độ Testing thì chỉ những tài khoản trong danh sách này mới đăng nhập được, đủ cho việc bạn tự dùng.
4. Vào mục **Data Access → Add or remove scopes**, tick `openid` (hai scope `email` và `profile` thường đã có sẵn) → **Save**.
5. Mở Supabase Dashboard → **Authentication → Sign In / Providers → Google** và copy dòng **Callback URL**. Nó có dạng:
   ```
   https://<PROJECT_REF>.supabase.co/auth/v1/callback
   ```
6. Quay lại Google, vào mục **Clients → Create client**:
   - Application type: **Web application**
   - Name: `tien-dau-supabase`
   - **Authorized redirect URIs → Add URI**: dán Callback URL vừa copy
   - Bấm **Create**
7. **Copy ngay Client ID và Client Secret** và lưu vào chỗ an toàn. Google có thể chỉ cho xem Secret một lần.

---

## Phần 5. Bật Google trên Supabase

1. Vào **Authentication → Sign In / Providers → Google**:
   - Bật **Enable Sign in with Google**
   - **Client IDs**: dán Client ID
   - **Client Secret**: dán Client Secret
   - **Save**
2. Vào **Authentication → URL Configuration → Redirect URLs → Add URL**, thêm 2 dòng:
   ```
   tiendaumobile://**
   exp://**
   ```
   Dòng đầu dùng cho app cài thật sau này. Dòng sau dùng cho Expo Go, vì địa chỉ `exp://` đổi theo IP mạng nên phải dùng wildcard `**`.
3. Ô **Site URL** cứ để mặc định.

---

## Phần 6. Chạy app trên điện thoại (Expo Go)

Dùng lệnh này thay cho `npx expo start`:

```bash
npm run start:phone
```

Sau đó mở Expo Go trên điện thoại và quét mã QR như bình thường. Điện thoại và máy tính phải dùng chung Wi-Fi.

**Vì sao không dùng `npx expo start`:** lệnh đó cho Expo Go kết nối bằng địa chỉ IP (ví dụ `exp://192.168.1.31:8081`). Đăng nhập Google xong, Supabase phải chuyển bạn về đúng địa chỉ này, nhưng Supabase **từ chối mọi địa chỉ quay về là IP**, kể cả khi đã có `exp://**` trong Redirect URLs. Khi bị từ chối, nó chuyển sang `localhost:3000` và đăng nhập thất bại.

`npm run start:phone` đổi IP thành tên miền dạng `192.168.1.31.sslip.io`. sslip.io là dịch vụ DNS miễn phí, trả về đúng IP nằm trong tên, nên điện thoại vẫn kết nối thẳng tới máy tính qua Wi-Fi như cũ. Supabase thấy đây là tên miền nên chấp nhận.

**Nếu app không tải được với `start:phone`** (một số router chặn tên miền trỏ về IP nội bộ), dùng đường hầm của Expo thay thế, chậm hơn nhưng chạy được mọi mạng:

```bash
npx expo start --tunnel
```

---

## Phần 7. Chatbot (tab Chatbot)

Tab **Chatbot** cho bạn hỏi bằng tiếng Việt, ví dụ "Tháng này tôi chi bao nhiêu cho ăn uống?". App gửi câu hỏi tới một Edge Function tên `chat` (code nằm trong `supabase/functions/chat/`). Function này đọc dữ liệu của chính bạn rồi nhờ một model AI viết câu trả lời. **Key của model AI chỉ nằm ở phía server, không bao giờ nằm trong app.**

Mỗi người dùng có giới hạn số câu hỏi mỗi ngày (mặc định 50, đổi bằng `CHAT_DAILY_LIMIT`).

> Việc "nối model thật" (đặt key và tên model GLM qua zpro, rồi chỉnh prompt dựa trên bộ câu hỏi mẫu) chưa làm, vì cần key và tên model của bạn. Các bước dưới đây là để bạn chuẩn bị sẵn.

### 7.1. Lấy key ở zpro

Đăng nhập zpro, tạo một API key, và ghi lại ba thứ:

- **Base URL**: địa chỉ API của zpro (kiểu OpenAI-compatible).
- **API key**: chuỗi bí mật. Không dán vào chat.
- **Tên model**: tên model GLM bạn muốn dùng.

### 7.2. Tạo file `supabase/functions/.env`

```bash
cp supabase/functions/.env.example supabase/functions/.env
```

Mở file `supabase/functions/.env` và điền:

```dotenv
LLM_BASE_URL=<Base URL>
LLM_API_KEY=<API key>
LLM_MODEL=<tên model>
CHAT_DAILY_LIMIT=50
```

File `.env` đã nằm trong `.gitignore`, không bị commit. File `.env.example` thì được commit và không chứa key.

### 7.3. Chạy thử trên máy (local)

Cần Docker đang chạy. Mở hai terminal trong thư mục `tien-dau-mobile`:

```bash
# Terminal 1: dựng Supabase trên máy, rồi chạy function
npx supabase start
npx supabase functions serve chat --env-file supabase/functions/.env
```

**Nếu máy bạn là Fedora (SELinux đang bật):** `functions serve` có thể báo lỗi `BOOT_ERROR` hoặc `failed to determine entrypoint`. Nguyên nhân: SELinux không cho container Docker đọc thư mục `supabase/functions` (file đang mang nhãn `user_home_t`). Cách xử lý tạm, làm trước và sau khi chạy:

```bash
# Trước khi serve: cho container được phép đọc thư mục này
chcon -R -t container_file_t supabase/functions

# Sau khi dừng serve: trả nhãn về như cũ
restorecon -RF supabase/functions
```

`chcon` chỉ đổi nhãn bảo mật của file, không đổi nội dung. `restorecon` đặt lại nhãn mặc định. Nếu muốn làm một lần là xong, có cách vĩnh viễn là thêm quy tắc bằng `semanage fcontext`, nhưng đó là quyết định của bạn nên hướng dẫn này không làm sẵn.

### 7.4. Chạy bộ câu hỏi mẫu (eval)

Bộ này nạp một người dùng thử với khoảng 335 giao dịch giả, rồi hỏi 26 câu và chấm đạt/không đạt, để kiểm tra model trả lời đúng số liệu. **Chỉ chạy được với Supabase trên máy**: hai lệnh từ chối mọi địa chỉ khác `127.0.0.1` / `localhost`, để không đụng vào dữ liệu thật.

1. Tạo file riêng cho eval: chép `supabase/functions/.env` thành `supabase/functions/.env.eval.local`, rồi trong file mới đổi thành `CHAT_DAILY_LIMIT=1000` (nếu không, 26 câu nhân số lần chạy sẽ chạm giới hạn 50 câu/ngày). File `.env.eval.local` đã được git bỏ qua, và **không bao giờ** dùng nó cho `secrets set`. Chạy lại function bằng file này: `npx supabase functions serve chat --env-file supabase/functions/.env.eval.local`. File `.env` giữ nguyên `CHAT_DAILY_LIMIT=50`.
2. Lấy địa chỉ và key của Supabase local, đưa vào môi trường của terminal thứ hai:

    ```bash
    npx supabase status -o env
    ```

    Hai lệnh dưới đọc các biến `API_URL` (hoặc `SUPABASE_URL`), `SERVICE_ROLE_KEY` (hoặc `SUPABASE_SERVICE_ROLE_KEY`, chỉ `eval:seed` cần) và `ANON_KEY` (hoặc `PUBLISHABLE_KEY`, chỉ `eval:chat` cần), nên có thể `export` đúng tên mà `status -o env` in ra.
3. Chạy:

    ```bash
    npm run eval:seed                 # nạp người dùng thử và dữ liệu mẫu
    npm run eval:chat -- --runs 2     # hỏi 26 câu, mỗi câu 2 lần
    ```

Kết quả in từng câu hỏi, câu trả lời, đáp án mong đợi và dòng tổng: đạt, không đạt, cần xem (câu cần người đọc), lỗi.

### 7.5. Đưa lên project thật

Làm sau khi chạy thử local ổn. Các lệnh này tác động lên project thật, nên chạy từng lệnh một. Repo đã `link` ở Phần 2.

- `secrets set` và `functions deploy` chỉ làm việc với project thật, mặc định dùng project đã link. Muốn chọn project khác thì thêm `--remote=<project ref>`.
- `db push` và `gen types` mặc định làm việc với database **trên máy**, nên phải thêm `--remote` để nhắm vào project thật. Quên cờ này thì migration chỉ chạy trên máy bạn, còn function trên server sẽ lỗi vì thiếu bảng `chat_usage`.

```bash
# 1. Cập nhật database thật (bảng chat_usage và hàm đếm lượt hỏi).
#    Thêm --dry-run để xem trước những migration sẽ chạy, rồi chạy lại không có --dry-run.
npx supabase db push --remote

# 2. Đặt secret cho function (đọc từ file .env vừa tạo; kiểm tra file đó đang có CHAT_DAILY_LIMIT=50 trước khi chạy)
npx supabase secrets set --env-file supabase/functions/.env

# 3. Đưa function lên (--use-api: đóng gói trên server Supabase, không cần Docker)
npx supabase functions deploy chat --use-api
```

Sau bước 1, sinh lại kiểu TypeScript cho database:

```bash
npx supabase gen types typescript --remote --schema public > src/lib/database.types.ts
```

Rồi mở app bằng Expo Go, vào tab **Chatbot** để thử.

### 7.6. Đổi model sau này

Chỉ cần đổi các secret `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`, rồi đặt lại bằng `npx supabase secrets set --env-file supabase/functions/.env`. Trước khi chạy, kiểm tra file đó đang có `CHAT_DAILY_LIMIT=50`. Không phải sửa code hay deploy lại. Lưu ý: model phải hỗ trợ gọi công cụ (tool calling) theo kiểu OpenAI.

**Khi Chatbot báo lỗi ở mọi câu hỏi:** thường là model đang trả lời quá chậm. Function chỉ chờ tối đa 30 giây cho một câu hỏi (mỗi lượt gọi model tối đa 15 giây, treo thì tự gọi lại một lần), quá thời gian đó app báo lỗi. Cách kiểm tra: chạy bộ câu hỏi mẫu ở mục 7.4, báo cáo in số giây của từng câu; nếu hầu hết câu là `LỖI` với khoảng 30 giây thì đổi `LLM_MODEL` sang model nhanh hơn rồi `secrets set` lại như trên.

Ngày 09/12/2026, `mistralai/mistral-large-4-1t-a52b` trên NVIDIA mất 5–56 giây cho mỗi lượt gọi (trước đó 2–6 giây) nên mọi câu hỏi đều hết giờ. Đã đổi sang `nvidia/nemotron-3-ultra-550b-a55b` (1,5–9 giây mỗi lượt).

Ngày 13/12/2026, theo yêu cầu của chủ app, đổi sang `gpt-6-luna` qua zpro (`LLM_BASE_URL=https://api.zpro.io.vn/v1`). Bộ câu hỏi mẫu chạy một lần: đạt 30, không đạt 1, cần xem 7 (đều từ chối đúng), không lỗi; trung bình 4,8 giây mỗi câu, chậm nhất 12,2 giây. Câu không đạt là ghi nhiều khoản một lúc ("Ăn sáng 30k, cafe 25k, đổ xăng 100k"): qua zpro model chỉ trả về một thẻ cho khoản đầu tiên, nên hiện phải nhắn từng khoản một.

Cùng ngày 13/12/2026, đổi tiếp sang `gpt-6.1-terra` (cũng qua zpro) cùng với quy tắc trả lời mới có phần "Gợi ý:" và tool `get_spending_review` (`gpt-6-terra` không có trên zpro). Bộ câu hỏi mẫu, hai lần chạy với 40 câu: đạt 31 cả hai lần, cần xem 7 (từ chối đúng), không đạt 1–2, lỗi 0–1; trung bình 5,8–7,1 giây mỗi câu, một câu hết giờ 30 giây ở lần chạy thứ hai. Ghi nhiều khoản một lúc vẫn chỉ ra một thẻ. Lần này có sửa code nên phải `functions deploy chat --use-api` sau khi `secrets set`. Cấu hình NVIDIA cũ còn nằm trong `supabase/functions/.env` dưới dạng dòng chú thích (`# LLM_...`): muốn đổi về thì bỏ dấu `#` ở ba dòng đó, xoá ba dòng zpro, rồi `secrets set` lại.

---

## Phần 8. Cài app bằng file APK (dùng hằng ngày, không cần chạy Expo)

Expo Go tải code từ máy tính mỗi lần mở app, nên máy tính phải đang chạy `npm run start:phone`. File APK thì chứa sẵn toàn bộ code: cài một lần là dùng được, không cần máy tính, không cần Expo Go. Chỉ cần máy tính khi muốn tạo bản APK mới.

Phần này chỉ dành cho Android.

### 8.1. Tạo file APK

Máy tính cần có JDK 17 và Android SDK (cài cùng Android Studio, mặc định ở `~/Android/Sdk`). Chạy trong thư mục dự án:

```bash
# Chỉ cần ở lần đầu, hoặc sau khi sửa app.json: tạo thư mục android/
npx expo prebuild --platform android

# Tạo file APK
npm run build:apk
```

Lần đầu mất khoảng 10 phút vì phải tải công cụ và biên dịch phần native. Các lần sau, khi chỉ sửa code TypeScript, mất chưa tới 1 phút (đo trên máy này: 39 giây). Build lâu lại như lần đầu khi thêm hoặc nâng cấp thư viện có phần native, hoặc sau khi chạy lại `npx expo prebuild`. Khi xong, file (khoảng 38 MB) nằm ở:

```text
android/app/build/outputs/apk/release/app-release.apk
```

Thư mục `android/` do máy tự sinh ra và không đưa lên git. Đừng sửa tay trong đó, vì `npx expo prebuild` xoá đi tạo lại.

### 8.2. Cài vào điện thoại

Cách 1, không cần cáp: gửi file `app-release.apk` sang điện thoại (Google Drive, Zalo, cáp USB chép file...), mở file đó trên điện thoại và bấm **Cài đặt**. Lần đầu Android hỏi quyền "Cài ứng dụng không rõ nguồn gốc" cho app bạn dùng để mở file: bấm cho phép. Nếu Play Protect cảnh báo, chọn **Vẫn cài đặt**.

Cách 2, có cáp USB và đã bật **Gỡ lỗi USB** trên điện thoại:

```bash
~/Android/Sdk/platform-tools/adb install -r android/app/build/outputs/apk/release/app-release.apk
```

Cài xong, mở app **Tiền Đâu** và đăng nhập Google như bình thường. App này nằm riêng với Expo Go, hai bên không ảnh hưởng nhau.

### 8.3. Khi sửa code

Bản APK không tự cập nhật. Muốn có thay đổi mới trên điện thoại: chạy lại `npm run build:apk` rồi cài file mới đè lên (làm lại mục 8.2). Dữ liệu và trạng thái đăng nhập được giữ nguyên.

Trong lúc đang viết code, vẫn dùng Expo Go như Phần 6 để thấy thay đổi ngay; chỉ tạo APK khi muốn cập nhật bản dùng hằng ngày.

### 8.4. Lưu ý

- File APK chứa địa chỉ và publishable key của Supabase lấy từ `.env.local` lúc build. Đây là key công khai nên không sao, nhưng đừng bao giờ đặt key bí mật vào biến `EXPO_PUBLIC_`.
- APK đang được ký bằng khoá mặc định của công cụ (khoá debug, ai cũng có). Đủ cho việc tự cài lên máy mình, nhưng không dùng để đưa lên Google Play hay gửi cho người khác. Khi cần phát hành thật thì phải tạo khoá riêng.
- `npm run build:apk` chỉ build cho chip arm64, loại chip của hầu hết điện thoại Android từ khoảng 2017 trở đi, để file nhẹ và build nhanh. Nếu khi cài điện thoại báo "ứng dụng không tương thích", điện thoại đó dùng chip 32-bit: sửa `arm64-v8a` thành `armeabi-v7a,arm64-v8a` trong lệnh `build:apk` ở `package.json` rồi build lại.
- Lệnh `npm run android` giờ là build bản debug bằng Gradle (do `expo prebuild` yêu cầu), không còn mở Expo Go. Để chạy Expo Go vẫn dùng `npm run start:phone`.
- Nếu đăng nhập Google trên bản APK báo lỗi, kiểm tra Phần 5 đã có dòng `tiendaumobile://**` trong Redirect URLs.

---

## Xong thì báo cho Claude

Báo theo dạng **"xong phần 1, 2, 3, 4, 5, 7"** (hoặc phần nào bị lỗi thì dán thông báo lỗi). **Không cần gửi key hay secret.** Claude sẽ tự chạy `npx supabase db pull` để lấy schema về.
