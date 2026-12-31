> Giao diện hiện dùng BanmaoMultiSender. Phần bên dưới là tài liệu lưu trữ của BanmaoDistributor.

# Banmao Distributor trên X Layer

**Banmao Airdrop** là giao diện tại `/defi/airdrop`. **BanmaoDistributor** là hợp đồng phân phối ERC‑20 dành cho các dự án trên X Layer (chain ID 196). Mã nguồn này chưa được kiểm toán độc lập. Quyền cấp cho địa chỉ trước đây vẫn tồn tại cho đến khi người dùng thu hồi.

## Chạy thử

Dùng Node 22.18+ hoặc 24+ và các phiên bản trong package-lock. Từ thư mục gốc, chạy các lệnh sau.

```sh
npm ci
npm run distributor:build
npm run distributor:verify
npm run dev
```

Nếu không khai báo biến môi trường, giao diện dùng hợp đồng mainnet `0x55e4449c05238597172F057306B878E23C060000`. Để mô phỏng, đặt rõ `NEXT_PUBLIC_BANMAO_DISTRIBUTOR=` rồi khởi động lại web, mở `/defi/airdrop`, chọn nhập tay hoặc CSV, nhập hai ví mẫu và số lượng 22 mỗi ví. Mở Banmao Distributor, kiểm tra tổng 44 và chọn thử ký ML-DSA-65. Chữ ký được xác minh cục bộ. Không cần ví, gas hoặc token.

Kiểm thử trên Ganache dùng tài khoản tạm thời. Vì Ganache không có bộ xác minh ML-DSA của X Layer, bộ kiểm thử chỉ chấp nhận đúng dữ liệu đã được SDK xác thực tại địa chỉ precompile mô phỏng. Chạy thêm `node contracts/BanmaoAirdrop/verify.mjs --xlayer` để đối chiếu chữ ký đúng và thông điệp bị sửa với precompile thật bằng hai lệnh eth_call chỉ đọc. Bước này chỉ gửi dữ liệu thử công khai. Nó chưa chứng minh một chiến dịch mainnet đã thực thi.

## Token và phí

Distributor không có danh sách token được phép. Cả chế độ thường và ML-DSA-65 đều gọi SafeERC20.safeTransferFrom trực tiếp từ ví gửi đến từng ví nhận. Token có thể trả true hoặc hoàn thành mà không trả dữ liệu. Không đối chiếu chênh lệch số dư tuyệt đối. Số lượng hiển thị, ngân sách và trường amount trong Distributed là số yêu cầu chuyển trước thuế. Token có thuế, làm tròn, thay đổi số dư hoặc tự chuyển tiếp có thể khiến số thực nhận khác đi. Token báo thành công sai lệch vẫn có thể phát sinh phí. Nên thử một ví và tự kiểm tra kết quả trước khi gửi rộng.

Phí dịch vụ mỗi lô là số lượt chuyển nhân đơn giá OKB đã khóa, trả bằng msg.value. Không trích token phân phối. Ở chế độ nghiêm ngặt mặc định, nếu token trả false hoặc từ chối chuyển, cả lô hoàn tác, không thu phí dịch vụ cho lô đó. Gas mạng vẫn có thể phát sinh. Các lô đã thành công không bị đảo ngược. Không thể thay đổi thứ tự hoặc tách lô đã ký. Khi cần lập lại danh sách, phải loại các ví đã nhận. Với token có giới hạn hoặc tiêu thụ nhiều gas, chọn lô 1, 5 hoặc 10 ví trước khi mở chiến dịch.

### Chế độ linh hoạt và phí hoàn

Cả hai cách xác thực đều hỗ trợ `flexible`. Cờ này nằm trong ID do giao diện tạo và thông điệp ML-DSA thuộc miền BanmaoDistributor.v2. Mỗi lần thử được cô lập bằng lời gọi nội bộ từ hợp đồng tới chính nó, giới hạn 150.000 gas. Lỗi token, thiếu số dư, thiếu hạn mức hoặc vượt giới hạn này đều có thể khiến ví bị bỏ qua. Chọn chế độ nghiêm ngặt nếu token cần nhiều gas. Nếu toàn giao dịch hết gas, sai phí, sai thứ tự hoặc sai dữ liệu thì cả lô vẫn hoàn tác.

Lô linh hoạt trả trước đơn giá nhân số dòng. `distribute` trả về mặt nạ bit khi mô phỏng. Bit i bằng 1 ứng với dòng i lỗi, tính từ 0 trong lô. Trạng thái thật có thể khác lúc mô phỏng. Đọc `skippedMask(sender,id,index)` và sự kiện `Skipped` để đối chiếu và tải CSV ví lỗi. Mọi dòng đã xử lý đều giảm ngân sách danh nghĩa, kể cả dòng lỗi. Chỉ các lượt token báo thành công được cộng vào deliveries, count, amount và phí. completed và quantumCompleted đếm danh sách đã xử lý hết, kể cả khi tất cả ví bị bỏ qua. Bộ đếm toàn cục có thể bị thổi phồng. Khi tính thưởng cần kiểm tra token, nguồn sự kiện và quy tắc chống trùng riêng.

Người gửi dùng nút nhận lại phí ở cuối trang hoặc gọi `claimRefund()` để nhận toàn bộ `refunds(sender)` về chính ví đã gửi, kể cả khi tạm dừng. Ví hợp đồng phải nhận được OKB. Có thể gộp nhiều lô rồi nhận một lần để tiết kiệm gas. Phần chưa nhận được giữ tách khỏi doanh thu. Chủ hợp đồng chỉ thu hồi ERC-20 gửi nhầm từ số dư hợp đồng về treasury, hoặc OKB dư sau khi trừ doanh thu chưa rút và pendingRefunds. Không gửi OKB trực tiếp.

Nếu token thiếu symbol, giao diện dùng địa chỉ rút gọn. Nếu không đọc được decimals, sau khi kiểm tra balanceOf và allowance, giao diện cho phép chọn RAW để nhập số nguyên theo đơn vị nhỏ nhất cho Distributor. Không tự giả định 18 chữ số thập phân. V1 có cơ chế riêng, không hỗ trợ luồng RAW. Không gửi token trực tiếp đến hợp đồng.

## Cấu hình bản triển khai mới

1. Biên dịch bằng script trên. Thư mục `artifacts/BanmaoDistributor` chứa ABI, bytecode khởi tạo và Solidity Standard JSON Input để tái lập bản biên dịch. Dùng Solidity 0.8.30, Shanghai, viaIR, optimizer 200. Mã nhận diện runtime được tạo trong [generated.ts](../../app/defi/airdrop/distributor/generated.ts).
2. Constructor nhận `initialOwner` và `initialTreasury`. Kiểm tra riêng quyền sở hữu, khả năng nhận OKB của ví quỹ, chain ID, mã thực thi và mã nguồn sau triển khai. Không đưa khóa bí mật vào giao diện. Quyền sở hữu dùng hai bước, chủ mới phải gọi acceptOwnership.
3. Chỉ điền **địa chỉ mới** vào `NEXT_PUBLIC_BANMAO_DISTRIBUTOR` và build lại web sau khi xác minh. Nếu sai mạng, sai địa chỉ hoặc mã thực thi không khớp, giao diện chặn gửi qua Distributor.
4. Phí mặc định bằng 0 và tắt. Chủ hợp đồng kết nối mạng 196, mở phần quản lý ở cuối trang Airdrop, lưu mức phí và bật thu phí riêng. Mỗi thao tác đòi hỏi giao dịch ví. Quản trị viên có thể miễn phí theo ví, tạm dừng phân phối, đổi quỹ, rút một phần hoặc bấm Max để chọn toàn bộ phí đã thu còn lại. Bảo trì chỉ chặn mở mới. Dừng khẩn cấp chặn mở và gửi tiếp. Hai công tắc độc lập và không gia hạn chiến dịch.
5. Trước khi công bố, kiểm tra token giá trị nhỏ, quyền chi tiêu, hợp đồng đã xác minh, các sự kiện Opened và Distributed và biên nhận từng lô. Ghi riêng phần mới phát triển trong sự kiện. Không gắn nhãn ví hoặc giao dịch là đã được Explorer chứng nhận chỉ vì chữ ký chiến dịch hợp lệ.

## Tích hợp bằng ứng dụng khác

[plan.ts](../../app/defi/airdrop/distributor/plan.ts) cung cấp hàm TypeScript độc lập với React. [verify.mjs](./verify.mjs) là ví dụ chạy được từ tạo danh sách đến rút phí. Phiên bản trình duyệt sử dụng [SDK ML-DSA của OKX](../../vendor/xlayer-pqc/README.md).

- Đọc decimals của token và gọi `makeChunks(sender, token, contract, decimals, entries, size)`. Mỗi dòng gồm address và amount dạng chuỗi thập phân. Luồng này loại trừ ví gửi, địa chỉ 0, hợp đồng phân phối, ví trùng và số lượng không hợp lệ. Kiểm tra cả số dòng mà bộ nhập CSV đã lọc. Với token có phí chuyển, rebasing hoặc hành vi tùy biến, giao dịch có thể hoàn tác. Thống kê đếm lượt chuyển theo hợp đồng, không chứng thực giá trị hay tính hợp pháp của token.
- Chọn ID bytes32 chưa dùng cho người gửi. Giữ nguyên thứ tự, cỡ lô 1–200, mã lần gửi và chế độ. Đổi một trong các thông số trên có thể tạo chiến dịch mới và trả trùng. Mỗi người gửi chỉ thực thi được các lô của chính mình.
- Đọc `quote(sender, quantum, 1)` theo đơn vị nhỏ nhất của OKB. Tạo manifest với chain 196, địa chỉ hợp đồng, người gửi, token, ID, thời hạn Unix theo giây, đơn giá, quantum, flexible và dữ liệu từ makeChunks. Hợp đồng khóa đơn giá khi mở trong tối đa 24 giờ. Giao diện mặc định 1 giờ, cho chọn 30 phút hoặc 1, 3, 6, 12, 24 giờ. Giá trần 0,0001 OKB mỗi lượt. Gas tách riêng.
- Mặc định duyệt đúng ngân sách bằng ERC-20 approve. Với token thu thêm từ ví gửi, có thể chọn dự phòng 1–10% và giữ đủ số dư. Nếu cần, thu hồi hạn mức cũ trước. Gọi `authorize(manifest)`, ghép kết quả vào manifest thành campaign rồi gọi `open(...openArgs(campaign))` với giá trị OKB bằng 0. Chế độ thường khóa danh sách ngay khi mở. Chế độ PQ khóa dấu vân tay khóa công khai và kiểm tra chữ ký trên toàn bộ danh sách ở lô đầu. Khóa ký dùng một lần nằm trong trình duyệt, không thay đổi cơ chế ký của ví. Không có bảo vệ nếu chính thiết bị tạo danh sách bị kiểm soát.
- Lưu khóa công khai, chữ ký và thông tin chiến dịch trước khi mở. Ứng dụng lưu bằng chứng công khai ở localStorage. Khi mất bằng chứng trước lô đầu, không thể tiếp tục chiến dịch PQ cũ từ giao diện. Tránh xóa dữ liệu trình duyệt. Không lưu khóa bí mật.
- Đọc `campaigns(sender,id)` để lấy batchIndex và ngân sách còn lại. Mô phỏng rồi gọi `distribute(...batchArgs(campaign,index))` với msg.value bằng số người nhận trong lô nhân đơn giá đã khóa. Mỗi lần chỉ gửi đúng lô tiếp theo. Kiểm tra cả số ví bị bỏ qua nếu chọn linh hoạt. Khi RPC hết thời gian chờ, đối chiếu biên nhận và trạng thái trên chuỗi trước khi thử tiếp. Khi hết hạn, thu hồi quyền dư và chỉ lập chiến dịch mới cho phần chưa thanh toán.
- Đối chiếu receipt thành công, chain ID và địa chỉ phát sự kiện. Dùng `Distributed(sender,id,token,batchIndex,batchHash,count,amount,fee,quantum,complete)` để xây dựng báo cáo. Khóa chống ghi trùng cho bộ lập chỉ mục gồm chain ID, địa chỉ hợp đồng, transaction hash và log index. Chỉ cộng amount cùng một token, phân biệt số lượt chuyển, số ví duy nhất và số chiến dịch hoàn tất. Kiểm tra công khai từng giao dịch bằng cách dán mã giao dịch vào phần biên nhận của Distributor.

Hàm attempt chỉ chấp nhận lời gọi từ chính Distributor. Người dùng chỉ gửi được từ ví của mình. Hợp đồng không giữ ngân sách ERC-20 giữa các lô. Quyền chi tiêu còn lại của ví sau chiến dịch lỗi hoặc hết hạn phải được thu hồi riêng.
