# Sài Gòn Chuẩn Vị · Theo nắng sớm tìm vị chuẩn

Website kể chuyện đa phương tiện cho Project 1, học phần Sản xuất Đa phương tiện. Người xem đi dọc một con hẻm Sài Gòn buổi sáng, lúc nắng vừa lên, ghé bốn quán (bánh mì, hủ tiếu gõ, cơm tấm, cà phê sữa đá) để biết ăn sao cho đúng điệu. Từ 02/12/2026 trang mặc định là buổi sáng; thêm `?dem` vào cuối địa chỉ (vd `index.html?dem`) để xem lại bản hẻm đêm của cảnh 3D, Hẻm 360° và tiếng hẻm.

## Mở website

- **Windows:** nhấp đúp `MO-WEBSITE-WINDOWS.bat`, giữ cửa sổ đen mở trong lúc xem.
- **Mọi máy:** mở terminal trong thư mục này, chạy `python serve.py` (Windows: `py -3 serve.py`).

Cần Python 3. Không cần mạng, không cần cài thêm thư viện. Mở trực tiếp `index.html` vẫn xem được, nhưng phụ đề phim, việc tua phim và tải tấm biển có thể bị trình duyệt chặn.

## Thành phần

| Tệp | Nội dung |
|---|---|
| `index.html`, `styles.css`, `app.js` | Trang chính, giao diện, tương tác |
| `audio.js` | Âm thanh hẻm tổng hợp bằng Web Audio (không dùng file ghi âm), kể cả âm thanh không gian HRTF cho phần 360°; tiếng mưa nghe theo nút Bật/Tắt mưa (sự kiện `hemrain`) |
| `hem360.js` | "Đứng giữa hẻm": màn chơi (đi lại, va chạm, ghé quán, gọi gánh), âm thanh, chữ trên màn hình. Có ảnh nhóm chụp thì chiếu ảnh; không dựng được bản 3D thì dùng shader dò tia tự viết |
| `hem360-3d.js` | Vẽ con hẻm 360° bằng Three.js: tường vữa, cửa cuốn tôn, cửa sổ song sắt, xe Cub, xe bánh mì, máy lạnh, điện kế quét từ đồ thật; người bán và khách có khung xương, chú bán hủ tiếu đội nón lá đẩy gánh (hoạt ảnh đi bộ chuyển từ mô hình khác, tay nắm xe bằng IK); mái tôn che quán cơm, mái hiên bạt sọc che xe bánh mì, dù trên gánh hủ tiếu, nước nhỏ giọt, dưới mái không có mưa, nút Bật/Tắt mưa (sự kiện `hemrain` chung cho cả trang); đèn quán đổ bóng thật, bóng mềm dưới chân, neon hắt màu, kim loại phản chiếu ảnh chụp ngay trong hẻm, cửa sổ có phòng bên trong (interior mapping), vết bẩn và giấy dán mỗi nhà một kiểu, gió lay dây điện, đồ phơi, bạt, biển treo, quạt trần quay, người bán nhìn theo và chớp mắt, ông cụ mặc áo mưa đi bộ, xe máy có người lái chạy vào hẻm rồi quay đầu, hai con mèo ngủ trên ghế băng; mặt đường ướt soi bóng, mưa, khói than |
| `nguoi3d.js` | Người trong hai cảnh 3D: tải mô hình có khung xương, sửa vật liệu, chỉnh cỡ, mượn hoạt ảnh giữa các kiểu khung xương (Mixamo, Renderpeople), đặt người ngồi lên ghế, nón lá, quạt nan, IK tay |
| `hem3d.js` | Hẻm thu nhỏ 3D ở đầu trang (Three.js), như mô hình thu nhỏ chụp bằng máy ảnh: món ăn quét 3D, nhòe kiểu ống kính có đốm sáng tròn (`canh3d.js` · BOKEH), bệ gỗ trưng bày có biển đồng, thành phố xa sau mưa, cảnh mở màn máy quay hạ từ trên cao, bóng mềm dưới chân, xe hủ tiếu, bếp than, quán cà phê dựng chi tiết, mưa phùn, vũng nước soi đèn. Bấm món để xem, cuộn thì máy quay lao vào hẻm. Máy yếu hoặc thêm `?no3d` vào địa chỉ thì tự quay về dây đèn SVG |
| `canh3d.js` | Đồ nghề 3D dùng chung: tải và sửa mô hình quét, vật liệu ảnh thật, ánh sáng HDRI, hậu kỳ (bloom, tilt-shift, tông phim, hạt nhiễu) |
| `assets/3d/` | `models/` mô hình quét (.glb, CC BY, ghi công ở `ghi-cong.html`), `models/nguoi/` 9 người có khung xương (7 người trong quán, ông cụ đi bộ, người chạy xe máy), `models/meo.glb` hai con mèo ngủ trên ghế băng (ảnh quét); `di-bo.glb`, `ngoi-noi.glb`, `ngoi-cho.glb` chỉ có khung xương và chuyển động (dáng đi, dáng ngồi) để mượn, `tex/` ảnh vật liệu, `env/dem.hdr` ảnh môi trường đêm (Poly Haven, CC0) |
| `assets/vendor/` | Thư viện Three.js r147 và các phần mở rộng của nó (tải mô hình, HDRI, hậu kỳ, gộp hình) trong `three-ex/`, giấy phép MIT (xem `three-LICENSE.txt`), lưu sẵn để chạy không cần mạng; `postfx.min.js` là gói hậu kỳ pmndrs postprocessing (Zlib) + N8AO (CC0), cách đóng gói lại ghi trong `postfx-src/` |
| `ghi-cong.html` | Trang **Nguồn & ghi công** công khai (dẫn từ chân trang): tác giả, giấy phép của ảnh, mô hình 3D, vật liệu, thư viện, tư liệu. Sửa ghi công thì sửa cả ở đây lẫn mục 11 của hồ sơ |
| `ho-so.html` | Hồ sơ sản xuất (ý tưởng, storyboard, danh sách cảnh, quy trình, phân công, kiểm thử, ghi công). **Chỉ để trên máy** để in nộp kèm báo cáo; không đưa lên web (có trong `.gitignore`) |
| `assets/anh/` | **Nơi đặt ảnh nhóm tự chụp** (xem `DAT-ANH-VAO-DAY.txt`) |
| `assets/anh-tham-khao/` | Ảnh tham khảo tạm từ Pexels và Wikimedia Commons (cho phép dùng, ghi công trong `nguon.js` và `ghi-cong.html`, không in lên ảnh). Chỉ hiện khi `assets/anh/` chưa có ảnh cùng tên |
| `assets/phim/` | Phim `phim-chuan-vi.mp4` (clip tư liệu 15 giây, có nhạc riêng), ảnh bìa `anh-bia.jpg`, phụ đề `phu-de.vtt` (cho bản phim theo storyboard; clip hiện tại không dùng) |
| `assets/fonts/` | Phông chữ tự lưu trữ (SIL OFL 1.1) |

## Việc nhóm cần làm trước khi nộp

1. Chụp 10 ảnh theo `ho-so.html#danh-sach-canh`, đặt vào `assets/anh/` **đúng tên file**. Website tự dùng ảnh nhóm thay cho ảnh tham khảo. Khi đã chụp đủ, có thể xóa `assets/anh-tham-khao/`.
2. Chụp 3 ảnh toàn cảnh 360° (đầu, giữa, cuối hẻm), đặt vào `assets/anh/hem-360-1.jpg`, `-2.jpg`, `-3.jpg`. Mở trang với `?chinh-360` để gắn biển quán vào đúng chỗ trong ảnh, chép cấu hình vào `assets/anh/hem-360.js`.
3. Phim hiện là một clip tư liệu 15 giây (nguồn ghi ở `ghi-cong.html`). Nếu nhóm quay clip thật, dựng lại theo storyboard và ghi đè `assets/phim/phim-chuan-vi.mp4`; nếu có lời dẫn thì chỉnh mốc trong `phu-de.vtt` và gắn lại thẻ `<track>` trong `index.html`.
4. Điền bảng phân công (mục 8 trong `ho-so.html`) với tên, MSSV, đóng góp thật.
5. Đối chiếu quy định dùng AI của học phần; phần ghi công đã ghi rõ mã nguồn và lời văn có hỗ trợ AI.
6. Chạy checklist kiểm thử (mục 9) trên đúng máy sẽ trình chiếu.
