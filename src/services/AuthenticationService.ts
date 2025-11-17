import jwt from 'jsonwebtoken';
import { Request } from 'express';

export interface IAuthResult {
  success: boolean;
  user?: any;
  error?: {
    code: number;
    message: string;
  };
}

export class AuthenticationService {
  private static JWT_SECRET = process.env.JWT_SECRET || 'default-secret-key';
  private static WALLET_API_KEY = process.env.WALLET_API_KEY;

  /**
   * Validate API Key from X-Hub-Token header
   */
  static validateApiKey(req: Request): IAuthResult {
    // HTTP headers are case-insensitive, Express normalizes them to lowercase
    const apiKey = req.headers['x-hub-token'] as string;
    
    if (!apiKey) {
      return {
        success: false,
        error: { code: 1001, message: 'API key is required' }
      };
    }

    if (apiKey !== this.WALLET_API_KEY) {
      return {
        success: false,
        error: { code: 1003, message: 'Invalid API key' }
      };
    }

    return { success: true };
  }

  /**
   * Validate JWT token from Authorization Bearer header
   */
  static validateJwtToken(req: Request): IAuthResult {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return {
        success: false,
        error: { code: 1006, message: 'Invalid authorization header' }
      };
    }

    try {
      const token = authHeader.substring(7);
      const decoded = jwt.verify(token, this.JWT_SECRET) as any;
      
      return {
        success: true,
        user: decoded
      };
    } catch (error) {
      return {
        success: false,
        error: { code: 1005, message: 'Invalid or expired token' }
      };
    }
  }

  /**
   * Extract token from x-ncash-token header
   */
  static extractGameToken(req: Request): string | null {
    return req.headers['x-ncash-token'] as string || null;
  }

  /**
   * Generate JWT token
   */
  static generateJwtToken(payload: any, expiresIn: string = '24h'): string {
    return jwt.sign(payload, this.JWT_SECRET, { expiresIn } as jwt.SignOptions);
  }

  /**
   * Unified authentication for different auth types
   */
  static authenticate(req: Request, authType: 'api-key' | 'jwt' | 'game-token'): IAuthResult {
    switch (authType) {
      case 'api-key':
        return this.validateApiKey(req);
      case 'jwt':
        return this.validateJwtToken(req);
      case 'game-token':
        const token = this.extractGameToken(req);
        if (!token) {
          return {
            success: false,
            error: { code: 1003, message: 'x-ncash-token header is required' }
          };
        }
        return { success: true, user: { token } };
      default:
        return {
          success: false,
          error: { code: 1007, message: 'Unsupported authentication type' }
        };
    }
  }
}
