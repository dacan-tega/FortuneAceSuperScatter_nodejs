# Operator Wallet API Specification

## Overview

The Operator Wallet API enables seamless integration between game providers and operator platforms for real-time wallet operations. This API handles all player wallet transactions including bets, wins, refunds, and balance inquiries while maintaining transactional integrity and preventing duplicate operations.

## Table of Contents

1. [Authentication](#authentication)
2. [Base URL and Endpoints](#base-url-and-endpoints)
3. [Request/Response Format](#requestresponse-format)
4. [Error Codes](#error-codes)
5. [API Endpoints](#api-endpoints)
6. [Data Models](#data-models)
7. [Implementation Guidelines](#implementation-guidelines)
8. [Security Requirements](#security-requirements)
9. [Testing](#testing)

## Authentication

All API requests must include an authentication header:

```http
X-API-Key: your-api-key-here
```

### Security Considerations:
- API keys should be stored securely and never exposed in client-side code
- Use HTTPS in production environments
- Implement rate limiting to prevent abuse
- API keys should have appropriate scope and expiration

## Base URL and Endpoints

**Base URL:** `https://your-operator-domain.com/api/wallet`

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/deduct` | Place bet (deduct from player balance) |
| POST | `/settle` | Pay winnings (credit to player balance) |
| POST | `/cancel` | Cancel bet (refund to player balance) |
| POST | `/balance` | Get player balance |
| GET | `/health` | Health check endpoint |

## Request/Response Format

### Content Type
All requests and responses use `application/json`.

### Standard Response Structure
```json
{
  "success": boolean,
  "error_code": integer,
  "error": string | null,
  "data": object | null
}
```

### Success Response
```json
{
  "success": true,
  "error_code": 0,
  "error": null,
  "data": {
    // Endpoint-specific data
  }
}
```

### Error Response
```json
{
  "success": false,
  "error_code": 1002,
  "error": "Player not found",
  "data": null
}
```

## Error Codes

| Code | Name | Description |
|------|------|-------------|
| 0 | SUCCESS | Operation completed successfully |
| 1001 | INVALID_API_KEY | Missing or invalid API key |
| 1002 | PLAYER_NOT_FOUND | Player does not exist |
| 1003 | INSUFFICIENT_BALANCE | Player has insufficient balance |
| 1004 | TRANSACTION_EXISTS | Transaction already processed |
| 1005 | TRANSACTION_NOT_FOUND | Original transaction not found |
| 1006 | INVALID_AMOUNT | Invalid amount value |
| 1007 | PLAYER_INACTIVE | Player account is not active |
| 1008 | OPERATOR_INACTIVE | Operator account is not active |
| 9999 | INTERNAL_ERROR | Internal server error |

## API Endpoints

### 1. Deduct (Place Bet)

**Endpoint:** `POST /api/wallet/deduct`

Deducts the specified amount from the player's balance to place a bet.

#### Request Body
```json
{
  "playerId": "string",      // Player identifier
  "amount": number,          // Amount to deduct (must be > 0.01)
  "transactionId": "string", // Unique transaction identifier
  "gameId": "string"         // Game identifier (optional)
}
```

#### Success Response (200)
```json
{
  "success": true,
  "error_code": 0,
  "error": null,
  "data": {
    "transactionId": 123,
    "balance": 89.50,
    "currency": "USD",
    "timestamp": "2025-09-09T07:33:08.350Z"
  }
}
```

#### Error Responses
- **1002 PLAYER_NOT_FOUND**: Player does not exist
- **1003 INSUFFICIENT_BALANCE**: Player has insufficient funds
- **1004 TRANSACTION_EXISTS**: Transaction ID already processed
- **1006 INVALID_AMOUNT**: Amount is invalid or too small
- **1007 PLAYER_INACTIVE**: Player account is inactive

#### Example
```bash
curl -X POST https://api.operator.com/api/wallet/deduct \
  -H "Content-Type: application/json" \
  -H "X-API-Key: your-api-key" \
  -d '{
    "playerId": "player123",
    "amount": 10.50,
    "transactionId": "bet_unique_id_123",
    "gameId": "slot_game_001"
  }'
```

### 2. Settle (Pay Winnings)

**Endpoint:** `POST /api/wallet/settle`

Credits the specified amount to the player's balance as winnings.

#### Request Body
```json
{
  "playerId": "string",      // Player identifier
  "amount": number,          // Amount to credit (can be 0)
  "transactionId": "string", // Unique transaction identifier
  "gameId": "string",        // Game identifier (optional)
  "result": object          // Optional: Game result details
}
```

#### Success Response (200)
```json
{
  "success": true,
  "error_code": 0,
  "error": null,
  "data": {
    "transactionId": 124,
    "balance": 115.25,
    "currency": "USD",
    "timestamp": "2025-09-09T07:35:15.420Z"
  }
}
```

#### Example
```bash
curl -X POST https://api.operator.com/api/wallet/settle \
  -H "Content-Type: application/json" \
  -H "X-API-Key: your-api-key" \
  -d '{
    "playerId": "player123",
    "amount": 25.75,
    "transactionId": "win_unique_id_124",
    "gameId": "slot_game_001",
    "result": {
      "symbols": ["cherry", "cherry", "cherry"],
      "multiplier": 2.5
    }
  }'
```

### 3. Cancel (Refund Bet)

**Endpoint:** `POST /api/wallet/cancel`

Refunds a previously placed bet back to the player's balance.

#### Request Body
```json
{
  "playerId": "string",      // Player identifier
  "amount": number,          // Amount to refund (must be > 0.01)
  "transactionId": "string", // Original bet transaction ID
  "gameId": "string"         // Game identifier (optional)
}
```

#### Success Response (200)
```json
{
  "success": true,
  "error_code": 0,
  "error": null,
  "data": {
    "transactionId": 125,
    "balance": 100.00,
    "currency": "USD",
    "timestamp": "2025-09-09T07:40:22.150Z"
  }
}
```

#### Error Responses
- **1005 TRANSACTION_NOT_FOUND**: Original bet transaction not found
- **1004 TRANSACTION_EXISTS**: Transaction already cancelled

#### Example
```bash
curl -X POST https://api.operator.com/api/wallet/cancel \
  -H "Content-Type: application/json" \
  -H "X-API-Key: your-api-key" \
  -d '{
    "playerId": "player123",
    "amount": 10.50,
    "transactionId": "bet_unique_id_123",
    "gameId": "slot_game_001"
  }'
```

### 4. Balance (Check Balance)

**Endpoint:** `POST /api/wallet/balance`

Retrieves the current balance of a player.

#### Request Body
```json
{
  "playerId": "string"  // Player identifier
}
```

#### Success Response (200)
```json
{
  "success": true,
  "error_code": 0,
  "error": null,
  "data": {
    "playerId": "player123",
    "balance": 125.75,
    "currency": "USD",
    "timestamp": "2025-09-09T07:45:10.230Z"
  }
}
```

#### Example
```bash
curl -X POST https://api.operator.com/api/wallet/balance \
  -H "Content-Type: application/json" \
  -H "X-API-Key: your-api-key" \
  -d '{
    "playerId": "player123"
  }'
```

## Implementation Guidelines

### 1. Idempotency
- All operations must be idempotent
- Use `transactionId` to prevent duplicate transactions
- Return existing transaction data if duplicate detected

### 2. Transaction Integrity
- Implement proper database transactions
- Ensure balance updates are atomic
- Maintain audit trail of all operations

### 3. Error Handling
- Always return appropriate HTTP status codes
- Provide detailed error messages in response body
- Log all errors for debugging

### 4. Validation
- Validate all input parameters
- Check player status before processing
- Verify transaction amounts are positive (except for balance checks)

### 5. Performance
- Implement database indexing on player and transaction lookups
- Use connection pooling for database connections
- Consider caching frequently accessed player data

### 6. Logging
- Log all API requests and responses
- Include transaction IDs in log entries
- Monitor API performance and error rates

## Security Requirements

### 1. Authentication
- Implement strong API key validation
- Use secure random generation for API keys
- Support API key rotation

### 2. Transport Security
- Use HTTPS/TLS 1.2+ in production
- Implement certificate pinning where possible
- Use secure headers (HSTS, etc.)

### 3. Input Validation
- Sanitize all input parameters
- Validate data types and ranges
- Prevent SQL injection attacks

### 4. Rate Limiting
- Implement rate limiting per API key
- Use sliding window or token bucket algorithms
- Return appropriate HTTP 429 responses

### 5. Audit Trail
- Maintain complete transaction history
- Log all API access attempts
- Implement tamper-proof logging

## Testing

### Test Environment Setup
1. Create test player accounts with various statuses
2. Use separate test API keys
3. Implement transaction rollback for testing

### Test Cases

#### Positive Test Cases
1. **Successful bet placement**
2. **Successful win settlement**
3. **Successful bet cancellation**
4. **Balance inquiry**

#### Negative Test Cases
1. **Invalid API key**
2. **Player not found**
3. **Insufficient balance**
4. **Duplicate transaction**
5. **Invalid amount values**
6. **Inactive player**

#### Edge Cases
1. **Zero amount settlement**
2. **Very large amounts**
3. **Concurrent transactions**
4. **Network timeouts**

### Sample Test Data
```json
{
  "test_players": [
    {
      "username": "testplayer1",
      "balance": 100.00,
      "currency": "USD",
      "status": "active"
    },
    {
      "username": "testplayer2",
      "balance": 0.00,
      "currency": "USD", 
      "status": "active"
    },
    {
      "username": "inactiveplayer",
      "balance": 50.00,
      "currency": "USD",
      "status": "inactive"
    }
  ]
}
```

## Language-Specific Implementation Examples

### Node.js Express Example
```javascript
const express = require('express');
const app = express();

// Authentication middleware
const authenticateAPI = (req, res, next) => {
  const apiKey = req.headers['x-api-key'];
  if (!apiKey || !validateAPIKey(apiKey)) {
    return res.status(401).json({
      success: false,
      error_code: 1001,
      error: 'Invalid API key',
      data: null
    });
  }
  next();
};

// Deduct endpoint
app.post('/api/wallet/deduct', authenticateAPI, async (req, res) => {
  try {
    const { playerId, amount, transactionId } = req.body;
    
    // Validation
    if (!playerId || !amount || !transactionId) {
      return res.status(400).json({
        success: false,
        error_code: 1006,
        error: 'Missing required parameters',
        data: null
      });
    }
    
    // Process deduction
    const result = await processDeduction(playerId, amount, transactionId);
    
    res.json({
      success: true,
      error_code: 0,
      error: null,
      data: result
    });
  } catch (error) {
    handleError(res, error);
  }
});
```

### Python Flask Example
```python
from flask import Flask, request, jsonify
import json

app = Flask(__name__)

def authenticate_api():
    api_key = request.headers.get('X-API-Key')
    if not api_key or not validate_api_key(api_key):
        return False
    return True

@app.route('/api/wallet/deduct', methods=['POST'])
def deduct():
    if not authenticate_api():
        return jsonify({
            'success': False,
            'error_code': 1001,
            'error': 'Invalid API key',
            'data': None
        }), 401
    
    data = request.get_json()
    player_id = data.get('playerId')
    amount = data.get('amount')
    transaction_id = data.get('transactionId')
    
    # Validation
    if not all([player_id, amount, transaction_id]):
        return jsonify({
            'success': False,
            'error_code': 1006,
            'error': 'Missing required parameters',
            'data': None
        }), 400
    
    try:
        result = process_deduction(player_id, amount, transaction_id)
        return jsonify({
            'success': True,
            'error_code': 0,
            'error': None,
            'data': result
        })
    except Exception as e:
        return handle_error(e)
```

### PHP Laravel Example
```php
<?php

use Illuminate\Http\Request;

class WalletController extends Controller
{
    public function deduct(Request $request)
    {
        // Authentication
        if (!$this->authenticateAPI($request)) {
            return response()->json([
                'success' => false,
                'error_code' => 1001,
                'error' => 'Invalid API key',
                'data' => null
            ], 401);
        }
        
        // Validation
        $validator = Validator::make($request->all(), [
            'playerId' => 'required|string',
            'amount' => 'required|numeric|min:0.01',
            'transactionId' => 'required|string'
        ]);
        
        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'error_code' => 1006,
                'error' => 'Invalid parameters',
                'data' => null
            ], 400);
        }
        
        try {
            $result = $this->processDeduction(
                $request->playerId,
                $request->amount,
                $request->transactionId
            );
            
            return response()->json([
                'success' => true,
                'error_code' => 0,
                'error' => null,
                'data' => $result
            ]);
        } catch (Exception $e) {
            return $this->handleError($e);
        }
    }
    
    private function authenticateAPI(Request $request)
    {
        $apiKey = $request->header('X-API-Key');
        return $apiKey && $this->validateAPIKey($apiKey);
    }
}
```

### Go Example
```go
package main

import (
    "encoding/json"
    "net/http"
    "strconv"
)

type WalletRequest struct {
    PlayerID      string  `json:"playerId"`
    Amount        float64 `json:"amount"`
    TransactionID string  `json:"transactionId"`
}

type WalletResponse struct {
    Success   bool        `json:"success"`
    ErrorCode int         `json:"error_code"`
    Error     *string     `json:"error"`
    Data      interface{} `json:"data"`
}

func authenticateAPI(r *http.Request) bool {
    apiKey := r.Header.Get("X-API-Key")
    return apiKey != "" && validateAPIKey(apiKey)
}

func deductHandler(w http.ResponseWriter, r *http.Request) {
    // Authentication
    if !authenticateAPI(r) {
        response := WalletResponse{
            Success:   false,
            ErrorCode: 1001,
            Error:     stringPtr("Invalid API key"),
            Data:      nil,
        }
        w.WriteHeader(http.StatusUnauthorized)
        json.NewEncoder(w).Encode(response)
        return
    }
    
    var req WalletRequest
    if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
        response := WalletResponse{
            Success:   false,
            ErrorCode: 1006,
            Error:     stringPtr("Invalid request body"),
            Data:      nil,
        }
        w.WriteHeader(http.StatusBadRequest)
        json.NewEncoder(w).Encode(response)
        return
    }
    
    // Process deduction
    result, err := processDeduction(req.PlayerID, req.Amount, req.TransactionID)
    if err != nil {
        handleError(w, err)
        return
    }
    
    response := WalletResponse{
        Success:   true,
        ErrorCode: 0,
        Error:     nil,
        Data:      result,
    }
    
    w.Header().Set("Content-Type", "application/json")
    json.NewEncoder(w).Encode(response)
}

func stringPtr(s string) *string {
    return &s
}
```

## Monitoring and Metrics

### Key Performance Indicators (KPIs)
- API response time (average, 95th percentile)
- Success rate per endpoint
- Error rate by error code
- Transaction volume per minute/hour
- Balance accuracy checks

### Monitoring Setup
- Health check endpoint monitoring
- Database connection monitoring
- API key usage tracking
- Alert on high error rates or slow responses

### Logging Format
```json
{
  "timestamp": "2025-09-09T07:33:08.350Z",
  "level": "INFO",
  "endpoint": "/api/wallet/deduct",
  "method": "POST",
  "player_id": "player123",
  "transaction_id": "bet_unique_id_123",
  "amount": 10.50,
  "response_time_ms": 45,
  "status_code": 200,
  "error_code": 0
}
```

## Conclusion

This API specification provides a complete framework for implementing a robust operator wallet system. The implementation should prioritize security, reliability, and performance while maintaining transactional integrity and providing comprehensive audit trails.

For additional support or questions about this specification, please refer to the reference implementation or contact the technical support team.
