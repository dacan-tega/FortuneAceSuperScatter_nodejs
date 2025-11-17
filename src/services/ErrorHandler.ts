import { Response } from 'express';

export interface IErrorResponse {
  success: boolean;
  message: string;
  error: {
    code: number;
    message: string;
  };
}

export class ErrorHandler {
  /**
   * Standard error response format
   */
  static sendError(res: Response, statusCode: number, errorCode: number, message: string, details?: any): void {
    const errorResponse: IErrorResponse = {
      success: false,
      message: message,
      error: {
        code: errorCode,
        message: message
      }
    };

    if (details && process.env.NODE_ENV === 'development') {
      (errorResponse as any).details = details;
    }

    res.status(statusCode).json(errorResponse);
  }

  /**
   * Success response format
   */
  static sendSuccess(res: Response, data: any, message: string = 'Success'): void {
    res.status(200).json({
      success: true,
      message: message,
      data: data
    });
  }

  /**
   * Authentication errors
   */
  static sendAuthError(res: Response, error: { code: number; message: string }): void {
    this.sendError(res, 401, error.code, error.message);
  }

  /**
   * Validation errors
   */
  static sendValidationError(res: Response, error: { code: number; message: string }): void {
    this.sendError(res, 400, error.code, error.message);
  }

  /**
   * Not found errors
   */
  static sendNotFoundError(res: Response, error: { code: number; message: string }): void {
    this.sendError(res, 404, error.code, error.message);
  }

  /**
   * Server errors
   */
  static sendServerError(res: Response, error: { code: number; message: string }, details?: any): void {
    this.sendError(res, 500, error.code, error.message, details);
  }

  /**
   * Standard error codes
   */
  static ErrorCodes = {
    // Authentication errors (1000-1099)
    API_KEY_REQUIRED: { code: 1001, message: 'API key is required' },
    PLAYER_NOT_FOUND: { code: 1002, message: 'Player not found' },
    INVALID_API_KEY: { code: 1003, message: 'Invalid API key' },
    SESSION_NOT_FOUND: { code: 1004, message: 'Session not found' },
    INVALID_TOKEN: { code: 1005, message: 'Invalid or expired token' },
    INVALID_AUTH_HEADER: { code: 1006, message: 'Invalid authorization header' },
    
    // Validation errors (1100-1199)
    MISSING_PARAMETERS: { code: 1002, message: 'Missing required parameters' },
    INVALID_ACTION: { code: 1007, message: 'Invalid action' },
    ACTION_NOT_SUPPORTED: { code: 1008, message: 'Action not supported' },
    INVALID_BET_PARAMS: { code: 1009, message: 'Invalid bet parameters' },
    INSUFFICIENT_BALANCE: { code: 1010, message: 'Insufficient balance' },
    
    // Game errors (2000-2999)
    GAME_CONFIG_ERROR: { code: 5002, message: 'Failed to load game configuration' },
    
    // Server errors (5000-5999)
    INTERNAL_ERROR: { code: 5001, message: 'Internal server error' },
    SESSION_LOAD_FAIL: { code: 5002, message: 'Failed to load session' },
    SPIN_FAILED: { code: 5003, message: 'Spin action failed' }
  };

  /**
   * Handle async errors in Express routes
   */
  static wrapAsync(fn: Function) {
    return (req: any, res: any, next: any) => {
      Promise.resolve(fn(req, res, next)).catch(next);
    };
  }

  /**
   * Log error with context
   */
  static logError(context: string, error: any, additionalInfo?: any): void {
    console.error(`❌ [${context}] Error:`, error);
    if (additionalInfo) {
      console.error(`📋 [${context}] Additional info:`, additionalInfo);
    }
  }
}
