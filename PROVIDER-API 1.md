# Provider API Documentation (hub)

This document describes the Provider API for game providers to integrate with the SlotgenBitProvider system for seamless wallet operations.

## Overview

The Provider API allows game providers to:
- Deduct amounts from player balances when bets are placed
- Credit amounts to player balances when winnings are paid
- Award bonus amounts to player balances (free spins, jackpots, promotions)
- Cancel bets and refund amounts to player balances
- Check current player balances

## ⚠️ Important: Transaction ID Requirements

**CRITICAL:** For each game round/spin, you **MUST** use the **SAME `transactionId`** across deduct, settle, and cancel operations. Bonus operations can reuse transaction IDs but each bonus award should have its own unique transaction ID.

### Game Round Operations (SAME Transaction ID Required):
```javascript
const roundId = `SPIN_${gameRoundId}_${timestamp}`;

// 1. Place bet
await deduct({ transactionId: roundId, amount: 10 });

// 2. Pay winnings (SAME transaction ID)
await settle({ transactionId: roundId, amount: 25 });

// OR cancel the bet (SAME transaction ID)
await cancel({ transactionId: roundId, amount: 10 });
```

### Bonus Operations (Independent Transaction IDs):
```javascript
// Bonus transactions can have their own unique IDs
await bonus({ transactionId: roundId, amount: 5 });
await bonus({ transactionId: roundId, amount: 8 });
await bonus({ transactionId: roundId, amount: 100 });
```

### Incorrect Flow (Different Transaction IDs for Same Round):
```javascript
// ❌ WRONG - Different IDs for same round
await deduct({ transactionId: "BET_123", amount: 10 });
await settle({ transactionId: "WIN_456", amount: 25 }); // Wrong!
```

**Why?** 
- The system tracks game rounds by `transactionId` for deduct/settle/cancel operations
- Settle and Cancel operations reference the original deduct transaction
- Using different IDs breaks the transaction chain and audit trail
- Bonus operations are independent and don't need to reference other transactions

## Authentication

All API endpoints require authentication using an API key provided in the `X-API-Key` header. The API key is obtained when registering a game in the SlotGen system.

```http
X-API-Key: your-game-api-key-here
```

## Base URL

**Production:** `https://hub.slotgen.com/hub/provider`
**Staging:** `https://staging-api.slotgen.com/hub/provider`

## Response Format

All API responses follow a consistent JSON structure:

```json
{
  "success": true/false,
  "error_code": 0,
  "error": null,
  "data": {
    // Response data varies by endpoint
  }
}
```

### Response Fields

- `success` (boolean): Indicates whether the operation was successful
- `error_code` (integer): Error code (0 for success, non-zero for errors)
- `error` (string|null): Human-readable error message (null on success)
- `data` (object|null): Response data (varies by endpoint)

## Error Codes

| Code | Description |
|------|-------------|
| 0 | Success |
| 1001 | Invalid API key or API key missing |
| 1002 | Player not found |
| 1003 | Insufficient balance |
| 1004 | Transaction already exists |
| 1005 | Transaction not found |
| 1006 | Invalid amount |
| 1007 | Player account is not active |
| 1008 | Operator account is not active |
| 9999 | Internal server error |

## API Endpoints

### 1. Place Bet (Deduct Balance)

Deducts the specified amount from the player's balance when placing a bet.

**Endpoint:** `POST /deduct`

#### Request Body

```json
{
  "playerId": "player123",
  "amount": 10.50,
  "transactionId": "SPIN_12345_1697537845",
  "gameId": "aviator_crash_v1"
}
```

**Request Fields:**
- `playerId` (string, required): Unique player identifier (username)
- `amount` (number, required): Amount to deduct from player balance (minimum 0.01)
- `transactionId` (string, required): **Unique transaction identifier for this game round** - Use the SAME ID for subsequent settle/cancel operations
- `gameId` (string, required): Game identifier for transaction tracking and audit purposes

**Important Notes:**
- This `transactionId` must be used for the corresponding settle or cancel operation
- Each bet must have a unique `transactionId` 
- Duplicate `transactionId` will return error code 1004

**Success Response:**
```json
{
  "success": true,
  "error_code": 0,
  "error": null,
  "data": {
    "transactionId": 1234,
    "balance": 89.50,
    "currency": "USD",
    "timestamp": "2024-01-15T10:30:45.123Z"
  }
}
```

**Error Response (Insufficient Balance):**
```json
{
  "success": false,
  "error_code": 1003,
  "error": "Insufficient balance",
  "data": {
    "balance": 5.00,
    "currency": "USD",
    "required": 10.50
  }
}
```

### 2. Pay Winnings (Credit Balance)

Credits the specified winning amount to the player's balance.

**Endpoint:** `POST /settle`

#### Request Body

```json
{
  "playerId": "player123",
  "amount": 25.75,
  "transactionId": "SPIN_12345_1697537845",
  "gameId": "aviator_crash_v1",
  "result": {
    "symbols": ["cherry", "cherry", "cherry"],
    "multiplier": 3,
    "paylines": [1, 5]
  }
}
```

**Request Fields:**
- `playerId` (string, required): Unique player identifier (username)
- `amount` (number, required): Winning amount to credit to player balance (minimum 0)
- `transactionId` (string, required): **SAME transaction ID from the deduct operation** - This links the win to the original bet
- `gameId` (string, required): Game identifier for transaction tracking and audit purposes
- `result` (object, optional): Game result details for logging

**Important Notes:**
- **MUST use the SAME `transactionId` from the deduct (bet) operation**
- This creates a linked transaction chain: deduct → settle
- Provides proper audit trail and reconciliation

**Success Response:**
```json
{
  "success": true,
  "error_code": 0,
  "error": null,
  "data": {
    "transactionId": 1235,
    "balance": 115.25,
    "currency": "USD",
    "timestamp": "2024-01-15T10:31:15.456Z"
  }
}
```

### 3. Award Bonus (Credit Balance)

Credits bonus amounts to the player's balance. Unlike the settle endpoint, this endpoint does not check for existing transactions, allowing multiple bonus awards with the same transaction ID.

**Endpoint:** `POST /bonus`

#### Request Body

```json
{
  "playerId": "player123",
  "amount": 15.50,
  "transactionId": "SPIN_12345_1697537845",
  "gameId": "aviator_crash_v1",
  "result": {
    "bonus_type": "free_spins",
    "trigger": "scatter_symbols",
    "multiplier": 2
  }
}
```

**Request Fields:**
- `playerId` (string, required): Unique player identifier (username)
- `amount` (number, required): Bonus amount to credit to player balance (minimum 0)
- `transactionId` (string, required): Transaction identifier for this bonus award - **Recommended to use unique IDs per bonus**, but can be reused if needed
- `gameId` (string, required): Game identifier for transaction tracking and audit purposes
- `result` (object, optional): Bonus details for logging (bonus type, trigger conditions, etc.)

**Important Notes:**
- **Does NOT check for existing transactions** - Allows multiple bonus awards with the same `transactionId`
- **Recommended**: Use unique transaction IDs for each bonus for better tracking and audit trails
- **Independent of game rounds**: Bonus transactions don't need to reference deduct/settle operations
- Useful for bonus rounds, free spins, jackpots, or promotional awards
- Creates transaction type "bonus" for proper categorization in reports

**Success Response:**
```json
{
  "success": true,
  "error_code": 0,
  "error": null,
  "data": {
    "transactionId": 1237,
    "balance": 130.75,
    "currency": "USD",
    "timestamp": "2024-01-15T10:31:45.789Z"
  }
}
```

**Use Cases:**
- Free spin winnings
- Bonus round awards
- Jackpot payouts
- Promotional bonuses
- Achievement rewards

### 4. Cancel Bet (Refund Balance)

Refunds the specified amount to the player's balance by cancelling a previous bet.

**Endpoint:** `POST /cancel`

#### Request Body

```json
{
  "playerId": "player123",
  "amount": 10.50,
  "transactionId": "SPIN_12345_1697537845",
  "gameId": "aviator_crash_v1"
}
```

**Request Fields:**
- `playerId` (string, required): Unique player identifier (username)
- `amount` (number, required): Amount to refund to player balance (minimum 0.01)
- `transactionId` (string, required): **SAME transaction ID from the original deduct operation** - This identifies which bet to cancel
- `gameId` (string, required): Game identifier for transaction tracking and audit purposes

**Important Notes:**
- **MUST use the SAME `transactionId` from the original deduct (bet) operation**
- The system will find and cancel the original bet transaction
- This creates a linked transaction chain: deduct → cancel
- Cannot cancel a bet that has already been settled

**Success Response:**
```json
{
  "success": true,
  "error_code": 0,
  "error": null,
  "data": {
    "transactionId": 1236,
    "balance": 100.00,
    "currency": "USD",
    "timestamp": "2024-01-15T10:32:30.789Z"
  }
}
```

**Error Response (Transaction Not Found):**
```json
{
  "success": false,
  "error_code": 1005,
  "error": "Original bet transaction not found",
  "data": null
}
```

### 5. Check Balance

Retrieves the current balance of the specified player.

**Endpoint:** `POST /balance`

#### Request Body

```json
{
  "playerId": "player123"
}
```

**Request Fields:**
- `playerId` (string, required): Unique player identifier (username)

**Success Response:**
```json
{
  "success": true,
  "error_code": 0,
  "error": null,
  "data": {
    "playerId": "player123",
    "balance": 89.50,
    "currency": "USD",
    "timestamp": "2024-01-15T10:30:00.000Z"
  }
}
```

## Transaction Flow

### Typical Game Round Flow

1. **Check Balance** (Optional) - Verify player has sufficient funds
2. **Place Bet (Deduct)** - Deduct bet amount from player balance
3. **Pay Winnings (Settle)** - Credit winning amount (using SAME transaction ID) OR
4. **Cancel Bet** - Refund bet amount (using SAME transaction ID, only if needed)

**CRITICAL:** Steps 2-4 must use the **SAME `transactionId`** for the same game round!

### Example Game Round - Winning Scenario

```javascript
// Generate unique transaction ID for this game round
const roundTransactionId = `SPIN_${gameRoundId}_${Date.now()}`;

// 1. Check player balance before betting (optional)
const balanceResponse = await fetch('/hub/provider/balance', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'X-API-Key': 'your-game-api-key'
  },
  body: JSON.stringify({
    playerId: 'player123'
  })
});

// 2. Place bet (deduct from balance)
const betResponse = await fetch('/hub/provider/deduct', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'X-API-Key': 'your-game-api-key'
  },
  body: JSON.stringify({
    playerId: 'player123',
    amount: 10.00,
    transactionId: roundTransactionId, // Store this ID!
    gameId: 'aviator_crash_v1'
  })
});

// 3. Process game logic...

// 4. Pay winnings if player wins (SAME transaction ID!)
const winResponse = await fetch('/hub/provider/settle', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'X-API-Key': 'your-game-api-key'
  },
  body: JSON.stringify({
    playerId: 'player123',
    amount: 25.00,
    transactionId: roundTransactionId, // ⚠️ SAME ID as deduct!
    gameId: 'aviator_crash_v1',
    result: {
      roundId: gameRoundId,
      multiplier: 2.5,
      winType: 'regular'
    }
  })
});
```

### Example Game Round - Cancel Scenario

```javascript
// Generate unique transaction ID for this game round
const roundTransactionId = `SPIN_${gameRoundId}_${Date.now()}`;

// 1. Place bet (deduct from balance)
const betResponse = await fetch('/hub/provider/deduct', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'X-API-Key': 'your-game-api-key'
  },
  body: JSON.stringify({
    playerId: 'player123',
    amount: 10.00,
    transactionId: roundTransactionId,
    gameId: 'aviator_crash_v1'
  })
});

// 2. Game error or disconnection occurs...

// 3. Cancel bet and refund (SAME transaction ID!)
const cancelResponse = await fetch('/hub/provider/cancel', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'X-API-Key': 'your-game-api-key'
  },
  body: JSON.stringify({
    playerId: 'player123',
    amount: 10.00,
    transactionId: roundTransactionId, // ⚠️ SAME ID as deduct!
    gameId: 'aviator_crash_v1'
    }
  })
});
```

## Important Notes

### Game ID Requirements
- **Required Field**: All transaction requests (deduct, settle, cancel) must include a `gameId` field
- **Static Configuration**: The `gameId` is configured via the system's game management interface
- **Operator Specific**: Different operators can use their own game codes (e.g., "aviator_crash_v1", "slot_game_v2", etc.)
- **Audit Trail**: Provides consistent game identification across all wallet transactions
- **Format**: Use descriptive, version-specific identifiers that are unique within your game portfolio

### Transaction IDs - CRITICAL REQUIREMENT

**⚠️ Game Round Transaction ID Rule:**
- **MUST use the SAME `transactionId` for deduct, settle, and cancel within the same game round**
- This creates a proper transaction chain and audit trail
- Example flow:
  ```javascript
  const roundId = `SPIN_${gameRoundId}_${timestamp}`;
  
  // All operations use the SAME roundId:
  deduct({ transactionId: roundId, amount: 10 });
  settle({ transactionId: roundId, amount: 25 }); // Same ID!
  // OR
  cancel({ transactionId: roundId, amount: 10 }); // Same ID!
  ```

**⚠️ Bonus Transaction ID Rule:**
- **RECOMMENDED to use unique `transactionId` for each bonus award**
- Bonus transactions are independent and don't follow the same-ID rule
- Can reuse transaction IDs if needed, but unique IDs provide better audit trails
- Example flow:
  ```javascript
  // Each bonus can have its own unique ID
  bonus({ transactionId: "BONUS_FREESPIN_001", amount: 5 });
  bonus({ transactionId: "BONUS_FREESPIN_002", amount: 8 });
  bonus({ transactionId: "BONUS_JACKPOT_001", amount: 100 });
  ```

**Transaction ID Requirements:**
- Must be unique per game round (for deduct/settle/cancel)
- Recommended unique for each bonus (for bonus operations)
- Use descriptive format: `SPIN_${roundId}_${timestamp}` or `BONUS_${type}_${sequence}`
- Maximum length: 255 characters
- Recommended format: Alphanumeric with underscores/hyphens
- System will reject duplicate transaction IDs with error code 1004 (except for bonus endpoint)

### Amounts
- All amounts are in decimal format
- Support up to 2 decimal places
- Minimum bet amount is 0.01
- Win amounts can be 0 (no win)

### Atomicity
- All transactions are atomic
- Failed transactions are automatically rolled back
- Database integrity is maintained even on system failures

### Logging
- All transactions are logged for audit purposes
- Include game result data for win transactions
- Transaction metadata includes provider request details

### Rate Limiting
- No specific rate limits, but avoid excessive API calls
- Use balance checks judiciously
- Batch operations when possible

## Testing

### Test Environment
Use the staging server for testing: `https://staging-api.slotgen.com/hub/provider`

### Test Players
Contact SlotGen support to get test player accounts and API keys for development and testing.

## Support

For technical support, integration assistance, or questions:

- **Email:** support@slotgen.com
- **Documentation:** https://docs.slotgen.com
- **Support Portal:** https://slotgen.com/support

## Changelog

### Version 1.2.0
- **NEW FEATURE**: Added `/bonus` endpoint for awarding bonus amounts to players
- Bonus endpoint allows multiple transactions with the same transactionId (no existence check)
- Added transaction type "bonus" for proper categorization in reports
- Supports bonus rounds, free spins, jackpots, and promotional awards

### Version 1.1.0
- **BREAKING CHANGE**: Added required `gameId` parameter to deduct, settle, and cancel endpoints
- Added `game_code` field to transactions table for better game identification
- Enhanced transaction logging to include game code information
- Improved audit trail with operator-specific game codes

### Version 1.0.0
- Initial release of Provider API
- Support for deduct, settle, cancel, and balance operations
- Comprehensive error handling and logging
