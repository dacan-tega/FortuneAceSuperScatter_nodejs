import { Schema, model, Document } from 'mongoose';

// Interface for Session Data - flattened structure
export interface ISessionData {
  free_mode: boolean;
  free_num: number;
  freespin_win: number;
  total_win: number;
  total_multi: number;
  base_bet: number;
  parent_id: string;
  wild: any[];
  bet_size: number;
  bet_level: number;
  bet_amount: number;
  total_freespin: number;
  drop_freespin: number;
  multi_reel1: number;
  multi_reel2: number;
  multi_reel3: number;
  count_symbol_multi: number;
  end_free: boolean;
  symbol_freespin: string;
  array_freespin: any[];
  
  // Flattened bet configuration fields (prioritize from betSetting input)
  size_list: number[];      // Renamed from betSizes
  minBet: number;
  maxBet: number;
  baseBet: number;
  rtp: number;
  
  // Currency formatting settings
  currency_prefix?: string;
  currency_suffix?: string;
  currency_decimal?: string;
  currency_thousand?: string;
}

// Interface for Fortune Ace Super Scatter Player
export interface IFortuneAceSuperScatterPlayer extends Document {
  id_num?: number;  // Auto-increment ID field
  uuid: string;
  credit: number;
  client_ip: string;
  device_info: string;
  last_login: Date;
  user_name: string;
  session_data: ISessionData;
  is_seamless: boolean;
  player_uuid?: string;
  
  // Additional user fields for unified player management
  email?: string;
  password?: string;
  language: string;
  currency: string;
  device: string;
  userType: 'user' | 'admin' | 'external' | 'internal' | 'vip';
  isActive: boolean;
  isDemo: boolean;
  mode?: 'demo' | 'real';
  hubToken?: string;
  current_rtp?: number; // Track current RTP value being used
  
  createdAt?: Date;
  updatedAt?: Date;
}

// Session Data Schema - with flattened bet configuration
const SessionDataSchema = new Schema<ISessionData>({
  free_mode: { type: Boolean, default: false },
  free_num: { type: Number, default: 0 },
  freespin_win: { type: Number, default: 0 },
  total_win: { type: Number, default: 0 },
  total_multi: { type: Number, default: 0 },
  base_bet: { type: Number, required: true },
  parent_id: { type: String, default: '0' },
  wild: { type: [], default: [] },
  bet_size: { type: Number, required: true },
  bet_level: { type: Number, required: true },
  bet_amount: { type: Number, required: true },
  total_freespin: { type: Number, default: 0 },
  drop_freespin: { type: Number, default: 0 },
  multi_reel1: { type: Number, default: 0 },
  multi_reel2: { type: Number, default: 0 },
  multi_reel3: { type: Number, default: 0 },
  count_symbol_multi: { type: Number, default: 0 },
  end_free: { type: Boolean, default: true },
  symbol_freespin: { type: String, default: '' },
  array_freespin: { type: [], default: [] },
  
  // Flattened bet configuration fields (prioritize from betSetting input)
  size_list: { type: [Number], default: [0.1, 0.5, 1, 2.5, 5, 10] },
  minBet: { type: Number, default: 0.10 },
  maxBet: { type: Number, default: 3000.00 },
  baseBet: { type: Number, default: 1.00 },
  rtp: { type: Number, default: 0.97 },
  
  // Currency formatting settings
  currency_prefix: { type: String, default: '$' },
  currency_suffix: { type: String, default: '' },
  currency_decimal: { type: String, default: '.' },
  currency_thousand: { type: String, default: ',' }
}, { _id: false });

// Fortune Ace Super Scatter Player Schema
const FortuneAceSuperScatterPlayerSchema = new Schema<IFortuneAceSuperScatterPlayer>({
  id_num: {
    type: Number,
    unique: true,
    sparse: true
  },
  uuid: { 
    type: String, 
    required: true, 
    unique: true 
  },
  credit: { 
    type: Number, 
    required: true, 
    default: 0 
  },
  client_ip: { 
    type: String, 
    required: true 
  },
  device_info: { 
    type: String, 
    required: true 
  },
  last_login: { 
    type: Date, 
    required: true, 
    default: Date.now 
  },
  user_name: { 
    type: String, 
    required: true,
    unique: true 
  },
  session_data: { 
    type: SessionDataSchema, 
    required: true 
  },
  is_seamless: { 
    type: Boolean, 
    required: true, 
    default: true 
  },
  player_uuid: { 
    type: String, 
    index: true 
  },
  
  // Additional user fields for unified player management
  email: {
    type: String,
    trim: true,
    lowercase: true
  },
  password: {
    type: String,
    minlength: 6
  },
  language: {
    type: String,
    required: true,
    enum: ['en', 'vi', 'th', 'zh', 'tr', 'pt', 'es', 'it', 'ru', 'ja', 'ko', 'de', 'sv', 'fr', 'nl', 'pl', 'cs', 'hu', 'ro', 'bg', 'hr'],
    default: 'en'
  },
  currency: {
    type: String,
    required: true,
    enum: ['USD', 'EUR', 'BTC', 'ETH', 'USDT', 'VND', 'BRL', 'TRY', 'RUB'],
    default: 'USD'
  },
  device: {
    type: String,
    required: true,
    enum: ['web', 'mobile', 'tablet', 'desktop'],
    default: 'web'
  },
  userType: {
    type: String,
    enum: ['user', 'admin', 'external', 'internal', 'vip'],
    default: 'external'
  },
  isActive: {
    type: Boolean,
    default: true
  },
  isDemo: {
    type: Boolean,
    default: false
  },
  mode: {
    type: String,
    enum: ['demo', 'real'],
    default: 'demo'
  },
  hubToken: {
    type: String
  },
  current_rtp: {
    type: Number,
    default: 97,
    min: 0,    // Minimum RTP 70% (cho phép test với giá trị thấp)
    max: 99
  }
}, {
  timestamps: true,
  collection: 'slotgen_fortuneacesuperscatter_players'
});

// Create compound index for efficient queries
FortuneAceSuperScatterPlayerSchema.index({ player_uuid: 1, is_seamless: 1 });
FortuneAceSuperScatterPlayerSchema.index({ user_name: 1 });
FortuneAceSuperScatterPlayerSchema.index({ email: 1 });
FortuneAceSuperScatterPlayerSchema.index({ userType: 1 });
FortuneAceSuperScatterPlayerSchema.index({ isActive: 1 });
FortuneAceSuperScatterPlayerSchema.index({ createdAt: -1 });

// Auto-increment id_num field before saving
FortuneAceSuperScatterPlayerSchema.pre('save', async function (next) {
  if (!this.id_num) {
    try {
      // Use mongoose.model to avoid circular reference
      const Player = this.constructor as any;
      const lastPlayer = await Player.findOne({}, {}, { sort: { id_num: -1 } });
      
      // Handle case where lastPlayer.id_num might be undefined
      if (lastPlayer && typeof lastPlayer.id_num === 'number') {
        this.id_num = lastPlayer.id_num + 1;
      } else {
        this.id_num = 1; // Start from 1 if no valid id_num found
      }
    } catch (error) {
      return next(error as Error);
    }
  }
  next();
});

export const FortuneAceSuperScatterPlayer = model<IFortuneAceSuperScatterPlayer>('FortuneAceSuperScatterPlayer', FortuneAceSuperScatterPlayerSchema);
