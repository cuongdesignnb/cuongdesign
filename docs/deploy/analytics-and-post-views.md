# Google Analytics 4 và lượt xem bài viết

Hai hệ thống độc lập, không cộng số với nhau:

| | Lượt xem trong database | GA4 |
|---|---|---|
| Đếm gì | 1 lượt / trình duyệt / bài / 30 phút | Mọi `page_view` |
| Ai được đếm | Khách mở bài đã xuất bản, trang hiển thị ít nhất 1 giây | Khách đã đồng ý cookie |
| Xem ở đâu | `/admin/blog/stats`, `/admin/blog/posts` | analytics.google.com |

## Cấu hình GA4

Admin → Cấu hình hệ thống → **Google Analytics 4**: công tắc bật/tắt và Measurement ID. Không dùng biến môi trường, không
cần build lại. Lưu trong bảng `Setting` (`ga4_enabled`, `ga4_measurement_id`). Chưa lưu lần nào thì GA4 bật với
`G-EYT41LMH9Y`. Giá trị trong database sai định dạng hoặc không đọc được thì GA4 tắt, không quay về ID khác.

- Lưu xong là cache hết hạn ngay (`updateTag`), trang tải sau đó dùng cấu hình mới. Sửa thẳng trong database thì chờ tối đa
  vài phút.
- Tab khách đang mở hỏi lại `/api/analytics-config` mỗi 60 giây và khi khách quay lại tab, nên ngừng gửi về property cũ
  trong khoảng 1 phút. Tab đó chỉ chuyển sang property mới ở lần tải trang kế tiếp.
- Property mới phải bật Enhanced measurement (xem bên dưới), nếu không sẽ thiếu `page_view` khi chuyển trang.

## GA4

- Chỉ chạy trên `cuongdesign.net` và `www.cuongdesign.net`. Localhost, IP và subdomain khác không gửi gì.
- `config` gửi `page_view` đầu tiên. Khi chuyển trang client-side, **Enhanced measurement → Page changes based on browser
  history events** của property gửi `page_view`. Phải giữ tuỳ chọn này bật, và không thêm `page_view` thủ công (sẽ bị trùng).
- Loại trừ `/admin`, `/login`, `/thanh-toan`, `/download`. Trình duyệt từng mở `/admin` cũng không được đo ở trang public
  (khoá `cd_internal_browser` trong localStorage; xoá khoá này để tự kiểm thử, hoặc dùng cửa sổ ẩn danh).
- Google tag chỉ tải sau khi khách bấm "Đồng ý". Khách đổi ý bằng "Tuỳ chọn cookie" ở chân trang.

| Event | Khi nào | Tham số |
|---|---|---|
| `click_phone` | Bấm link `tel:` | `placement` |
| `click_zalo` | Bấm link `zalo.me` | `placement` |
| `click_contact` | Bấm `mailto:`, `/lien-he`, `#contact` | `placement` |
| `request_quote` | Bấm phần tử có `data-ga-event="request_quote"` | `placement` |
| `generate_lead` | Backend xác nhận đã lưu form hoặc đơn hàng | `form_name` |

Mỗi lần bấm tạo tối đa một event trong bảng. Không truyền dữ liệu khách nhập vào `trackEvent`.

### Việc cần làm trong giao diện GA4 (một lần)

1. Admin → Data streams: xác nhận stream có URL `https://cuongdesign.net` và ID `G-EYT41LMH9Y`.
2. Admin → Events: đánh dấu `generate_lead` là key event.
3. Admin → Custom definitions: tạo dimension phạm vi event cho `form_name` và `placement`.
4. Nguồn truy cập: Reports → Acquisition → Traffic acquisition, dimension **Session source / medium**. Google và Bing là
   `google / organic`, `bing / organic`; ChatGPT thường là `chatgpt.com / referral` hoặc theo UTM; mạng xã hội và referral
   theo tên miền; UTM được đọc tự động. Phiên không có dữ liệu nguồn là `(direct) / (none)`: không suy đoán thêm.

## Lượt xem

- `PostViewDaily`: số lượt theo bài và ngày (giờ Việt Nam). Tổng của bài là tổng các dòng, nên đổi slug không mất số liệu.
- `PostViewVisit`: khoá chống trùng, là hash của một ID ngẫu nhiên trong cookie `cd_view_id` (HttpOnly, 30 phút). Dòng hết hạn
  được xoá dần. Không lưu IP: IP chỉ nằm trong bộ nhớ để rate limit.
- Rate limit nằm trong bộ nhớ của một process. Nếu chạy nhiều bản `web`, chuyển nó sang kho dùng chung.
- Không có dữ liệu trước ngày triển khai và không được nhập số giả.

## Kiểm thử

```bash
npm run test
# Cần database dùng một lần:
DATABASE_URL=... POST_VIEWS_TEST_DATABASE_URL=... npm run analytics:test
# Chrome thật, hit GA4 bị chặn lại; xem phần đầu file để biết các biến:
node scripts/qa/post-views-ga4.e2e.mjs
```

## Rollback

Migration `202612250001_post_views` chỉ thêm 2 bảng, nên code cũ chạy bình thường với database mới. Để quay lại: chạy lại image
cũ, **không** xoá bảng (giữ số liệu). Chỉ tắt GA4: gạt công tắc trong admin.
