import { Schema, model, Document } from 'mongoose';

// Interface for FortuneAceSuperScatterSpinLogs Model
export interface IFortuneAceSuperScatterSpinLogs extends Document {
  uuid: string;
  parent_id: string;
  credit: number;
  total_bet: string;
  win_amount: string;
  win_multi: string;
  result: string;
  result_json: any[];
  total_multi: number;
  transaction: string;
  player_id: string;
  response_data: any; // New field to store response data sent to client
  created_at: Date;
  updated_at: Date;
}

// FortuneAceSuperScatterSpinLogs Schema
const FortuneAceSuperScatterSpinLogsSchema = new Schema<IFortuneAceSuperScatterSpinLogs>({
  uuid: {
    type: String,
    required: true,
    unique: true,
    default: () => require('crypto').randomBytes(16).toString('hex')
  },
  parent_id: {
    type: String,
    required: true,
    default: '0'
  },
  credit: {
    type: Number,
    required: true
  },
  total_bet: {
    type: String,
    required: true
  },
  win_amount: {
    type: String,
    required: true
  },
  win_multi: {
    type: String,
    required: true
  },
  result: {
    type: String,
    required: true
  },
  result_json: {
    type: Schema.Types.Mixed,
    required: true
  },
  total_multi: {
    type: Number,
    required: true,
    default: 1
  },
  transaction: {
    type: String,
    required: true
  },
  player_id: {
    type: String,
    required: true
  },
  response_data: {
    type: Schema.Types.Mixed,
    required: false,
    default: null
  }
}, {
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  collection: 'fortune_ace_super_scatter_spin_logs'
});

// Indexes for better performance
FortuneAceSuperScatterSpinLogsSchema.index({ player_id: 1, parent_id: 1 });
FortuneAceSuperScatterSpinLogsSchema.index({ created_at: -1 });
FortuneAceSuperScatterSpinLogsSchema.index({ uuid: 1 }, { unique: true });

export const FortuneAceSuperScatterSpinLogs = model<IFortuneAceSuperScatterSpinLogs>('FortuneAceSuperScatterSpinLogs', FortuneAceSuperScatterSpinLogsSchema);
