# Fortune Ace Super Scatter Game Launcher - Technical Specification

## Table of Contents
1. [System Overview](#system-overview)
2. [Architecture](#architecture)
3. [Technology Stack](#technology-stack)
4. [API Documentation](#api-documentation)
5. [Database Schema](#database-schema)
6. [Services Architecture](#services-architecture)
7. [Security Implementation](#security-implementation)
8. [Configuration Management](#configuration-management)
9. [Error Handling](#error-handling)
10. [Performance Considerations](#performance-considerations)
11. [Deployment Guide](#deployment-guide)
12. [Integration Guide](#integration-guide)
13. [Testing](#testing)
14. [Monitoring and Logging](#monitoring-and-logging)

## System Overview

### Project Description
The Fortune Ace Super Scatter Game Launcher is a standalone Node.js microservice that provides game session management for the Fortune Ace Super Scatter slot game. Originally extracted from the main BitFortuneAceSuperScatter project, it serves as an independent service for external operator integration.

### Key Features
- **Standalone Operation**: Independent service with minimal dependencies
- **JWT Authentication**: Secure token-based session management
- **Multi-mode Support**: Demo and real money gameplay modes
- **Internationalization**: Support for multiple languages and currencies
- **Device Compatibility**: Responsive design for all devices
- **Wallet Integration**: Seamless integration with operator wallet systems

### System Boundaries
```
┌─────────────────────────────────────────────────────────────┐
│                     External Operators                      │
└─────────────────────────┬───────────────────────────────────┘
                          │ HTTPS API Calls
┌─────────────────────────▼───────────────────────────────────┐
│                Fortune Ace Super Scatter Launcher                       │
│  ┌─────────────┐ ┌─────────────┐ ┌─────────────────────────┐│
│  │   Express   │ │ Controllers │ │       Services          ││
│  │   Server    │ │             │ │                         ││
│  └─────────────┘ └─────────────┘ └─────────────────────────┘│
└─────────────────────────┬───────────────────────────────────┘
                          │ MongoDB Connection
┌─────────────────────────▼───────────────────────────────────┐
│                     MongoDB Database                        │
└─────────────────────────────────────────────────────────────┘
```

## Architecture

### High-Level Architecture

The system follows a layered architecture pattern:

```
┌─────────────────────────────────────────────────────────────┐
│                    Presentation Layer                       │
│              Express.js Routes & Middleware                 │
└─────────────────────────┬───────────────────────────────────┘
┌─────────────────────────▼───────────────────────────────────┐
│                     Business Layer                          │
│                    Controllers                              │
└─────────────────────────┬───────────────────────────────────┘
┌─────────────────────────▼───────────────────────────────────┐
│                     Service Layer                           │
│   Authentication │ Validation │ Game Logic │ RTP Services   │
└─────────────────────────┬───────────────────────────────────┘
┌─────────────────────────▼───────────────────────────────────┐
│                     Data Layer                              │
│              MongoDB Models & Database                      │
└─────────────────────────────────────────────────────────────┘
```

### Component Architecture

```mermaid
graph TB
    Client[External Operator] --> Router[Express Router]
    Router --> Auth[Authentication Middleware]
    Auth --> Controller[Fortune Ace Super Scatter Controller]
    
    Controller --> AuthService[Authentication Service]
    Controller --> ValidationService[Validation Service]
    Controller --> GameService[Fortune Ace Super Scatter Service]
    Controller --> BalanceService[Balance Service]
    Controller --> WalletService[Remote Wallet Service]
    Controller --> RTPService[RTP Service]
    Controller --> QueueService[Queue Service]
    
    GameService --> ConfigService[Game Config Service]
    GameService --> CurrencyService[Currency Service]
    
    Controller --> PlayerModel[Player Model]
    Controller --> SpinLogModel[Spin Log Model]
    Controller --> RTPModel[RTP Model]
    
    PlayerModel --> MongoDB[(MongoDB)]
    SpinLogModel --> MongoDB
    RTPModel --> MongoDB
```

## Technology Stack

### Core Technologies
| Component | Technology | Version | Purpose |
|-----------|------------|---------|---------|
| Runtime | Node.js | 20.x+ | JavaScript runtime environment |
| Framework | Express.js | 4.18.2 | Web application framework |
| Language | TypeScript | Latest | Type-safe JavaScript development |
| Database | MongoDB | 7.x+ | Document-based database |
| ODM | Mongoose | 7.5.0 | MongoDB object modeling |

### Dependencies
```json
{
  "dependencies": {
    "express": "^4.18.2",           // Web framework
    "mongoose": "^7.5.0",           // MongoDB ODM  
    "jsonwebtoken": "^9.0.2",       // JWT token handling
    "bcrypt": "^6.0.0",             // Password hashing
    "cors": "^2.8.5",               // Cross-origin requests
    "helmet": "^7.0.0",             // Security middleware
    "express-rate-limit": "^6.8.1", // Rate limiting
    "dotenv": "^16.3.1",            // Environment variables
    "uuid": "^13.0.0"               // UUID generation
  },
  "devDependencies": {
    "typescript": "latest",         // TypeScript compiler
    "ts-node": "^10.9.1",          // TypeScript execution
    "nodemon": "^3.0.1",           // Development server
    "jest": "^29.6.2",             // Testing framework
    "@types/*": "latest"            // TypeScript definitions
  }
}
```

### Development Tools
- **Build System**: TypeScript Compiler (tsc)
- **Development Server**: Nodemon with ts-node
- **Testing**: Jest with TypeScript support
- **Code Quality**: ESLint + Prettier (configurable)
- **Package Manager**: npm

## API Documentation

### Base Configuration
- **Protocol**: HTTPS (production) / HTTP (development)
- **Port**: 4100 (configurable via environment)
- **Content-Type**: application/json
- **Authentication**: JWT tokens + API keys

### Core Endpoints

#### 1. Game Launch Endpoint
```http
POST /api/launch
Content-Type: application/json
X-HUB-Token: <api-key> (required for real mode)
```

**Request Body**:
```typescript
interface LaunchRequest {
  username: string;      // Player identifier
  language: "en"|"vi"|"th"|"zh"; // Interface language
  currency: "USD"|"EUR"|"BTC"|"ETH"|"USDT"|"VND"; // Game currency
  device: "web"|"mobile"|"tablet"|"desktop"; // Device type
  mode: "demo"|"real";   // Game mode
  return: string;        // Return URL after game
  betSetting?: string;   // JSON string with RTP settings
}
```

**Response**:
```typescript
interface LaunchResponse {
  success: boolean;
  url?: string;         // Game URL with JWT token
  error?: {
    code: number;
    message: string;
  };
}
```

#### 2. Token Validation
```http
POST /api/validate-token
Content-Type: application/json
```

**Request Body**:
```typescript
interface TokenValidationRequest {
  token: string;        // JWT token to validate
}
```

#### 3. Balance Inquiry
```http
GET /api/balance
Authorization: Bearer <jwt-token>
```

#### 4. Health Check
```http
GET /health
```

### Fortune Ace Super Scatter Game Endpoints

#### Game Information
```http
GET /api/fortuneacesuperscatter/game
Authorization: Bearer <jwt-token>
```

#### Player Session Management
```http
POST /api/fortuneacesuperscatter/session
Authorization: Bearer <jwt-token>
```

#### Spin Operations
```http
POST /api/fortuneacesuperscatter/spin
Authorization: Bearer <jwt-token>
```

**Spin Request**:
```typescript
interface SpinRequest {
  bet: number;          // Bet amount
  lines: number;        // Number of paylines
  denomination: number; // Coin value
}
```

### Error Codes

| Code | Description | Context |
|------|-------------|---------|
| 1001 | API key is required | Real mode without API key |
| 1002 | Missing required parameters | Invalid request format |
| 1003 | Invalid API key | Authentication failure |
| 1004 | Language not supported | Unsupported language code |
| 1005 | Device not supported | Unsupported device type |
| 1006 | Currency not supported | Unsupported currency |
| 1007 | Invalid RTP group json format | Malformed betSetting |
| 1008 | Invalid mode parameter | Mode not 'demo' or 'real' |
| 1999 | Internal server error | General server error |
| 2001 | Token is required | Missing JWT token |
| 2002 | Invalid or inactive user | User validation failed |
| 2999 | Invalid or expired token | JWT validation failed |
| 3001 | Authorization token required | Missing auth header |
| 3002 | Invalid or inactive user | User not found |
| 3999 | Invalid or expired token | Token expired |

## Database Schema

### MongoDB Collections

#### FortuneAceSuperScatterPlayer Collection
```typescript
interface IFortuneAceSuperScatterPlayer {
  _id: ObjectId;
  user_name: string;          // Unique player identifier
  currency: string;           // Player's currency
  language: string;           // Preferred language
  device: string;             // Device type
  current_rtp: number;        // Current RTP percentage
  balance: number;            // Player balance
  user_type: string;          // Player classification
  email?: string;             // Optional email
  session_data: ISessionData; // Game session information
  created_at: Date;
  updated_at: Date;
  last_login: Date;
}

interface ISessionData {
  dt: {
    si: any;                  // Spin information
    mbt: number;              // Maximum bet
    bl: number;               // Balance
    cc: string;               // Currency code
    ccc: number;              // Currency coefficient
    rtp: object;              // RTP configuration
  };
}
```

#### FortuneAceSuperScatterSpinLogs Collection
```typescript
interface IFortuneAceSuperScatterSpinLogs {
  _id: ObjectId;
  uuid: string;               // Unique spin identifier
  parent_id: string;          // Parent transaction ID
  credit: number;             // Credits before spin
  total_bet: string;          // Total bet amount
  win_amount: string;         // Amount won
  win_multi: string;          // Win multiplier
  result: string;             // Spin result summary
  result_json: any[];         // Detailed spin results
  total_multi: number;        // Total multiplier
  transaction: string;        // Transaction reference
  player_id: string;          // Player identifier
  response_data: any;         // Client response data
  created_at: Date;
  updated_at: Date;
}
```

#### RTPModel Collection
```typescript
interface IRTPModel {
  _id: ObjectId;
  username: string;           // Player username
  sessionId: string;          // Session identifier
  gameId: string;             // Game identifier
  currentRTP: number;         // Current RTP value
  targetRTP: number;          // Target RTP value
  totalBets: number;          // Total bets placed
  totalWins: number;          // Total winnings
  spinCount: number;          // Number of spins
  lastUpdated: Date;
}
```

### Database Indexes
```javascript
// Performance indexes
db.fortuneacesuperscatterplayers.createIndex({ "user_name": 1 }, { unique: true });
db.fortuneacesuperscatterplayers.createIndex({ "last_login": -1 });
db.fortuneacesuperscatter_spin_logs.createIndex({ "player_id": 1, "created_at": -1 });
db.fortuneacesuperscatter_spin_logs.createIndex({ "uuid": 1 }, { unique: true });
db.rtp_models.createIndex({ "username": 1, "gameId": 1 });
```

## Services Architecture

### Service Layer Overview

The application uses a service-oriented architecture with specialized services:

#### 1. FortuneAceSuperScatterService (Singleton)
```typescript
export class FortuneAceSuperScatterService {
  public static getInstance(): FortuneAceSuperScatterService;
  
  // Core game operations
  public async getGame(): Promise<IGameInfo>;
  public async getPayoutData(): Promise<any>;
  public async launchGame(data: ILaunchGameData): Promise<ILaunchResponse>;
  public async initSession(data: IInitSessionData): Promise<ILaunchResponse>;
  public async getPlayerBySessionId(sessionId: string): Promise<IFortuneAceSuperScatterPlayer>;
}
```

#### 2. AuthenticationService (Static)
```typescript
export class AuthenticationService {
  // Multi-type authentication
  static authenticate(req: Request, authType: 'api-key'|'jwt'|'game-token'): IAuthResult;
  
  // Specific authentication methods
  private static validateApiKey(req: Request): IAuthResult;
  private static validateJwtToken(req: Request): IAuthResult;
  private static extractGameToken(req: Request): string | null;
}
```

#### 3. ValidationService (Static)
```typescript
export class ValidationService {
  // Request validation
  static validateLaunchRequest(data: any): IValidationResult;
  static validateSpinRequest(data: any): IValidationResult;
  
  // Data validation
  private static validateLanguage(language: string): boolean;
  private static validateCurrency(currency: string): boolean;
  private static validateDevice(device: string): boolean;
  private static validateMode(mode: string): boolean;
}
```

#### 4. BalanceService (Static)
```typescript
export class BalanceService {
  // Balance operations
  static async getBalance(playerId: string): Promise<number>;
  static async updateBalance(playerId: string, amount: number): Promise<boolean>;
  static async deductBalance(playerId: string, amount: number): Promise<boolean>;
  static async addBalance(playerId: string, amount: number): Promise<boolean>;
}
```

#### 5. RemoteWalletService
```typescript
export class RemoteWalletService {
  // External wallet operations
  public async deductBalance(data: IDeductRequest): Promise<IWalletResponse>;
  public async creditBalance(data: ICreditRequest): Promise<IWalletResponse>;
  public async refundBalance(data: IRefundRequest): Promise<IWalletResponse>;
  public async getBalance(playerId: string): Promise<IBalanceResponse>;
}
```

#### 6. GameConfigService (Singleton)
```typescript
export class GameConfigService {
  public static getInstance(): GameConfigService;
  
  // Configuration management
  public async getGameConfig(): Promise<IGameConfig>;
  public async loadPayoutConfig(): Promise<any>;
  public async loadBetSettings(): Promise<any>;
  public getGameLogoUrl(config: IGameConfig): string;
}
```

#### 7. RTPService (Singleton)
```typescript
export class RTPService {
  public static getInstance(): RTPService;
  
  // RTP management
  public async calculateRTP(username: string, gameId: string): Promise<number>;
  public async updateRTP(username: string, gameId: string, data: IRTPData): Promise<void>;
  public async getRTPHistory(username: string): Promise<IRTPModel[]>;
}
```

#### 8. QueueService (Singleton)
```typescript
export class QueueService {
  public static getInstance(): QueueService;
  
  // Asynchronous operations
  public async processSpinLog(logData: ISpinLogData): Promise<void>;
  public async processRTPUpdate(rtpData: IRTPData): Promise<void>;
}
```

### Service Dependencies
```
FortuneAceSuperScatterController
├── AuthenticationService
├── ValidationService  
├── BalanceService
├── FortuneAceSuperScatterService
│   ├── GameConfigService
│   └── RTPService
├── RemoteWalletService
└── QueueService
```

## Security Implementation

### Authentication & Authorization

#### JWT Token Structure
```typescript
interface JWTPayload {
  sessionId: string;        // Unique session identifier
  userId: string;           // Player identifier
  currency: string;         // Player currency
  language: string;         // Player language
  device: string;           // Device type
  mode: 'demo' | 'real';    // Game mode
  exp: number;              // Expiration timestamp
  iat: number;              // Issued at timestamp
}
```

#### API Key Validation
```typescript
// API key validation for real mode
const validateApiKey = (req: Request): boolean => {
  const apiKey = req.headers['x-hub-token'];
  const expectedKey = process.env.WALLET_API_KEY;
  return apiKey === expectedKey;
};
```

### Security Middleware Stack

#### 1. Helmet.js Security Headers
```typescript
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'", "data:", "blob:"],
      scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", "data:", "blob:", "https:", "http:"],
      connectSrc: ["'self'", "data:", "blob:", "https:", "http:", "ws:", "wss:"],
    },
  },
}));
```

#### 2. CORS Configuration
```typescript
const corsOptions = {
  origin: process.env.ALLOWED_ORIGINS?.split(',') || ['http://localhost:3000'],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-ncash-token', 'X-HUB-Token']
};
```

#### 3. Rate Limiting
```typescript
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,    // 15 minutes
  max: 100,                    // Limit per IP
  message: {
    error: {
      code: 429,
      message: 'Too many requests, please try again later.'
    }
  }
});
```

### Data Protection

#### Input Sanitization
- JSON schema validation
- SQL injection prevention (MongoDB)
- XSS protection through helmet
- CSRF protection for state-changing operations

#### Encryption
- HTTPS enforced in production
- JWT tokens with secure secrets
- Bcrypt for password hashing (if applicable)
- Environment variable protection

## Configuration Management

### Environment Variables

#### Core Configuration
```bash
# Server Configuration
PORT=4100
NODE_ENV=production

# Security
JWT_SECRET=your-secure-jwt-secret-key-256-bits-minimum
WALLET_API_KEY=your-wallet-api-key

# Database
MONGODB_URI=mongodb+srv://user:pass@cluster.mongodb.net/dbname

# Game Configuration  
FRONTEND_URL=https://games.yourdomain.com/
GAME_BASE_URL=https://games.yourdomain.com/
GAME_FOLDER=fortune_ace_super_scatter-1734075847

# Localization
SUPPORTED_LANGUAGES=en,vi,th,zh

# CORS
ALLOWED_ORIGINS=https://yourdomain.com,https://www.yourdomain.com

# Wallet Integration
WALLET_API_URL=https://operator.com/api/wallet
WALLET_TIMEOUT=15000
CHECK_RTP=FALSE
```

#### Configuration Validation
```typescript
interface IConfig {
  port: number;
  jwtSecret: string;
  mongoUri: string;
  frontendUrl: string;
  supportedLanguages: string[];
  allowedOrigins: string[];
  walletApiUrl?: string;
  walletApiKey?: string;
}

const validateConfig = (): IConfig => {
  const config: IConfig = {
    port: parseInt(process.env.PORT || '4100'),
    jwtSecret: process.env.JWT_SECRET || '',
    mongoUri: process.env.MONGODB_URI || '',
    frontendUrl: process.env.FRONTEND_URL || '',
    supportedLanguages: process.env.SUPPORTED_LANGUAGES?.split(',') || ['en'],
    allowedOrigins: process.env.ALLOWED_ORIGINS?.split(',') || ['*'],
    walletApiUrl: process.env.WALLET_API_URL,
    walletApiKey: process.env.WALLET_API_KEY
  };

  // Validation logic
  if (!config.jwtSecret || config.jwtSecret.length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters');
  }

  return config;
};
```

## Error Handling

### Error Hierarchy
```typescript
// Base error interface
interface IApplicationError {
  code: number;
  message: string;
  details?: any;
}

// Specific error types
class ValidationError extends Error implements IApplicationError {
  code = 1002;
  constructor(message: string, public details?: any) {
    super(message);
  }
}

class AuthenticationError extends Error implements IApplicationError {
  code = 1003;
  constructor(message: string) {
    super(message);
  }
}

class GameError extends Error implements IApplicationError {
  code = 1999;
  constructor(message: string, public details?: any) {
    super(message);
  }
}
```

### Error Handler Service
```typescript
export class ErrorHandler {
  static handleError(error: any): IApplicationError {
    // Log error for monitoring
    console.error('Application Error:', error);

    // Return standardized error response
    if (error.code && error.message) {
      return {
        code: error.code,
        message: error.message,
        details: error.details
      };
    }

    // Default error response
    return {
      code: 1999,
      message: 'Internal server error'
    };
  }

  static handleAsyncError(fn: Function) {
    return (req: Request, res: Response, next: NextFunction) => {
      Promise.resolve(fn(req, res, next)).catch(next);
    };
  }
}
```

### Global Error Middleware
```typescript
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  const error = ErrorHandler.handleError(err);
  
  res.status(err.status || 500).json({
    success: false,
    error: error
  });
});
```

## Performance Considerations

### Database Optimization

#### Connection Pooling
```typescript
const mongooseOptions = {
  maxPoolSize: 10,          // Maximum connections
  serverSelectionTimeoutMS: 5000,
  socketTimeoutMS: 45000,
  bufferCommands: false,
  bufferMaxEntries: 0
};
```

#### Query Optimization
```typescript
// Use projection to limit returned fields
const player = await FortuneAceSuperScatterPlayer
  .findOne({ user_name: username })
  .select('user_name currency balance session_data')
  .lean(); // Return plain objects instead of Mongoose documents

// Use compound indexes for common queries
db.fortuneacesuperscatterplayers.createIndex({ 
  "user_name": 1, 
  "last_login": -1 
});
```

### Caching Strategy

#### In-Memory Caching
```typescript
class CacheService {
  private cache = new Map<string, { data: any; expiry: number }>();

  set(key: string, data: any, ttlSeconds = 300): void {
    this.cache.set(key, {
      data,
      expiry: Date.now() + (ttlSeconds * 1000)
    });
  }

  get(key: string): any | null {
    const item = this.cache.get(key);
    if (!item || item.expiry < Date.now()) {
      this.cache.delete(key);
      return null;
    }
    return item.data;
  }
}
```

#### Redis Integration (Optional)
```typescript
// Redis configuration for production scaling
const redisClient = redis.createClient({
  host: process.env.REDIS_HOST,
  port: parseInt(process.env.REDIS_PORT || '6379'),
  password: process.env.REDIS_PASSWORD
});
```

### Response Optimization

#### Compression
```typescript
import compression from 'compression';
app.use(compression());
```

#### Response Caching
```typescript
// Cache static game configuration
app.get('/api/game-config', cache('5 minutes'), (req, res) => {
  // Return cached game configuration
});
```

## Deployment Guide

### Production Deployment

#### Docker Configuration
```dockerfile
FROM node:18-alpine

WORKDIR /app

# Copy package files
COPY package*.json ./
RUN npm ci --only=production

# Copy source code
COPY . .

# Build TypeScript
RUN npm run build

# Expose port
EXPOSE 4100

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD curl -f http://localhost:4100/health || exit 1

# Start application
CMD ["npm", "start"]
```

#### Docker Compose
```yaml
version: '3.8'
services:
  fortune-tiger-launcher:
    build: .
    ports:
      - "4100:4100"
    environment:
      - NODE_ENV=production
      - MONGODB_URI=${MONGODB_URI}
      - JWT_SECRET=${JWT_SECRET}
    depends_on:
      - mongodb
    restart: unless-stopped

  mongodb:
    image: mongo:7
    volumes:
      - mongodb_data:/data/db
    environment:
      - MONGO_INITDB_ROOT_USERNAME=${MONGO_USER}
      - MONGO_INITDB_ROOT_PASSWORD=${MONGO_PASSWORD}
    restart: unless-stopped

volumes:
  mongodb_data:
```

#### Kubernetes Deployment
```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: fortune-tiger-launcher
spec:
  replicas: 3
  selector:
    matchLabels:
      app: fortune-tiger-launcher
  template:
    metadata:
      labels:
        app: fortune-tiger-launcher
    spec:
      containers:
      - name: fortune-tiger-launcher
        image: fortune-tiger-launcher:latest
        ports:
        - containerPort: 4100
        env:
        - name: NODE_ENV
          value: "production"
        - name: MONGODB_URI
          valueFrom:
            secretKeyRef:
              name: app-secrets
              key: mongodb-uri
        livenessProbe:
          httpGet:
            path: /health
            port: 4100
          initialDelaySeconds: 30
          periodSeconds: 10
```

### Environment-Specific Configurations

#### Development
```bash
NODE_ENV=development
PORT=4100
MONGODB_URI=mongodb://localhost:27017/fortune_ace_super_scatter_dev
JWT_SECRET=dev-secret-key-not-for-production
ALLOWED_ORIGINS=*
```

#### Staging
```bash
NODE_ENV=staging
PORT=4100
MONGODB_URI=mongodb://staging-db:27017/fortune_ace_super_scatter_staging
JWT_SECRET=${STAGING_JWT_SECRET}
ALLOWED_ORIGINS=https://staging.yourdomain.com
```

#### Production
```bash
NODE_ENV=production
PORT=4100
MONGODB_URI=${PROD_MONGODB_URI}
JWT_SECRET=${PROD_JWT_SECRET}
ALLOWED_ORIGINS=https://yourdomain.com,https://www.yourdomain.com
```

## Integration Guide

### Operator Integration Steps

#### 1. Prerequisites
- HTTPS-enabled domain
- API key from BitFortuneAceSuperScatter team
- Basic understanding of REST APIs
- Testing environment

#### 2. Integration Process

##### Phase 1: Demo Integration
```javascript
// Basic demo launch request
const launchDemo = async (username) => {
  const response = await fetch('https://launcher.yourdomain.com/api/launch', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      username: username,
      language: 'en',
      currency: 'USD',
      device: 'web',
      mode: 'demo',
      return: 'https://yoursite.com/games'
    })
  });

  const result = await response.json();
  if (result.success) {
    // Open game URL in iframe or new window
    window.open(result.url, '_blank');
  }
};
```

##### Phase 2: Real Money Integration
```javascript
// Real money launch with API key
const launchRealGame = async (username, apiKey) => {
  const response = await fetch('https://launcher.yourdomain.com/api/launch', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-HUB-Token': apiKey
    },
    body: JSON.stringify({
      username: username,
      language: 'en',
      currency: 'USD',
      device: 'web',
      mode: 'real',
      return: 'https://yoursite.com/games'
    })
  });

  const result = await response.json();
  // Handle response
};
```

#### 3. Wallet Integration

##### Implement Wallet Endpoints
```javascript
// Operator must implement these endpoints
app.post('/api/wallet/deduct', async (req, res) => {
  const { playerId, amount, transactionId } = req.body;
  
  // Deduct amount from player balance
  const success = await deductPlayerBalance(playerId, amount);
  
  res.json({
    success: success,
    balance: await getPlayerBalance(playerId),
    transactionId: transactionId
  });
});

app.post('/api/wallet/credit', async (req, res) => {
  const { playerId, amount, transactionId } = req.body;
  
  // Credit amount to player balance
  const success = await creditPlayerBalance(playerId, amount);
  
  res.json({
    success: success,
    balance: await getPlayerBalance(playerId),
    transactionId: transactionId
  });
});
```

#### 4. Testing Integration

##### Test Scenarios
```javascript
// Test suite for integration
const testIntegration = async () => {
  // Test 1: Demo launch
  await testDemoLaunch();
  
  // Test 2: Real money launch
  await testRealLaunch();
  
  // Test 3: Invalid API key
  await testInvalidApiKey();
  
  // Test 4: Wallet operations
  await testWalletOperations();
};
```

## Testing

### Test Structure
```
src/tests/
├── unit/
│   ├── services/
│   │   ├── AuthenticationService.test.ts
│   │   ├── ValidationService.test.ts
│   │   └── FortuneAceSuperScatterService.test.ts
│   └── controllers/
│       └── FortuneAceSuperScatterController.test.ts
├── integration/
│   ├── api.test.ts
│   └── database.test.ts
└── e2e/
    └── game-flow.test.ts
```

### Unit Testing

#### Service Testing Example
```typescript
describe('AuthenticationService', () => {
  describe('validateApiKey', () => {
    it('should return success for valid API key', () => {
      const req = {
        headers: { 'x-hub-token': process.env.WALLET_API_KEY }
      } as Request;

      const result = AuthenticationService.authenticate(req, 'api-key');
      expect(result.success).toBe(true);
    });

    it('should return error for invalid API key', () => {
      const req = {
        headers: { 'x-hub-token': 'invalid-key' }
      } as Request;

      const result = AuthenticationService.authenticate(req, 'api-key');
      expect(result.success).toBe(false);
      expect(result.error?.code).toBe(1003);
    });
  });
});
```

### Integration Testing

#### API Integration Tests
```typescript
describe('Launch API Integration', () => {
  let server: Server;

  beforeAll(async () => {
    // Start test server
    server = app.listen(4100);
    await DatabaseConfig.getInstance().connect();
  });

  afterAll(async () => {
    // Cleanup
    server.close();
    await mongoose.disconnect();
  });

  it('should launch demo game successfully', async () => {
    const response = await request(app)
      .post('/api/launch')
      .send({
        username: 'testuser',
        language: 'en',
        currency: 'USD',
        device: 'web',
        mode: 'demo',
        return: 'https://test.com'
      });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.url).toBeDefined();
  });
});
```

### Performance Testing

#### Load Testing with Artillery
```yaml
config:
  target: 'http://localhost:4100'
  phases:
    - duration: 60
      arrivalRate: 10
scenarios:
  - name: Launch Game
    requests:
      - post:
          url: '/api/launch'
          json:
            username: 'testuser{{ $randomNumber() }}'
            language: 'en'
            currency: 'USD'
            device: 'web'
            mode: 'demo'
            return: 'https://test.com'
```

## Monitoring and Logging

### Application Logging

#### Winston Logger Configuration
```typescript
import winston from 'winston';

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  transports: [
    new winston.transports.File({ filename: 'logs/error.log', level: 'error' }),
    new winston.transports.File({ filename: 'logs/combined.log' }),
    new winston.transports.Console({
      format: winston.format.simple()
    })
  ]
});
```

#### Request Logging Middleware
```typescript
app.use((req: Request, res: Response, next: NextFunction) => {
  const start = Date.now();
  
  res.on('finish', () => {
    const duration = Date.now() - start;
    logger.info({
      method: req.method,
      url: req.url,
      status: res.statusCode,
      duration: `${duration}ms`,
      userAgent: req.get('User-Agent'),
      ip: req.ip
    });
  });
  
  next();
});
```

### Health Monitoring

#### Health Check Endpoint
```typescript
app.get('/health', async (req: Request, res: Response) => {
  const health = {
    status: 'OK',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    database: 'disconnected',
    version: process.env.npm_package_version
  };

  try {
    // Check database connection
    await mongoose.connection.db.admin().ping();
    health.database = 'connected';
  } catch (error) {
    health.status = 'ERROR';
    health.database = 'disconnected';
  }

  const statusCode = health.status === 'OK' ? 200 : 503;
  res.status(statusCode).json(health);
});
```

### Performance Metrics

#### Custom Metrics Collection
```typescript
class MetricsService {
  private static metrics = {
    requests: 0,
    errors: 0,
    gamesSessions: 0,
    responseTime: [] as number[]
  };

  static incrementRequests(): void {
    this.metrics.requests++;
  }

  static incrementErrors(): void {
    this.metrics.errors++;
  }

  static recordResponseTime(time: number): void {
    this.metrics.responseTime.push(time);
    // Keep only last 1000 measurements
    if (this.metrics.responseTime.length > 1000) {
      this.metrics.responseTime.shift();
    }
  }

  static getMetrics() {
    const responseTime = this.metrics.responseTime;
    return {
      ...this.metrics,
      averageResponseTime: responseTime.length > 0 
        ? responseTime.reduce((a, b) => a + b) / responseTime.length 
        : 0
    };
  }
}
```

### Error Tracking

#### Error Aggregation
```typescript
class ErrorTracker {
  private static errors = new Map<string, { count: number; lastSeen: Date }>();

  static trackError(error: Error): void {
    const key = `${error.name}:${error.message}`;
    const existing = this.errors.get(key);
    
    if (existing) {
      existing.count++;
      existing.lastSeen = new Date();
    } else {
      this.errors.set(key, { count: 1, lastSeen: new Date() });
    }

    // Log high-frequency errors
    const errorData = this.errors.get(key)!;
    if (errorData.count % 10 === 0) {
      logger.warn(`Frequent error detected: ${key} (${errorData.count} times)`);
    }
  }

  static getErrorSummary() {
    return Array.from(this.errors.entries()).map(([error, data]) => ({
      error,
      ...data
    }));
  }
}
```

---

*This technical specification provides comprehensive documentation for developers and system administrators working with the Fortune Ace Super Scatter Game Launcher. For user-facing documentation, please refer to the User Guide.*
