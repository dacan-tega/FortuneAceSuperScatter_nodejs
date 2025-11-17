import express, { Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';
import path from 'path';

// Load environment variables FIRST
dotenv.config();

import DatabaseConfig from './config/database';

// Import routes AFTER loading environment variables
import externalRoutes from './routes/external';
import fortuneAceSuperScatterRoutes from './routes/fortuneacesuperscatter';

const app = express();
const PORT = process.env.PORT || 4100;

// Security middleware
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'", "data:", "blob:"],
      scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'", "data:", "blob:"],
      styleSrc: ["'self'", "'unsafe-inline'", "data:", "blob:"],
      imgSrc: ["'self'", "data:", "blob:", "https:", "http:"],
      connectSrc: ["'self'", "data:", "blob:", "https:", "http:", "ws:", "wss:"],
      fontSrc: ["'self'", "data:", "blob:"],
      objectSrc: ["'none'"],
      mediaSrc: ["'self'", "data:", "blob:"],
      frameSrc: ["'self'"],
    },
  },
}));

// CORS configuration - Allow all origins if ALLOWED_ORIGINS is *
const allowedOrigins = process.env.ALLOWED_ORIGINS === '*' 
  ? true 
  : [
      'http://localhost:3000',
      'http://localhost:3001', 
      'https://preview.construct.net',
      'https://editor.construct.net',
      ...(process.env.ALLOWED_ORIGINS?.split(',') || [])
    ];

app.use(cors({
  origin: allowedOrigins,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-ncash-token', 'X-HUB-Token']
}));

// Additional CORS headers for preflight requests
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', req.headers.origin || '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-ncash-token');
  res.header('Access-Control-Allow-Credentials', 'true');
  
  if (req.method === 'OPTIONS') {
    res.sendStatus(200);
    return;
  }
  next();
});

// Rate limiting
// const limiter = rateLimit({
//   windowMs: 15 * 60 * 1000, // 15 minutes
//   max: 100, // limit each IP to 100 requests per windowMs
//   message: {
//     error: {
//       code: 429,
//       message: 'Too many requests from this IP, please try again later.'
//     }
//   }
// });

// app.use(limiter);

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Request logging middleware
app.use((req, res, next) => {
  next();
});

// Route handlers following MVC pattern
app.use('/api', externalRoutes);
app.use('/api/fortuneacesuperscatter', fortuneAceSuperScatterRoutes);

// Serve Fortune Ace Super Scatter game static files
app.use('/log_history', express.static(path.join(__dirname, '../load_transaction')));

// Game launcher route - serves index.html
app.get('/log_history', (req: Request, res: Response) => {
  res.sendFile(path.join(__dirname, '../load_transaction/index.html'));
});

// Alternative route for direct game access
app.get('/fortune-tiger', (req: Request, res: Response) => {
  res.sendFile(path.join(__dirname, '../load_transaction/index.html'));
});

// Root endpoint with API documentation
app.get('/', (req: Request, res: Response) => {
  res.json({
    name: 'Fortune Ace Super Scatter API Server',
    version: '1.0.0',
    status: 'running',
    endpoints: {
      'POST /api/launch': 'Launch Fortune Ace Super Scatter game session',
      'POST /api/spin': 'Place a bet and spin the reels',
      'POST /api/balance': 'Get player balance',
      'GET /api/config': 'Get game configuration',
      'POST /api/user/create': 'Create new user',
      'POST /api/user/login': 'User login'
    },
    documentation: 'Contact administrator for detailed API documentation'
  });
});

// Error handling middleware
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error('Error:', err);
  res.status(500).json({
    error: {
      code: 500,
      message: 'Internal server error'
    }
  });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({
    error: {
      code: 404,
      message: 'Endpoint not found'
    }
  });
});

// Start server
const startServer = async () => {
  try {
    // Initialize database connection
    const dbConfig = DatabaseConfig.getInstance();
    await dbConfig.connect();
    
    // Start Express server
    app.listen(PORT, () => {
      console.log(`🚀 Server running on http://localhost:${PORT}`);
      console.log(`🌍 CORS allowed origins: ${process.env.ALLOWED_ORIGINS}`);
      console.log(`🔗 Frontend URL: ${process.env.FRONTEND_URL}`);
    });
    
  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
};

// Handle graceful shutdown
process.on('SIGINT', async () => {
  try {
    const dbConfig = DatabaseConfig.getInstance();
    await dbConfig.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error during shutdown:', error);
    process.exit(1);
  }
});

process.on('SIGTERM', async () => {
  try {
    const dbConfig = DatabaseConfig.getInstance();
    await dbConfig.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error during shutdown:', error);
    process.exit(1);
  }
});

// Start the server
startServer();

export default app;
