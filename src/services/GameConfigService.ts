import * as fs from 'fs';
import * as path from 'path';

// Interface for Game Configuration
export interface IGameConfig {
  title: string;
  base_bet: number;
  bet_size: number;
  bet_level: number;
  level_list: number[];
  size_list: number[];
  scatter_symbol: string;
  multi_symbol: string;
  freespin_require: number;
  minimum_award: number;
  award_step: number;
  freespin_more: number;
  symbol_on_reel: number;
  freespin_percent: number;
  multi_fire: number;
  multi_ice: number;
  multi_leaf: number;
  feature_price: number;
  max_buy_feature: number;
  wild_symbol: string;
  wild_scatter: string;
  skip_symbol: string;
  multiply_step: number;
  currency_prefix: string;
  currency_suffix: string;
  currency_thousand: string;
  currency_decimal: string;
  orinal_url: string;
  game_folder: string;
  line_data: number[][];
}

export interface IBetSetting {
  [key: string]: any;
}

export interface IReelConfig {
  [key: string]: any;
}

export interface IPayoutConfig {
  [key: string]: any;
}

export interface IFreeEntryConfig {
  [key: string]: any;
}

export class GameConfigService {
  private static instance: GameConfigService;
  private gameConfigPath: string;
  private gameConfig: IGameConfig | null = null;

  constructor() {
    this.gameConfigPath = path.join(process.cwd(), 'private', 'fortune_ace_super_scatter');
  }

  public static getInstance(): GameConfigService {
    if (!GameConfigService.instance) {
      GameConfigService.instance = new GameConfigService();
    }
    return GameConfigService.instance;
  }

  /**
   * Load game configuration from JSON file
   */
  public async loadGameConfig(): Promise<IGameConfig> {
    try {
      const gameFilePath = path.join(this.gameConfigPath, 'game.json');
      
      if (!fs.existsSync(gameFilePath)) {
        throw new Error(`Game config file not found: ${gameFilePath}`);
      }

      const gameContent = fs.readFileSync(gameFilePath, 'utf-8');
      this.gameConfig = JSON.parse(gameContent) as IGameConfig;
      
      return this.gameConfig;
    } catch (error) {
      console.error('Error loading game config:', error);
      throw new Error('Failed to load game configuration');
    }
  }

  /**
   * Get cached game config or load if not cached
   */
  public async getGameConfig(): Promise<IGameConfig> {
    if (!this.gameConfig) {
      await this.loadGameConfig();
    }
    return this.gameConfig!;
  }

  /**
   * Load bet setting configuration
   */
  public async loadBetSetting(): Promise<IBetSetting> {
    try {
      const betSettingPath = path.join(this.gameConfigPath, 'bet_setting.json');
      
      if (!fs.existsSync(betSettingPath)) {
        throw new Error(`Bet setting file not found: ${betSettingPath}`);
      }

      const betContent = fs.readFileSync(betSettingPath, 'utf-8');
      return JSON.parse(betContent) as IBetSetting;
    } catch (error) {
      console.error('Error loading bet setting:', error);
      throw new Error('Failed to load bet setting configuration');
    }
  }

  /**
   * Load reel configuration
   */
  public async loadReelConfig(): Promise<IReelConfig> {
    try {
      const reelPath = path.join(this.gameConfigPath, 'reel.json');
      
      if (!fs.existsSync(reelPath)) {
        throw new Error(`Reel config file not found: ${reelPath}`);
      }

      const reelContent = fs.readFileSync(reelPath, 'utf-8');
      return JSON.parse(reelContent) as IReelConfig;
    } catch (error) {
      console.error('Error loading reel config:', error);
      throw new Error('Failed to load reel configuration');
    }
  }

  /**
   * Load payout configuration
   */
  public async loadPayoutConfig(): Promise<IPayoutConfig> {
    try {
      const payoutPath = path.join(this.gameConfigPath, 'payout.json');
      
      if (!fs.existsSync(payoutPath)) {
        throw new Error(`Payout config file not found: ${payoutPath}`);
      }

      const payoutContent = fs.readFileSync(payoutPath, 'utf-8');
      return JSON.parse(payoutContent) as IPayoutConfig;
    } catch (error) {
      console.error('Error loading payout config:', error);
      throw new Error('Failed to load payout configuration');
    }
  }

  /**
   * Load free entry configuration
   */
  public async loadFreeEntryConfig(): Promise<IFreeEntryConfig> {
    try {
      const freeEntryPath = path.join(this.gameConfigPath, 'free_entry.json');
      
      if (!fs.existsSync(freeEntryPath)) {
        throw new Error(`Free entry config file not found: ${freeEntryPath}`);
      }

      const freeEntryContent = fs.readFileSync(freeEntryPath, 'utf-8');
      return JSON.parse(freeEntryContent) as IFreeEntryConfig;
    } catch (error) {
      console.error('Error loading free entry config:', error);
      throw new Error('Failed to load free entry configuration');
    }
  }

  /**
   * Calculate bet amount based on game config
   */
  public calculateBetAmount(gameConfig: IGameConfig): number {
    return gameConfig.base_bet * gameConfig.bet_size * gameConfig.bet_level;
  }

  /**
   * Get game logo URL
   */
  public getGameLogoUrl(gameConfig: IGameConfig): string {
    const baseUrl = process.env.BASE_URL || 'http://localhost:4100';
    return `${baseUrl}/uploads/games/${gameConfig.game_folder}/fortuneacesuperscatter-logo.png`;
  }

  /**
   * Reload all configurations (useful for hot reload)
   */
  public async reloadConfigs(): Promise<void> {
    this.gameConfig = null;
    await this.loadGameConfig();
  }
}
