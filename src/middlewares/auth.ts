import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

export const authenticateToken = (req: Request, res: Response, next: NextFunction): void => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    res.status(401).json({ error: 'Authentication token required' });
    return;
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'external-game-secret-key');
    (req as any).user = decoded;
    next();
  } catch (error) {
    res.status(403).json({ error: 'Invalid or expired token' });
    return;
  }
};

export const validateHubToken = (req: Request, res: Response, next: NextFunction): void => {
  const hubToken = req.headers['X-HUB-Token'];
  
  if (!hubToken) {
    res.status(401).json({ 
      error: 'Hub token required for real mode' 
    });
    return;
  }

  // Validate hub token format and signature
  try {
    // Add your hub token validation logic here
    // For now, basic validation
    if (typeof hubToken !== 'string' || hubToken.length < 10) {
      res.status(403).json({ 
        error: 'Invalid hub token format' 
      });
      return;
    }
    
    (req as any).hubToken = hubToken;
    next();
  } catch (error) {
    res.status(403).json({ 
      error: 'Invalid hub token' 
    });
    return;
  }
};
