import { RTPModel, IRTPModel } from '../db/models/RTPModel';

export class RTPService {
  private static instance: RTPService;

  public static getInstance(): RTPService {
    if (!RTPService.instance) {
      RTPService.instance = new RTPService();
    }
    return RTPService.instance;
  }

  /**
   * Helper: Build query object for RTP operations
   */
  private buildRTPQuery(rtpValue: number, operatorId?: string): any {
    const query: any = { rtp_value: rtpValue };
    if (operatorId) {
      query.operator_id = operatorId;
    }
    return query;
  }

  /**
   * Helper: Find RTP record by value
   */
  private async findRTPRecord(rtpValue: number, operatorId?: string): Promise<IRTPModel | null> {
    try {
      return await RTPModel.findOne(this.buildRTPQuery(rtpValue, operatorId));
    } catch (error) {
      console.error('❌ [RTP-FIND] Error finding RTP record:', error);
      return null;
    }
  }

  /**
   * Initialize RTP for a game with specific RTP value
   */
  public async initializePlayerRTP(data: {
    playerId: string;
    username: string;
    initialRtp?: number;
    operatorId?: string;
    betSetting?: any; // Add betSetting parameter
  }): Promise<IRTPModel> {
    try {
      const rtpValue = data.initialRtp || 97;
      
      // Check if RTP record already exists for this RTP value
      const existingRTP = await this.findRTPRecord(rtpValue, data.operatorId);
      if (existingRTP) {
        console.log(`🔍 [RTP-INIT] Using existing RTP ${rtpValue}% record with value: ${existingRTP.value}`);
        return existingRTP;
      }

      // Generate rtpName from betSetting or use default
      console.log("data.betSetting", data.betSetting);
      const rtpName = (data.betSetting?.name && data.betSetting?.rtp) 
        ? `${data.betSetting.name}_${Number(data.betSetting.rtp) * 100}` 
        : `rtp_${rtpValue}`;
        
      console.log(`🎯 [RTP-INIT] Generated rtpName: ${rtpName}`);
      
      const newRTP = new RTPModel({
        game_name: 'fortune_ace_super_scatter',
        operator_id: data.operatorId || null,
        name: rtpName,  // Set generated name
        rtp_value: rtpValue,
        value: 0
      });

      await newRTP.save();
      console.log(`✅ [RTP-INIT] Created new RTP ${rtpValue}% record "${rtpName}" with value: 0`);
      return newRTP;
    } catch (error) {
      console.error('❌ [RTP-INIT] Error initializing RTP:', error);
      throw error;
    }
  }

  /**
   * Record bet amount - add to value (increase net loss)
   */
  public async recordBet(data: { playerId: string; betAmount: number; rtpValue?: number }): Promise<void> {
    try {
      if (!data.rtpValue) {
        console.error(`❌ [RTP-BET] rtpValue is required`);
        return;
      }

      const rtpRecord = await this.findRTPRecord(data.rtpValue);
      if (!rtpRecord) {
        console.error(`❌ [RTP-BET] No RTP record found for RTP value: ${data.rtpValue}`);
        return;
      }

      console.log("🔍 [RTP-BET] BEFORE - value:", rtpRecord.value, "bet:", data.betAmount);
      rtpRecord.value += data.betAmount;
      console.log("🔍 [RTP-BET] AFTER - value:", rtpRecord.value);
      
      await rtpRecord.save();
      console.log("✅ [RTP-BET] SAVED successfully");
    } catch (error) {
      console.error('❌ [RTP-BET] Error recording bet:', error);
      throw error;
    }
  }

  /**
   * Update RTP with win amount - subtract from value (reduce net loss)
   */
  public async updateRTP(data: { playerId: string; betAmount: number; winAmount: number; rtpValue?: number }): Promise<void> {
    try {
      if (!data.rtpValue) {
        console.error(`❌ [RTP-UPDATE] rtpValue is required`);
        return;
      }

      const rtpRecord = await this.findRTPRecord(data.rtpValue);
      if (!rtpRecord) {
        console.error(`❌ [RTP-UPDATE] No RTP record found for RTP value: ${data.rtpValue}`);
        return;
      }

      console.log("🎯 [RTP-WIN] BEFORE - value:", rtpRecord.value, "win:", data.winAmount);
      rtpRecord.value -= data.winAmount;
      console.log("🎯 [RTP-WIN] AFTER - value:", rtpRecord.value);
      
      await rtpRecord.save();
      console.log(`✅ [RTP-WIN] SAVED - RTP ${rtpRecord.rtp_value}% net loss: ${rtpRecord.value}`);
    } catch (error) {
      console.error('❌ [RTP-UPDATE] Error updating RTP:', error);
      throw error;
    }
  }
}
