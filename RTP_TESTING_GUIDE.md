# 🎰 FORTUNE TIGER RTP TESTING GUIDE

Hướng dẫn sử dụng công cụ test RTP cho game Fortune Ace Super Scatter

## 📋 MỤC LỤC

1. [Giới thiệu](#giới-thiệu)
2. [Cài đặt và chuẩn bị](#cài-đặt-và-chuẩn-bị)
3. [Cấu hình test](#cấu-hình-test)
4. [Chạy test RTP](#chạy-test-rtp)
5. [Hiểu kết quả test](#hiểu-kết-quả-test)
6. [Các chỉ số RTP quan trọng](#các-chỉ-số-rtp-quan-trọng)
7. [Troubleshooting](#troubleshooting)

## 🎯 GIỚI THIỆU

Công cụ RTP Testing này được thiết kế để:
- **Kiểm tra RTP (Return to Player)** của game Fortune Ace Super Scatter
- **Phân tích hit rate và volatility** để đánh giá trải nghiệm người chơi
- **Theo dõi freespin activity** và các tính năng bonus
- **Tạo báo cáo chi tiết** về hiệu suất game
- **Phát hiện rate limiting** và xử lý tự động

### 📊 Các chỉ số được đo lường:

| Chỉ số | Mô tả | Mục tiêu |
|--------|-------|----------|
| **RTP** | Tỷ lệ trả thưởng cho người chơi | 92-98% |
| **Hit Rate** | Tần suất thắng | 15-35% |
| **Volatility** | Độ biến động | LOW/MEDIUM/HIGH |
| **Max Win** | Chiến thắng lớn nhất | >100x bet |
| **FreeSpin Rate** | Tần suất kích hoạt freespin | Tùy game design |

---

## ⚙️ CÀI ĐẶT VÀ CHUẨN BỊ

### 1. Yêu cầu hệ thống
- **Node.js** >= 14.x
- **Fortune Ace Super Scatter API Server** đang chạy trên localhost:8082
- **Token xác thực** hợp lệ

### 2. Cài đặt dependencies
```bash
# Chỉ cần Node.js built-in modules, không cần npm install
```

### 3. Chuẩn bị môi trường test
- Đảm bảo server Fortune Ace Super Scatter đang chạy
- Có token xác thực hợp lệ
- Đủ credit trong tài khoản test

---

## 🔧 CẤU HÌNH TEST

Mở file `rtp_test_script.js` và chỉnh sửa các thông số:

```javascript
// Configuration
const API_URL = 'http://localhost:8082/api/fortuneacesuperscatter/v1';
const TOKEN = 'your-auth-token-here';
const TEST_ROUNDS = 1000; // Số lượng spin test
const SPIN_DATA = {
    "action": "spin",
    "betamount": 1.0,    // Mức bet base
    "cpl": 0.1           // Cost per line
};
```

### 📝 Thông số cấu hình:

| Tham số | Mô tả | Khuyến nghị |
|---------|-------|-------------|
| `TEST_ROUNDS` | Số spin test | 500-1000 cho kết quả chính xác |
| `betamount` | Mức bet base | 1.0 (standard) |
| `cpl` | Cost per line | 0.1 (bet amount = 0.5) |
| `TOKEN` | Token xác thực | Lấy từ server admin |

---

## 🚀 CHẠY TEST RTP

### 1. Chạy test cơ bản
```bash
node rtp_test_script.js
```

### 2. Theo dõi quá trình test
Test sẽ hiển thị:
- **Progress bar** với % hoàn thành
- **FreeSpin detection** khi phát hiện freespin
- **Rate limiting warnings** nếu có
- **Error handling** tự động

### 3. Kết quả test
Sau khi hoàn thành, test sẽ tạo ra:
- **Report file**: `rtp_report_[timestamp].md` - Báo cáo chi tiết
- **Data file**: `rtp_data_[timestamp].json` - Dữ liệu thô

---

## 📊 HIỂU KẾT QUẢ TEST

### 1. Quick Summary
```
📊 QUICK SUMMARY:
   RTP: 139.19%
   Hit Rate: 26.80%
   Max Win: 250.00x
   Volatility: MEDIUM
   Free Spin Freq: 1 in 1000
```

### 2. Detailed Report Structure

#### 🎯 RTP Analysis
- **Formula**: (Total Win / Total Bet) × 100%
- **Target**: 92-98%
- **Evaluation**: Tự động đánh giá HIGH/GOOD/LOW

#### 🎲 Hit Rate Analysis
- **Formula**: (Winning Spins / Total Spins) × 100%
- **Target**: 15-35%
- **Evaluation**: Đánh giá độ hấp dẫn cho người chơi

#### 📈 Volatility Analysis
- **Formula**: Standard Deviation của payouts
- **Levels**: LOW (<1) / MEDIUM (1-5) / HIGH (>5)
- **Impact**: Ảnh hưởng đến trải nghiệm risk/reward

#### 🎁 FreeSpin Analysis
- **Active Rate**: % spin trong chế độ freespin
- **Trigger Frequency**: Tần suất kích hoạt freespin
- **Scatter Detection**: Phát hiện scatter >= 3

#### 💰 Win Distribution
- **No Win (0x)**: % spin không thắng
- **Small Win (0.1-2x)**: % thắng nhỏ
- **Medium Win (2-10x)**: % thắng vừa
- **Big Win (10-50x)**: % thắng lớn
- **Mega Win (50x+)**: % thắng cực lớn

---

## 📈 CÁC CHỈ SỐ RTP QUAN TRỌNG

### 1. RTP (Return to Player)
```
✅ EXCELLENT: 95-98%
✅ GOOD: 92-95%
⚠️  AVERAGE: 88-92%
❌ POOR: <88%
```

### 2. Hit Rate (Win Frequency)
```
✅ BALANCED: 20-30%
✅ ACCEPTABLE: 15-35%
⚠️  TOO LOW: <15% (boring)
⚠️  TOO HIGH: >35% (less exciting)
```

### 3. Volatility Assessment
```
📊 LOW: Frequent small wins, safe
⚖️  MEDIUM: Balanced risk/reward
🚀 HIGH: Rare big wins, risky
```

### 4. Max Win Evaluation
```
🎯 EXCELLENT: >500x bet
✅ GOOD: 100-500x bet
⚠️  AVERAGE: 50-100x bet
❌ POOR: <50x bet
```

### 5. FreeSpin Performance
```
🔥 HIGH ACTIVITY: >20% active rate
📈 MODERATE: 10-20% active rate
📉 LOW: <10% active rate
```

---

## 🎮 GAME APPEAL SCORING

Tool tự động tính **Overall Appeal Rating** dựa trên:

1. **RTP Score** (20%): Tỷ lệ trả thưởng
2. **Hit Rate Score** (20%): Cân bằng tần suất thắng
3. **Volatility Score** (20%): Cân bằng risk/reward
4. **Feature Score** (20%): Tần suất tính năng
5. **Max Win Score** (20%): Tiềm năng thắng lớn

### Scoring Scale:
- **9-10/10**: Excellent (Game rất hấp dẫn)
- **7-8/10**: Good (Game cân bằng tốt)
- **5-6/10**: Average (Cần cải thiện)
- **<5/10**: Poor (Cần thiết kế lại)

---

## 🔧 TROUBLESHOOTING

### 1. Rate Limiting (429 Errors)
**Triệu chứng**: Test bị chậm, thông báo rate limited
```
⚠️  Rate limited at round 245, waiting 5 seconds...
```

**Giải pháp**:
- Tool tự động retry với delay 5s → 10s
- Tăng base delay trong code nếu cần:
```javascript
await sleep(300); // Tăng từ 200ms lên 300ms
```

### 2. API Connection Errors
**Triệu chứng**: Không kết nối được API
```
❌ Error on round 15: ECONNREFUSED
```

**Kiểm tra**:
- Server Fortune Ace Super Scatter có đang chạy?
- Port 8082 có available?
- Token có đúng không?

### 3. Authentication Errors
**Triệu chứng**: Token không hợp lệ
```
"message": "Unauthorized"
```

**Giải pháp**:
- Kiểm tra token trong config
- Đảm bảo token chưa expire
- Liên hệ admin để cấp token mới

### 4. Insufficient Credit
**Triệu chứng**: Không đủ credit để bet
```
"message": "Insufficient balance"
```

**Giải pháp**:
- Kiểm tra balance tài khoản test
- Giảm bet amount trong config
- Recharge credit cho tài khoản

### 5. JSON Parse Errors
**Triệu chứng**: Lỗi parse response
```
Failed to parse JSON: Unexpected token
```

**Nguyên nhân**: Response không phải JSON hợp lệ
**Giải pháp**: Kiểm tra server logs để debug

---

## 📋 BEST PRACTICES

### 1. Số lượng spin test
- **Quick test**: 100-500 spins
- **Standard test**: 1000 spins  
- **Comprehensive test**: 5000+ spins
- **Certification test**: 10000+ spins

### 2. Múi giờ test
- Test vào giờ thấp điểm để tránh rate limiting
- Chạy test khi server ít tải

### 3. Monitoring
- Theo dõi progress bar
- Chú ý FreeSpin detection
- Kiểm tra error logs

### 4. Result Analysis
- So sánh với target metrics
- Phân tích trend qua nhiều lần test
- Lưu trữ historical data

---

## 📞 HỖ TRỢ

Nếu gặp vấn đề:

1. **Kiểm tra file logs**: Xem error details trong console
2. **Verify configuration**: Đảm bảo config đúng
3. **Test connectivity**: Curl test API endpoint
4. **Check server status**: Xác nhận server đang chạy

### Sample curl test:
```bash
curl -X POST http://localhost:8082/api/fortuneacesuperscatter/v1 \
  -H "Content-Type: application/json" \
  -H "X-Ncash-token: your-token" \
  -d '{"action":"spin","betamount":1.0,"cpl":0.1}'
```

---

## 📄 FILE STRUCTURE

Sau khi chạy test, bạn sẽ có:

```
BitFortuneAceSuperScatter_nodejs/
├── rtp_test_script.js           # Main test script
├── RTP_TESTING_GUIDE.md         # Guide này  
├── README.md                    # Project overview
├── test.md                      # RTP specifications
├── package.json                 # Dependencies
├── .gitignore                   # Git ignore rules
└── rtp_report_[timestamp].md    # Test results (generated)
└── rtp_data_[timestamp].json    # Raw data (generated)
```

---

*Created by Fortune Ace Super Scatter RTP Testing Tool*  
*Last updated: October 2025*
