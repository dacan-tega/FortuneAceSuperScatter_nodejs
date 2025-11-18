export interface IValidationResult {
  isValid: boolean;
  error?: {
    code: number;
    message: string;
  };
}

export class ValidationService {
  /**
   * Validate bet parameters
   */
  static validateBetParameters(betSize: number, betLevel: number): IValidationResult {
    if (!betSize || betSize <= 0) {
      return {
        isValid: false,
        error: { code: 1009, message: 'betamount must be a positive number' }
      };
    }

    if (!betLevel || betLevel <= 0) {
      return {
        isValid: false,
        error: { code: 1009, message: 'cpl (credit per line) must be a positive number' }
      };
    }

    return { isValid: true };
  }

  /**
   * Validate action parameter
   */
  static validateAction(action: string): IValidationResult {
    if (!action) {
      return {
        isValid: false,
        error: { code: 1007, message: 'action parameter is required' }
      };
    }

    const validActions = ['load_session', 'spin', 'icons', 'histories', 'history_detail', 'replay_spin', 'log_history_detail'];
    if (!validActions.includes(action)) {
      return {
        isValid: false,
        error: { code: 1008, message: `Action '${action}' is not supported` }
      };
    }

    return { isValid: true };
  }

  /**
   * Validate required fields for launch game
   */
  static validateLaunchGameParams(params: any): IValidationResult {
    if (!params.username) {
      return {
        isValid: false,
        error: { code: 1002, message: 'Missing required parameter: username' }
      };
    }

    return { isValid: true };
  }

  /**
   * Validate language support
   */
  static validateLanguage(language: string): IValidationResult {
    const supportedLanguages = (process.env.SUPPORTED_LANGUAGES || 'en,tr,pt,es,it,ru,zh,ja,ko,th,de,sv,fr,nl,pl,cs,hu,ro,bg,hr').split(',');
    
    if (!supportedLanguages.includes(language)) {
      return {
        isValid: false,
        error: { code: 1004, message: `Language '${language}' not supported by game` }
      };
    }

    return { isValid: true };
  }

  /**
   * Validate device support
   */
  static validateDevice(device: string): IValidationResult {
    const supportedDevices = ['web', 'mobile', 'tablet', 'desktop'];
    
    if (!supportedDevices.includes(device)) {
      return {
        isValid: false,
        error: { code: 1005, message: 'Device not supported' }
      };
    }

    return { isValid: true };
  }

  /**
   * Validate currency
   */
  static validateCurrency(currency: string): IValidationResult {
    try {
      // Load supported currencies dynamically from bet_setting.json
      const fs = require('fs');
      const path = require('path');
      const betSettingPath = path.join(__dirname, '../../private/fortune_ace_super_scatter/bet_setting.json');
      const betSettingData = JSON.parse(fs.readFileSync(betSettingPath, 'utf8'));
      
      // Extract all currency codes from bet_setting.json
      const supportedCurrencies = betSettingData.map((item: any) => item.currency.code);
      
      if (!supportedCurrencies.includes(currency)) {
        return {
          isValid: false,
          error: { code: 1006, message: `Currency '${currency}' not supported by game` }
        };
      }

      return { isValid: true };
    } catch (error) {
      // Fallback to hardcoded list if file reading fails
      const fallbackCurrencies = ['USD', 'EUR', 'BRL', 'TRY', 'RUB'];
      
      if (!fallbackCurrencies.includes(currency)) {
        return {
          isValid: false,
          error: { code: 1006, message: `Currency '${currency}' not supported by game` }
        };
      }

      return { isValid: true };
    }
  }

  /**
   * Simple validation for bet settings - simplified for new players
   */
  static validateBetSetting(betSettingString: string): IValidationResult {
    if (!betSettingString) {
      return { isValid: true }; // Optional parameter
    }

    // For new players, use simple default RTP
    try {
      const betSetting = JSON.parse(betSettingString);
      
      // Simple validation - just check if it's valid JSON with basic structure
      if (typeof betSetting !== 'object') {
        return {
          isValid: false,
          error: { code: 1007, message: 'Invalid bet setting format' }
        };
      }

      return { isValid: true };
    } catch (e) {
      return {
        isValid: false,
        error: { code: 1007, message: 'Invalid bet setting format' }
      };
    }
  }

  /**
   * Validate amount (for transactions)
   */
  static validateAmount(amount: number): IValidationResult {
    if (typeof amount !== 'number' || amount < 0) {
      return {
        isValid: false,
        error: { code: 1006, message: 'Invalid amount' }
      };
    }

    return { isValid: true };
  }

  /**
   * Validate player ID format
   */
  static validatePlayerId(playerId: string): IValidationResult {
    if (!playerId || typeof playerId !== 'string' || playerId.trim().length === 0) {
      return {
        isValid: false,
        error: { code: 1002, message: 'Invalid player ID' }
      };
    }

    return { isValid: true };
  }

  /**
   * Comprehensive validation for multiple fields
   */
  static validateMultiple(validations: Array<() => IValidationResult>): IValidationResult {
    for (const validation of validations) {
      const result = validation();
      if (!result.isValid) {
        return result;
      }
    }
    return { isValid: true };
  }
}
