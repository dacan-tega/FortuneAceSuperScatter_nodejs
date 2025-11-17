export interface IWalletResponse {
  success: boolean;
  error_code: number;
  error: string | null;
  data: any;
}

export interface IWalletRequest {
  playerId: string;
  amount?: number;
  transactionId?: string;
  gameId?: string; // Made optional since we removed it from main calls
  result?: any;
}

export class RemoteWalletService {
  private baseUrl: string;
  private apiKey: string;
  private gameId: string;

  constructor() {
    this.baseUrl = process.env.WALLET_API_URL || 'https://your-domain.com/provider';
    this.apiKey = process.env.WALLET_API_TOKEN || process.env.WALLET_API_KEY || '';
    this.gameId = process.env.WALLET_GAME_CODE || 'fortune_ace_super_scatter_v1';
  }

  /**
   * Make HTTP request to wallet API
   */
  private async makeRequest(endpoint: string, data: any): Promise<IWalletResponse> {
    const fullUrl = `${this.baseUrl}${endpoint}`;
    const requestId = Math.random().toString(36).substr(2, 9);
    
    
    
    console.log(`📤 Headers:`, {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'X-API-Key': this.apiKey ? `***${this.apiKey.slice(-4)}` : 'NOT SET'
    });
    
    
    try {
      const startTime = Date.now();
      
      const response = await fetch(fullUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'X-API-Key': this.apiKey
        },
        body: JSON.stringify(data)
      });
      console.log("fullUrl", fullUrl);
      console.log("data", data);
      const endTime = Date.now();
      const duration = endTime - startTime;
      
      
      
      
      const result = await response.json() as IWalletResponse;
      
      
      
      
      return result;

    } catch (error: any) {
      
      console.error(`💥 [WALLET-${requestId}] Error:`, error.message);
      
      
      return {
        success: false,
        error_code: 9999,
        error: `Network error: ${error.message}`,
        data: null
      };
    }
  }

  /**
   * Get player balance from remote wallet
   */
  async getBalance(playerId: string): Promise<IWalletResponse> {
    
    
    const response = await this.makeRequest('/balance', {
      playerId: playerId
    });

    
    return response;
  }

  /**
   * Deduct balance (place bet)
   */
  async deduct(playerId: string, amount: number, transactionId: string): Promise<IWalletResponse> {
    
    
    const response = await this.makeRequest('/deduct', {
      playerId: playerId,
      amount: amount,
      transactionId: transactionId
    });

    
    return response;
  }

  /**
   * Credit balance (pay win)
   */
  async settle(playerId: string, amount: number, transactionId: string, result?: any): Promise<IWalletResponse> {
    
    
    const response = await this.makeRequest('/settle', {
      playerId: playerId,
      amount: amount,
      transactionId: transactionId,
      result: result || {}
    });
    console.log("response", response);
    
    return response;
  }

  /**
   * Cancel bet (refund)
   */
  async cancel(playerId: string, amount: number, transactionId: string): Promise<IWalletResponse> {
    
    
    const response = await this.makeRequest('/cancel', {
      playerId: playerId,
      amount: amount,
      transactionId: transactionId
    });

    
    return response;
  }

  /**
   * Award bonus amount to player (POST /bonus)
   * According to Provider API documentation
   */
  async bonus(playerId: string, amount: number, transactionId: string, gameId?: string, result?: any): Promise<IWalletResponse> {
    const response = await this.makeRequest('/bonus', {
      playerId: playerId,
      amount: amount,
      transactionId: transactionId,
      gameId: gameId || this.gameId,
      result: result
    });

    
    return response;
  }

  /**
   * Generate unique transaction ID
   */
  generateTransactionId(type: 'bet' | 'win' | 'cancel', playerId: string): string {
    const timestamp = Date.now();
    const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
    return `${this.gameId}_${type}_${playerId}_${timestamp}_${random}`;
  }
}
