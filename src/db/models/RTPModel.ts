import { Schema, model, Document } from 'mongoose';

// Interface for RTP Model - simplified structure
export interface IRTPModel extends Document {
  game_name: string;           // Name of the game (e.g., "fortune_ace_super_scatter")
  operator_id?: string;        // Operator ID (nullable)
  name?: string;               // RTP name (e.g., "testq_1_95")
  rtp_value: number;           // RTP value (default 97)
  value: number;               // Current balance/value for this RTP setting
  created_at: Date;
  updated_at: Date;
}

// RTP Schema - simple structure like in the image
const RTPSchema = new Schema<IRTPModel>({
  game_name: {
    type: String,
    required: true,
    default: 'fortune_ace_super_scatter',
    index: true
  },
  operator_id: {
    type: String,
    required: false,
    default: null,
    index: true
  },
  name: {
    type: String,
    required: false,
    default: null,
    index: true
  },
  rtp_value: {
    type: Number,
    required: true,
    default: 97,
    min: 0,    // Minimum RTP 0% (cho phép test với giá trị thấp hơn)
    max: 99     // Maximum RTP 99%
  },
  value: {
    type: Number,
    required: true,
    default: 0  // Starting balance for this RTP setting
  }
}, {
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  collection: 'slotgen_fortuneacesuperscatter_rtp'
});

// Create index for efficient queries
RTPSchema.index({ game_name: 1, rtp_value: 1 }, { unique: true });
RTPSchema.index({ operator_id: 1 });

export const RTPModel = model<IRTPModel>('RTPModel', RTPSchema);