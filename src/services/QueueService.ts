import { EventEmitter } from 'events';

// Interface for queue job
export interface IQueueJob {
  id: string;
  type: 'settle_and_rtp' | 'cancel_transaction' | 'balance_sync' | 'rtp_update' | 'bonus_award';
  data: any;
  attempts: number;
  maxAttempts: number;
  createdAt: Date;
  scheduledAt?: Date;
  delay?: number;
}

// Interface for job result
export interface IJobResult {
  success: boolean;
  data?: any;
  error?: string;
}

/**
 * Simple In-Memory Queue Service for handling background tasks
 * Can be replaced with Redis Bull Queue for production
 */
export class QueueService extends EventEmitter {
  private static instance: QueueService;
  private jobs: Map<string, IQueueJob> = new Map();
  private processing: Set<string> = new Set();
  private workers: Map<string, (job: IQueueJob) => Promise<IJobResult>> = new Map();
  private isRunning: boolean = false;

  private constructor() {
    super();
    this.setupDefaultWorkers();
  }

  public static getInstance(): QueueService {
    if (!QueueService.instance) {
      QueueService.instance = new QueueService();
    }
    return QueueService.instance;
  }

  /**
   * Setup default workers for different job types
   */
  private setupDefaultWorkers(): void {
    // Worker for RTP update only (fast, background task)
    this.registerWorker('rtp_update', async (job: IQueueJob) => {
      try {
        const { RTPService } = await import('./RTPService');
        const rtpService = RTPService.getInstance();
        
        const { playerId, betAmount, winAmount, rtpValue } = job.data;

        console.log(`🔄 [QUEUE] Processing rtp_update job: ${job.id}`);

        await rtpService.updateRTP({
          playerId,
          betAmount,
          winAmount,
          rtpValue
        });

        console.log(`✅ [QUEUE] Completed rtp_update job: ${job.id}`);
        
        return {
          success: true,
          data: { rtpUpdated: true }
        };

      } catch (error) {
        console.error(`❌ [QUEUE] Error in rtp_update job ${job.id}:`, error);
        return {
          success: false,
          error: error instanceof Error ? error.message : String(error)
        };
      }
    });

    // Register settle and RTP worker
    this.registerWorker('settle_and_rtp', async (job: IQueueJob) => {
      try {
        // Dynamic imports to avoid circular dependencies
        const { RemoteWalletService } = require('./RemoteWalletService');
        const { RTPService } = require('./RTPService');
        
        const remoteWalletService = new RemoteWalletService();
        const rtpService = RTPService.getInstance();
        
        const {
          username,
          winAmount,
          transactionId,
          gameResult,
          playerId,
          betAmount,
          rtpValue
        } = job.data;

        console.log(`🔄 [QUEUE] Processing settle_and_rtp job: ${job.id}`);

        // Step 1: Remote wallet settle
        const settleResponse = await remoteWalletService.settle(
          username,
          winAmount,
          transactionId,
          gameResult
        );

        if (!settleResponse.success) {
          throw new Error(`Remote wallet settle failed: ${settleResponse.error}`);
        }

        // Step 2: Update RTP after successful settle
        await rtpService.updateRTP({
          playerId,
          betAmount,
          winAmount,
          rtpValue
        });

        console.log(`✅ [QUEUE] Completed settle_and_rtp job: ${job.id}`);
        
        return {
          success: true,
          data: {
            settleResponse,
            rtpUpdated: true
          }
        };

      } catch (error) {
        console.error(`❌ [QUEUE] Error in settle_and_rtp job ${job.id}:`, error);
        return {
          success: false,
          error: error instanceof Error ? error.message : String(error)
        };
      }
    });

    this.registerWorker('cancel_transaction', async (job: IQueueJob) => {
      try {
        const { RemoteWalletService } = require('./RemoteWalletService');
        const remoteWalletService = new RemoteWalletService();
        
        const { username, amount, transactionId } = job.data;

        console.log(`🔄 [QUEUE] Processing cancel_transaction job: ${job.id}`);

        const cancelResponse = await remoteWalletService.cancel(
          username,
          amount,
          transactionId
        );

        console.log(`✅ [QUEUE] Completed cancel_transaction job: ${job.id}`);
        
        return {
          success: true,
          data: cancelResponse
        };

      } catch (error) {
        console.error(`❌ [QUEUE] Error in cancel_transaction job ${job.id}:`, error);
        return {
          success: false,
          error: error instanceof Error ? error.message : String(error)
        };
      }
    });

    this.registerWorker('bonus_award', async (job: IQueueJob) => {
      try {
        const { RemoteWalletService } = require('./RemoteWalletService');
        const remoteWalletService = new RemoteWalletService();
        
        const { username, bonusAmount, transactionId, gameResult, gameId } = job.data;

        console.log(`🎁 [QUEUE] Processing bonus_award job: ${job.id}`);

        const bonusResponse = await remoteWalletService.bonus(
          username,
          bonusAmount,
          transactionId,
          gameId,
          gameResult
        );

        console.log(`✅ [QUEUE] Completed bonus_award job: ${job.id}`);
        
        return {
          success: true,
          data: bonusResponse
        };

      } catch (error) {
        console.error(`❌ [QUEUE] Error in bonus_award job ${job.id}:`, error);
        return {
          success: false,
          error: error instanceof Error ? error.message : String(error)
        };
      }
    });
  }

  /**
   * Register a worker function for a specific job type
   */
  public registerWorker(
    jobType: string, 
    workerFn: (job: IQueueJob) => Promise<IJobResult>
  ): void {
    this.workers.set(jobType, workerFn);
  }

  /**
   * Add a job to the queue
   */
  public async addJob(
    type: IQueueJob['type'],
    data: any,
    options: {
      delay?: number;
      maxAttempts?: number;
      priority?: number;
    } = {}
  ): Promise<string> {
    const jobId = this.generateJobId();
    const now = new Date();
    
    const job: IQueueJob = {
      id: jobId,
      type,
      data,
      attempts: 0,
      maxAttempts: options.maxAttempts || 3,
      createdAt: now,
      scheduledAt: options.delay ? new Date(now.getTime() + options.delay) : now,
      delay: options.delay
    };

    this.jobs.set(jobId, job);
    
    console.log(`📝 [QUEUE] Added job ${jobId} of type ${type}${options.delay ? ` with delay ${options.delay}ms` : ''}`);
    
    // Start processing if not already running
    if (!this.isRunning) {
      this.startProcessing();
    }

    return jobId;
  }

  /**
   * Start processing jobs
   */
  public startProcessing(): void {
    if (this.isRunning) {
      return;
    }

    this.isRunning = true;
    console.log('🚀 [QUEUE] Started job processing');
    
    // Process jobs every 1000ms
    this.processJobs();
    setInterval(() => this.processJobs(), 1000);
  }

  /**
   * Stop processing jobs
   */
  public stopProcessing(): void {
    this.isRunning = false;
    console.log('🛑 [QUEUE] Stopped job processing');
  }

  /**
   * Process pending jobs
   */
  private async processJobs(): Promise<void> {
    if (!this.isRunning) {
      return;
    }

    const now = new Date();
    const pendingJobs = Array.from(this.jobs.values())
      .filter(job => 
        !this.processing.has(job.id) &&
        job.attempts < job.maxAttempts &&
        (!job.scheduledAt || job.scheduledAt <= now)
      )
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

    // Process up to 5 jobs concurrently
    const concurrentLimit = 5;
    const jobsToProcess = pendingJobs.slice(0, concurrentLimit);

    const promises = jobsToProcess.map(job => this.processJob(job));
    
    if (promises.length > 0) {
      await Promise.allSettled(promises);
    }
  }

  /**
   * Process a single job
   */
  private async processJob(job: IQueueJob): Promise<void> {
    this.processing.add(job.id);
    job.attempts++;

    try {
      const worker = this.workers.get(job.type);
      
      if (!worker) {
        throw new Error(`No worker found for job type: ${job.type}`);
      }

      console.log(`⚡ [QUEUE] Processing job ${job.id} (attempt ${job.attempts}/${job.maxAttempts})`);
      
      const result = await worker(job);
      
      if (result.success) {
        // Job completed successfully
        this.jobs.delete(job.id);
        this.emit('job:completed', job.id, result);
        console.log(`✅ [QUEUE] Job ${job.id} completed successfully`);
      } else {
        // Job failed, check if we should retry
        if (job.attempts >= job.maxAttempts) {
          this.jobs.delete(job.id);
          this.emit('job:failed', job.id, result.error);
          console.error(`❌ [QUEUE] Job ${job.id} failed permanently after ${job.attempts} attempts:`, result.error);
        } else {
          // Schedule retry with exponential backoff
          const delay = Math.pow(2, job.attempts) * 1000; // 2s, 4s, 8s, etc.
          job.scheduledAt = new Date(Date.now() + delay);
          this.emit('job:retry', job.id, job.attempts, delay);
          console.warn(`⚠️ [QUEUE] Job ${job.id} failed, retrying in ${delay}ms (attempt ${job.attempts}/${job.maxAttempts})`);
        }
      }

    } catch (error) {
      console.error(`❌ [QUEUE] Unexpected error processing job ${job.id}:`, error);
      
      if (job.attempts >= job.maxAttempts) {
        this.jobs.delete(job.id);
        this.emit('job:failed', job.id, error);
      } else {
        const delay = Math.pow(2, job.attempts) * 1000;
        job.scheduledAt = new Date(Date.now() + delay);
        this.emit('job:retry', job.id, job.attempts, delay);
      }
    } finally {
      this.processing.delete(job.id);
    }
  }

  /**
   * Get job status
   */
  public getJobStatus(jobId: string): 'pending' | 'processing' | 'not_found' {
    if (!this.jobs.has(jobId)) {
      return 'not_found';
    }
    
    if (this.processing.has(jobId)) {
      return 'processing';
    }
    
    return 'pending';
  }

  /**
   * Get queue statistics
   */
  public getStats(): {
    totalJobs: number;
    pendingJobs: number;
    processingJobs: number;
    isRunning: boolean;
  } {
    return {
      totalJobs: this.jobs.size,
      pendingJobs: this.jobs.size - this.processing.size,
      processingJobs: this.processing.size,
      isRunning: this.isRunning
    };
  }

  /**
   * Generate unique job ID
   */
  private generateJobId(): string {
    return `job_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Clear all jobs (for testing)
   */
  public clearAllJobs(): void {
    this.jobs.clear();
    this.processing.clear();
    console.log('🧹 [QUEUE] Cleared all jobs');
  }
}

export default QueueService;
