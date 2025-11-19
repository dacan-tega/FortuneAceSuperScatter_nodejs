import { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { FortuneAceSuperScatterService, ILaunchGameData } from '../services/FortuneAceSuperScatterService';
import { GameConfigService } from '../services/GameConfigService';
import { FortuneAceSuperScatterPlayer, IFortuneAceSuperScatterPlayer } from '../db/models/FortuneAceSuperScatterPlayer';
import { FortuneAceSuperScatterSpinLogs, IFortuneAceSuperScatterSpinLogs } from '../db/models/FortuneAceSuperScatterSpinLogs';
import CurrencyService from '../services/CurrencyService';
import { RemoteWalletService } from '../services/RemoteWalletService';
import { AuthenticationService } from '../services/AuthenticationService';
import { BalanceService } from '../services/BalanceService';
import { ValidationService } from '../services/ValidationService';
import { ErrorHandler } from '../services/ErrorHandler';
import { RTPService } from '../services/RTPService';
import { QueueService } from '../services/QueueService';

export class FortuneAceSuperScatterController {
  private fortuneAceSuperScatterService: FortuneAceSuperScatterService;
  private gameConfigService: GameConfigService;
  private remoteWalletService: RemoteWalletService;
  private rtpService: RTPService;
  private queueService: QueueService;

  constructor() {
    this.fortuneAceSuperScatterService = FortuneAceSuperScatterService.getInstance();
    this.gameConfigService = GameConfigService.getInstance();
    this.remoteWalletService = new RemoteWalletService();
    this.rtpService = RTPService.getInstance();
    this.queueService = QueueService.getInstance();

    // Initialize queue service only once using a static flag
    if (!(FortuneAceSuperScatterController as any).queueInitialized) {
      this.initializeQueue();
      (FortuneAceSuperScatterController as any).queueInitialized = true;
    }
  }

  /**
   * Helper method to create or find player
   */
  private async createOrFindPlayer(playerData: {
    username: string;
    currency: string;
    language: string;
    device: string;
    userType?: string;
    balance?: number;
    email?: string;
    isDemo?: boolean;
    mode?: string;
  }): Promise<IFortuneAceSuperScatterPlayer & { _id: any }> {


    // First try to find existing player
    let player = await FortuneAceSuperScatterPlayer.findOne({ user_name: playerData.username });

    if (player) {
      console.log('✅ [CREATE-OR-FIND] Found existing player:', playerData.username);
      return player as IFortuneAceSuperScatterPlayer & { _id: any };
    }

    console.log('🆕 [CREATE-OR-FIND] Creating new player:', playerData.username);



    try {
      // Create default session data with flattened structure
      const defaultSessionData = {
        free_mode: false,
        free_num: 0,
        freespin_win: 0,
        total_win: 0,
        total_multi: 0,
        base_bet: 5,
        parent_id: '0',
        wild: [],
        bet_size: 1,
        bet_level: 1,
        bet_amount: 5,
        total_freespin: 0,
        drop_freespin: 0,
        multi_reel1: 0,
        multi_reel2: 0,
        multi_reel3: 0,
        count_symbol_multi: 0,
        symbol_freespin: '',

        // Flattened bet configuration with defaults
        size_list: [0.1, 0.5, 1, 2.5, 5, 10],
        minBet: 0.10,
        maxBet: 3000.00,
        baseBet: 5.00,
        rtp: 0.97,

        // Default currency settings (USD)
        currency_prefix: '$',
        currency_suffix: '',
        currency_decimal: '.',
        currency_thousand: ','
      };

      // Only create if player doesn't exist
      player = new FortuneAceSuperScatterPlayer({
        uuid: crypto.randomUUID(),
        credit: playerData.balance || 0,
        client_ip: '-',
        device_info: '-',
        last_login: new Date(),
        user_name: playerData.username,
        session_data: defaultSessionData,
        is_seamless: true,
        player_uuid: crypto.randomUUID(),
        email: playerData.email,
        language: playerData.language,
        currency: playerData.currency,
        device: playerData.device,
        userType: (playerData.userType as any) || 'external',
        isActive: true,
        isDemo: playerData.isDemo || false,
        mode: (playerData.mode as any) || 'demo'
      });

      await player.save();


    } catch (error: any) {
      console.error(`❌ [CREATE-OR-FIND] Error creating player:`, error);

      // If it's a duplicate key error, try to find the existing player again
      if (error.code === 11000) {

        player = await FortuneAceSuperScatterPlayer.findOne({ user_name: playerData.username });
        if (player) {

          return player as IFortuneAceSuperScatterPlayer & { _id: any };
        }
      }
      throw error;
    }

    return player as IFortuneAceSuperScatterPlayer & { _id: any };
  }

  /**
   * Get game information
   */
  public getGame = async (req: Request, res: Response): Promise<void> => {
    try {
      const gameInfo = await this.fortuneAceSuperScatterService.getGame();

      res.status(200).json({
        success: true,
        message: 'Game information retrieved successfully',
        data: gameInfo
      });
    } catch (error) {
      console.error('Error getting game info:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to get game information',
        error: process.env.NODE_ENV === 'development' ? error : undefined
      });
    }
  };

  /**
   * Game action handler - Handles session, spin, icons actions
   */
  public gameAction = async (req: Request, res: Response): Promise<void> => {
    const actionStartTime = Date.now();
    const fs = require('fs');

    const logToFile = (message: string) => {
      const timestamp = new Date().toISOString();
      const logMessage = `${timestamp} - ${message}\n`;
      console.log(message); // Also log to console
      try {
        fs.appendFileSync('spin-timing.log', logMessage);
      } catch (e) {
        // Ignore file write errors
      }
    };

    logToFile('🚀 [ACTION-TIMER] Starting game action');

    try {
      const action = req.body.action;
      console.log("action", action);

      let token: string;
      let session: any;

      if (action != "log_history_detail") {
        // Validate authentication
        const authResult = AuthenticationService.authenticate(req, 'game-token');

        if (!authResult.success) {
          res.status(400).json({
            success: false,
            message: authResult.error?.message || 'Authentication failed',
            error: authResult.error
          });
          return;
        }

        token = AuthenticationService.extractGameToken(req)!;

        const authTime = Date.now();
        logToFile(`⏱️ [ACTION-TIMER] Authentication: ${authTime - actionStartTime}ms`);

        // Validate action
        const actionValidation = ValidationService.validateAction(action);
        if (!actionValidation.isValid) {
          res.status(400).json({
            success: false,
            message: actionValidation.error?.message || 'Invalid action',
            error: actionValidation.error
          });
          return;
        }

        const validationTime = Date.now();
        logToFile(`⏱️ [ACTION-TIMER] Action validation: ${validationTime - authTime}ms`);

        // Load player session and sync balance
        const sessionLoadStartTime = Date.now();
        session = await this.fortuneAceSuperScatterService.getPlayerBySessionId(token);
        const sessionLoadTime = Date.now();
        logToFile(`⏱️ [ACTION-TIMER] Load player session: ${sessionLoadTime - sessionLoadStartTime}ms`);

        if (!session) {
          res.status(404).json({
            success: false,
            message: 'Session not found',
            error: { code: 1002, message: 'Invalid or expired session' }
          });
          return;
        }

        // IMPORTANT: In freespin mode, DO NOT sync balance from remote wallet
        // Because settle runs async in background queue, remote wallet will be delayed
        // Trust local DB credit which is updated synchronously
        const isFreespin = session.session_data?.free_mode || false;
        
        // Always sync balance before any action (EXCEPT during freespin)
        const balanceSyncStartTime = Date.now();
        if ((action === 'spin' || action === 'load_session' || action === 'buy') && !isFreespin) {
          let checkDemo = session.isDemo ? true : false;
          if (!checkDemo) {
            const balanceSync = await BalanceService.syncPlayerBalance(session.uuid, session.user_name, session.credit);
            const balanceSyncTime = Date.now();
            logToFile(`⏱️ [ACTION-TIMER] Balance sync: ${balanceSyncTime - balanceSyncStartTime}ms`);
            console.log('Balance sync result:', balanceSync);

            // Update session with synced balance
            if (balanceSync.success) {
              session.credit = balanceSync.localBalance;
            } else {
              // Balance sync failed or not synced, return error
              console.error('❌ [BALANCE-SYNC] Balance sync failed:', balanceSync);
              console.log("balanceSync", balanceSync);
              res.status(400).json({
                success: false,
                message: 'Balance synchronization failed',
                error: {
                  code: 1007,
                  message: balanceSync.error || 'Failed to sync player balance with remote wallet'
                }
              });
              return;
            }
          }
        } else if (isFreespin) {
          console.log('🎰 [FREESPIN] Skipping balance sync, using local DB credit:', session.credit);
        }

        const actionDispatchTime = Date.now();
        logToFile(`⏱️ [ACTION-TIMER] Total pre-action time: ${actionDispatchTime - actionStartTime}ms`);
        logToFile(`📝 [ACTION-TIMER] Dispatching action: ${action}`);
      } else {
        // For log_history_detail, no authentication needed
        token = '';
        session = undefined;
      }

      if (action === 'load_session') {
        await this.handleSessionAction(req, res, token, session);
      } else if (action === 'icons') {
        await this.handleIconsAction(req, res, token, session);
      } else if (action === 'spin') {
        await this.handleSpinAction(req, res, token, session);
      } else if (action === 'histories') {
        await this.handleHistoriesAction(req, res, token, session);
      } else if (action === 'history_detail') {
        await this.handleHistoryDetailAction(req, res, token, session);
      } else if (action === 'log_history_detail') {
        await this.handleLogHistoryDetailAction(req, res);
      } else if (action === 'replay_spin') {
        await this.handleReplaySpinAction(req, res, token, session);
      } else {
        res.status(400).json({
          success: false,
          message: 'Invalid action',
          error: { code: 1006, message: `Action '${action}' is not supported` }
        });
      }

    } catch (error) {
      console.error('❌ Game action error:', error);
      res.status(500).json({
        success: false,
        message: 'Internal server error',
        error: { code: 9999, message: 'Internal server error' }
      });
    }
  };

  /**
   * Handle session action
   */
  private async handleSessionAction(req: Request, res: Response, token: string, session?: any): Promise<void> {
    try {
      // Use passed session or find player session by UUID token
      let playerSession = session;
      if (!playerSession) {
        playerSession = await this.fortuneAceSuperScatterService.getPlayerBySessionId(token);
      }

      if (!playerSession) {
        res.status(404).json({
          success: false,
          message: 'Session load fail',
          error: { code: 1002, message: 'Session not found' }
        });
        return;
      }

      // Note: Balance has already been synced in gameAction method


      // Load game configuration
      const gameConfig = await GameConfigService.getInstance().getGameConfig();
      const sessionData = playerSession.session_data;

      // Prepare translate object (Portuguese)
      const translate = {
        history: {
          normal_spin: 'Rotação normal',
          round_num: 'Redonda ',
          round_num_total: 'Redonda %s/%s',
          free_spin_total: 'Giro Grátis ',
          win_multiplier: 'Multiplicador de ganhos',
          no_win_combine: 'Sem combinação vencedora',
          of_a_kind: 'iguais',
          way_s: 'sentido(s)',
          round_title: 'Ronda',
          Game_History: 'Histórico do jogo',
          Today: 'Hoje',
          Last_7_days: 'Últimos 7 dias',
          Custom: 'Personalizado',
          Time: 'Tempo',
          Transaction: 'Transação',
          Bet: 'Aposta',
          Profit: 'Lucro',
          Records: 'Registos',
          Load_more: 'Muat lebih banyak',
          Balance: 'Saldo',
          Bet_Size: 'Aposta',
          Bet_Level: 'Nível de aposta',
          Payout: 'Pagamento',
          Calc_payout: 'Aposta  x Nível de aposta x Valores de pagamento dos símbolos x Multiplicador'
        },
        error_message: {
          Insufficient_balance: 'Saldo insufficiente. Tente alterar o Valor da Aposta.',
          Error_Code: 'Código de erro'
        }
      };

      // Prepare session data response
      const sessionDataResponse = {
        currency_prefix: sessionData.currency_prefix || gameConfig.currency_prefix,
        currency_suffix: sessionData.currency_suffix || gameConfig.currency_suffix,
        currency_thousand: sessionData.currency_thousand || gameConfig.currency_thousand,
        currency_decimal: sessionData.currency_decimal || gameConfig.currency_decimal,
        bet_size: sessionData.bet_size,
        bet_level: sessionData.bet_level,
        level_list: gameConfig.level_list,
        size_list: gameConfig.size_list,
        base_bet: sessionData.base_bet,
        buy_feature: gameConfig.feature_price,
        max_buy_feature: gameConfig.max_buy_feature
      };

      // Prepare final response data
      const responseData = {
        win_amount: sessionData.total_win.toFixed(2),
        credit: playerSession.credit.toFixed(2),
        freespin_win: parseFloat(sessionData.freespin_win.toFixed(2)),
        user_name: playerSession.user_name,
        bet_amount: sessionData.bet_size,
        credit_line: sessionData.bet_level,
        free_num: sessionData.free_num,
        total_multi: sessionData.total_multi,
        session_data: sessionDataResponse,
        freespin_require: gameConfig.freespin_require,
        multiply_step: gameConfig.multiply_step,
        level_list: gameConfig.level_list,
        bet_level_list: gameConfig.level_list,
        bet_size_list: gameConfig.size_list,
        num_line: sessionData.base_bet,
        buy_feature: gameConfig.feature_price,
        buy_max: gameConfig.max_buy_feature,
        currency_prefix: sessionData.currency_prefix || gameConfig.currency_prefix,
        currency_suffix: sessionData.currency_suffix || gameConfig.currency_suffix,
        currency_thousand: sessionData.currency_thousand || gameConfig.currency_thousand,
        currency_decimal: sessionData.currency_decimal || gameConfig.currency_decimal,
        feature_symbol: 0,
        free_amount: 0,
        free_multi: 0,
        free_total: 0,
        icon_data: [],
        line_num: sessionData.base_bet,
        multiple_list: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
        multipy: 0,
        total_way: 0,
        translate: translate
      };

      res.status(200).json({
        success: true,
        message: 'Launch game success',
        data: responseData
      });

    } catch (error) {
      console.error('❌ Session action error:', error);
      res.status(500).json({
        success: false,
        message: 'Session load fail',
        error: { code: 9999, message: 'Failed to load session' }
      });
    }
  }

  /**
   * Handle icons action - Load payout.json data
   */
  private async handleIconsAction(req: Request, res: Response, token: string, session?: any): Promise<void> {
    try {
      // Use passed session or find player session by UUID token
      let playerSession = session;
      if (!playerSession) {
        playerSession = await this.fortuneAceSuperScatterService.getPlayerBySessionId(token);
      }

      if (!playerSession) {
        res.status(404).json({
          success: false,
          message: 'Session load fail',
          error: { code: 1002, message: 'Session not found' }
        });
        return;
      }

      // Load payout data (equivalent to $gameData in PHP)
      const gameData = await this.fortuneAceSuperScatterService.getPayoutData();

      if (!gameData) {
        res.status(500).json({
          success: false,
          message: 'Load icons fail',
          error: { code: 9999, message: 'Failed to load payout data' }
        });
        return;
      }

      res.status(200).json({
        success: true,
        message: 'Launch game success',
        data: gameData
      });

    } catch (error) {
      console.error('❌ Icons action error:', error);
      res.status(500).json({
        success: false,
        message: 'Load icons fail',
        error: { code: 9999, message: 'Failed to load icons' }
      });
    }
  }

  /**
   * Handle spin action - Full Fortune Ace Super Scatter Spin Logic
   */
  private async handleSpinAction(req: Request, res: Response, token: string, session?: any): Promise<void> {
    const spinStartTime = Date.now();
    const fs = require('fs');

    const logToFile = (message: string) => {
      const timestamp = new Date().toISOString();
      const logMessage = `${timestamp} - ${message}\n`;
      console.log(message); // Also log to console
      try {
        fs.appendFileSync('spin-timing.log', logMessage);
      } catch (e) {
        // Ignore file write errors
      }
    };

    logToFile('🚀 [SPIN-TIMER] Starting spin action');

    let gameRoundId = this.generateTransactionId();

    // Get dynamic values instead of hardcoding
    const gameCode = process.env.GAME_CODE || 'FORTUNE_ACE_SUPER_SCATTER';
    const gameId = gameRoundId;
    const userId = session?.id_num || 0;
    const baseTransactionId = `${gameCode}_${gameId}_${userId}_${Date.now()}`;

    let transaction = baseTransactionId;

    // Declare variables needed in outer catch block
    let checkDemo = false;
    let deductTransactionId = '';
    let player: any = null;
    let totalBet = 0;
    let transactionBonus = ''; // Initialize transactionBonus variable

    try {
      // Parse request parameters
      const betSize = Number(req.body.betSize) || 0;
      const betLevel = Number(req.body.betLevel) || 0;

      const parseTime = Date.now();
      logToFile(`⏱️ [SPIN-TIMER] Parse parameters: ${parseTime - spinStartTime}ms`);

      // Validate bet parameters
      const betValidation = ValidationService.validateBetParameters(betSize, betLevel);
      if (!betValidation.isValid) {
        res.status(400).json({
          success: false,
          message: betValidation.error?.message || 'Invalid bet parameters',
          error: betValidation.error
        });
        return;
      }

      const validationTime = Date.now();
      logToFile(`⏱️ [SPIN-TIMER] Bet validation: ${validationTime - parseTime}ms`);

      // ===== LOAD CONFIGURATION FILES =====
      const gameConfig = await this.gameConfigService.getGameConfig();
      const payoutData = await this.fortuneAceSuperScatterService.getPayoutData();
      const reelData = await this.fortuneAceSuperScatterService.getReelData();

      const configLoadTime = Date.now();
      logToFile(`⏱️ [SPIN-TIMER] Load config files: ${configLoadTime - validationTime}ms`);

      if (!gameConfig || !payoutData || !reelData) {
        res.status(500).json({
          success: false,
          message: 'Failed to load game configuration',
          error: { code: 9999, message: 'Game configuration files not found' }
        });
        return;
      }

      // Use passed session or load player session
      player = session;
      if (!player) {
        player = await this.fortuneAceSuperScatterService.getPlayerBySessionId(token);
      }

      if (!player) {
        res.status(404).json({
          success: false,
          message: 'Player session not found',
          error: { code: 1002, message: 'Invalid or expired session' }
        });
        return;
      }

      const playerLoadTime = Date.now();
      logToFile(`⏱️ [SPIN-TIMER] Load player session: ${playerLoadTime - configLoadTime}ms`);

      // Note: Balance has already been synced in gameAction method


      const sessionData = player.session_data;
      const credit = player.credit;

      // ===== CALCULATE BET AMOUNT =====
      const baseBet = sessionData.base_bet || 20;
      // PHP line 186: $freeMode = $sessionData->free_mode;
      let freeMode = sessionData.free_mode || false;
      // PHP line 195: $freeNum = $freeMode ? $sessionData->free_num : 0;
      let freeNum = freeMode ? (sessionData.free_num || 0) : 0;
      totalBet = freeMode ? 0 : betLevel * betSize * baseBet;

      // Initialize session variables theo PHP logic
      let dropFreeSpin = freeMode ? (sessionData.drop_freespin || 0) : 0;
      let totalFreeSpin = sessionData.total_freespin || 0;
      // PHP line 196: $freeWinTotal = $freeMode ? $sessionData->freespin_win : 0;
      let freeWinTotal = freeMode ? (sessionData.freespin_win || 0) : 0;

      // Declare variables that will be used across scopes
      let totalWinAmount = 0;
      let totalWinMulti = 0;
      let winSuperScatter = 0;
      let checkSuperScatter = false;
      let freeNumDrop = 0;
      let resSpecialArr: any = {};
      let freeSpinMore = 0;

      let checkRTP = process.env.CHECK_RTP?.toLowerCase() === 'true' ? true : false;
      checkDemo = session.isDemo ? true : false;
      // checkDemo = true;

      // Check sufficient funds
      if (credit < totalBet) {
        res.status(400).json({
          success: false,
          message: 'Insufficient funds',
          error: { code: 1003, message: 'Not enough credit for this bet' }
        });
        return;
      }

      // Calculate new credit (but don't update yet, wait for remote deduct)
      const newCredit = credit - totalBet;
      const oldCredit = newCredit; // PHP: $creditOld = $credit (BEFORE deduction)

      const deductCreditTime = Date.now();
      logToFile(`⏱️ [SPIN-TIMER] Calculate deduct: ${deductCreditTime - playerLoadTime}ms`);

      // Call remote wallet to deduct bet amount (only if not free mode)
      if (!checkDemo && totalBet > 0) {
        try {
          // deductTransactionId = this.remoteWalletService.generateTransactionId('bet', player.user_name);
          deductTransactionId = transaction;
          const deductResponse = await this.remoteWalletService.deduct(player.user_name, totalBet, deductTransactionId);
          console.log('Deduct response:', deductResponse);
          if (!deductResponse.success) {
            // Remote deduct failed - return error
            res.status(400).json({
              success: false,
              message: 'Bet placement failed',
              error: {
                code: deductResponse.error_code || 1010,
                message: deductResponse.error || 'Failed to deduct bet amount'
              }
            });
            return;
          }

          // Update RTP bet tracking after successful deduct
          await this.rtpService.recordBet({
            playerId: player._id.toString(),
            betAmount: totalBet,
            rtpValue: player.current_rtp
          });
          let remoteWalletTime = Date.now();
          logToFile(`⏱️ [SPIN-TIMER] Remote wallet deduct + Local update + RTP bet: ${remoteWalletTime - deductCreditTime}ms`);
        } catch (error) {
          console.error(`❌ [GAME-FLOW] Deduct error:`, error);
          res.status(500).json({
            success: false,
            message: 'Bet placement failed',
            error: { code: 9999, message: 'Remote wallet communication failed' }
          });
          return;
        }
      }


      // Remote deduct success, now update local credit
      await this.fortuneAceSuperScatterService.updatePlayerCredit(player.uuid, newCredit);

      let remoteWalletTime = Date.now();
      logToFile(`⏱️ [SPIN-TIMER] Total deduct flow: ${remoteWalletTime - deductCreditTime}ms`);

      // Declare variables that will be used in response generation
      let winResult: any = {
        activeIcons: [],
        activeLines: [],
        countScatter: 0,
        totalMulti: 1,
        reelOnScreenNew: [],
        winTotalMulti: 0,
        totalResult: '',
        winSymbol: [],
        dropNormal: 0
      };
      let finalCredit: number = newCredit;
      let symbolFreeSpin: string = sessionData.symbol_freespin || '';
      let spinLogData: any = {};
      let spinLog: any = null; // Declare spinLog to store across scopes
      let resultJsonArray: any[] = []; // Declare in outer scope for use in both if/else blocks and responseData
      let allDropResults: any[] = []; // Declare in outer scope for winSymbolRep

      if (!checkRTP) {
        // ===== PHASE 1: REEL INITIALIZATION =====
        const reelTotalArr = this.initializeReels(reelData, gameConfig, freeMode, baseBet);

        const reelInitTime = Date.now();
        logToFile(`⏱️ [SPIN-TIMER] Reel initialization: ${reelInitTime - remoteWalletTime}ms`);

        // ===== PHASE 2: POSITION SELECTION =====
        const posArr = this.selectReelPositions(reelTotalArr);

        const positionSelectTime = Date.now();
        logToFile(`⏱️ [SPIN-TIMER] Position selection: ${positionSelectTime - reelInitTime}ms`);

        // ===== PHASE 3: SCREEN DISPLAY GENERATION =====
        let reelOnScreen = this.generateScreenDisplay(reelTotalArr, posArr, gameConfig.symbol_on_reel);

        const screenGenTime = Date.now();
        logToFile(`⏱️ [SPIN-TIMER] Screen generation: ${screenGenTime - positionSelectTime}ms`);

        const freespinLogicTime = Date.now();
        logToFile(`⏱️ [SPIN-TIMER] Freespin logic: ${freespinLogicTime - screenGenTime}ms`);

        // ===== PHASE 4: WIN DETECTION & SYMBOL REPLACEMENT LOOP =====
        // Implement symbol replacement mechanism like PHP (NOT cascading/dropping)
        let isContinueDrop = true;
        let slide = 0; // Counter for replacement iterations
        const multiList = (gameConfig as any).multi_list || [1, 2, 3, 5];

        // Adjust multiList for free mode (double values)
        const adjustedMultiList = freeMode
          ? multiList.map((value: number) => value * 2)
          : multiList;

        // allDropResults already declared in outer scope (line ~694)
        // totalWinAmount and totalWinMulti already declared in outer scope (line ~601-602)
        const initialReelOnScreen = JSON.parse(JSON.stringify(reelOnScreen)); // Save initial state for result_json
        let finalReelOnScreen = JSON.parse(JSON.stringify(reelOnScreen)); // Deep clone finalReelOnScreen = [['symbol_n_6:1:0', 'symbol_n_5:1:0', 'symbol_n_8:1:0', 'symbol_n_3:1:0', 'symbol_n_1:1:0'], ['symbol_n_1:1:0', 'symbol_n_7:1:0', 'symbol_n_8:1:0', 'symbol_n_6:1:0', 'symbol_n_5:1:0'], ['symbol_n_8:1:0', 'symbol_s_2:1:0', 'symbol_n_4:1:2', 'symbol_n_0:1:0', 'symbol_n_8:1:0'], ['symbol_n_7:1:0', 'symbol_n_5:1:0', 'symbol_n_6:1:0', 'symbol_n_7:1:0', 'symbol_n_7:1:0'], ['symbol_n_7:1:0', 'symbol_n_0:1:0', 'symbol_n_8:1:0', 'symbol_n_5:1:0', 'symbol_n_7:1:0']];

        // finalReelOnScreen = [['symbol_n_6:1:0', 'symbol_n_5:1:0', 'symbol_n_8:1:0', 'symbol_n_3:1:0', 'symbol_n_1:1:0'], ['symbol_n_1:1:0', 'symbol_n_7:1:0', 'symbol_n_8:1:0', 'symbol_n_6:1:0', 'symbol_n_4:1:0'], ['symbol_n_0:1:0', 'symbol_s_2:1:0', 'symbol_n_7:1:2', 'symbol_n_0:1:0', 'symbol_n_8:1:0'], ['symbol_n_7:1:0', 'symbol_n_5:1:0', 'symbol_n_6:1:0', 'symbol_n_7:1:0', 'symbol_n_7:1:0'], ['symbol_n_7:1:0', 'symbol_n_0:1:0', 'symbol_n_8:1:0', 'symbol_n_5:1:0', 'symbol_n_7:1:0']];
        // if (!freeMode) {
        //   finalReelOnScreen = [['symbol_n_6:1:0', 'symbol_n_5:1:0', 'symbol_s_0:1:0', 'symbol_n_3:1:0', 'symbol_n_1:1:0'], ['symbol_s_0:1:0', 'symbol_n_7:1:0', 'symbol_n_8:1:0', 'symbol_n_6:1:0', 'symbol_n_5:1:0'], ['symbol_n_8:1:0', 'symbol_s_2:1:0', 'symbol_n_4:1:2', 'symbol_n_0:1:0', 'symbol_n_8:1:0'], ['symbol_n_7:1:0', 'symbol_n_5:1:0', 'symbol_n_6:1:0', 'symbol_n_7:1:0', 'symbol_n_7:1:0'], ['symbol_n_7:1:0', 'symbol_n_0:1:0', 'symbol_n_8:1:0', 'symbol_n_5:1:0', 'symbol_n_7:1:0']];
        // }
        // console.log("finalReelOnScreen before loop", finalReelOnScreen);

        // Main replacement loop - like PHP's while($isContinueDrop)
        while (isContinueDrop) {
          // ===== FREE MODE SPECIAL LOGIC (PHP lines 404-415) =====
          // In free mode, change middle reel (index 2) symbols to frame "2"
          if (freeMode) {
            for (let i = 0; i < finalReelOnScreen.length; i++) {
              for (let j = 0; j < finalReelOnScreen[i].length; j++) {
                if (i === 2) { // Middle reel
                  const currentSymbol = finalReelOnScreen[i][j];

                  // Skip scatter, wild and super_scatter symbols
                  const superScatterSymbol = (gameConfig as any).super_scatter_symbol || 'symbol_s_2:1:0';
                  if (currentSymbol !== gameConfig.scatter_symbol &&
                    currentSymbol !== gameConfig.wild_symbol &&
                    currentSymbol !== superScatterSymbol) {
                    // Change frame to "2" (will expand to wilds)
                    // Format: symbol_name:weight:frame
                    const parts = currentSymbol.split(":");
                    if (parts.length >= 3) {
                      // Keep symbol name and weight, change frame to 2
                      finalReelOnScreen[i][j] = `${parts[0]}:${parts[1]}:2`;
                    } else if (parts.length === 1) {
                      // If no format, add default weight:frame
                      finalReelOnScreen[i][j] = `${parts[0]}:1:2`;
                    }
                  }
                }
              }
            }
          }

          // Calculate current multiplier based on slide count
          const valueMulti = slide > adjustedMultiList.length - 1 ? adjustedMultiList.length - 1 : slide;
          const currentMulti = adjustedMultiList[valueMulti];

          // Detect wins in current state
          const currentWinResult = this.processWinDetection(
            finalReelOnScreen,
            gameConfig,
            payoutData,
            betLevel,
            betSize,
            currentMulti
          );

          if (currentWinResult.hasWin) {
            // Has win - replace winning symbols and continue
            totalWinAmount += currentWinResult.winTotal;
            totalWinMulti += currentWinResult.winTotalMulti;

            // Store this iteration result
            allDropResults.push({
              slide: slide,
              multiplier: currentMulti,
              winTotal: currentWinResult.winTotal,
              winTotalMulti: currentWinResult.winTotalMulti,
              dropJson: currentWinResult.dropJson,
              position: currentWinResult.position,
              reelState: JSON.parse(JSON.stringify(finalReelOnScreen)),
              countScatter: currentWinResult.countScatter,
              winSymbol: currentWinResult.winSymbol,
              activeIcons: currentWinResult.activeIcons,
              activeLines: currentWinResult.activeLines,
              reelOnScreenNew: currentWinResult.reelOnScreenNew,
              symbolWin: currentWinResult.symbolWin,
              ways: currentWinResult.ways || 0,
              countColumn: currentWinResult.countColumn || 0
            });

            // ===== SYMBOL REPLACEMENT LOGIC (like PHP lines 620-670) =====
            // Replace winning symbols based on their frame type
            const symbolWinArray = currentWinResult.symbolWin || [];
            const checkPosition: any[] = [];

            for (let i = 0; i < symbolWinArray.length; i++) {
              const positions = symbolWinArray[i].position || [];

              for (let r = 0; r < positions.length; r++) {
                const currentRow = positions[r].row;
                const currentCol = positions[r].column;
                const weightSymbolReel = symbolWinArray[i].weight?.[r] || 1;
                const weightFram = symbolWinArray[i].fram?.[r] || 0;

                // Check if position already processed
                const checkArrayPosition = checkPosition.some(
                  pos => pos.row === currentRow && pos.column === currentCol
                );

                if (!checkArrayPosition && finalReelOnScreen[currentRow]?.[currentCol]) {
                  const symbolChange = finalReelOnScreen[currentRow][currentCol];

                  if (symbolChange && symbolChange !== "_blank") {
                    const arrSymbols = symbolChange.split(":");
                    const weightSymbol = arrSymbols[arrSymbols.length - 2];

                    // Handle different frame types
                    if (weightFram == 0) {
                      // Frame 0: Replace with random symbol
                      for (let e = weightSymbolReel; e > 0; e--) {
                        const randScatter = Math.floor(Math.random() * 100);

                        if (randScatter < 2) {
                          // 2% chance to become scatter
                          finalReelOnScreen[currentRow][currentCol - (weightSymbolReel - e)] = gameConfig.scatter_symbol;
                        } else {
                          // Random symbol
                          let fram = 0;
                          // 5% chance to get fram=2 for middle reels (not first or last)
                          if (currentRow !== 0 && currentRow !== 4) {
                            const randGold = Math.floor(Math.random() * 100);
                            fram = randGold < 5 ? 2 : 0;
                          }

                          const rand = Math.floor(Math.random() * payoutData.length);
                          const symbolChangeName = payoutData[rand].name;
                          finalReelOnScreen[currentRow][currentCol] = `${symbolChangeName}:${weightSymbol}:${fram}`;
                        }
                      }
                    } else if (weightFram == 1) {
                      // Frame 1: Reserved - do nothing (commented out in PHP)
                      // Could implement special logic here if needed
                    } else if (weightFram == 2) {
                      // Frame 2: Expand to wild symbols
                      for (let e = 0; e < weightSymbol; e++) {
                        finalReelOnScreen[currentRow][currentCol - e] = gameConfig.wild_symbol;
                      }
                    }
                  }
                }

                checkPosition.push({ row: currentRow, column: currentCol });
              }
            }

            slide++;
            // Continue loop to check for new wins after replacement
            isContinueDrop = true;
          } else {
            // No win - stop loop immediately without adding to allDropResults
            // The final state will be handled in buildExtendedResult for no-win case
            isContinueDrop = false;
            slide++;
          }

          // Safety limit to prevent infinite loops
          if (slide > 20) {
            console.warn('⚠️ Replacement iteration limit reached, breaking loop');
            isContinueDrop = false;
          }
        }

        // ===== COUNT SCATTER FROM FINAL REEL (PHP lines 1056-1069) =====
        // Must be done BEFORE creating winResult
        let countScatter = 0;
        let countSuperScatter = 0;
        const scatterSymbol = gameConfig.scatter_symbol || 'symbol_s_2';
        const superScatterSymbol = (gameConfig as any).super_scatter_symbol || 'symbol_s_2:1:0';
        const numberSkip = 1; // Skip first position in first and last reels (PHP logic)

        for (let i = 0; i < finalReelOnScreen.length; i++) {
          const numberCheck = (i === 0 || i === finalReelOnScreen.length - 1) ? numberSkip : numberSkip - 1;
          for (let j = numberCheck; j < finalReelOnScreen[i].length; j++) {
            const symbol = finalReelOnScreen[i][j];

            // Extract base symbol name (remove :weight:frame suffix)
            const baseName = symbol.split(':')[0];

            // Check for normal scatter (PHP line 1060)
            if (baseName === scatterSymbol || symbol === scatterSymbol) {
              countScatter++;
            }

            // Check for super scatter (PHP line 1063)
            if (symbol === superScatterSymbol) {
              countSuperScatter++;
              countScatter++; // Super scatter also counts as normal scatter
              checkSuperScatter = true;
            }
          }
        }

        // Use the last (or only) win result as the main result
        const lastDrop = allDropResults.length > 0 ? allDropResults[allDropResults.length - 1] : null;

        winResult = lastDrop
          ? {
            winTotal: totalWinAmount,
            winTotalMulti: totalWinMulti,
            hasWin: true,
            totalMulti: lastDrop.multiplier,
            countScatter: countScatter, // Use countScatter from finalReelOnScreen (not from iteration)
            reelOnScreenNew: lastDrop.reelOnScreenNew || [],
            activeIcons: lastDrop.activeIcons || [],
            activeLines: lastDrop.activeLines || [],
            dropNormal: allDropResults.length,
            winSymbol: lastDrop.winSymbol || [],
            position: lastDrop.position || [],
            dropJson: lastDrop.dropJson || [],
            totalResult: this.buildTotalResult(allDropResults, payoutData, finalReelOnScreen),
            extendedResult: this.buildExtendedResult(allDropResults, finalReelOnScreen, slide),
            ways: lastDrop.dropJson?.[0]?.ways || 0
          }
          : {
            // No win case - use initial reel state
            winTotal: 0,
            winTotalMulti: 0,
            hasWin: false,
            totalMulti: 1,
            countScatter: countScatter, // Use countScatter from finalReelOnScreen
            reelOnScreenNew: finalReelOnScreen,
            activeIcons: [],
            activeLines: [],
            dropNormal: 0,
            winSymbol: [],
            position: [],
            dropJson: [],
            totalResult: this.buildTotalResult([], payoutData, finalReelOnScreen),
            extendedResult: this.buildExtendedResult([], finalReelOnScreen, slide),
            ways: 0
          };

        const winDetectionTime = Date.now();
        logToFile(`⏱️ [SPIN-TIMER] Win detection & replacement (${slide} iterations): ${winDetectionTime - freespinLogicTime}ms`);


        const settleTime = Date.now();
        logToFile(`⏱️ [SPIN-TIMER] Remote wallet settle + RTP update: ${settleTime - winDetectionTime}ms`);

        // ===== PHASE 4.5: SUPER SCATTER BONUS & FREESPIN COUNTER - Theo PHP chính xác =====
        const freeRequire = gameConfig.freespin_require || 3;
        const miniAward = gameConfig.minimum_award || 10;
        freeSpinMore = gameConfig.freespin_more || 2; // Use outer scope variable

        // Calculate Super Scatter Bonus (PHP lines 1056-1081)
        winSuperScatter = 0; // Use outer scope variable
        // checkSuperScatter already set above when counting scatter
        const winArrSuperScatter = (gameConfig as any).win_super_scatter || [0, 50, 500, 5000, 100000];

        // countScatter and countSuperScatter already counted above (before winResult)

        // Calculate super scatter win bonus (PHP lines 1075-1078)
        if (countScatter >= freeRequire && countSuperScatter < winArrSuperScatter.length) {
          winSuperScatter = winArrSuperScatter[countSuperScatter] * totalBet;
        }

        // Add super scatter bonus to total win
        const winTotalBeforeBonus = totalWinAmount * betLevel * betSize;
        const winTotalMultiBeforeBonus = totalWinMulti;
        totalWinAmount = (winTotalBeforeBonus + winSuperScatter) / (betLevel * betSize); // Adjust back to base
        totalWinMulti = winTotalMultiBeforeBonus + winSuperScatter;

        // Calculate free spin awards (PHP lines 1089-1102)
        freeNumDrop = countScatter >= freeRequire  // Use countScatter from finalReelOnScreen
          ? miniAward + (countScatter - freeRequire) * freeSpinMore
          : 0;

        if (!freeMode) {
          // Normal mode - theo PHP logic
          if (countScatter >= freeRequire) {
            totalFreeSpin = miniAward + (countScatter - freeRequire) * freeSpinMore;
          } else {
            totalFreeSpin = 0;
          }
        } else {
          // Free spin mode - theo PHP logic
          if (countScatter >= freeRequire) {
            totalFreeSpin = totalFreeSpin + miniAward + (countScatter - freeRequire) * freeSpinMore;
          }
          freeWinTotal = freeWinTotal + totalWinMulti;
        }

        // ===== PHASE 6: DATABASE & SESSION UPDATES =====

        // Update drop counts theo PHP logic
        if (freeMode) {
          dropFreeSpin = dropFreeSpin + winResult.dropNormal;
          // freeWinTotal already accumulated in line 998 (PHP line 1102)
        }

        // Calculate final credit: newCredit (after deduct) + win amount
        // In freespin: totalBet = 0, so newCredit = credit
        // In normal: newCredit = credit - totalBet
        finalCredit = newCredit + totalWinMulti;

        // Remote deduct success, now update local credit
        await this.fortuneAceSuperScatterService.updatePlayerCredit(player.uuid, finalCredit);

        // const transaction = this.generateTransactionId();
        const currentTime = new Date();

        // Create result_special_arr like PHP (lines 1103-1106)
        resSpecialArr = {
          check_super_scatter: checkSuperScatter ? 1 : 0,
          win_super_scatter: winSuperScatter
        };

        // Calculate profit like PHP (line 1111)
        const totalbetSlide = freeMode ? 0 : totalBet;
        const profit = winResult.dropNormal != 0 ? 0 : 0 - totalbetSlide;

        // Build result_json array using new method (reassign to outer scope variable)
        resultJsonArray = this.buildResultJson(
          allDropResults,
          finalReelOnScreen,
          initialReelOnScreen,
          totalBet,
          finalCredit,
          freeMode,
          gameRoundId,
          betSize,
          betLevel,
          freeNum,
          currentTime,
          totalWinMulti,
          totalWinAmount,
          dropFreeSpin,
          winResult.countScatter,
          totalFreeSpin,
          freeSpinMore,
          resSpecialArr,
          newCredit
        );

        // Keep spinLogData for backwards compatibility but it's now redundant
        const spinLogData = resultJsonArray[resultJsonArray.length - 1];

        // ===== SAVE SPIN LOG TO DATABASE =====
        const spinLogsData = {
          parent_id: sessionData.parent_id || '0',
          credit: finalCredit,
          total_bet: parseFloat(totalBet.toFixed(2)).toString(),
          win_amount: parseFloat(totalWinAmount.toFixed(2)).toString(),
          win_multi: parseFloat(totalWinMulti.toFixed(2)).toString(),
          result: winResult.totalResult,
          result_json: resultJsonArray,
          total_multi: winResult.totalMulti,
          transaction: gameRoundId,
          player_id: token
        };

        spinLog = new FortuneAceSuperScatterSpinLogs(spinLogsData);
        await spinLog.save();

        // ===== PHASE 7: FREE SPIN MANAGEMENT - Theo PHP chính xác =====
        let parentId = freeMode ? sessionData.parent_id || '0' : '0';
        if (!freeMode) {
          // Normal mode - theo PHP
          if (countScatter >= freeRequire) {
            freeNum = miniAward + (countScatter - freeRequire) * freeSpinMore; // PHP line 1186
            sessionData.freespin_win = totalWinMulti; // PHP line 1188: use totalWinMulti, not winResult
            freeMode = true; // Theo PHP: $freeMode = true;

            // Get real UUID from the latest spin log
            parentId = spinLog.uuid;
            sessionData.parent_id = parentId;
            sessionData.free_mode = true; // Cập nhật session
            freeWinTotal = totalWinMulti; // PHP line 1194

          }
        } else {
          // Free spin mode - theo PHP
          freeNum = freeNum - 1; // PHP line 1197: $freeNum = $freeNum - 1

          // Update the freespin record with drop_freespin
          const dropFreeSpinLast = await FortuneAceSuperScatterSpinLogs.findOne({ uuid: parentId });
          transactionBonus = dropFreeSpinLast?.transaction || '';
          if (dropFreeSpinLast && dropFreeSpinLast.result_json) {
            const resultJsonLast = dropFreeSpinLast.result_json;
            const countLastResult = resultJsonLast.length - 1;
            if (resultJsonLast[countLastResult]) {
              resultJsonLast[countLastResult]['drop_freespin'] = dropFreeSpin;
              resultJsonLast[countLastResult]['freespin_win'] = freeWinTotal; // PHP line 1205
              dropFreeSpinLast.result_json = resultJsonLast;
              await dropFreeSpinLast.save();
            }
          }

          // Retrigger logic - PHP line 1208-1210
          if (countScatter >= freeRequire) {
            freeNum = freeNum + miniAward + (countScatter - freeRequire) * freeSpinMore;
          }

          if (!freeNum) { // end freespin - theo PHP: if (!$freeNum)
            freeNum = 0; // PHP line 1214
            freeMode = false; // PHP line 1215
            sessionData.parent_id = '0';
            sessionData.free_mode = false; // Reset free mode
            // Note: PHP có comment các dòng khác nhưng không thực thi
          }
        }

        // Update session data - theo PHP logic
        sessionData.drop_freespin = dropFreeSpin;
        sessionData.total_freespin = totalFreeSpin;
        sessionData.bet_amount = totalBet;
        sessionData.total_win = winResult.winTotalMulti;
        sessionData.free_num = freeNum;
        sessionData.free_mode = freeMode;
        sessionData.freespin_win = freeWinTotal;
        sessionData.total_multi = winResult.totalMulti;
        sessionData.bet_size = betSize;
        sessionData.bet_level = betLevel;
      } else {

      }

      // Track timing for logic not covered above 
      const settleTime = Date.now();

      const gameLogicTime = Date.now();
      logToFile(`⏱️ [SPIN-TIMER] Game logic processing: ${gameLogicTime - settleTime}ms`);

      // ===== RESPONSE GENERATION =====
      const pull = {
        ActiveIcons: winResult.activeIcons,
        ActiveLines: winResult.activeLines,
        CountScatter: winResult.countScatter,
        DropLine: 0,
        DropLineData: [],
        FreeSpin: freeNum, // Sử dụng freeNum đã được cập nhật
        HasJackpot: false,
        HasNewSpawn: true,
        HasPlaceHolder: false,
        HasScatter: winResult.countScatter >= (gameConfig.freespin_require || 3),
        LastMultiply: winResult.totalMulti,
        MultipleList: [],
        MultiplyCount: 0,
        MultipyScatter: 0,
        SlotIcons: winResult.reelOnScreenNew,
        WildColumIcon: 0,
        WildFixedIcons: [],
        WinAmount: parseFloat(winResult.winTotalMulti.toFixed(2)),
        WinOnDrop: parseFloat(winResult.winTotalMulti.toFixed(2)),
        WinHolding: false,
        TotalWay: 0,
        FeatureResult: [],
        expand_field: { feature_symbol: symbolFreeSpin },
        WinLogs: [
          `[BET] betLevel: ${betLevel}, betSize: ${betSize}, baseBet: ${baseBet} => ${totalBet}`,
          ...(winResult.winSymbol.map((win: any) =>
            `[WIN] line ${win.line}: ${win.count}[${win.name}] payout: ${win.win} x ${betLevel} x ${betSize} => ${(win.win * betLevel * betSize).toFixed(2)}`
          ))
        ]
      };

      // Call remote wallet to settle amount for every spin (win or no win)
      let settleTransactionId: string = '';

      // settleTransactionId = this.remoteWalletService.generateTransactionId('win', player.user_name);
      settleTransactionId = transaction;
      // Create result object according to SEAMLESS-REMOTE-WALET.md documentation
      const gameResult = {
        gameRoundId: gameRoundId,
        multiplier: winResult.totalMulti,
        winLines: winResult.winSymbol.map((w: any) => w.line),
        symbols: winResult.winSymbol.map((w: any) => w.name)
      };

      if (!checkDemo) {
        // CRITICAL FIX: In freespin, must AWAIT settle to ensure remote wallet is updated
        // before next spin syncs balance. Otherwise credit will be reset.
        if (freeMode) {
          // FREESPIN: Await settle synchronously to update remote wallet immediately
          // Always call settle even if win = 0 to keep remote wallet in sync
          try {
            console.log(`🔄 [FREESPIN-SETTLE] Awaiting settle for ${totalWinMulti} to remote wallet...`);
            await this.remoteWalletService.settle(player.user_name, totalWinMulti, settleTransactionId, gameResult);
            console.log(`✅ [FREESPIN-SETTLE] Settle complete, remote wallet updated`);
            
            // Update RTP after successful settle
            await this.rtpService.updateRTP({
              playerId: player._id.toString(),
              betAmount: totalBet,
              winAmount: totalWinMulti,
              rtpValue: player.current_rtp
            });
            console.log(`✅ [FREESPIN-RTP] RTP updated`);
          } catch (error) {
            console.error(`❌ [FREESPIN-SETTLE] Failed to settle:`, error);
            // Continue anyway, local DB is already updated
          }

          // Additionally, award bonus in freespin mode (only if win > 0)
          if (totalWinMulti > 0) {
            const bonusAmount = totalWinMulti * 0.1; // 10% bonus

            this.queueService.addJob('bonus_award', {
              username: player.user_name,
              bonusAmount: bonusAmount,
              transactionId: transactionBonus,
              gameResult: {
                ...gameResult,
                bonus_type: 'spin_bonus',
                trigger: 'spin_completed'
              },
              gameId: process.env.GAME_CODE || 'FORTUNE_ACE_SUPER_SCATTER'
            }, {
              maxAttempts: 3,
              delay: 1000
            }).then(jobId => {
              console.log(`🎁 [GAME-FLOW] Queued bonus_award job: ${jobId}`);
            }).catch(err => {
              console.error(`❌ [GAME-FLOW] Failed to queue bonus:`, err);
            });
          }
        } else {
          // NORMAL MODE: Queue settle in background (async) for better performance
          this.queueService.addJob('settle_and_rtp', {
            username: player.user_name,
            winAmount: totalWinMulti,
            transactionId: settleTransactionId,
            gameResult,
            playerId: player._id.toString(),
            betAmount: totalBet,
            rtpValue: player.current_rtp
          }, {
            maxAttempts: 3,
            delay: 0 // Process immediately in background
          }).then(jobId => {
            console.log(`📋 [GAME-FLOW] Queued settle_and_rtp job: ${jobId}`);
          }).catch(err => {
            console.error(`❌ [GAME-FLOW] Failed to queue settle:`, err);
          });
        }
      }

      await this.fortuneAceSuperScatterService.updatePlayerSession(player.uuid, {
        credit: finalCredit,
        session_data: sessionData
      });

      const sessionUpdateTime = Date.now();
      logToFile(`⏱️ [SPIN-TIMER] Update player session: ${sessionUpdateTime - gameLogicTime}ms`);

      // Build winSymbolRep array like PHP (line 973)
      const winSymbolRep: any[] = [];
      for (let i = 0; i < allDropResults.length; i++) {
        const drop = allDropResults[i];
        winSymbolRep.push({
          win_total_multi: parseFloat((drop.winTotalMulti || 0).toFixed(2)),
          win_total: parseFloat((drop.winTotal || 0).toFixed(2))
        });
      }

      const responseData = {
        pull: pull,
        result: winResult.extendedResult,
        total_result_rep: winResult.extendedResult,
        win_amount: totalWinMulti.toFixed(2), // PHP returns string format (line 1291)
        win_multi: totalWinMulti.toFixed(2), // PHP returns string format (line 1292)
        bet_amount: totalBet.toFixed(2), // PHP returns string format (line 1293)
        credit: finalCredit.toFixed(2), // PHP returns string format (line 1294)
        credit_old: oldCredit.toFixed(2),
        freemode: freeMode, // Sử dụng freeMode đã được cập nhật
        num_line: baseBet,
        free_mode: freeMode, // Sử dụng freeMode đã được cập nhật
        freespin_win: freeWinTotal.toFixed(2), // PHP line 1297: use $freeWinTotal (not sessionData)
        free_num: sessionData.free_num, // PHP line 1299: use $sessionData->free_num
        total_multi: winResult.totalMulti,
        free_more: 0,
        freespin_require: gameConfig.freespin_require || 3,
        multiply_step: gameConfig.multiply_step || [],
        freespin_more: freeSpinMore,
        count_scatter: winResult.countScatter,
        drop_freespin: sessionData.drop_freespin || 0,
        drop_normal: winResult.dropNormal,
        freenum_drop: freeNumDrop,
        result_json: resultJsonArray,
        win_symbol_rep: winSymbolRep, // PHP line 1309
        count_symbol_multi: 0, // PHP line 1310
        total_freespin: totalFreeSpin, // PHP line 1311
        win_symbol_rep_net: winResult.extendedResult, // PHP line 1312 (same as result)
        check_bonus_wild: false, // PHP line 1313
        check_bonus_multi: false, // PHP line 1314
        free_spin: 1,
        feature_symbol: symbolFreeSpin,
        result_special_arr: resSpecialArr
      };

      const responseGenTime = Date.now();
      logToFile(`⏱️ [SPIN-TIMER] Response generation: ${responseGenTime - sessionUpdateTime}ms`);

      // Update spin log with response data
      if (spinLog) {
        spinLog.response_data = responseData;
        await spinLog.save();
        console.log('✅ [SPIN-LOG] Updated spin log with response_data');
      }

      res.status(200).json({
        success: true,
        message: 'Spin game success',
        data: responseData
      });

      const totalSpinTime = Date.now();
      logToFile(`🎯 [SPIN-TIMER] TOTAL SPIN TIME: ${totalSpinTime - spinStartTime}ms`);
      logToFile('🏁 [SPIN-TIMER] Spin completed');
      logToFile('==========================================');

    } catch (error) {
      console.error('❌ Fortune Ace Super Scatter Spin error:', error);

      // Queue cancel if deduct was successful but unexpected error occurred
      if (!checkDemo && deductTransactionId) {
        this.queueService.addJob('cancel_transaction', {
          username: player.user_name,
          amount: totalBet,
          transactionId: deductTransactionId
        }, {
          maxAttempts: 3,
          delay: 0
        }).catch(err => console.error(`❌ Failed to queue cancel:`, err));
      }

      res.status(500).json({
        success: false,
        message: 'Spin action failed',
        error: { code: 9999, message: 'Internal server error during spin' }
      });
    }
  }

  // ===== HELPER METHODS FOR SPIN LOGIC =====

  /**
   * Generate random transaction ID
   */
  private generateTransactionId(): string {
    return crypto.randomBytes(9).toString('hex');
  }

  /**
   * Phase 1: Initialize reels from reel.json with weight logic
   */
  private initializeReels(reelData: any[], gameConfig: any, freeMode: boolean, baseBet: number): string[][] {
    const reelTotalArr: string[][] = [];
    const useScaterInFreeSpin = true; // PHP: $useScaterInFreeSpin = true

    for (let c = 0; c < reelData.length; c++) {
      const reelItem: string[] = [];

      for (let i = 0; i < reelData[c].payout.length; i++) {
        const weight = reelData[c].payout[i].weight;
        const symbolName = reelData[c].payout[i].symbol;

        const isScatterAppear = symbolName === gameConfig.scatter_symbol;

        // Process each symbol according to its weight
        for (let j = 0; j < weight; j++) {
          if (isScatterAppear) {
            // Scatter symbol logic
            if (!freeMode || (useScaterInFreeSpin && freeMode)) {
              if (baseBet > 20) {
                // Double scatter for high bets (add 2 times)
                for (let r = 0; r < 2; r++) {
                  reelItem.push(symbolName);
                }
              } else {
                reelItem.push(symbolName);
              }
            }
          } else {
            // Other symbols
            if (freeMode) {
              // In free mode: skip super_scatter_symbol
              if (symbolName !== gameConfig.super_scatter_symbol) {
                reelItem.push(symbolName);
              }
            } else {
              // In normal mode: skip skip_symbol
              if (symbolName !== gameConfig.skip_symbol) {
                reelItem.push(symbolName);
              }
            }
          }
        }
      }

      // Shuffle reel items
      this.shuffleArray(reelItem);
      reelTotalArr.push(reelItem);
    }

    return reelTotalArr;
  }

  /**
   * Phase 2: Select random positions for each reel
   */
  private selectReelPositions(reelTotalArr: string[][]): number[] {
    const posArr: number[] = [];

    for (let c = 0; c < reelTotalArr.length; c++) {
      const countArr = reelTotalArr[c].length;
      const currIndex = Math.floor(Math.random() * countArr);
      posArr.push(currIndex);
    }

    return posArr;
  }

  /**
   * Phase 3: Generate screen display from positions
   */
  private generateScreenDisplay(reelTotalArr: string[][], posArr: number[], symbolOnReel: number): string[][] {
    const reelOnScreen: string[][] = [];

    for (let c = 0; c < reelTotalArr.length; c++) {
      const countArr = reelTotalArr[c].length;
      const reelItems: string[] = [];
      const currIndex = posArr[c];

      for (let i = currIndex; i < currIndex + symbolOnReel; i++) {
        if (i > countArr - 1) {
          const j = i - countArr;
          reelItems.push(reelTotalArr[c][j]);
        } else {
          reelItems.push(reelTotalArr[c][i]);
        }
      }

      reelOnScreen.push(reelItems);
    }

    return reelOnScreen;
  }

  /**
   * Handle free spin screen logic
   */
  /**
   * Phase 4: Process win detection with all sub-phases
   */
  /**
   * Build result_json array from all drop results
   * Matching PHP $spinLogsSession array structure
   */
  private buildResultJson(
    allDropResults: any[],
    finalReelOnScreen: string[][],
    initialReelOnScreen: string[][],
    totalBet: number,
    finalCredit: number,
    freeMode: boolean,
    gameRoundId: string,
    betSize: number,
    betLevel: number,
    freeNum: number,
    currentTime: Date,
    totalWinMulti: number,
    totalWinAmount: number,
    dropFreeSpin: number,
    countScatter: number,
    totalFreeSpin: number,
    freeSpinMore: number,
    resSpecialArr: any,
    newCredit: number
  ): any[] {
    const resultJson: any[] = [];

    // Calculate accumulated credit for each drop (PHP: $credit = $credit + $winTotalMultiDrop)
    let accumulatedCredit = newCredit; // Start with credit after deduct

    // Add each drop iteration (PHP lines 989-1012)
    for (let i = 0; i < allDropResults.length; i++) {
      const drop = allDropResults[i];
      const totalbetSlide = i === 0 && !freeMode ? totalBet : 0;

      // PHP: $winTotalMultiDrop = $totalMulti != 0 ? $winDrop * $totalMulti : $winDrop;
      const winTotalMultiDrop = drop.winTotalMulti || 0;

      // PHP: $credit = $credit + $winTotalMultiDrop;
      accumulatedCredit = accumulatedCredit + winTotalMultiDrop;

      // PHP: $profit = $winTotalMultiDrop - $totalbetSlide;
      const profit = winTotalMultiDrop - totalbetSlide;

      resultJson.push({
        new_reel: drop.reelState || initialReelOnScreen,
        win_drop: drop.dropJson || [],
        last_reel: drop.reelOnScreenNew || drop.reelState || initialReelOnScreen,
        win_total: parseFloat((drop.winTotal || 0).toFixed(2)),
        win_multi: parseFloat((drop.winTotal * drop.multiplier || 0).toFixed(2)), // PHP: $totalWinJson * $totalMulti
        ways: drop.ways || 0,
        count_column: drop.countColumn || 0,
        drop_position: drop.position || [],
        credit_drop: parseFloat(accumulatedCredit.toFixed(2)), // PHP: credit tích lũy
        total_multi: drop.multiplier || 1,
        profit: parseFloat(profit.toFixed(2)),
        count_symbol_multi: 0,
        symbol_win: drop.dropJson || [],
        multi_arr: [],
        spin_title: '',
        total_freespin: totalFreeSpin,
        count_scatter: 0, // PHP hard-coded 0 for iterations (line 1008)
        bet_amount: parseFloat(totalbetSlide.toFixed(2)),
        win_amount: 0 // PHP hard-coded 0 for iterations (line 1009)
      });
    }

    // Add final state (PHP lines 1108-1142)
    const totalbetSlide = allDropResults.length === 0 && !freeMode ? totalBet : 0;
    const profit = allDropResults.length > 0 ? 0 : 0 - totalbetSlide;

    resultJson.push({
      new_reel: finalReelOnScreen,
      win_drop: [],
      last_reel: finalReelOnScreen,
      win_total: parseFloat(totalWinAmount.toFixed(2)),
      win_multi: parseFloat(totalWinMulti.toFixed(2)),
      multiply: allDropResults.length > 0 ? allDropResults[allDropResults.length - 1].multiplier : 1,
      transaction: gameRoundId,
      bet_amount: parseFloat(totalbetSlide.toFixed(2)),
      credit: parseFloat(finalCredit.toFixed(2)),
      profit: parseFloat(profit.toFixed(2)),
      free_num: freeNum,
      spin_date: currentTime.toISOString().split('T')[0],
      spin_hour: currentTime.toTimeString().split(' ')[0],
      bet_size: betSize,
      bet_level: betLevel,
      free_spin: freeMode,
      drop_position: [],
      count_scatter: countScatter,
      total_freespin: totalFreeSpin,
      freespin_more: freeSpinMore,
      drop_freespin: dropFreeSpin,
      drop_normal: allDropResults.length,
      credit_drop: parseFloat(finalCredit.toFixed(2)),
      total_multi: allDropResults.length > 0 ? allDropResults[allDropResults.length - 1].multiplier : 1,
      freespin_win: 0, // Will be updated later if in free mode
      freespin_require: 3,
      count_symbol_multi: 0,
      symbol_win: [],
      multi_arr: [],
      spin_title: '',
      result_special_arr: resSpecialArr
    });

    return resultJson;
  }

  /**
   * Extract symbol data from reel state (names, lengths, frames)
   */
  private extractSymbolData(reelOnScreen: string[][]): { reelFlat: string[], symbolLength: string[], symbolFram: string[] } {
    const reelFlat: string[] = [];
    const symbolLength: string[] = [];
    const symbolFram: string[] = [];

    for (let r = 0; r < reelOnScreen.length; r++) {
      for (let c = reelOnScreen[0].length - 1; c >= 0; c--) {
        if (reelOnScreen[r][c].indexOf(":") !== -1) {
          const arrExplode = reelOnScreen[r][c].split(":");
          reelFlat.push(arrExplode[0]);
          symbolLength.push(arrExplode[1] || "1");
          symbolFram.push(arrExplode[2] || "0");
        } else {
          reelFlat.push(reelOnScreen[r][c]);
          symbolLength.push("1");
          symbolFram.push("0");
        }
      }
    }

    return { reelFlat, symbolLength, symbolFram };
  }

  /**
   * Build extended result string (resultNewVer format) with 13 fields
   * PHP lines 950-952: Full format with slide, reel, lengths, frames, wins, etc.
   */
  private buildExtendedResult(allDropResults: any[], finalReelOnScreen: string[][], slide: number): string {
    const resultParts: string[] = [];

    // Build result for each drop iteration
    for (let i = 0; i < allDropResults.length; i++) {
      const dropResult = allDropResults[i];
      const reelState = dropResult.reelState || [];
      const multiplier = dropResult.multiplier || 1;
      const symbolWinArray = dropResult.symbolWin || [];
      const dropJson = dropResult.dropJson || [];

      // 1. dataIndex = "slide/-d-"
      const dataIndex = `${i}/-d-`;

      // 2-4. Flatten reel state and extract symbol names, lengths, frames
      const reelFlat: string[] = [];
      const symbolLength: string[] = [];
      const symbolFram: string[] = [];

      for (let r = 0; r < reelState.length; r++) {
        for (let c = reelState[0].length - 1; c >= 0; c--) {
          if (reelState[r][c].indexOf(":") !== -1) {
            const arrExplode = reelState[r][c].split(":");
            reelFlat.push(arrExplode[0]);
            symbolLength.push(arrExplode[1] || "1");
            symbolFram.push(arrExplode[2] || "0");
          } else {
            reelFlat.push(reelState[r][c]);
            symbolLength.push("1");
            symbolFram.push("0");
          }
        }
      }

      const implodeReelOnScreen = reelFlat.join("|");
      const implodeSymbolLength = symbolLength.join("|");
      const implodeSymbolFram = symbolFram.join("|");

      // 5-6. Win amounts arrays
      const winResultNewVer: string[] = [];
      const winResultTotalNewVer: string[] = [];
      const symbolNameNewVer: string[] = [];
      const positionIndexLinesNewVer: string[] = [];

      for (const win of dropJson) {
        // PHP uses integer format for win amounts (no decimals)
        winResultNewVer.push(Math.round(win.win_total || 0).toString());
        winResultTotalNewVer.push(Math.round(win.win_multi || 0).toString());
        symbolNameNewVer.push(win.name || "");

        // Position indices joined with ":"
        const positions = win.position || [];
        positionIndexLinesNewVer.push(positions.join(":"));
      }

      // 7. totalMulti
      const totalMulti = multiplier;

      // 8. totalIndexLinesNewVer = count of winning symbols
      const totalIndexLinesNewVer = dropJson.length;

      // 9. IndexLinesNewVer (empty in PHP)
      const IndexLinesNewVer = "";

      // 12-13. reelOpen and totalPositionSymbolChange
      const reelOpen = 0;
      const totalPositionSymbolChange = "";

      // Build the result string with 13 fields
      resultParts.push(
        `${dataIndex};${implodeReelOnScreen};${implodeSymbolLength};${implodeSymbolFram};${winResultNewVer.join("|")};${winResultTotalNewVer.join("|")};${totalMulti};${totalIndexLinesNewVer};${IndexLinesNewVer};${symbolNameNewVer.join("|")};${positionIndexLinesNewVer.join("|")};${reelOpen};${totalPositionSymbolChange}#`
      );
    }

    // Always add final state after last iteration (matching PHP logic lines 1027-1032)
    // This represents the reel state after replacement check
    if (allDropResults.length > 0 || slide > 0) {
      // Use allDropResults.length as the final iteration index
      // because it represents the state AFTER all wins have been processed
      const finalSlide = allDropResults.length;

      // Get multiList from gameConfig
      const multiList = [1, 2, 3, 5]; // Default, should match the one used in main loop
      const finalMultiplier = multiList[Math.min(finalSlide, multiList.length - 1)];

      const dataIndex = `${finalSlide}/-d-`;

      const reelFlat: string[] = [];
      const symbolLength: string[] = [];
      const symbolFram: string[] = [];

      for (let r = 0; r < finalReelOnScreen.length; r++) {
        for (let c = finalReelOnScreen[0].length - 1; c >= 0; c--) {
          if (finalReelOnScreen[r][c].indexOf(":") !== -1) {
            const arrExplode = finalReelOnScreen[r][c].split(":");
            reelFlat.push(arrExplode[0]);
            symbolLength.push(arrExplode[1] || "1");
            symbolFram.push(arrExplode[2] || "0");
          } else {
            reelFlat.push(finalReelOnScreen[r][c]);
            symbolLength.push("1");
            symbolFram.push("0");
          }
        }
      }

      const implodeReelOnScreen = reelFlat.join("|");
      const implodeSymbolLength = symbolLength.join("|");
      const implodeSymbolFram = symbolFram.join("|");

      // Final state: no win data, no # at end (PHP line 1032)
      // Format: dataIndex;reelSymbols;lengths;frames;winResult;winResultTotal;multiplier;winCount;indexLines;symbolNames;positions;reelOpen;positionChange
      resultParts.push(
        `${dataIndex};${implodeReelOnScreen};${implodeSymbolLength};${implodeSymbolFram};;;${finalMultiplier};0;;;;0;`
      );
    }

    // Replace "-d-" placeholder with actual slide count at the end
    const finalResult = resultParts.join('').replace(/-d-/g, slide.toString());
    return finalResult;
  }

  /**
   * Build total result string from all cascade drops (simple format)
   * Format similar to PHP: reelState;dropPosition;multiplier;winTotal;winTotalMulti#...
   * PHP line 1157: $totalResult = $spinResult . $lastReelOnScreen;
   */
  private buildTotalResult(allDropResults: any[], payoutData: any[], finalReelOnScreen: string[][]): string {
    if (allDropResults.length === 0) {
      // No wins - return empty result with final reel state
      const reelFlat: string[] = [];
      for (let r = 0; r < finalReelOnScreen.length; r++) {
        for (let c = finalReelOnScreen[0].length - 1; c >= 0; c--) {
          if (finalReelOnScreen[r][c].indexOf(":") !== -1) {
            const arrExplode = finalReelOnScreen[r][c].split(":");
            reelFlat.push(arrExplode[0]);
          } else {
            reelFlat.push(finalReelOnScreen[r][c]);
          }
        }
      }
      const implodeReel = reelFlat.join("|");
      return `${implodeReel};;;0.00;0.00`;
    }

    // Build result string for each drop iteration (hasWin iterations)
    const resultParts: string[] = [];

    for (const dropResult of allDropResults) {
      const reelState = dropResult.reelState || [];
      const position = dropResult.position || [];
      const multiplier = dropResult.multiplier || 1;
      const winTotal = dropResult.winTotal || 0;
      const winTotalMulti = dropResult.winTotalMulti || 0;

      // Flatten reel state
      const reelFlat: string[] = [];
      for (let r = 0; r < reelState.length; r++) {
        for (let c = reelState[0].length - 1; c >= 0; c--) {
          if (reelState[r][c].indexOf(":") !== -1) {
            const arrExplode = reelState[r][c].split(":");
            reelFlat.push(arrExplode[0]);
          } else {
            reelFlat.push(reelState[r][c]);
          }
        }
      }

      const implodeReel = reelFlat.join("|");
      const dropPosition = position.join("|");

      resultParts.push(
        `${implodeReel};${dropPosition};${multiplier};${winTotal.toFixed(2)};${winTotalMulti.toFixed(2)}#`
      );
    }

    // Add lastReelOnScreen at the end (PHP line 1157)
    const lastReelFlat: string[] = [];
    for (let r = 0; r < finalReelOnScreen.length; r++) {
      for (let c = finalReelOnScreen[0].length - 1; c >= 0; c--) {
        if (finalReelOnScreen[r][c].indexOf(":") !== -1) {
          const arrExplode = finalReelOnScreen[r][c].split(":");
          lastReelFlat.push(arrExplode[0]);
        } else {
          lastReelFlat.push(finalReelOnScreen[r][c]);
        }
      }
    }
    const lastReelOnScreen = lastReelFlat.join("|");

    return resultParts.join('') + lastReelOnScreen;
  }

  /**
   * Process Win Detection using "Ways to Win" mechanism
   * Based on PHP GameController logic (lines 403-1042)
   */
  private processWinDetection(reelOnScreen: string[][], gameConfig: any, payoutData: any[], betLevel: number, betSize: number, totalMulti: number = 1): any {
    const valueReelStart = 0; // Starting reel index
    const numberSkip = 1; // Number of positions to skip at start

    // Flatten reelOnScreen for processing (bottom to top, left to right)
    const reelOnScreenNew: string[] = [];
    const reelOnScreenNewReel: string[] = [];
    const symbolLength: string[] = [];
    const symbolFram: string[] = [];

    for (let r = 0; r < reelOnScreen.length; r++) {
      for (let c = reelOnScreen[0].length - 1; c >= 0; c--) {
        reelOnScreenNew.push(reelOnScreen[r][c]);

        if (reelOnScreen[r][c].indexOf(":") !== -1) {
          const arrExplode = reelOnScreen[r][c].split(":");
          reelOnScreenNewReel.push(arrExplode[0]);
          symbolLength.push(arrExplode[1]);
          symbolFram.push(arrExplode[2]);
        } else {
          reelOnScreenNewReel.push(reelOnScreen[r][c]);
        }
      }
    }

    const implodeReelOnScreen = reelOnScreenNewReel.join("|");
    const implodeSymbolLength = symbolLength.join("|");
    const implodeSymbolFram = symbolFram.join("|");
    const reelOnScreenReel = JSON.parse(JSON.stringify(reelOnScreen)); // Deep clone

    // ##################################### Step 4.1: Scan starting reel
    const symbolReeStart: any[] = [];
    const reelStart = reelOnScreen[valueReelStart];

    // If wild symbol exists in starting reel, initialize all possible symbols
    if (reelStart.includes(gameConfig.wild_symbol)) {
      for (let d = 0; d < payoutData.length; d++) {
        symbolReeStart.push({
          continue: true,
          win: 0,
          name: payoutData[d].name,
          count: 0,
          position: [],
          count_column: [{ count: 0, column: 0 }],
          weight: [],
          fram: []
        });
      }
    }

    // Process wild symbols in starting reel
    for (let i = 0; i < reelStart.length; i++) {
      if (reelStart[i] === gameConfig.wild_symbol) {
        for (let d = 0; d < symbolReeStart.length; d++) {
          symbolReeStart[d].count++;
          symbolReeStart[d].count_column[0].count++;
          symbolReeStart[d].position.push({ row: 0, column: i });
        }
      }
    }

    // Process regular symbols in starting reel (skip first position)
    for (let i = numberSkip; i < reelStart.length; i++) {
      const arrSymbols = reelStart[i].split(":");
      const nameSymbol = arrSymbols[0];
      const weightSymbol = arrSymbols[arrSymbols.length - 2];
      const framSymbol = arrSymbols[arrSymbols.length - 1];
      let isFound = false;

      if (reelStart[i] !== "_blank" && reelStart[i] !== gameConfig.wild_symbol) {
        // Check if symbol already exists in symbolReeStart
        for (let j = 0; j < symbolReeStart.length; j++) {
          if (symbolReeStart[j].name === nameSymbol) {
            symbolReeStart[j].count_column[0].count++;
            symbolReeStart[j].count++;
            symbolReeStart[j].position.push({ row: 0, column: i });
            symbolReeStart[j].weight.push(weightSymbol);
            symbolReeStart[j].fram.push(framSymbol);
            isFound = true;
            break;
          }
        }

        // Add new symbol if not found
        if (!isFound) {
          symbolReeStart.push({
            continue: true,
            win: 0,
            name: nameSymbol,
            count: 1,
            position: [{ row: 0, column: i }],
            count_column: [{ count: 1, column: 0 }],
            weight: [weightSymbol],
            fram: [framSymbol]
          });
        }
      }
    }

    // ##################################### Step 4.2: Scan symbols on remaining reels
    for (let i = 0; i < symbolReeStart.length; i++) {
      for (let c = valueReelStart + 1; c < reelOnScreen.length; c++) {
        if (symbolReeStart[i].continue) {
          let count = 0;
          let isContinue = false;
          const numberCheck = c === reelOnScreen.length - 1 ? 1 : 0;

          for (let r = numberCheck; r < reelOnScreen[0].length; r++) {
            if (reelOnScreen[c][r] !== "_blank") {
              const arrSymbols = reelOnScreen[c][r].split(":");
              const weightSymbol = arrSymbols[arrSymbols.length - 2];
              const framSymbol = arrSymbols[arrSymbols.length - 1];
              const symbolName = arrSymbols[arrSymbols.length - 3];

              // Check if symbol matches or is wild
              if (
                reelOnScreen[c][r].indexOf(symbolReeStart[i].name) !== -1 ||
                symbolName === gameConfig.wild_symbol ||
                reelOnScreen[c][r] === gameConfig.wild_symbol ||
                reelOnScreen[c][r] === gameConfig.wild_scatter
              ) {
                symbolReeStart[i].count++;
                symbolReeStart[i].position.push({ row: c, column: r });
                symbolReeStart[i].weight.push(weightSymbol);
                symbolReeStart[i].fram.push(framSymbol);
                isContinue = true;
                count++;
              }
            }
          }

          symbolReeStart[i].continue = isContinue;

          if (count > 0) {
            symbolReeStart[i].count_column.push({ count: count, column: c });
          }
        } else {
          break;
        }
      }
    }

    // ##################################### Step 4.4: Count winning symbols
    const symbolWin: any[] = [];
    let hasWin = false;
    const checkPosition: any[] = [];
    let winTotal = 0;

    for (let i = 0; i < symbolReeStart.length; i++) {
      let win = 1;
      let ways = 1;

      for (let j = 0; j < payoutData.length; j++) {
        if (payoutData[j].name === symbolReeStart[i].name) {
          // Require at least 3 consecutive columns to win
          if (symbolReeStart[i].count_column.length > 2) {
            // Calculate ways by multiplying symbol count in each column
            for (let d = 0; d < symbolReeStart[i].count_column.length; d++) {
              ways = ways * symbolReeStart[i].count_column[d].count;
              win = win * symbolReeStart[i].count_column[d].count;
            }

            // Process each winning position
            for (let r = 0; r < symbolReeStart[i].position.length; r++) {
              const currentRow = symbolReeStart[i].position[r].row;
              const currentCol = symbolReeStart[i].position[r].column;
              const weightSymbolReel = symbolReeStart[i].weight[r];
              const weightFram = symbolReeStart[i].fram[r];

              const checkArrayPosition = checkPosition.some(
                pos => pos.row === currentRow && pos.column === currentCol
              );

              if (!checkArrayPosition) {
                // Handle symbol replacement logic here if needed
                // This part handles the dropping/cascading mechanism
                // For now we just mark the position as checked
              }

              checkPosition.push(symbolReeStart[i].position[r]);
            }

            const countColumn = symbolReeStart[i].count_column.length;

            // Find payout multiplier
            let payout = 0;
            for (let c = 0; c < payoutData[j].payout.length; c++) {
              if (countColumn === payoutData[j].payout[c].required) {
                payout = payoutData[j].payout[c].pay;
                win = win * payout;
                winTotal = winTotal + win;
                break;
              }
            }

            symbolWin.push({
              ways: ways,
              count_column_symbol: countColumn,
              name: symbolReeStart[i].name,
              win: win,
              position: symbolReeStart[i].position,
              count_column: symbolReeStart[i].count_column,
              payout: payout,
              weight: symbolReeStart[i].weight,  // Add weight info
              fram: symbolReeStart[i].fram       // Add fram info
            });

            hasWin = true;
          }
          break;
        }
      }
    }

    // ##################################### Step 4.6: Create result strings and drop JSON
    const dropJson: any[] = [];
    const position: number[] = [];
    const winSymbol: any[] = [];
    let dropNormal = 0;

    if (hasWin) {
      dropNormal++;
      totalMulti = totalMulti === 0 ? 1 : totalMulti;

      for (let i = 0; i < symbolWin.length; i++) {
        const positionJson: number[] = [];

        // Calculate position indices
        for (let j = 0; j < symbolWin[i].position.length; j++) {
          const row = symbolWin[i].position[j].row;
          const col = symbolWin[i].position[j].column;

          if (row === 8) {
            positionJson.push(col + row * 4 + 1);
          } else {
            const posIndex = row * reelOnScreen[0].length + (reelOnScreen[0].length - col) - 1;
            positionJson.push(posIndex);
          }
        }

        const winSymbolJson = parseFloat((symbolWin[i].win * betLevel * betSize).toFixed(2));
        const winMultiJson = parseFloat((winSymbolJson * totalMulti).toFixed(2));

        dropJson.push({
          position: positionJson,
          name: symbolWin[i].name,
          win: winSymbolJson,
          ways: symbolWin[i].ways,
          count_column: symbolWin[i].count_column_symbol,
          win_total: winSymbolJson,
          total_multi: totalMulti,
          win_multi: winMultiJson,
          payout: symbolWin[i].payout
        });

        winSymbol.push({
          position: positionJson,
          name: symbolWin[i].name,
          win: symbolWin[i].win,
          count: symbolWin[i].position.length
        });

        // Collect all unique positions
        for (const pos of positionJson) {
          if (!position.includes(pos)) {
            position.push(pos);
          }
        }
      }

      position.sort((a, b) => a - b);
    }

    // Count scatter symbols
    let countScatter = 0;
    for (let i = 0; i < reelOnScreenNew.length; i++) {
      if (reelOnScreenNew[i] === gameConfig.scatter_symbol) {
        countScatter++;
      }
    }

    const winTotalCalculated = winTotal * betLevel * betSize;
    const winTotalMulti = winTotalCalculated * totalMulti;

    // Create totalResult string similar to PHP format
    // Format: reelOnScreen;dropPosition;totalMulti;winResult;totalWinResult
    const dropPosition = position.join("|");
    const winResult = winSymbol.map(w =>
      `${w.name};${(w.win * betLevel * betSize * totalMulti).toFixed(2)}`
    ).join("|");

    const totalResult = hasWin
      ? `${implodeReelOnScreen};${dropPosition};${totalMulti};${winTotalCalculated.toFixed(2)};${winTotalMulti.toFixed(2)}#`
      : `${implodeReelOnScreen};;;0.00;0.00`;

    return {
      hasWin,
      winTotal: winTotalCalculated,
      winTotalMulti,
      totalMulti,
      dropNormal,
      dropJson,
      activeIcons: position,
      activeLines: dropJson,
      position,
      winSymbol,
      countScatter,
      reelOnScreenNew: reelOnScreenNewReel,
      implodeReelOnScreen,
      implodeSymbolLength,
      implodeSymbolFram,
      symbolWin,
      ways: symbolWin.length > 0 ? symbolWin[0].ways : 0,
      totalResult
    };
  }

  /**
   * Utility: Shuffle array in place
   */
  private shuffleArray<T>(array: T[]): void {
    for (let i = array.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [array[i], array[j]] = [array[j], array[i]];
    }
  }

  /**
   * Launch game endpoint - Enhanced with dual format support
   */
  public launchGame = async (req: Request, res: Response): Promise<void> => {
    try {
      // 1. API Key Authentication
      const authResult = AuthenticationService.validateApiKey(req);
      if (!authResult.success) {
        res.status(401).json({
          error: authResult.error
        });
        return;
      }

      const clientIp = req.ip || 'unknown';
      const userAgent = req.get('User-Agent') || 'unknown';

      // Parse request parameters (New format only - according to documentation)
      const username: string = req.body.username;
      const currency: string = req.body.currency || 'USD';
      const language: string = req.body.language || 'en';
      const device: string = req.body.device || 'web';
      const isDemoMode: boolean = req.body.mode === 'demo' || req.body.isDemo === true;
      const initialBalance: number = Number(req.body.balance) || (isDemoMode ? 10000 : 0);

      // Simplified RTP handling - just use default RTP for new players
      let rtpSetting = null;
      if (req.body.betSetting) {
        try {
          rtpSetting = JSON.parse(req.body.betSetting);
          // For new players, we use a simple default RTP approach
          // No complex validation needed
        } catch (e) {
          res.status(400).json({
            error: {
              code: 1007,
              message: 'Invalid bet setting format'
            }
          });
          return;
        }
      }

      // 2. Validate required fields
      const paramsValidation = ValidationService.validateLaunchGameParams(req.body);
      if (!paramsValidation.isValid) {
        res.status(400).json({
          error: paramsValidation.error
        });
        return;
      }

      // 3. Validate language, device, currency
      const validationResult = ValidationService.validateMultiple([
        () => ValidationService.validateLanguage(language),
        () => ValidationService.validateDevice(device),
        () => ValidationService.validateCurrency(currency),
        () => rtpSetting ? ValidationService.validateBetSetting(req.body.betSetting) : { isValid: true }
      ]);

      if (!validationResult.isValid) {
        res.status(400).json({
          error: validationResult.error
        });
        return;
      }

      // Find or create user using FortuneAceSuperScatterPlayer
      let user = await this.createOrFindPlayer({
        username,
        currency,
        language,
        device,
        userType: 'user',
        balance: initialBalance,
        isDemo: isDemoMode
      });

      // Update existing user details if needed
      if (user.language !== language || user.device !== device) {
        user.language = language;
        user.device = device;
        user.last_login = new Date();
        await user.save();
      }

      // Load currency settings from bet_setting.json
      const fs = require('fs');
      const path = require('path');
      let currencySettings = {
        prefix: '$',
        suffix: '',
        decimal: '.',
        thousand: ','
      };

      try {
        const betSettingPath = path.join(__dirname, '../../private/fortune_ace_super_scatter/bet_setting.json');
        const betSettingData = JSON.parse(fs.readFileSync(betSettingPath, 'utf8'));

        // Find currency settings by code
        const currencyConfig = betSettingData.find((item: any) => item.currency.code === currency.toUpperCase());
        if (currencyConfig) {
          currencySettings = {
            prefix: currencyConfig.currency.prefix,
            suffix: currencyConfig.currency.suffix,
            decimal: currencyConfig.currency.decimal,
            thousand: currencyConfig.currency.thousand
          };
          console.log(`💰 [LAUNCH] Found currency settings for ${currency}:`, currencySettings);
        } else {
          console.log(`⚠️ [LAUNCH] Currency ${currency} not found in bet_setting.json, using default USD settings`);
        }
      } catch (error) {
        console.error('❌ [LAUNCH] Failed to load currency settings:', error);
      }

      // Update session data with betSetting if provided
      if (rtpSetting) {
        console.log('🔧 [LAUNCH] Updating session data from betSetting:', rtpSetting);

        const minBet = rtpSetting.minBet ? Number(rtpSetting.minBet) : user.session_data.minBet || 0.10;
        const maxBet = rtpSetting.maxBet ? Number(rtpSetting.maxBet) : user.session_data.maxBet || 3000.00;
        const baseBet = rtpSetting.baseBet ? Number(rtpSetting.baseBet) : user.session_data.baseBet || 1.00;
        const rtp = rtpSetting.rtp ? Number(rtpSetting.rtp) : user.session_data.rtp || 0.97;
        const size_list = rtpSetting.betSizes ?
          rtpSetting.betSizes.map((size: any) => Number(size)) :
          user.session_data.size_list || [0.1, 0.5, 1, 2.5, 5, 10];

        user.session_data.minBet = minBet;
        user.session_data.maxBet = maxBet;
        user.session_data.baseBet = baseBet;
        user.session_data.rtp = rtp;
        user.session_data.size_list = size_list;

        console.log('✅ [LAUNCH] Updated session data:', { minBet, maxBet, baseBet, rtp, size_list });
      }

      // Always update currency settings in session_data
      user.session_data.currency_prefix = currencySettings.prefix;
      user.session_data.currency_suffix = currencySettings.suffix;
      user.session_data.currency_decimal = currencySettings.decimal;
      user.session_data.currency_thousand = currencySettings.thousand;
      console.log('💰 [LAUNCH] Updated currency settings in session_data:', currencySettings);

      // Calculate RTP value from betSetting or use provided rtp_value
      let rtpValue = 97; // default
      if (rtpSetting && rtpSetting.rtp) {
        const rtpInput = Number(rtpSetting.rtp);
        rtpValue = rtpInput <= 1 ? rtpInput * 100 : rtpInput; // Convert 0.9 -> 90
        console.log('🎯 [LAUNCH] RTP from betSetting:', rtpInput, '→', rtpValue + '%');
      } else if (req.body.rtp_value) {
        rtpValue = Number(req.body.rtp_value);
        console.log('🎯 [LAUNCH] RTP from rtp_value:', rtpValue);
      }

      // Update user's current RTP value and save both currency + RTP together
      user.current_rtp = rtpValue;

      // Mark nested object as modified for Mongoose to detect changes
      user.markModified('session_data');

      await user.save();
      console.log('✅ [LAUNCH] Currency settings and RTP saved to database');

      // Initialize RTP collection (create RTP record if needed)
      try {
        console.log('🔄 [LAUNCH] About to initialize RTP for player:', user._id, 'with rtpValue:', rtpValue);
        await this.rtpService.initializePlayerRTP({
          playerId: user._id.toString(),
          username: user.user_name,
          initialRtp: rtpValue,
          betSetting: rtpSetting, // Pass betSetting for rtpName generation
          operatorId: undefined
        });
        console.log('✅ [LAUNCH] RTP initialized for player');
      } catch (rtpError) {
        console.error('❌ [LAUNCH] Failed to initialize RTP:', rtpError);
        // Don't fail launch if RTP init fails
      }

      // Ensure user is not null at this point
      if (!user) {
        res.status(500).json({
          error: {
            code: 9999,
            message: 'Failed to create or find user'
          }
        });
        return;
      }

      // Generate JWT token
      const token = AuthenticationService.generateJwtToken({
        id: user._id,
        username: user.user_name,
        currency: user.currency,
        language: user.language,
        device: user.device || 'web',
        userType: user.userType,
        isDemoMode: isDemoMode
      });

      // Initialize game session
      const sessionId = crypto.randomUUID();
      const launchData: ILaunchGameData = {
        playerId: user._id.toString(),
        username: user.user_name,
        currency: user.currency,
        language: user.language,
        device: user.device || 'web',
        sessionId,
        balance: user.credit,
        isDemoMode,
        rtpValue: rtpValue,  // Truyền RTP value vào launch data
        clientIp,
        userAgent
      };

      console.log("language:", language, "device:", device, "currency:", currency, "isDemoMode:", isDemoMode);
      // Build game URL with user UUID as token
      const returnUrl = req.body.return ? `&return=${encodeURIComponent(req.body.return)}` : '';
      const gameUrl = `${process.env.FRONTEND_URL}${device}/${language}/${process.env.GAME_FOLDER}/index.html?token=${user.uuid}`;

      // Success response according to documentation format
      res.status(200).json({
        url: gameUrl,
        error: {
          code: 0,
          message: 'No Error'
        }
      });

    } catch (error) {
      console.error('❌ Launch game error:', error);
      res.status(500).json({
        error: {
          code: 9999,
          message: 'Internal server error'
        }
      });
    }
  };

  /**
   * Validate token endpoint
   */
  public validateToken = async (req: Request, res: Response): Promise<void> => {
    try {
      const { token } = req.body;

      if (!token) {
        res.status(400).json({
          success: false,
          error: { code: 1001, message: 'Token is required' }
        });
        return;
      }

      // Use AuthenticationService for token validation
      const authResult = AuthenticationService.validateJwtToken({ headers: { authorization: `Bearer ${token}` } } as Request);

      if (!authResult.success) {
        res.status(401).json({
          success: false,
          valid: false,
          error: authResult.error
        });
        return;
      }

      const user = await FortuneAceSuperScatterPlayer.findById(authResult.user.id);
      if (!user) {
        res.status(404).json({
          success: false,
          error: { code: 1002, message: 'User not found' }
        });
        return;
      }

      res.status(200).json({
        success: true,
        valid: true,
        userId: user._id,
        username: user.user_name,
        currency: user.currency,
        language: user.language,
        balance: user.credit
      });

    } catch (error) {
      console.error('❌ Token validation error:', error);
      res.status(401).json({
        success: false,
        valid: false,
        error: { code: 1001, message: 'Invalid or expired token' }
      });
    }
  };

  /**
   * Get balance endpoint
   */
  public getBalance = async (req: Request, res: Response): Promise<void> => {
    try {
      const authResult = AuthenticationService.validateJwtToken(req);
      if (!authResult.success) {
        res.status(401).json({
          success: false,
          error: authResult.error
        });
        return;
      }

      const user = await FortuneAceSuperScatterPlayer.findById(authResult.user.id);
      if (!user) {
        res.status(404).json({
          success: false,
          error: { code: 1002, message: 'User not found' }
        });
        return;
      }

      res.status(200).json({
        success: true,
        balance: user.credit,
        currency: user.currency
      });

    } catch (error) {
      console.error('❌ Get balance error:', error);
      res.status(500).json({
        success: false,
        error: { code: 9999, message: 'Failed to get balance' }
      });
    }
  };

  /**
   * Place bet endpoint
   */
  public placeBet = async (req: Request, res: Response): Promise<void> => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader?.startsWith('Bearer ')) {
        res.status(401).json({
          success: false,
          error: { code: 1006, message: 'Invalid authorization header' }
        });
        return;
      }

      const token = authHeader.substring(7);
      const decoded = jwt.verify(token, process.env.JWT_SECRET || 'default-secret-key') as any;
      const user = await FortuneAceSuperScatterPlayer.findById(decoded.id);

      if (!user) {
        res.status(404).json({
          success: false,
          error: { code: 1002, message: 'User not found' }
        });
        return;
      }

      const { amount } = req.body;
      const betAmount = Number(amount);

      if (betAmount <= 0 || user.credit < betAmount) {
        res.status(400).json({
          success: false,
          error: { code: 2001, message: 'Insufficient balance' }
        });
        return;
      }

      // Deduct bet amount
      user.credit -= betAmount;
      await user.save();

      res.status(200).json({
        success: true,
        betAmount: betAmount,
        newBalance: user.credit,
        currency: user.currency
      });

    } catch (error) {
      console.error('❌ Place bet error:', error);
      res.status(500).json({
        success: false,
        error: { code: 9999, message: 'Bet placement failed' }
      });
    }
  };

  /**
   * Pay win endpoint
   */
  public payWin = async (req: Request, res: Response): Promise<void> => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader?.startsWith('Bearer ')) {
        res.status(401).json({
          success: false,
          error: { code: 1006, message: 'Invalid authorization header' }
        });
        return;
      }

      const token = authHeader.substring(7);
      const decoded = jwt.verify(token, process.env.JWT_SECRET || 'default-secret-key') as any;
      const user = await FortuneAceSuperScatterPlayer.findById(decoded.id);

      if (!user) {
        res.status(404).json({
          success: false,
          error: { code: 1002, message: 'User not found' }
        });
        return;
      }

      const { amount } = req.body;
      const winAmount = Number(amount);

      if (winAmount > 0) {
        user.credit += winAmount;
        await user.save();

        res.status(200).json({
          success: true,
          winAmount: winAmount,
          newBalance: user.credit,
          currency: user.currency
        });
      } else {
        res.status(200).json({
          success: true,
          winAmount: 0,
          newBalance: user.credit,
          currency: user.currency
        });
      }

    } catch (error) {
      console.error('❌ Pay win error:', error);
      res.status(500).json({
        success: false,
        error: { code: 9999, message: 'Win payment failed' }
      });
    }
  };

  /**
   * Get queue statistics and status endpoint
   */
  public getQueueStats = async (req: Request, res: Response): Promise<void> => {
    try {
      const stats = this.queueService.getStats();

      res.status(200).json({
        success: true,
        message: 'Queue statistics retrieved successfully',
        data: {
          ...stats,
          uptime: process.uptime(),
          timestamp: new Date().toISOString()
        }
      });
    } catch (error) {
      console.error('❌ Get queue stats error:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to get queue statistics',
        error: { code: 9999, message: 'Internal server error' }
      });
    }
  };

  /**
   * Initialize queue service and start processing
   */
  public initializeQueue(): void {
    try {
      // Start queue processing when controller is initialized
      this.queueService.startProcessing();

      // Set up global error handlers for queue events
      this.queueService.on('job:completed', (jobId: string, result: any) => {
        console.log(`✅ [QUEUE-MONITOR] Job completed: ${jobId}`);
      });

      this.queueService.on('job:failed', (jobId: string, error: any) => {
        console.error(`❌ [QUEUE-MONITOR] Job failed permanently: ${jobId}`, error);
      });

      this.queueService.on('job:retry', (jobId: string, attempt: number, delay: number) => {
        console.warn(`⚠️ [QUEUE-MONITOR] Job retry scheduled: ${jobId} (attempt ${attempt}, delay ${delay}ms)`);
      });

      console.log('🚀 [QUEUE] Queue service initialized and started');
    } catch (error) {
      console.error('❌ [QUEUE] Failed to initialize queue service:', error);
    }
  }

  /**
   * Handle histories action - Following PHP logic exactly
   */
  private async handleHistoriesAction(req: Request, res: Response, token: string, session?: any): Promise<void> {
    try {
      // Use passed session or find player session by UUID token
      let playerSession = session;
      if (!playerSession) {
        playerSession = await this.fortuneAceSuperScatterService.getPlayerBySessionId(token);
      }

      if (!playerSession) {
        res.status(404).json({
          success: false,
          message: 'Session load fail',
          error: { code: 1002, message: 'Session not found' }
        });
        return;
      }

      // Load game configuration
      const gameConfig = await GameConfigService.getInstance().getGameConfig();

      // Search criteria - exact PHP logic
      const search = {
        parent_id: '0',
        player_id: token
      };

      // Calculate totals - following PHP: sum('total_bet') and sum('win_multi')
      const totalBetResult = await FortuneAceSuperScatterSpinLogs.aggregate([
        { $match: search },
        { $group: { _id: null, total: { $sum: { $toDouble: '$total_bet' } } } }
      ]);
      const totalBet = totalBetResult.length > 0 ? totalBetResult[0].total : 0;

      const totalWinResult = await FortuneAceSuperScatterSpinLogs.aggregate([
        { $match: search },
        { $group: { _id: null, total: { $sum: { $toDouble: '$win_multi' } } } }
      ]);
      const totalWin = totalWinResult.length > 0 ? totalWinResult[0].total : 0;

      const limit = 15;
      const freeRequire = gameConfig.freespin_require || 3;

      // Get paginated results - following PHP paginate() logic
      const page = parseInt(req.body.page) || 1;
      const skip = (page - 1) * limit;

      const spinLogs = await FortuneAceSuperScatterSpinLogs.find(search)
        .select('uuid credit total_bet win_amount win_multi created_at transaction result_json parent_id')
        .sort({ created_at: -1 })
        .skip(skip)
        .limit(limit);

      const totalCount = await FortuneAceSuperScatterSpinLogs.countDocuments(search);
      const totalPages = Math.ceil(totalCount / limit);

      const resData = [];
      const totalProfit = totalWin - totalBet;

      // Process results following PHP logic exactly
      for (let i = 0; i < spinLogs.length; i++) {
        const log = spinLogs[i];
        // PHP: date('H:i:s', strtotime($paginate[$i]['created_at']))
        const spinHour = new Date(log.created_at).toLocaleTimeString('en-GB', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false
        });

        const result = log.result_json;
        const numberDrop = result.length - 1;
        const lastResult = result[numberDrop] || {};
        const countScatter = lastResult.count_scatter || 0;
        // const dropNormal = lastResult.drop_normal || 0;
        const dropNormal = 0;
        const dropFreeSpin = lastResult.drop_freespin || 0;

        // PHP: $profit = $paginate[$i]['win_amount'] - $paginate[$i]['total_bet'];
        const profit = parseFloat(log.win_amount) - parseFloat(log.total_bet);

        resData.push({
          total_bet: parseFloat(parseFloat(log.total_bet).toFixed(2)),
          win_amount: parseFloat(parseFloat(log.win_amount).toFixed(2)),
          profit: parseFloat(profit.toFixed(2)),
          balance: parseFloat(parseFloat(log.credit.toString()).toFixed(2)),
          id: log.uuid,
          spin_date: new Date(log.created_at).toLocaleDateString('en-US', { month: '2-digit', day: '2-digit' }), // m/d format like PHP
          spin_hour: spinHour,
          transaction: log.transaction,
          count_sactter: countScatter,
          sactter_required: freeRequire,
          drop_normal: dropNormal,
          drop_freespin: dropFreeSpin,
          multipy: 0,
          credit_line: gameConfig.base_bet || 20,
          parent_id: log.parent_id
        });
      }

      // Following PHP response structure exactly
      const lastResult = {
        success: true,
        items: resData,
        displayTotal: spinLogs.length,
        totalRecord: totalCount,
        totalPage: totalPages,
        perPage: spinLogs.length,
        currentPage: page,
        totalBet: parseFloat(totalBet.toFixed(2)),
        totalWin: parseFloat(totalWin.toFixed(2)),
        totalProfit: parseFloat(totalProfit.toFixed(2)),
        currency_prefix: gameConfig.currency_prefix || ''
      };

      res.status(200).json({
        success: true,
        message: 'Load History',
        data: lastResult
      });

    } catch (error) {
      console.error('❌ Histories action error:', error);
      res.status(500).json({
        success: false,
        message: 'Session load fail',
        error: { code: 9999, message: 'Internal server error' }
      });
    }
  }  /**
   * Handle history_detail action - Following PHP logic exactly
   */
  private async handleHistoryDetailAction(req: Request, res: Response, token: string, session?: any): Promise<void> {
    try {
      // Get request data - PHP: $request = $request->all(); $uuid = $request['id'];
      const uuid = req.body.id;

      // Use passed session or find player session by UUID token
      let playerSession = session;
      if (!playerSession) {
        playerSession = await this.fortuneAceSuperScatterService.getPlayerBySessionId(token);
      }

      if (!playerSession) {
        res.status(404).json({
          success: false,
          message: 'Session load fail',
          error: { code: 1002, message: 'Session not found' }
        });
        return;
      }

      if (!uuid) {
        res.status(400).json({
          success: false,
          message: 'History ID is required',
          error: { code: 1009, message: 'Missing history ID' }
        });
        return;
      }

      // Load game configuration
      const gameConfig = await GameConfigService.getInstance().getGameConfig();

      const resultData = [];
      const resultJson = [];
      const totalMultiJson = [];

      // Find main history record - PHP: $history = FortuneAceSuperScatterSpinLogs::where("uuid", $uuid)->first();
      const history = await FortuneAceSuperScatterSpinLogs.findOne({ uuid: uuid });

      if (!history) {
        res.status(404).json({
          success: false,
          message: 'history not found'
        });
        return;
      }

      // PHP: date('Y/m/d', strtotime($history['created_at'])) and date('H:i', strtotime($history['created_at']))
      const spinDate = new Date(history.created_at).toLocaleDateString('en-CA'); // Y/m/d format
      const spinHour = new Date(history.created_at).toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      });

      // PHP: $resultJson = (object)$history->result_json[0];
      const resultJsonObj = history.result_json[0];
      const spinTitle = 'Normal Spin';

      console.log("resultJsonObj:", resultJsonObj);
      // Add main spin record - following PHP structure exactly
      resultData.push({
        transaction: resultJsonObj.transaction,
        spin_title: spinTitle,
        round_name: '',
        bet_size: parseFloat(resultJsonObj.bet_size).toFixed(2),
        bet_level: resultJsonObj.bet_level,
        total_way: 0,
        win_amount: parseFloat(resultJsonObj.win_multi).toFixed(2),
        total_bet: parseFloat(resultJsonObj.bet_amount).toFixed(2),
        balance: parseFloat(resultJsonObj.credit).toFixed(2),
        profit: (parseFloat(resultJsonObj.win_multi) - parseFloat(resultJsonObj.bet_amount)).toFixed(2),
        top_reel: [],
        reel_data: resultJsonObj.new_reel,
        active_lines: resultJsonObj.win_drop || [],
        multi_list: []
      });

      // Find child freespin records - PHP: $historyChild = FortuneAceSuperScatterSpinLogs::where("parent_id", $uuid)->get();
      const historyChild = await FortuneAceSuperScatterSpinLogs.find({ parent_id: uuid });

      // Process freespin records - following PHP loop exactly
      for (let i = 0; i < historyChild.length; i++) {
        const childResultJson = historyChild[i].result_json[0];
        const totalRound = historyChild.length;
        const currRound = i + 1;
        const freeSpinTitle = `Free Spin ${currRound}/${totalRound}`;

        resultData.push({
          transaction: childResultJson.transaction,
          spin_title: freeSpinTitle,
          bet_size: parseFloat(childResultJson.bet_size).toFixed(2),
          bet_level: childResultJson.bet_level,
          total_way: 0,
          win_amount: parseFloat(childResultJson.win_multi).toFixed(2),
          total_bet: parseFloat(childResultJson.bet_amount).toFixed(2),
          balance: parseFloat(childResultJson.credit).toFixed(2),
          profit: (parseFloat(childResultJson.win_multi) - parseFloat(childResultJson.bet_amount)).toFixed(2),
          top_reel: [],
          reel_data: childResultJson.new_reel,
          active_lines: childResultJson.win_drop || [],
          multi_list: []
        });
      }

      // Create response data following PHP structure exactly
      const resData = {
        has_feature: false,
        spin_date: spinDate,
        spin_hour: spinHour,
        transaction: history.transaction,
        total_bet: parseFloat(history.total_bet).toFixed(2),
        total_win: parseFloat(history.win_multi).toFixed(2),
        free_num: 0,
        multipy: 0,
        credit_line: gameConfig.base_bet || 20,
        profit: parseFloat((parseFloat(history.win_multi) - parseFloat(history.total_bet)).toFixed(2)),
        balance: parseFloat(parseFloat(history.credit.toString()).toFixed(2)),
        result_data: resultData,
        special_symbols: [gameConfig.wild_symbol || 'Symbol_2']
      };

      // PHP: return $this->sendResponse($resData, 'Load log');
      res.status(200).json({
        success: true,
        message: 'Load log',
        data: resData
      });

    } catch (error) {
      console.error('❌ History detail action error:', error);
      res.status(500).json({
        success: false,
        message: 'Session load fail',
        error: { code: 9999, message: 'Internal server error' }
      });
    }
  }

  private async handleLogHistoryDetailAction(req: Request, res: Response): Promise<void> {
    try {
      // Get request data - PHP: $request = $request->all(); $uuid = $request['id'];
      const transaction = req.body.transaction;

      if (!transaction) {
        res.status(400).json({
          success: false,
          message: 'History ID is required',
          error: { code: 1009, message: 'Missing history ID' }
        });
        return;
      }

      // Load game configuration
      const gameConfig = await GameConfigService.getInstance().getGameConfig();

      const resultData = [];
      const resultJson = [];
      const totalMultiJson = [];

      // Find main history record - PHP: $history = FortuneAceSuperScatterSpinLogs::where("uuid", $uuid)->first();
      const history = await FortuneAceSuperScatterSpinLogs.findOne({ transaction: transaction });
      const uuid = history?.uuid || '';

      if (!history) {
        res.status(404).json({
          success: false,
          message: 'history not found'
        });
        return;
      }

      // PHP: date('Y/m/d', strtotime($history['created_at'])) and date('H:i', strtotime($history['created_at']))
      const spinDate = new Date(history.created_at).toLocaleDateString('en-CA'); // Y/m/d format
      const spinHour = new Date(history.created_at).toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      });

      const translate = {
        history: {
          normal_spin: 'Rotação normal',
          round_num: 'Redonda ',
          round_num_total: 'Redonda %s/%s',
          free_spin_total: 'Giro Grátis ',
          win_multiplier: 'Multiplicador de ganhos',
          no_win_combine: 'Sem combinação vencedora',
          of_a_kind: 'iguais',
          way_s: 'sentido(s)',
          round_title: 'Ronda',
          Game_History: 'Histórico do jogo',
          Today: 'Hoje',
          Last_7_days: 'Últimos 7 dias',
          Custom: 'Personalizado',
          Time: 'Tempo',
          Transaction: 'Transação',
          Bet: 'Aposta',
          Profit: 'Lucro',
          Records: 'Registos',
          Load_more: 'Muat lebih banyak',
          Balance: 'Saldo',
          Bet_Size: 'Aposta',
          Bet_Level: 'Nível de aposta',
          Payout: 'Pagamento',
          Calc_payout: 'Aposta  x Nível de aposta x Valores de pagamento dos símbolos x Multiplicador'
        },
        error_message: {
          Insufficient_balance: 'Saldo insufficiente. Tente alterar o Valor da Aposta.',
          Error_Code: 'Código de erro'
        }
      };
      // PHP: $resultJson = (object)$history->result_json[0];
      const resultJsonObj = history.result_json[0];
      const spinTitle = 'Normal Spin';

      console.log("resultJsonObj:", resultJsonObj);
      // Add main spin record - following PHP structure exactly
      resultData.push({
        transaction: resultJsonObj.transaction,
        spin_title: spinTitle,
        round_name: '',
        bet_size: parseFloat(resultJsonObj.bet_size).toFixed(2),
        bet_level: resultJsonObj.bet_level,
        total_way: 0,
        win_amount: parseFloat(resultJsonObj.win_multi).toFixed(2),
        total_bet: parseFloat(resultJsonObj.bet_amount).toFixed(2),
        balance: parseFloat(resultJsonObj.credit).toFixed(2),
        profit: (parseFloat(resultJsonObj.win_multi) - parseFloat(resultJsonObj.bet_amount)).toFixed(2),
        top_reel: [],
        reel_data: resultJsonObj.new_reel,
        active_lines: resultJsonObj.win_drop || [],
        multi_list: []
      });

      // Find child freespin records - PHP: $historyChild = FortuneAceSuperScatterSpinLogs::where("parent_id", $uuid)->get();
      const historyChild = await FortuneAceSuperScatterSpinLogs.find({ parent_id: uuid });

      // Process freespin records - following PHP loop exactly
      for (let i = 0; i < historyChild.length; i++) {
        const childResultJson = historyChild[i].result_json[0];
        const totalRound = historyChild.length;
        const currRound = i + 1;
        const freeSpinTitle = `Free Spin ${currRound}/${totalRound}`;

        resultData.push({
          transaction: childResultJson.transaction,
          spin_title: freeSpinTitle,
          bet_size: parseFloat(childResultJson.bet_size).toFixed(2),
          bet_level: childResultJson.bet_level,
          total_way: 0,
          win_amount: parseFloat(childResultJson.win_multi).toFixed(2),
          total_bet: parseFloat(childResultJson.bet_amount).toFixed(2),
          balance: parseFloat(childResultJson.credit).toFixed(2),
          profit: (parseFloat(childResultJson.win_multi) - parseFloat(childResultJson.bet_amount)).toFixed(2),
          top_reel: [],
          reel_data: childResultJson.new_reel,
          active_lines: childResultJson.win_drop || [],
          multi_list: []
        });
      }

      // Create response data following PHP structure exactly
      const resData = {
        has_feature: false,
        spin_date: spinDate,
        spin_hour: spinHour,
        transaction: history.transaction,
        total_bet: parseFloat(history.total_bet).toFixed(2),
        total_win: parseFloat(history.win_multi).toFixed(2),
        free_num: 0,
        multipy: 0,
        credit_line: gameConfig.base_bet || 20,
        profit: parseFloat((parseFloat(history.win_multi) - parseFloat(history.total_bet)).toFixed(2)),
        balance: parseFloat(parseFloat(history.credit.toString()).toFixed(2)),
        result_data: resultData,
        translate: translate,
        currency_prefix: gameConfig.currency_prefix,
        currency_suffix: gameConfig.currency_suffix,
        currency_thousand: gameConfig.currency_thousand,
        currency_decimal: gameConfig.currency_decimal,
        special_symbols: [gameConfig.wild_symbol || 'Symbol_2']
      };

      // PHP: return $this->sendResponse($resData, 'Load log');
      res.status(200).json({
        success: true,
        message: 'Load log',
        data: resData
      });

    } catch (error) {
      console.error('❌ History detail action error:', error);
      res.status(500).json({
        success: false,
        message: 'Session load fail',
        error: { code: 9999, message: 'Internal server error' }
      });
    }
  }

  /**
   * Handle replay spin action - Replay a specific spin by transaction ID
   */
  private async handleReplaySpinAction(req: Request, res: Response, token: string, session?: any): Promise<void> {
    try {
      // Use passed session or find player session by UUID token
      let playerSession = session;
      if (!playerSession) {
        playerSession = await this.fortuneAceSuperScatterService.getPlayerBySessionId(token);
      }

      if (!playerSession) {
        res.status(404).json({
          success: false,
          message: 'Session load fail',
          error: { code: 1002, message: 'Session not found' }
        });
        return;
      }

      // Get transaction ID from request body
      const transactionId = req.body.transaction || req.body.transactionId;

      if (!transactionId) {
        res.status(400).json({
          success: false,
          message: 'Transaction ID is required',
          error: { code: 1009, message: 'Missing transaction parameter' }
        });
        return;
      }

      console.log(`🔄 [REPLAY-SPIN] Looking for transaction: ${transactionId} for player: ${playerSession.user_name}`);

      // Find the spin log by transaction ID and player
      const spinLog = await FortuneAceSuperScatterSpinLogs.findOne({
        transaction: transactionId,
        player_id: token
      });

      if (!spinLog) {
        res.status(404).json({
          success: false,
          message: 'Spin record not found',
          error: { code: 1005, message: 'No spin found with this transaction ID' }
        });
        return;
      }

      console.log(`✅ [REPLAY-SPIN] Found spin log for transaction: ${transactionId}`);

      // Check if response_data exists
      if (!spinLog.response_data) {
        res.status(404).json({
          success: false,
          message: 'Spin replay data not available',
          error: { code: 1007, message: 'Response data not found for this spin' }
        });
        return;
      }
      let data = spinLog.response_data;
      let freeNum = data.free_num || 0;
      let uuid = spinLog.uuid;
      let allResponseData = [spinLog.response_data]; // Bắt đầu với spin chính

      if (freeNum != 0) {
        // Handle free spins - Tìm tất cả các spin con có parent_id == uuid
        console.log(`🔍 [REPLAY-SPIN] Looking for child spins with parent_id: ${uuid}`);

        const childSpins = await FortuneAceSuperScatterSpinLogs.find({
          parent_id: uuid,
          player_id: token
        }).sort({ created_at: 1 }); // Sắp xếp theo thứ tự thời gian

        console.log(`📋 [REPLAY-SPIN] Found ${childSpins.length} child spins`);

        // Thêm response_data của các spin con vào mảng
        for (const childSpin of childSpins) {
          if (childSpin.response_data) {
            allResponseData.push(childSpin.response_data);
            console.log(`✅ [REPLAY-SPIN] Added child spin response: ${childSpin.transaction}`);
          }
        }
      }

      console.log("data", data.uuid);
      console.log(`🎮 [REPLAY-SPIN] Returning ${allResponseData.length} response_data for transaction: ${transactionId}`);

      // Return all response data (main spin + child spins if any)
      res.status(200).json({
        success: true,
        message: 'Spin replay success',
        data: freeNum != 0 ? allResponseData : spinLog.response_data, // Nếu có free spins thì trả về mảng, không thì trả về object
        total_spins: allResponseData.length,
        metadata: {
          transaction: spinLog.transaction,
          spin_date: spinLog.created_at,
          original_bet: spinLog.total_bet,
          original_win: spinLog.win_multi,
          player_id: spinLog.player_id,
          has_free_spins: freeNum != 0,
          free_spins_count: allResponseData.length - 1 // Trừ đi spin chính
        }
      });

    } catch (error) {
      console.error('❌ Replay spin action error:', error);
      res.status(500).json({
        success: false,
        message: 'Replay spin failed',
        error: { code: 5007, message: 'Internal server error during replay' }
      });
    }
  }
}
