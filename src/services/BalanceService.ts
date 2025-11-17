import { FortuneAceSuperScatterService } from './FortuneAceSuperScatterService';
import { RemoteWalletService } from './RemoteWalletService';
import { FortuneAceSuperScatterPlayer } from '../db/models/FortuneAceSuperScatterPlayer';

export interface IBalanceSyncResult {
  success: boolean;
  localBalance: number;
  remoteBalance?: number;
  synced: boolean;
  error?: string;
}

export class BalanceService {
  private static remoteWalletService = new RemoteWalletService();
  private static fortuneAceSuperScatterService = FortuneAceSuperScatterService.getInstance();

  /**
   * Sync balance between local and remote wallet for Fortune Ace Super Scatter players
   */
  static async syncPlayerBalance(sessionToken: string, username: string, currentLocalBalance: number): Promise<IBalanceSyncResult> {
    try {
      const balanceResponse = await this.remoteWalletService.getBalance(username);
      
      if (balanceResponse.success && balanceResponse.data) {
        const remoteBalance = balanceResponse.data.balance;
        if (currentLocalBalance !== remoteBalance) {
          // Update local session with remote balance
          await this.fortuneAceSuperScatterService.updatePlayerCredit(sessionToken, remoteBalance);
          return {
            success: true,
            localBalance: remoteBalance,
            remoteBalance: remoteBalance,
            synced: true
          };
        } else {
          return {
            success: true,
            localBalance: currentLocalBalance,
            remoteBalance: remoteBalance,
            synced: false // Already in sync
          };
        }
      } else {
        console.warn(`⚠️ [BALANCE-SYNC] ❌ Remote sync failed:`, balanceResponse.error);
        return {
          success: false,
          localBalance: currentLocalBalance,
          synced: false,
          error: balanceResponse.error || 'Remote balance fetch failed'
        };
      }
    } catch (error: any) {
      console.error(`❌ [BALANCE-SYNC] Error:`, error);
      return {
        success: false,
        localBalance: currentLocalBalance,
        synced: false,
        error: error.message || 'Balance sync error'
      };
    } finally {
      
    }
  }

  /**
   * Update player balance (for FortuneAceSuperScatterPlayer model)
   */
  static async updatePlayerBalance(playerId: string, amount: number): Promise<any> {
    const player = await FortuneAceSuperScatterPlayer.findById(playerId);
    if (!player) {
      throw new Error('Player not found');
    }

    const currentBalance = Number(player.credit) || 0;
    const amountNum = Number(amount) || 0;
    const newBalance = Math.round((currentBalance + amountNum) * 100) / 100;
    
    if (newBalance < 0) {
      throw new Error('Insufficient balance');
    }

    player.credit = newBalance;
    await player.save();
    return player;
  }

  /**
   * Deduct balance from player
   */
  static async deductPlayerBalance(playerId: string, amount: number): Promise<any> {
    if (amount <= 0) {
      throw new Error('Amount must be positive');
    }
    return this.updatePlayerBalance(playerId, -amount);
  }

  /**
   * Add balance to player
   */
  static async addPlayerBalance(playerId: string, amount: number): Promise<any> {
    if (amount <= 0) {
      throw new Error('Amount must be positive');
    }
    return this.updatePlayerBalance(playerId, amount);
  }

  /**
   * Set player balance to specific amount
   */
  static async setPlayerBalance(playerId: string, balance: number): Promise<any> {
    const player = await FortuneAceSuperScatterPlayer.findById(playerId);
    if (!player) {
      throw new Error('Player not found');
    }

    if (balance < 0) {
      throw new Error('Balance cannot be negative');
    }

    player.credit = balance;
    await player.save();
    return player;
  }

  /**
   * Get player balance by ID
   */
  static async getPlayerBalance(playerId: string): Promise<number> {
    const player = await FortuneAceSuperScatterPlayer.findById(playerId);
    if (!player) {
      throw new Error('Player not found');
    }
    return player.credit;
  }

  /**
   * Validate if player has sufficient balance
   */
  static async validateSufficientBalance(playerId: string, requiredAmount: number): Promise<boolean> {
    const currentBalance = await this.getPlayerBalance(playerId);
    return currentBalance >= requiredAmount;
  }
}
