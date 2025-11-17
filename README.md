# External Game Launcher

Đây là một dự án clone từ route launch game của BitFortuneAceSuperScatter, được tách ra thành một service độc lập.

## Tính năng

- 🎮 Launch game cho external operators
- 🔐 JWT token authentication
- 💰 Demo mode với balance 5000
- 🌍 Multi-language support (en, vi, th, zh)
- 💱 Multi-currency support (USD, EUR, BTC, ETH, USDT, VND)
- 📱 Multi-device support (web, mobile, tablet, desktop)
- 🔒 API key validation cho real mode
- ⚡ Rate limiting và security middleware

## Cài đặt

```bash
# Cài đặt dependencies
npm install

# Chạy development mode
npm run dev

# Build production
npm run build

# Chạy production
npm start
```

## Environment Variables

Tạo file `.env` trong thư mục gốc:

```env
PORT=4100
JWT_SECRET=your-jwt-secret-key
WALLET_API_KEY=your-wallet-api-key
FRONTEND_URL=http://localhost:3000
SUPPORTED_LANGUAGES=en,vi,th,zh
ALLOWED_ORIGINS=http://localhost:3000,http://localhost:3001
```

## API Endpoints

### 1. Health Check
```
GET /health
```

### 2. Launch Game
```
POST /api/launch
Content-Type: application/json
x-hub-token: your-api-key (required for real mode)

{
  "username": "player123",
  "language": "en",
  "currency": "USD",
  "device": "web",
  "mode": "demo", // hoặc "real"
  "return": "https://operator.com/return",
  "betSetting": "{\"name\":\"high_roller\",\"rtp\":96.5}"
}
```

### 3. Validate Token
```
POST /api/validate-token
Content-Type: application/json

{
  "token": "jwt-token-here"
}
```

### 4. Get Balance
```
GET /api/balance
Authorization: Bearer jwt-token-here
```

### 5. API Documentation
```
GET /api/docs
```

## Demo Mode

- `mode: "demo"` - Tạo user với balance 5000, bỏ qua API key validation
- `mode: "real"` - Yêu cầu API key validation, balance = 0

## Error Codes

- `1001` - API key is required
- `1002` - Missing required parameters
- `1003` - Invalid API key
- `1004` - Language not supported
- `1005` - Device not supported
- `1006` - Currency not supported
- `1007` - Invalid RTP group json format
- `1008` - Invalid mode parameter
- `1999` - Internal server error
- `2001` - Token is required
- `2002` - Invalid or inactive user
- `2999` - Invalid or expired token
- `3001` - Authorization token required
- `3002` - Invalid or inactive user
- `3999` - Invalid or expired token

## Cấu trúc dự án

```
external-game-launcher/
├── src/
│   ├── controllers/
│   │   └── FortuneAceSuperScatterController.ts
│   └── app.ts
├── package.json
├── tsconfig.json
└── README.md
```

## Khác biệt với dự án gốc

1. **Standalone**: Không phụ thuộc vào database hoặc services khác
2. **In-memory storage**: Sử dụng Map để lưu trữ user data
3. **Simplified**: Loại bỏ các phụ thuộc phức tạp như RTP tracking, database models
4. **Portable**: Có thể chạy độc lập mà không cần setup database

## Testing

```bash
# Test launch endpoint (demo mode)
curl -X POST http://localhost:4100/api/launch \
  -H "Content-Type: application/json" \
  -d '{
    "username": "testuser",
    "language": "en", 
    "currency": "USD",
    "device": "web",
    "mode": "demo"
  }'

# Test health check
curl http://localhost:4100/health
```

## License

MIT
