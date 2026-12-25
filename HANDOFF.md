# Bàn giao DestroyEVT

Game đập phá xả stress chạy trên trình duyệt, viết bằng three.js và Rapier, không cần bước build.
Trạng thái ghi ngày 2026-12-25.

## Người dùng muốn gì

- Đập phá máy tính, nhà, xe, tên lửa bằng nhiều vũ khí, có âm thanh, hình sắc nét, dễ đưa lên web.
- Trông giống hệt ngoài đời.
- Vật lý và độ chi tiết của đồ vật quan trọng nhất, dùng nhiều công thức vật lý thật; tên lửa và nhà phải chắc chắn.
- Di chuyển và thao tác phải mượt, dễ chịu.
- Xe trông thật, nhiều linh kiện hơn.
- Một thành phố để tùy ý đập phá.
- Nhẹ nhất, tối ưu nhất, mượt nhất có thể, có mục chọn đồ họa cho máy yếu.
- Khi làm xong, nhờ MỘT agent khác kiểm tra xem đã đạt kỳ vọng chưa.
- Bản khối vuông trong `voxel/` giữ nguyên, không sửa.
- Trả lời bằng tiếng Việt có dấu.

## Quy ước người dùng đặt ra

- Không dùng dấu gạch ngang dài, chỉ dùng "-".
- Không ghi tên agent làm đồng tác giả trong commit.
- Không sửa tay CHANGELOG.md hay file sinh tự động.
- Trong file Markdown dài, mỗi câu một dòng.
- Ưu tiên chất lượng, đơn giản, bền vững; sửa lỗi thì tái hiện lỗi trước bằng cách chơi thật.
- Khó tính với hình ảnh, thấy lỗi rõ ràng thì sửa luôn.

## Cấu trúc

- `real/`: bản chân thực. `main.js` (vòng lặp, vũ khí, hiệu ứng, đồ họa), `destruction.js` (thế giới vật lý), `physics.js` (công thức SI), `materials.js`, `models.js` (máy tính, nhà, tên lửa), `room.js` (căn phòng), `city.js` và `buildings.js` (thành phố), `gfx.js` (mức đồ họa), `shatter.js` và `shatter.worker.js` (cắt mảnh chạy nền), `meshcut.js`, `player.js`, `weapons.js`, `sound.js`.
- `tools/tests/`: kịch bản Playwright. `tools/assets/`: công cụ dựng tài nguyên.
- Vật trong thành phố "ngủ": vẽ bằng InstancedMesh với một hộp va chạm, chỉ bung thành các bộ phận thật khi bị bắn, nổ gần, bị vật nặng rơi trúng, hoặc (với nhà) khi người chơi đến gần. Xem `sleep`, `rouse`, `install`, `crush` trong `destruction.js`.

## Chạy

- Chơi: `python -m http.server 8137` ở thư mục gốc rồi mở `http://127.0.0.1:8137/real/`.
- Test logic: `cd real && node test.mjs`.
- Test trình duyệt: `python tools/tests/<tên>.py . out` (tạo thư mục `out` trước; cần `pip install playwright pillow` và Chromium).
- `town.py` xem và đo thành phố, `raze.py` phá thành phố, `boom.py` đo vụ nổ trong phòng, `phys.py . out house,rocket,computer` đo độ bền, `ctl.py` phím chuột thật, `mob.py` điện thoại, `e2e.py` bản khối vuông.
- Trang tải three.js và Rapier từ cdn.jsdelivr.net, nên môi trường chạy test phải cho phép tên miền này.
- Máy không có card đồ họa sẽ vẽ bằng CPU: xem hình và lỗi được, nhưng số khung hình không có ý nghĩa.

## Số đo gần nhất (Intel Iris Xe, cắm sạc)

- Phòng: khoảng 55-60 khung hình/giây khi đứng yên, tải 13-16 giây.
- Bắn bazooka trong phòng, cửa sổ 1920x960: khung giữa 47 ms, p95 100 ms, lâu nhất 383 ms, độ nét tự hạ còn 0,55. Phép đo này có trước khi thêm mức đồ họa và trước khi hỏi trước thuộc tính shader trong `compileAhead`.
- Thành phố, mức Vừa, chưa phá gì: khung giữa 16,7 ms ở cả 5 góc nhìn, độ nét tự hạ còn 0,72, tải 4,6-6,3 giây.
- Độ bền trước khi đổi phần lõi: nhà đứng sau 60 viên AK, 1 lựu đạn và 1 rocket, sập ở rocket thứ 2; tên lửa đổ ở rocket thứ 6.

## Chưa kiểm tra

- `raze.py` chưa chạy xong lần nào: phá nhà, xe trong thành phố, thời gian bung một vật (đo bằng `performance.measure('wake ...')`), nhà sập đè nhà bên cạnh.
- Lần sửa cuối trong `city.js`: cỡ cây và đèn đường (trước đó bị nhỏ), màu tường stucco và precast, ánh sáng nền 1,35.
- Màn "Xe hơi" giờ dùng xe mới qua `city.car()`; chưa mở lần nào.
- Các màn cũ (phòng, máy tính, nhà, tên lửa) sau khi tách `install` khỏi hàm dựng `World`.
- Từng mức đồ họa Thấp / Vừa / Cao và việc tự hạ mức.

## Việc còn lại

1. Chạy các kiểm tra ở trên và sửa lỗi.
2. Giảm khựng khi nổ trong phòng và khi bung nhà; xem có cần chia việc bung ra nhiều khung hình không.
3. Khung xe được neo cố định (`anchor`), nên mất hết bánh xe vẫn đứng nguyên độ cao; cần làm cho hợp lý.
4. Viết test node cho `buildings.js` (không có phần nào lơ lửng) và cho việc ngủ, bung.
5. `models.js` vẫn còn hàm `car()` cũ mà `test.mjs` đang dùng; bỏ đi khi xe mới chạy ổn.
6. Bức tranh ở tường TV trong phòng trông đen hoàn toàn; kiểm tra `hanging_picture_frame_01`. Mép tường và trần trong phòng còn vệt đốm trắng.
7. Kiểm tra búa đập tường gạch và góc nhìn sau khi lựu đạn nổ.
8. Đo lại trên máy thật của người dùng, rồi nhờ một agent độc lập đánh giá.

## Tài nguyên gốc không có trong kho

- Kết quả nướng ánh sáng của phòng (Blender Cycles, khoảng 29 phút) và mẫu gốc Poly Haven không đưa lên vì nặng; bản đã xử lý nằm trong `real/assets/`.
- `tools/assets/phget.py` tải lại mẫu Poly Haven; xe gốc là CarConcept trong KhronosGroup/glTF-Sample-Assets. Logo trong ảnh dán của xe không được cấp phép, đừng đưa trở lại.
- Các công cụ trong `tools/assets/` được chép từ thư mục tạm, có thể cần chỉnh đường dẫn.
