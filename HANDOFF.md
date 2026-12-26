# Bàn giao DestroyEVT

Game đập phá xả stress chạy trên trình duyệt, viết bằng three.js và Rapier, không cần bước build.
Trạng thái ghi ngày 2026-12-25.

## Người dùng muốn gì

- Đập phá máy tính, nhà, xe, tên lửa bằng nhiều vũ khí, có âm thanh, hình sắc nét, dễ đưa lên web.
- Trông giống hệt ngoài đời.
- Vật lý và độ chi tiết của đồ vật quan trọng nhất, dùng nhiều công thức vật lý thật; tên lửa và nhà phải chắc chắn.
- Di chuyển và thao tác phải mượt, dễ chịu.
- Xe trông thật, nhiều linh kiện hơn.
- Một thành phố để tùy ý đập phá, có cả tên lửa và xe, và trông ngày càng giống phố thật.
- Sách phép với nhiều phép khác nhau và nhiều vũ khí sinh động, có cả vũ khí phép thuật.
- Mang được 9 vũ khí, phép mang bao nhiêu cũng được và chọn bằng vòng tròn; tích chiêu nhiều nấc để phép to và mạnh hơn.
- Nhiều phép, súng, trượng; ghép hai nguyên tố thành phép mới.
- Xe, xe máy, thùng dầu nổ được; người nhìn thật hơn; có nhiều chỗ để đi, leo được lên nhà và tên lửa.
- Phép lớn phải bùng nổ, mạnh và đã mắt.
- Chú trọng cả hiệu ứng hình ảnh lẫn âm thanh.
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

- `real/`: bản chân thực.
- `main.js`: vòng lặp, vũ khí, hiệu ứng, đồ họa.
- `destruction.js`: thế giới vật lý, vỡ, nổ, và các lực mà phép dùng.
- `physics.js`: công thức SI và số liệu vũ khí.
- `arsenal.js`: hình cầm tay của sách phép, súng 6 nòng, phóng lựu, laser, mìn hẹn giờ, cưa máy; `weapons.js` là các vũ khí cũ.
- `magic.js`: danh sách 21 phép và 8 phép đầu (Cầu lửa, Hố đen, Thiên thạch, Sấm sét, Băng giá, Lốc xoáy, Vô trọng lực, Sóng xung kích); `magic2.js` là 9 phép sau (Thiên quang, Động đất, Sóng thần, Rồng lửa, Búa thần, Mưa kiếm, Núi lửa, Siêu tân tinh, Ngưng đọng); `magic3.js` là 4 phép (Khổng lồ đá, Lốc lửa, Mưa axit, Bom nguyên tử); `spellshaders.js` là shader của chúng.
- `fusion.js`: hợp thể, 2 trong 5 nguyên tố (Lửa, Băng, Sét, Gió, Đất) ra 10 phép; mọi mesh tạo một lần rồi dùng lại.
- `wheel.js`: vòng tròn chọn phép của sách và trượng (game chậm lại trong lúc chọn).
- `relics.js`: 8 vũ khí phép thuật (cung ánh sáng, kiếm chém sóng, búa sấm, đũa phép, gậy sét, gậy băng, gậy rồng, găng trọng lực); đũa và ba gậy mỗi cây có 3 phép.
- `guns2.js`: súng bắn tỉa, súng phun lửa, pháo điện từ.
- Giữ chuột (hoặc nút đánh) để tích chiêu: phép và vũ khí phép mạnh dần qua các nấc `STAGES` trong `main.js`.
- Xe, xe máy và thùng dầu nổ: ngưỡng và thời gian cháy ở `BOOM` trong `destruction.js`, hiệu ứng ở `fx.boom` trong `main.js`.
- `wall.js`: gộp mỗi vật liệu của một vật đã bung thành một mesh, để phá nhiều nhà không nghẽn vì lệnh vẽ.
- `people.js`: người là 8 nhân vật Microsoft Rocketbox (MIT, giấy phép nằm ở `real/assets/people/LICENSE.md`), tư thế tính trong shader từ ma trận xương của từng khung (đi, chạy, đứng, ngồi xe), mỗi kiểu người một lệnh vẽ cho mỗi mức chi tiết; nón lá và mũ bảo hiểm gắn vào xương đầu; `street.js` cho họ đi bộ và chạy xe.
- Đóng gói lại người: `python tools/assets/people.py --list` in các tệp cần lấy từ kho `microsoft/Microsoft-Rocketbox`, rồi chạy `python tools/assets/people.py <kho> <node_modules>` (cần `three`, `meshoptimizer`, Pillow, Playwright).
- `rocket.js` và `rocketlook.js`: tên lửa 66 m và vật liệu của nó; `carlook.js`: lốp, sơn, biển số, tên xe.
- `city.js` và `buildings.js`: thành phố, bệ phóng ở ô giữa, bãi đỗ của màn "Xe hơi"; `room.js`: căn phòng.
- `street.js`: cột điện và dây điện (dây chùng xuống khi cột đổ), xe máy, quán vỉa hè, ô tô và xe máy chạy trên đường, tiếng phố.
- Xe đang chạy vẫn là vật "ngủ" (hộp va chạm đi theo xe); trúng đòn thì bung thành bộ phận thật tại chỗ. Xe đỗ lại khi có người hoặc xác xe phía trước.
- `furnish.js`: đồ đạc trong nhà theo bộ (phòng khách, ngủ, bếp, làm việc, văn phòng, họp, cửa hàng, ghế chờ); mỗi món là một mảnh có hình ghép (`look.group`), vỡ thành tấm và chân.
- Trong nhà ở thành phố: cầu thang chạy sát cột bên trái, mỗi tầng một vế, lên tới mái; `test.mjs` kiểm tra mọi tầng đều đi được từ cửa hoặc đầu thang tới chân vế kế, nên đặt thêm đồ thì chạy lại nó.
- Cửa mở được là các mảnh có `door: { key, x, z }` (trục bản lề); `useDoor` và `swing` trong `destruction.js`.
- `places.js`: màn Đồng quê và Đồi núi, dựng từ cùng loại nhà, xe, người với thành phố (`city.js` `stage`) cộng vài loại riêng (nhà cấp bốn, đống rơm, chum, giếng, hàng rào, đá, thông). Màn đồi có `full: true`: địa hình vẽ hoàn toàn bằng lưới của `terrain.js`, ô chưa đào vẽ thưa 1,6 m.
- Cài đặt "Mảnh vụn tối đa" (`gfx.debris`, 0 là theo mức đồ họa) và "Mảnh vụn tự biến mất" (`gfx.fade`, giây). `World.isDebris` chỉ tính mảnh vỡ và bộ phận nhỏ bị đánh rời, không tính đồ đạc bị xô hay khối lớn.
- `terrain.js`: mặt đất là lưới độ cao 0,4 m trên 160 m; nổ gần đất (`World.crater`) hay búa nện (`World.hole`) thì đào hố, va chạm đứng trên đúng lưới đó, đất đá văng ra và nằm lại. Mặt đường, vỉa hè vẽ sẵn bị cắt đi ở ô đã đào (`cut`), phần trong hố vẽ lại bằng chính vật liệu đó pha dần sang đất. Căn phòng trong nhà đặt `ground: false`.
- `water.js`: nước nằm ở mọi ô thấp hơn mực nước và nối với vùng nước có sẵn, nên nổ thủng bờ thì nước tràn vào hố. `terrain.js` vẽ và cắt sẵn các ô trũng (`base` âm) như ô đã đào, còn `World.swim` cho mảnh vỡ nổi hoặc chìm theo khối lượng riêng. Bắn nước thì gọi `fx.splash` trong `main.js`.
- `plants.js`: chuối, tre, cau, bụi cây là vật phá được; cỏ, hoa, lau sậy, sen chỉ để trang trí, gộp theo ô 20 m và ẩn khi ở xa. Cầu gỗ (`footbridge`) là bộ phận thật trong `model.parts`, nên `places[...].parts()` phải trả bộ phận mới mỗi lần nạp màn.
- `screen.js`: cài đặt "Xoay ngang màn hình" (chỉ hiện trên máy cảm ứng) thử khóa màn hình ngang, không được thì xoay cả trang 90 độ. Mã đọc điểm chạm hay kích thước cửa sổ phải dùng `local`, `viewW`, `viewH`; CSS dùng `var(--vw)` chứ không dùng `vw`, vì khi trang xoay thì chiều rộng là chiều cao của máy.
- `ui.js` thanh đồ, kho đồ và menu; hình trong `assets/ui/` chụp từ chính mô hình của game bằng `tools/assets/icons.py` (chạy lại khi thêm vũ khí hay màn).
- `tree.js` mọc thân và cành cho cây đường phố theo đúng tán lá của mẫu quét.
- `ladder.js`: thang (lan can, bậc, giá đỡ, sàn đứng), dùng cho tòa nhà (`buildings.js`) và bệ phóng (`rocket.js`); `player.js` leo theo `world.ladders` của `destruction.js`.
- `models.js` (máy tính, nhà), `materials.js`, `gfx.js` (mức đồ họa), `shatter.js` và `shatter.worker.js` (cắt mảnh chạy nền), `meshcut.js`, `player.js`, `sound.js`.
- `tools/tests/`: kịch bản Playwright. `tools/assets/`: công cụ dựng tài nguyên.
- Vật trong thành phố "ngủ": vẽ bằng InstancedMesh với một hộp va chạm, chỉ bung thành các bộ phận thật khi bị bắn, nổ gần, bị vật nặng rơi trúng, hoặc (với nhà) khi người chơi đến gần. Xem `sleep`, `rouse`, `install`, `crush` trong `destruction.js`.
- Mọi hiệu ứng dùng chung một đèn điểm (`flash`), vì thêm đèn là phải dịch lại shader và gây khựng.
- Bloom chỉ bật ở mức Cao, nên hiệu ứng phải tự có quầng sáng riêng.
- Shader đổ bóng chỉ được dịch khi có vật vẽ vào bản đồ bóng, nên `shadowSamples()` trong `main.js` dựng sẵn các kiểu lúc tải.
- Rapier 0.21 rà lại mọi khối va chạm sau mỗi lần xoá một vật; `World` tắt việc đó vì các khối của vật đã được quên ngay trước đó, đừng bỏ dòng này.

## Điều khiển

- WASD đi, Shift chạy, C ngồi, Space nhảy, chuột phải ngắm, E mở cửa hoặc cầm đồ, Q vũ khí trước, R dựng lại, M âm thanh.
- Thang: đứng gần thang, nhìn về phía nó, đi tới (W) hoặc nhảy là bám vào; W hoặc Space leo lên, S hoặc C leo xuống, W khi nhìn xuống cũng đi xuống; Space kèm S nhảy ra xa thang; lên hết thì đứng trên sàn.
- Thang thoát hiểm nằm sau các tòa nhà, dẫn lên mái bằng; bệ phóng có thang lên sàn đỉnh tháp. Thang ngưng hoạt động khi thanh giữ nó (giá, sàn, thanh chống) rời ra.
- Tab (hoặc B) mở kho đồ: mang tối đa 9 món, chỉ món mang theo mới dùng được; phép không giới hạn; lựa chọn được nhớ cho lần sau.
- Phím 1-9 hoặc lăn chuột đổi giữa các món mang theo.
- Chọn sách phép hay gậy phép thì hiện vòng tròn chọn phép, chuột phải để mở lại; với sách, F lật sang phép kế tiếp.
- Mục "Hợp thể" trong vòng tròn của sách: chọn nguyên tố thứ nhất rồi thứ hai.
- Esc mở menu: chọn màn, dựng lại, đồ họa, âm thanh, độ nhạy chuột; game đứng yên phía sau.
- F3 (hoặc nút trong menu) hiện thông số máy: khung hình/giây, khung chậm nhất, thời gian tính và vẽ trên CPU, card đồ họa; tự hiện khi trình duyệt không dùng card đồ họa.
- Menu luôn có mục "Thông số gỡ lỗi": số liệu lúc vừa dừng chơi, số lần khựng, bộ nhớ, card đồ họa và lỗi gần nhất.
- Tụ lực: `charge.js` vẽ lõi sáng, tia bị hút vào, hồ quang, vòng phép theo từng nấc; viền màn hình nhuộm màu, có tiếng nhịp đập nhanh dần và tiếng ngân khi đầy.

## Chạy

- Chơi: `python -m http.server 8137` ở thư mục gốc rồi mở `http://127.0.0.1:8137/real/`.
- Đăng để chơi qua mạng: `python tools/page.py <node_modules> <thư mục trống>` gói game thành một thư mục tự đủ (kèm thư viện, mô hình và âm thanh để trong JSON) rồi đăng thư mục đó thành artifact trên claude.ai.
- Test logic: `node real/test.mjs`.
- Test trình duyệt: `python tools/tests/<tên>.py . out` (tạo thư mục `out` trước; cần `pip install playwright pillow` và Chromium).
- `arsenal.py` thử từng vũ khí, từng phép và cả 10 phép hợp thể (thêm `0/4` đến `3/4` ở cuối để chạy từng phần song song), `charge.py` thử tích chiêu, `sleep.py` thử việc ngủ và bung, `bag.py` thử kho đồ và menu, `ladder.py` thử leo thang, `ice.py` thử phép Băng giá rồi đánh sập nhà (băng tan phải trả lại hết), `real_e2e.py` các màn cũ và điện thoại (thêm `"car rocket"`, `weapons` hay `mobile` ở cuối để chỉ chạy phần đó).
- `town.py` xem và đo thành phố, `raze.py` phá thành phố, `boom.py` đo vụ nổ trong phòng, `phys.py . out house,rocket,computer` đo độ bền, `ctl.py` phím chuột thật, `mob.py` điện thoại, `e2e.py` bản khối vuông.
- Trang tải three.js và Rapier từ cdn.jsdelivr.net.
- Nơi chặn tên miền này: cài `three@0.180.0` và `@dimforge/rapier3d-compat@0.21.0` bằng npm rồi đặt `LIBS=<đường dẫn node_modules>` khi chạy test.
- Máy không có card đồ họa sẽ vẽ bằng CPU: xem hình và lỗi được, nhưng số khung hình không có ý nghĩa.
- Khi vẽ bằng CPU, `real_e2e.py` mất vài phút và có thể in `0` cho phát rocket vào tên lửa vì đọc kết quả trước khi quả đạn tới nơi.

## Số đo gần nhất

Trên máy người dùng (Intel Iris Xe, cắm sạc), đo trước đợt sửa này:

- Phòng: khoảng 55-60 khung hình/giây khi đứng yên, tải 13-16 giây.
- Thành phố, mức Vừa, chưa phá gì: khung giữa 16,7 ms ở cả 5 góc nhìn, độ nét tự hạ còn 0,72.

Trên máy ảo không có card đồ họa (chỉ tính phần CPU, không tính vẽ):

- Thành phố có tên lửa: mức Thấp 402-520 nghìn tam giác và 132-143 lệnh vẽ, mức Cao 669-867 nghìn tam giác và 147-176 lệnh vẽ.
- Bung một vật: bệ phóng khoảng 60 ms, tòa nhà 7-34 ms, xe khoảng 28 ms, đồ nhỏ dưới 10 ms.
- Bazooka trong phòng: khung lâu nhất từ khoảng 94-113 ms còn khoảng 50 ms, phát thứ hai khoảng 28 ms.
- Ảnh của căn phòng trong bộ nhớ đồ họa: 217 MB ở mức Thấp, 321 MB ở mức Vừa, 572 MB ở mức Cao.
- Độ bền: nhà đứng sau 60 viên AK, 8 búa, 1 lựu đạn và 1 rocket, thường sập trong khoảng rocket thứ 2 đến thứ 3; tên lửa đứng sau 6 rocket bắn quanh thân.

Sau khi thêm phố (đo trên máy ảo, 800x450, mức tự chọn): ở ba góc nhìn trong thành phố, lệnh vẽ tăng từ 75-127 lên 115-172, tam giác tăng từ 110-490 nghìn lên 195-618 nghìn, phần CPU mỗi khung dưới 0,5 ms.

Sau đợt sửa đứng hình (đo trên máy ảo, chỉ phần CPU):

- Người dùng báo thỉnh thoảng đứng hình.
- Xoá 500 mảnh khi có 30.000 khối va chạm: từ 546 ms còn 1 ms.
- Phá bốn góc phố: khung chậm nhất từ 157 ms còn khoảng 50 ms.
- Shader bị dịch muộn khi dùng lần lượt mọi món: từ 16 còn 4.
- Chơi ngẫu nhiên tự động khoảng 2.500 hành động không gặp lỗi nào.

## Đã kiểm tra độc lập

- Một agent riêng đã chơi thử và chấm phòng, nhà, xe, tên lửa, thành phố, 8 phép và 5 vũ khí mới; các lỗi nặng và vừa agent đó tìm ra đã sửa xong.
- Một agent riêng đã chơi thử đợt vòng tròn phép, hợp thể, súng mới, xe nổ, thang và người đi bộ; cột sáng cháy trắng, quả cầu lửa trắng xoá và thân rồng trơn do agent đó chỉ ra đã sửa.
- Một agent riêng đã chơi thử đợt 9 vũ khí, 7 phép, tích chiêu, phép mới, vũ khí phép và phố đông xe.
- Các lỗi agent đó tìm ra đã sửa: thiên thạch lớn không rơi, búa sấm giật vị trí, sóng xung kích chói trắng màn hình, xe máy và người lái như đồ chơi hoặc biến mất, chỗ xuất phát giữa đường, đồ vỉa hè chồng lên nhau, vài phép lớn nhìn từ xa chưa đã mắt.

## Chưa kiểm tra

- Tốc độ thật trên máy người dùng sau khi thêm tên lửa, xe mới, phép, vũ khí mới và phố đông xe.
- Âm thanh mới chỉ được đo bằng số (không vỡ tiếng, đỉnh dưới 0,94), chưa có ai nghe bằng tai.
- Điện thoại thật; mới thử bằng trình duyệt giả lập, dọc và ngang.

## Việc còn lại

1. Xin người dùng ảnh bảng thông số (F3) lúc đang lag, rồi chỉnh các mức trong `gfx.js` theo đó.
2. Sấm sét lần đầu và hố đen trong phòng vẫn có khung dài (75-100 ms trên máy ảo).
3. Vệt nắng trên ghế sofa đen trong phòng còn hơi gắt và viền hơi lởm chởm.
4. Ảnh của căn phòng chỉ được thu nhỏ theo mức đồ họa lúc mở phòng lần đầu; đổi mức sau đó phải tải lại trang mới có tác dụng.
5. Phép lớn làm sập nhiều nhà cùng lúc vẫn có khung dài (trên máy ảo, riêng phần CPU: khoảng 180 ms với siêu tân tinh tích đầy) và để lại vài trăm mảnh vẽ riêng.
6. Sau khi phá bốn tòa nhà còn khoảng 1400-1800 lượt vẽ con trên máy ảo (mảnh vỡ, tường của từng vật đã bung, sprite khói); chưa đo trên card đồ họa thật.

## Tài nguyên gốc không có trong kho

- Kết quả nướng ánh sáng của phòng (Blender Cycles, khoảng 29 phút) và mẫu gốc Poly Haven không đưa lên vì nặng; bản đã xử lý nằm trong `real/assets/`.
- `tools/assets/phget.py` tải lại mẫu Poly Haven; xe gốc là CarConcept trong KhronosGroup/glTF-Sample-Assets. Logo trong ảnh dán của xe không được cấp phép, đừng đưa trở lại.
- Các công cụ trong `tools/assets/` được chép từ thư mục tạm, có thể cần chỉnh đường dẫn.
