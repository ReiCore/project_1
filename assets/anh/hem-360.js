/* Cấu hình ảnh 360° của nhóm cho phần "Đứng giữa hẻm".
   Chưa có ảnh nào ở đường dẫn bên dưới thì trang dùng con hẻm dựng bằng code; có ảnh là tự chuyển sang ảnh thật.

   Mỗi điểm đứng:
   - ten:   tên chỗ đứng, hiện trên bản đồ hẻm.
   - anh:   đường dẫn ảnh. Ảnh 2:1 của máy 360° hoặc ảnh toàn cảnh (Panorama) chụp bằng điện thoại.
   - kieu:  'cau' cho ảnh 2:1 (mặt cầu), 'tru' cho ảnh toàn cảnh điện thoại (mặt trụ). Bỏ trống thì trang tự đoán theo khổ ảnh.
   - ngang: ảnh trụ quét được bao nhiêu độ theo chiều ngang (một vòng là 360).
   - huong: xoay ảnh bao nhiêu độ để hướng nhìn ban đầu là dọc theo hẻm, vào trong.
   - quan:  hướng của từng biển quán trong ảnh, [độ ngang, độ ngước]; quán không thấy ở điểm này thì bỏ ra.
   - toi, lui: chỗ đặt mũi tên đi tới điểm sau / lùi về điểm trước, [độ ngang, độ ngước].

   Cách gắn cho nhanh: mở trang với ?chinh-360 ở cuối địa chỉ (ví dụ http://localhost:8000/?chinh-360),
   kéo cho biển quán nằm giữa màn hình, bấm "Gắn ...", rồi chép cấu hình hiện ra dán đè vào file này. */
window.HEM_360 = {
  diem: [
    { ten: 'Đầu hẻm', anh: 'assets/anh/hem-360-1.jpg', ngang: 360, huong: 0,
      quan: { banhmi: [-12, -6] }, toi: [0, -24] },
    { ten: 'Giữa hẻm', anh: 'assets/anh/hem-360-2.jpg', ngang: 360, huong: 0,
      quan: { comtam: [20, 12] }, toi: [0, -24], lui: [180, -24] },
    { ten: 'Cuối hẻm', anh: 'assets/anh/hem-360-3.jpg', ngang: 360, huong: 0,
      quan: { caphe: [-22, 4] }, lui: [180, -24] }
  ]
};
