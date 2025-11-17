import { Request, Response, NextFunction } from 'express';

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    username: string;
    balance: number;
  };
}

/**
 * Simple authentication middleware
 * For demo purposes - in production, use JWT or proper session management
 */
export const authenticate = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    // For now, we'll use a simple API key or create a mock user
    const authHeader = req.headers.authorization;
    const apiKey = req.headers['x-api-key'] as string;

    // Demo mode - create a mock user if no auth provided
    if (!authHeader && !apiKey) {
      // Create demo user for testing
      req.user = {
        id: 'demo-user-' + Date.now(),
        username: 'Demo Player',
        balance: 1000.00
      };
      return next();
    }

    // Simple API key authentication
    if (apiKey) {
      const validApiKeys = process.env.VALID_API_KEYS?.split(',') || ['demo-key', 'test-key'];
      
      if (validApiKeys.includes(apiKey)) {
        req.user = {
          id: `api-user-${apiKey}`,
          username: `API User (${apiKey})`,
          balance: 5000.00
        };
        return next();
      }
    }

    // JWT authentication (placeholder for future implementation)
    if (authHeader?.startsWith('Bearer ')) {
      const token = authHeader.substring(7);
      
      // TODO: Implement JWT verification
      // For now, just accept any token for demo
      req.user = {
        id: 'jwt-user-' + Date.now(),
        username: 'JWT User',
        balance: 2000.00
      };
      return next();
    }

    // If we reach here, authentication failed
    res.status(401).json({
      success: false,
      message: 'Authentication required. Use X-API-Key header or Authorization Bearer token.'
    });

  } catch (error) {
    console.error('Authentication error:', error);
    res.status(500).json({
      success: false,
      message: 'Authentication service error'
    });
  }
};

/**
 * Optional authentication - allows both authenticated and guest users
 */
export const optionalAuth = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;
    const apiKey = req.headers['x-api-key'] as string;

    if (authHeader || apiKey) {
      // If auth headers provided, try to authenticate
      return authenticate(req, res, next);
    } else {
      // No auth provided - create guest user
      req.user = {
        id: 'guest-' + Date.now(),
        username: 'Guest Player',
        balance: 100.00
      };
      return next();
    }
  } catch (error) {
    console.error('Optional auth error:', error);
    // On error, still allow as guest
    req.user = {
      id: 'guest-error-' + Date.now(),
      username: 'Guest Player',
      balance: 100.00
    };
    next();
  }
};
