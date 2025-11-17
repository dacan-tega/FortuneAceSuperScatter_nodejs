# 🎰 Hướng dẫn Test RTP Fortune Ace Super Scatter

## 🚀 Cách sử dụng nhanh

### 1. Khởi động server
```bash
npm start
```

### 2. Chạy RTP test
```bash
npm run test:rtp
```

Hoặc chạy trực tiếp:
```bash
node rtp_test_script.js
```

## ⚙️ Cấu hình test

Chỉnh sửa trong `rtp_test_script.js`:
```javascript
const TEST_ROUNDS = 1000;  // Số spin test
const SPIN_DATA = {
    "betamount": 1.0,      // Bet amount
    "cpl": 0.1             // Cost per line
};
```

## 📊 Các chỉ số quan trọng

### RTP (Return to Player)
- **Chuẩn ngành**: 92-98%
- **Công thức**: (Total Win / Total Bet) × 100%

### Hit Rate (Tỷ lệ thắng)
- **Chuẩn tốt**: 15-35%
- **Tối ưu**: 20-30%

### Volatility (Độ biến động)
- **LOW**: < 1 (an toàn)
- **MEDIUM**: 1-5 (cân bằng) ⭐
- **HIGH**: > 5 (rủi ro cao)

### FreeSpin
- Tự động phát hiện `freemode=true`
- Theo dõi tần suất trigger

## 📄 Kết quả

Test tạo 2 file:
- `rtp_report_[time].md` - Báo cáo chi tiết
- `rtp_data_[time].json` - Dữ liệu thô

## 🎯 Mục tiêu chuẩn

- **RTP**: 94-96%
- **Hit Rate**: 20-30% 
- **Max Win**: > 100x bet
- **FreeSpin**: 10-20% activity

## ⚠️ Lưu ý

1. Server phải chạy trước
2. Cần token hợp lệ
3. Test ít nhất 1000 spins
4. Script tự xử lý rate limiting

---
*Tool test RTP toàn diện cho Fortune Ace Super Scatter*
