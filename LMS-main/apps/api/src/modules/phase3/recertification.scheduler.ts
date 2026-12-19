import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { Phase3Service } from './phase3.service';

@Injectable()
export class RecertificationScheduler implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(RecertificationScheduler.name);
  private timer?: NodeJS.Timeout;
  private stopped = false;

  constructor(private readonly phase3: Phase3Service) {}

  onApplicationBootstrap(): void {
    if (process.env.RECERTIFICATION_SCHEDULER_ENABLED !== 'true') return;
    void this.run();
  }

  private async run(): Promise<void> {
    let failed = false;
    try {
      const result = await this.phase3.runScheduledRecertificationScan();
      this.logger.log(`Đã quét ${result.scannedCertificates} chứng chỉ, gửi ${result.newNotificationsSent} thông báo.`);
    } catch (error) {
      failed = true;
      this.logger.error('Quét chứng chỉ thất bại, sẽ thử lại sau 15 phút.', error);
    }
    if (this.stopped) return;

    // 07:00 tại Việt Nam là 00:00 UTC. Chỉ đặt lịch sau khi lượt trước kết thúc.
    const day = 86_400_000;
    const delay = failed ? 15 * 60_000 : day - Date.now() % day;
    this.timer = setTimeout(() => void this.run(), delay);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    this.stopped = true;
    clearTimeout(this.timer);
  }
}
