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
        end_free: true,
        symbol_freespin: '',
        array_freespin: [],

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

        // Always sync balance before any action
        const balanceSyncStartTime = Date.now();
        if (action === 'spin' || action === 'session' || action === 'buy') {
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
        }

        const actionDispatchTime = Date.now();
        logToFile(`⏱️ [ACTION-TIMER] Total pre-action time: ${actionDispatchTime - actionStartTime}ms`);
        logToFile(`📝 [ACTION-TIMER] Dispatching action: ${action}`);
      } else {
        // For log_history_detail, no authentication needed
        token = '';
        session = undefined;
      }

      if (action === 'session') {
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
        win_amount: sessionData.total_win,
        credit: playerSession.credit,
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
      const betSize = Number(req.body.betamount) || 0;
      const betLevel = Number(req.body.cpl) || 0;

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
      let freeNum = sessionData.free_num || 0; // Thay đổi thành let để có thể assign
      let freeMode = freeNum !== 0; // Thay đổi thành let để có thể assign
      totalBet = freeMode ? 0 : betLevel * betSize * baseBet;

      // Initialize session variables theo PHP logic
      let dropFreeSpin = freeMode ? (sessionData.drop_freespin || 0) : 0;
      let totalFreeSpin = sessionData.total_freespin || 0;
      let freeWinTotal = freeMode ? (sessionData.freespin_win || 0) : 0;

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
      const oldCredit = newCredit; // Keep original credit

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
      let arrFree: any[] = sessionData.array_freespin || [];
      let endFreeSpin: boolean = sessionData.end_free;
      let symbolFreeSpin: string = sessionData.symbol_freespin || '';
      let spinLogData: any = {};
      let spinLog: any = null; // Declare spinLog to store across scopes

      if (!checkRTP) {
        console.log(1111111)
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

        // Handle free spin special logic
        let arrFree = sessionData.array_freespin || [];
        const endFreeSpin = sessionData.end_free; // Theo PHP: giá trị trực tiếp, không phải !== false

        // ===== FREESPIN SCREEN LOGIC - Theo PHP chính xác =====
        let checkArrFinish: any[] = [];
        if (!endFreeSpin && freeMode) {
          let isContinueFreeSpin = true;
          let numberSymbolFreeSpin = 0;

          for (let i = 0; i < reelOnScreen.length; i++) {
            for (let j = 0; j < reelOnScreen[0].length; j++) {
              if (reelOnScreen[i][j] === sessionData.symbol_freespin || reelOnScreen[i][j] === gameConfig.wild_symbol) {
                if (arrFree[i] && arrFree[i][j] === gameConfig.skip_symbol) {
                  arrFree[i][j] = reelOnScreen[i][j];
                  numberSymbolFreeSpin++;
                  isContinueFreeSpin = false;
                  freeNum = 0;
                }
              }
            }
            // Merge arrFree[i] vào checkArrFinish như PHP: array_merge($checkArrFinish, $arrFree[$i])
            if (arrFree[i]) {
              checkArrFinish = checkArrFinish.concat(arrFree[i]);
            }
          }

          // Logic như PHP: if ($isContinueFreeSpin || !in_array("Symbol_e", $checkArrFinish))


          if (isContinueFreeSpin || !checkArrFinish.includes("Symbol_e")) {
            // sessionData.end_free = isContinueFreeSpin; // Theo PHP
            sessionData.end_free = true; // Theo PHP: luôn set true sau đó
            sessionData.symbol_freespin = ""; // Theo PHP
            freeNum = 1; // Theo PHP
          }
        }

        // Logic đơn giản như PHP: $reelOnScreen = $endFreeSpin ? $reelOnScreen : $arrFree;

        reelOnScreen = endFreeSpin ? reelOnScreen : arrFree;
        // sessionData.end_free = true;
        // freeNum = 0;
        // freeMode = false;

        const freeSpinPercent = 5; // 5% chance như PHP

        const freespinLogicTime = Date.now();
        logToFile(`⏱️ [SPIN-TIMER] Freespin logic: ${freespinLogicTime - screenGenTime}ms`);

        // ===== PHASE 4: WIN DETECTION & PROCESSING =====
        winResult = this.processWinDetection(reelOnScreen, gameConfig, payoutData, betLevel, betSize);

        const winDetectionTime = Date.now();
        logToFile(`⏱️ [SPIN-TIMER] Win detection processing: ${winDetectionTime - freespinLogicTime}ms`);


        const settleTime = Date.now();
        logToFile(`⏱️ [SPIN-TIMER] Remote wallet settle + RTP update: ${settleTime - winDetectionTime}ms`);

        // ===== PHASE 4.5: FREESPIN COUNTER & SCATTER LOGIC - Theo PHP chính xác =====
        const freeRequire = gameConfig.freespin_require || 3;

        if (!freeMode) {
          // Normal mode - theo PHP logic
          if (winResult.countScatter >= freeRequire) {
            // PHP có comment: $totalFreeSpin = $freeSpinAward; $freeNum = $freeSpinAward;
            // Hiện tại không làm gì (theo comment trong PHP)
          } else {
            totalFreeSpin = 0; // Theo PHP: $totalFreeSpin = 0;
          }
        } else {
          // Free spin mode - theo PHP logic  
          freeNum = freeNum - 1; // Theo PHP: $freeNum = $freeNum - 1;
          if (!freeNum) { // Theo PHP: if (!$freeNum)
            // PHP: $currValue = 0; (có vẻ như biến này không dùng đến)

          }
        }

        // ===== PHASE 5: FREE SPIN TRIGGER LOGIC =====
        let checkFreeMode = false;
        let symbolFreeSpin = sessionData.symbol_freespin ? sessionData.symbol_freespin : '';

        console.log("freeMode", freeMode);
        console.log("winResult.winTotalMulti", winResult.winTotalMulti);
        console.log("endFreeSpin", endFreeSpin);
        console.log("freeSpinPercent", freeSpinPercent);
        // if (winResult.winTotalMulti === 0 && !freeMode && endFreeSpin) {
        if (!freeMode && endFreeSpin) {

          // Tạo mảng boolean như PHP logic
          const inArrSpecial: boolean[] = [];
          for (let i = 0; i < 100; i++) {
            const hasIn = i < freeSpinPercent;
            inArrSpecial.push(hasIn);
          }
          checkFreeMode = inArrSpecial[Math.floor(Math.random() * inArrSpecial.length)];
          console.log("checkFreeMode", checkFreeMode);

          if (checkFreeMode) {
            const skipSymbol = gameConfig.skip_symbol || 'Symbol_e';
            arrFree = [
              [skipSymbol, skipSymbol, skipSymbol],
              [skipSymbol, skipSymbol, skipSymbol],
              [skipSymbol, skipSymbol, skipSymbol]
            ];
            sessionData.end_free = !checkFreeMode; // Theo PHP logic
            symbolFreeSpin = payoutData[Math.floor(Math.random() * (payoutData.length - 1)) + 1]?.name || 'Symbol_1';
            sessionData.symbol_freespin = symbolFreeSpin;
            sessionData.free_mode = checkFreeMode; // Theo PHP logic
            freeNum = -1;

            // Update freespin totals theo PHP logic
            freeWinTotal = winResult.winTotalMulti;
          }
        }
        // ===== PHASE 6: DATABASE & SESSION UPDATES =====

        // Update drop counts theo PHP logic
        if (freeMode) {
          dropFreeSpin = dropFreeSpin + winResult.dropNormal;
        }

        // Update freespin totals theo PHP logic  
        if (freeMode) {
          freeWinTotal = freeWinTotal + winResult.winTotalMulti;
        } else {
          if (!freeMode && winResult.countScatter >= (gameConfig.freespin_require || 3)) {
            freeWinTotal = freeWinTotal + winResult.winTotalMulti;
          }
        }

        const finalCredit = newCredit + winResult.winTotalMulti;

        // Remote deduct success, now update local credit
        await this.fortuneAceSuperScatterService.updatePlayerCredit(player.uuid, finalCredit);

        // const transaction = this.generateTransactionId();
        const currentTime = new Date();

        const spinLogData = {
          new_reel: reelOnScreen,
          win_drop: winResult.dropJson,
          last_reel: reelOnScreen,
          win_total: parseFloat(winResult.winTotal.toFixed(2)),
          win_multi: parseFloat(winResult.winTotalMulti.toFixed(2)),
          multiply: winResult.totalMulti,
          transaction: gameRoundId,
          bet_amount: parseFloat(totalBet.toFixed(2)),
          credit: parseFloat(finalCredit.toFixed(2)),
          profit: parseFloat((winResult.winTotal - totalBet).toFixed(2)),
          free_num: freeNum, // Sử dụng freeNum đã được cập nhật
          spin_date: currentTime.toISOString().split('T')[0],
          spin_hour: currentTime.toTimeString().split(' ')[0],
          bet_size: betSize,
          bet_level: betLevel,
          free_spin: freeMode, // Sử dụng freeMode đã được cập nhật
          drop_position: winResult.position,
          count_scatter: winResult.countScatter,
          total_freespin: totalFreeSpin,
          freespin_more: gameConfig.freespin_more || 0,
          drop_freespin: dropFreeSpin,
          drop_normal: winResult.dropNormal,
          symbol_win: winResult.winSymbol
        };

        // ===== SAVE SPIN LOG TO DATABASE =====
        const spinLogsData = {
          parent_id: sessionData.parent_id || '0',
          credit: finalCredit,
          total_bet: parseFloat(totalBet.toFixed(2)).toString(),
          win_amount: parseFloat(winResult.winTotal.toFixed(2)).toString(),
          win_multi: parseFloat(winResult.winTotalMulti.toFixed(2)).toString(),
          result: winResult.totalResult,
          result_json: [spinLogData],
          total_multi: winResult.totalMulti,
          transaction: gameRoundId,
          player_id: token
        };

        spinLog = new FortuneAceSuperScatterSpinLogs(spinLogsData);
        await spinLog.save();

        // ===== PHASE 7: FREE SPIN MANAGEMENT - Theo PHP chính xác =====
        let parentId = freeMode ? sessionData.parent_id || '0' : '0';
        console.log("parentId111111111", parentId);
        console.log("freeMode", freeMode);
        console.log("checkFreeMode", checkFreeMode);
        if (!freeMode) {
          // Normal mode - theo PHP
          if (checkFreeMode) {
            sessionData.freespin_win = winResult.winTotalMulti;
            freeMode = true; // Theo PHP: $freeMode = true;

            // Get real UUID from the latest spin log
            parentId = spinLog.uuid;
            sessionData.parent_id = parentId;
            sessionData.free_mode = true; // Cập nhật session

          }
        } else {
          // Free spin mode - theo PHP
          // Update the freespin record with drop_freespin
          const dropFreeSpinLast = await FortuneAceSuperScatterSpinLogs.findOne({ uuid: parentId });
          transactionBonus = dropFreeSpinLast?.transaction || '';
          if (dropFreeSpinLast && dropFreeSpinLast.result_json) {
            const resultJsonLast = dropFreeSpinLast.result_json;
            const countLastResult = resultJsonLast.length - 1;
            if (resultJsonLast[countLastResult]) {
              resultJsonLast[countLastResult]['drop_freespin'] = dropFreeSpin;
              dropFreeSpinLast.result_json = resultJsonLast;
              await dropFreeSpinLast.save();
            }
          }

          if (!freeNum) { // end freespin - theo PHP: if (!$freeNum)
            sessionData.parent_id = '0';
            sessionData.array_freespin = [];
            sessionData.free_mode = false; // Reset free mode
            // Note: PHP có comment các dòng khác nhưng không thực thi
          }
        }
        console.log("sessionData.parent_id", sessionData.parent_id);
        console.log("parentId", parentId);

        // Update session data - theo PHP logic
        sessionData.array_freespin = arrFree;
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
        console.log("arrFree", arrFree);
        console.log("sessionData.array_freespin", sessionData.array_freespin);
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
        WinHolding: !endFreeSpin,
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

      freeNum = sessionData.end_free ? 0 : freeNum; // Theo PHP logic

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
        if (totalBet == 0) {
          // Award bonus for this spin
          const bonusAmount = winResult.winTotalMulti * 0.1; // 10% bonus

          // Queue bonus award for background processing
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
        } else {
          // Queue settle + RTP update for background processing (fire-and-forget)
          this.queueService.addJob('settle_and_rtp', {
            username: player.user_name,
            winAmount: winResult.winTotalMulti,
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

      const responseData = {
        pull: pull,
        result: winResult.totalResult,
        win_amount: parseFloat(winResult.winTotalMulti.toFixed(2)),
        win_multi: parseFloat(winResult.winTotalMulti.toFixed(2)),
        bet_amount: parseFloat(totalBet.toFixed(2)),
        credit: finalCredit,
        credit_old: oldCredit,
        freemode: freeMode, // Sử dụng freeMode đã được cập nhật
        num_line: baseBet,
        free_mode: freeMode, // Sử dụng freeMode đã được cập nhật
        freespin_win: parseFloat((sessionData.freespin_win || 0).toFixed(2)),
        free_num: freeNum, // Sử dụng freeNum đã được cập nhật
        total_multi: winResult.totalMulti,
        free_more: 0,
        freespin_require: gameConfig.freespin_require || 3,
        multiply_step: gameConfig.multiply_step || [],
        freespin_more: gameConfig.freespin_more || 0,
        count_scatter: winResult.countScatter,
        drop_freespin: sessionData.drop_freespin || 0,
        drop_normal: winResult.dropNormal,
        result_json: [spinLogData],
        free_spin: 1,
        feature_symbol: symbolFreeSpin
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

    for (let c = 0; c < reelData.length; c++) {
      const reelItem: string[] = [];

      for (let i = 0; i < reelData[c].payout.length; i++) {
        const weight = reelData[c].payout[i].weight;
        const symbolName = reelData[c].payout[i].symbol;

        const isScatterAppear = symbolName === gameConfig.scatter_symbol;

        if (isScatterAppear) {
          if (!freeMode || freeMode) { // Use scatter in both modes for now
            if (baseBet > 20) {
              // Double scatter for high bets
              for (let r = 0; r < 2; r++) {
                for (let j = 0; j < weight; j++) {
                  reelItem.push(symbolName);
                }
              }
            } else {
              for (let j = 0; j < weight; j++) {
                reelItem.push(symbolName);
              }
            }
          }
        } else {
          // Other symbols
          if (symbolName !== gameConfig.skip_symbol) {
            for (let j = 0; j < weight; j++) {
              reelItem.push(symbolName);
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
  private processWinDetection(reelOnScreen: string[][], gameConfig: any, payoutData: any[], betLevel: number, betSize: number): any {
    const symbolOnReel = gameConfig.symbol_on_reel;
    const lineData = gameConfig.line_data;

    // Phase 4.1: Flatten reelOnScreen for processing
    const reelOnScreenNew: string[] = [];
    for (let r = 0; r < reelOnScreen[0].length; r++) {
      for (let c = 0; c < reelOnScreen.length; c++) {
        reelOnScreenNew.push(reelOnScreen[c][r]);
      }
    }

    // Create position name mapping
    const positionNameReel: any = {};
    for (let i = 1; i < reelOnScreen.length; i++) {
      for (let j = 0; j < reelOnScreen[i].length; j++) {
        const positionReel = i + 1 + j * reelOnScreen.length;
        positionNameReel[positionReel] = {
          name: reelOnScreen[i][j],
          position_reel: { column: i, row: j }
        };
      }
    }

    // Phase 4.1: Scan reel 0 symbols
    const reelStart = reelOnScreen[0];
    const symbolStart: any[] = [];

    for (let i = 0; i < reelStart.length; i++) {
      // var_dump(strpos($reelStart[$i],$gameInfo->multiply_symbol));
      if (reelStart[i] != gameConfig.scatter_symbol && reelStart[i] != gameConfig.skip_symbol) {
        let symName = reelStart[i];
        // const positionReel = i + 1 + j * symbolOnReel; // PHP has undefined $j here - bug in original
        if (symName.indexOf(":") !== -1) {
          const arrExplode = symName.split(":");
          symName = arrExplode[0];
        }
        const positionSymbolStart = i * symbolOnReel + 1;
        symbolStart.push({
          position: positionSymbolStart,
          name: symName,
          count: 1,
          position_reel: { column: 0, row: i }
        });
      }
    }

    // Phase 4.2: Scan symbol on reels (paylines)
    const symbolCheck: any[] = [];

    console.log("reelOnScreen", reelOnScreen);
    console.log("symbolStart", symbolStart);
    console.log("lineData", lineData);
    for (let i = 0; i < symbolStart.length; i++) {
      for (let j = 0; j < lineData.length; j++) {
        if (symbolStart[i].position === lineData[j][0]) {
          for (let c = 1; c < lineData[j].length; c++) {
            // Wild symbol substitution
            if (symbolStart[i].name === gameConfig.wild_symbol &&
              positionNameReel[lineData[j][c]]?.name !== gameConfig.skip_symbol) {
              symbolStart[i].name = positionNameReel[lineData[j][c]].name;
            }

            let isFound = false;

            if (symbolStart[i].name === positionNameReel[lineData[j][c]]?.name ||
              positionNameReel[lineData[j][c]]?.name === gameConfig.wild_symbol) {

              // Check if line already exists in symbolCheck
              for (let d = 0; d < symbolCheck.length; d++) {
                if (symbolCheck[d].line_data === lineData[j]) {
                  symbolCheck[d].position = symbolCheck[d].position + "," + lineData[j][c];
                  symbolCheck[d].count++;
                  symbolCheck[d].position_reel.push(positionNameReel[lineData[j][c]].position_reel);
                  isFound = true;
                  break;
                }
              }

              // Create new entry if not found
              if (!isFound) {
                symbolCheck.push({
                  position: symbolStart[i].position + "," + lineData[j][c],
                  name: symbolStart[i].name,
                  line_data: lineData[j],
                  count: 2,
                  line: j + 1,
                  position_reel: [symbolStart[i].position_reel, positionNameReel[lineData[j][c]].position_reel]
                });
              }
            } else {
              break; // Stop if no match
            }
          }
        }
      }
    }

    // Phase 4.3: Create winning symbols and checkMulti
    const symbolWinReel: any[] = [];
    let checkMulti: any[] = [];

    for (let i = 0; i < symbolCheck.length; i++) {
      let pay = 1;
      let payout = 0;

      if (symbolCheck[i].count >= 3) {
        // Find payout in gameData
        for (let j = 0; j < payoutData.length; j++) {
          if (symbolCheck[i].name === payoutData[j].name) {
            for (let c = 0; c < payoutData[j].payout.length; c++) {
              if (symbolCheck[i].count === payoutData[j].payout[c].required) {
                payout = payoutData[j].payout[c].pay;
                pay = pay * payout;
              }
            }
          }
        }

        symbolWinReel.push({
          position: symbolCheck[i].position,
          line_data: symbolCheck[i].line_data,
          name: symbolCheck[i].name,
          pay: pay,
          count: symbolCheck[i].count,
          line: symbolCheck[i].line,
          position_reel: symbolCheck[i].position_reel,
          payout: payout
        });
      }

      // Phase 4.3: Merge position_reel into checkMulti
      checkMulti = checkMulti.concat(symbolCheck[i].position_reel);
    }

    // Phase 4.4: Process wins
    const symbolWin: any[] = [];
    let hasWin = false;

    for (let i = 0; i < symbolWinReel.length; i++) {
      hasWin = true;
      symbolWin.push({
        position_reel: symbolWinReel[i].position_reel,
        name: symbolWinReel[i].name,
        line: symbolWinReel[i].line,
        win: symbolWinReel[i].pay,
        payout: symbolWinReel[i].payout
      });
    }

    // Count scatter symbols
    let countScatter = 0;
    for (let i = 0; i < reelOnScreenNew.length; i++) {
      if (reelOnScreenNew[i] === gameConfig.scatter_symbol) {
        countScatter++;
      }
    }

    let winTotal = 0;
    let winTotalMulti = 0;
    let totalMulti = 1;
    let dropNormal = 0;
    let dropJson: any[] = [];
    let activeIcons: any[] = [];
    let activeLines: any[] = [];
    let position: any[] = [];
    let winSymbol: any[] = [];

    if (hasWin) {
      dropNormal++;

      // Phase 4.5-4.6: Process win results
      const numberIconActive: any[] = [];
      for (let i = 0; i < checkMulti.length; i++) {
        if (!numberIconActive.includes(checkMulti[i])) {
          numberIconActive.push(checkMulti[i]);
        }
      }

      totalMulti = numberIconActive.length === 9 ? 10 : totalMulti;

      const positionWin: any = {};

      for (let i = 0; i < symbolWin.length; i++) {
        const positionJson: number[] = [];

        for (let j = 0; j < symbolWin[i].position_reel.length; j++) {
          const pos = symbolWin[i].position_reel[j];
          const calculatedPos = pos.column + (pos.row * symbolOnReel) + 1;

          if (!positionWin[symbolWin[i].name]) {
            positionWin[symbolWin[i].name] = [];
          }
          positionWin[symbolWin[i].name].push(calculatedPos);

          if (pos.row !== 6) {
            positionJson.push(calculatedPos);
          }
        }

        const winSymbolJson = symbolWin[i].win * betLevel * betSize;
        winTotal += symbolWin[i].win;

        dropJson.push({
          active_icon: positionJson,
          name: symbolWin[i].name,
          win: parseFloat(winSymbolJson.toFixed(2)),
          index: symbolWin[i].line,
          win_amount: parseFloat((winSymbolJson * totalMulti).toFixed(2)),
          win_total: parseFloat(winSymbolJson.toFixed(2)),
          total_multi: totalMulti,
          win_multi: parseFloat((winSymbolJson * totalMulti).toFixed(2)),
          payout: symbolWin[i].payout
        });

        winSymbol.push({
          line: symbolWin[i].line,
          position: positionJson,
          name: symbolWin[i].name,
          win: symbolWin[i].win,
          count: symbolWin[i].position_reel.length
        });
      }

      // Calculate drop positions
      const dropResultArray: any[] = [];
      for (let i = 0; i < winSymbol.length; i++) {
        dropResultArray.push(positionWin[winSymbol[i].name]);
      }

      const dropPosition: number[] = [];
      for (let i = 0; i < dropResultArray.length; i++) {
        for (let j = 0; j < dropResultArray[i].length; j++) {
          if (!dropPosition.includes(dropResultArray[i][j])) {
            dropPosition.push(dropResultArray[i][j]);
          }
        }
      }

      dropPosition.sort((a, b) => a - b);
      position = dropPosition;
      activeIcons = dropPosition;
      activeLines = dropJson;
    }

    winTotal = winTotal * betLevel * betSize;
    winTotalMulti = winTotal * totalMulti;

    // Create total result string
    const implodeReelOnScreen = reelOnScreenNew.join("|");
    let totalResult = implodeReelOnScreen;

    if (position.length > 0) {
      const positionString = position.join("|");
      const winResult = winSymbol.map(w => `${w.position.join("|")}:${(w.win * betLevel * betSize).toFixed(2)}`).join(",");
      if (winResult) {
        totalResult = `${implodeReelOnScreen},,${positionString},${winResult}`;
      }
    }

    return {
      hasWin,
      winTotal,
      winTotalMulti,
      totalMulti,
      dropNormal,
      dropJson,
      activeIcons,
      activeLines,
      position,
      winSymbol,
      countScatter,
      reelOnScreenNew,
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
