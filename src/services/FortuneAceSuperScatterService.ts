import { randomUUID } from 'crypto';
import { FortuneAceSuperScatterPlayer, IFortuneAceSuperScatterPlayer, ISessionData } from '../db/models/FortuneAceSuperScatterPlayer';
import { GameConfigService, IGameConfig } from './GameConfigService';
import { RTPService } from './RTPService';

export interface ILaunchGameData {
  playerId: string;
  username: string;
  currency: string;
  language: string;
  device: string;
  sessionId: string;
  balance: number;
  isDemoMode: boolean;
  rtpValue?: number;
  betSetting?: any; // Added betSetting support
  clientIp?: string;
  userAgent?: string;
}

export interface IInitSessionData {
  player_uuid: string;
  user_name: string;
  balance: number;
  is_seamless: boolean;
  rtp_value?: number;
  betSetting?: any; // Added betSetting support
  client_ip?: string;
  device_info?: string;
}

export interface ILaunchResponse {
  success: boolean;
  message: string;
  data?: ISessionResponse;
}

export interface ISessionResponse {
  player_name: string;
  session_id: string;
  balance: number;
  game_folder: string;
  game_name: string;
}

export interface IGameInfo {
  launch: string;
  title: string;
  logo: string;
}

export class FortuneAceSuperScatterService {
  private static instance: FortuneAceSuperScatterService;
  private gameConfigService: GameConfigService;

  constructor() {
    this.gameConfigService = GameConfigService.getInstance();
  }

  public static getInstance(): FortuneAceSuperScatterService {
    if (!FortuneAceSuperScatterService.instance) {
      FortuneAceSuperScatterService.instance = new FortuneAceSuperScatterService();
    }
    return FortuneAceSuperScatterService.instance;
  }

  /**
   * Get game information (equivalent to PHP getGame())
   */
  public async getGame(): Promise<IGameInfo> {
    try {
      const gameConfig = await this.gameConfigService.getGameConfig();
      const baseUrl = process.env.BASE_URL || 'http://localhost:4100';
      
      const gameInfo: IGameInfo = {
        launch: `${baseUrl}/api/launch`,
        title: gameConfig.title,
        logo: this.gameConfigService.getGameLogoUrl(gameConfig)
      };

      return gameInfo;
    } catch (error) {
      console.error('Error getting game info:', error);
      
      // Fallback response if game config not found
      const baseUrl = process.env.BASE_URL || 'http://localhost:4100';
      return {
        launch: `${baseUrl}/api/launch`,
        title: 'Waiting for upload',
        logo: `${baseUrl}/uploads/games/gamenotfound.png`
      };
    }
  }

  /**
   * Get payout data (equivalent to PHP $gameData from payout.json)
   */
  public async getPayoutData(): Promise<any> {
    try {
      const payoutConfig = await this.gameConfigService.loadPayoutConfig();
      return payoutConfig;
    } catch (error) {
      console.error('Error loading payout data:', error);
      return null;
    }
  }

  /**
   * Launch game (equivalent to PHP launchGame())
   */
  public async launchGame(data: ILaunchGameData): Promise<ILaunchResponse> {
    try {
      const launchData: IInitSessionData = {
        player_uuid: data.playerId,
        user_name: data.username,
        balance: data.balance,
        is_seamless: true,
        rtp_value: data.rtpValue,  // Truyền RTP value
        betSetting: data.betSetting, // Truyền betSetting 
        client_ip: data.clientIp,
        device_info: data.userAgent
      };

      const result = await this.initSession(launchData);
      
      if (result.success) {
        return {
          success: true,
          message: 'Game launched successfully',
          data: result.data
        };
      } else {
        return {
          success: false,
          message: result.message
        };
      }
    } catch (error) {
      console.error('Error launching game:', error);
      return {
        success: false,
        message: 'Failed to launch game'
      };
    }
  }

  /**
   * Initialize session (equivalent to PHP intSession())
   */
  public async initSession(data: IInitSessionData): Promise<ILaunchResponse> {
    try {
      // Load game configuration
      const gameConfig = await this.gameConfigService.getGameConfig();
      const currentTime = new Date();

      // Calculate bet amount
      const betAmount = this.gameConfigService.calculateBetAmount(gameConfig);

      // Search for existing player by player_uuid OR user_name
      const searchCriteria = {
        $or: [
          { player_uuid: data.player_uuid },
          { user_name: data.user_name }
        ],
        is_seamless: data.is_seamless
      };

      let playerData = await FortuneAceSuperScatterPlayer.findOne(searchCriteria);
      
      
      

      if (!playerData) {
        console.log('🆕 [INIT-SESSION] Creating new player');
        
        // Parse betSetting from string JSON if needed
        let betSetting: any = {};
        if (data.betSetting) {
          if (typeof data.betSetting === 'string') {
            try {
              betSetting = JSON.parse(data.betSetting);
              console.log('🎯 [INIT-SESSION] Parsed betSetting from JSON:', betSetting);
            } catch (error) {
              console.error('❌ [INIT-SESSION] Failed to parse betSetting JSON:', error);
              betSetting = {};
            }
          } else {
            betSetting = data.betSetting;
          }
        }
        
        // Extract data from betSetting if provided (prioritize betSetting input)
        const minBet = betSetting.minBet ? Number(betSetting.minBet) : 0.10;
        const maxBet = betSetting.maxBet ? Number(betSetting.maxBet) : 3000.00;
        const baseBet = betSetting.baseBet ? Number(betSetting.baseBet) : 1.00;
        const rtp = betSetting.rtp ? Number(betSetting.rtp) : 0.97;
        const size_list = betSetting.betSizes ? 
          betSetting.betSizes.map((size: any) => Number(size)) : 
          [0.1, 0.5, 1, 2.5, 5, 10];
        
        console.log('🎯 [INIT-SESSION] Using betSetting:', {
          minBet, maxBet, baseBet, rtp, size_list
        });
        
        // Set RTP value - use provided rtp_value or calculated from betSetting
        const rtpValue = data.rtp_value || (rtp <= 1 ? rtp * 100 : rtp);
        
        
        // Create new player with default session data (flattened structure)
        const defaultSessionData: ISessionData = {
          free_mode: false,
          free_num: 0,
          freespin_win: 0,
          total_win: 0,
          total_multi: 0,
          base_bet: gameConfig.base_bet,
          parent_id: '0',
          wild: [],
          bet_size: gameConfig.bet_size,
          bet_level: gameConfig.bet_level,
          bet_amount: betAmount,
          total_freespin: 0,
          drop_freespin: 0,
          multi_reel1: 0,
          multi_reel2: 0,
          multi_reel3: 0,
          count_symbol_multi: 0,
          end_free: true,
          symbol_freespin: '',
          array_freespin: [],
          
          // Flattened bet configuration from betSetting input
          size_list: size_list,
          minBet: minBet,
          maxBet: maxBet,
          baseBet: baseBet,
          rtp: rtp
        };

        const playerUuid = randomUUID();
        console.log('🆔 [NEW-PLAYER] Generated UUID:', playerUuid);
        
        const newPlayerData = {
          uuid: playerUuid,
          credit: data.balance,
          client_ip: data.client_ip || '-',
          device_info: data.device_info || '-',
          last_login: currentTime,
          player_uuid: data.player_uuid,
          user_name: data.user_name,
          session_data: defaultSessionData,
          current_rtp: rtpValue,  // Lưu RTP value khi tạo mới
          is_seamless: data.is_seamless,
          language: 'en',
          currency: 'USD',
          device: 'web',
          userType: 'external',
          isActive: true,
          isDemo: false,
          mode: 'demo'
        };

        try {
          playerData = new FortuneAceSuperScatterPlayer(newPlayerData);
          await playerData.save();
          
          // Initialize RTP for new player
          try {
            console.log('🔄 [INIT-SESSION] About to initialize RTP for new player with rtpValue:', rtpValue);
            const rtpService = RTPService.getInstance();
            await rtpService.initializePlayerRTP({
              playerId: playerData._id.toString(),
              username: playerData.user_name,
              initialRtp: rtpValue,
              betSetting: betSetting, // Pass betSetting for rtpName generation
              operatorId: undefined // Can be extended later for multi-operator support
            });
            console.log('✅ [INIT-SESSION] RTP initialized for new player');
          } catch (rtpError) {
            console.error('❌ [INIT-SESSION] Failed to initialize RTP:', rtpError);
            // Don't fail player creation if RTP init fails
          }
          
        } catch (error: any) {
          console.error(`❌ [INIT-SESSION] Error creating player:`, error);
          
          // If duplicate key error, try to find existing player
          if (error.code === 11000) {
            
            playerData = await FortuneAceSuperScatterPlayer.findOne({ user_name: data.user_name });
            if (playerData) {
              
              
              const rtpValue = data.rtp_value || 97;
              let needsUpdate = false;
              
              // Update player_uuid if needed
              if (!playerData.player_uuid || playerData.player_uuid !== data.player_uuid) {
                playerData.player_uuid = data.player_uuid;
                needsUpdate = true;
                
              }
              
              // Update RTP value if needed
              if (!playerData.current_rtp || playerData.current_rtp !== rtpValue) {
                
                playerData.current_rtp = rtpValue;
                needsUpdate = true;
              }
              
              if (needsUpdate) {
                await playerData.save();
              }
            } else {
              throw error;
            }
          } else {
            throw error;
          }
        }

      } else {
        console.log('🔄 [INIT-SESSION] Updating existing player');
        
        // Parse betSetting from string JSON if needed
        let betSetting: any = {};
        if (data.betSetting) {
          if (typeof data.betSetting === 'string') {
            try {
              betSetting = JSON.parse(data.betSetting);
              console.log('🎯 [INIT-SESSION] Parsed betSetting from JSON (existing player):', betSetting);
            } catch (error) {
              console.error('❌ [INIT-SESSION] Failed to parse betSetting JSON:', error);
              betSetting = {};
            }
          } else {
            betSetting = data.betSetting;
          }
        }
        
        // Extract data from betSetting if provided (prioritize betSetting input)  
        const rtp = betSetting.rtp ? Number(betSetting.rtp) : 0.97;
        
        // Set RTP value - use provided rtp_value or calculated from betSetting
        const rtpValue = data.rtp_value || (rtp <= 1 ? rtp * 100 : rtp);
        
        console.log('🎯 [INIT-SESSION] Updating with betSetting RTP:', rtp, 'rtpValue:', rtpValue);
        
        // Check if RTP value needs to be updated
        if (!playerData.current_rtp || playerData.current_rtp !== rtpValue || playerData.session_data.rtp !== rtp) {
          console.log('🔄 [INIT-SESSION] Updating RTP from', playerData.current_rtp, 'to', rtpValue);
          console.log('🔄 [INIT-SESSION] Updating session RTP from', playerData.session_data.rtp, 'to', rtp);
          
          playerData.current_rtp = rtpValue;
          playerData.session_data.rtp = rtp; // Update session data RTP
          
          // Update other betSetting fields if provided
          if (betSetting.minBet) playerData.session_data.minBet = Number(betSetting.minBet);
          if (betSetting.maxBet) playerData.session_data.maxBet = Number(betSetting.maxBet);
          if (betSetting.baseBet) playerData.session_data.baseBet = Number(betSetting.baseBet);
          if (betSetting.betSizes) {
            playerData.session_data.size_list = betSetting.betSizes.map((size: any) => Number(size));
          }
          
          // Initialize RTP with new betSetting
          try {
            console.log('🔄 [INIT-SESSION] About to update RTP with rtpValue:', rtpValue);
            const rtpService = RTPService.getInstance();
            
            await rtpService.initializePlayerRTP({
              playerId: playerData._id.toString(),
              username: playerData.user_name,
              initialRtp: rtpValue,
              betSetting: betSetting, // Pass betSetting for rtpName generation
              operatorId: undefined // Can be extended later for multi-operator support
            });
            console.log('✅ [INIT-SESSION] RTP updated for existing player with rtpValue:', rtpValue);
          } catch (rtpError) {
            console.error('❌ [INIT-SESSION] Failed to update RTP:', rtpError);
            // Don't fail player update if RTP init fails
          }
        } else {
          console.log('🔍 [INIT-SESSION] RTP unchanged, no update needed');
        }
        
        // Update existing player
        playerData.credit = data.balance;
        playerData.user_name = data.user_name;
        playerData.last_login = currentTime;
        
        // Update player_uuid if needed
        if (!playerData.player_uuid || playerData.player_uuid !== data.player_uuid) {
          playerData.player_uuid = data.player_uuid;
        }
        
        await playerData.save();
      }

      // Prepare response
      const response: ISessionResponse = {
        player_name: playerData.user_name,
        session_id: playerData.uuid,
        balance: playerData.credit,
        game_folder: gameConfig.game_folder,
        game_name: gameConfig.title
      };

      return {
        success: true,
        message: 'Session initialized successfully',
        data: response
      };

    } catch (error) {
      console.error('Error initializing session:', error);
      return {
        success: false,
        message: 'Failed to initialize session'
      };
    }
  }

  /**
   * Get player by session ID
   */
  public async getPlayerBySessionId(sessionId: string): Promise<IFortuneAceSuperScatterPlayer | null> {
    try {
      return await FortuneAceSuperScatterPlayer.findOne({ uuid: sessionId });
    } catch (error) {
      console.error('Error getting player by session ID:', error);
      return null;
    }
  }

  /**
   * Update player balance
   */
  public async updatePlayerBalance(sessionId: string, newBalance: number): Promise<boolean> {
    try {
      const result = await FortuneAceSuperScatterPlayer.updateOne(
        { uuid: sessionId },
        { 
          $set: { 
            credit: newBalance,
            last_login: new Date()
          } 
        }
      );

      return result.modifiedCount > 0;
    } catch (error) {
      console.error('Error updating player balance:', error);
      return false;
    }
  }

  /**
   * Update player session data
   */
  public async updatePlayerSessionData(sessionId: string, sessionData: Partial<ISessionData>): Promise<boolean> {
    try {
      const result = await FortuneAceSuperScatterPlayer.updateOne(
        { uuid: sessionId },
        { 
          $set: { 
            'session_data': sessionData,
            last_login: new Date()
          } 
        }
      );

      return result.modifiedCount > 0;
    } catch (error) {
      console.error('Error updating player session data:', error);
      return false;
    }
  }

  /**
   * Get reel data (equivalent to PHP $reelData from reel.json)
   */
  public async getReelData(): Promise<any> {
    try {
      const reelConfig = await this.gameConfigService.loadReelConfig();
      return reelConfig;
    } catch (error) {
      console.error('Error loading reel data:', error);
      return null;
    }
  }

  /**
   * Update player credit
   */
  public async updatePlayerCredit(uuid: string, newCredit: number): Promise<boolean> {
    try {
      const result = await FortuneAceSuperScatterPlayer.updateOne(
        { uuid: uuid },
        { $set: { credit: newCredit } }
      );

      return result.modifiedCount > 0;
    } catch (error) {
      console.error('Error updating player credit:', error);
      return false;
    }
  }

  /**
   * Update player session (alias for updatePlayerSessionData)
   */
  public async updatePlayerSession(uuid: string, updateData: any): Promise<boolean> {
    try {
      const result = await FortuneAceSuperScatterPlayer.updateOne(
        { uuid: uuid },
        { $set: updateData }
      );

      return result.modifiedCount > 0;
    } catch (error) {
      console.error('Error updating player session:', error);
      return false;
    }
  }
}
