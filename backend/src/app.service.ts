import { Injectable } from '@nestjs/common';
import { APP_VERSION } from './version';

@Injectable()
export class AppService {
  getHello(): string {
    return 'Hello World!';
  }

  getVersion(): { version: string; service: string } {
    return {
      version: APP_VERSION,
      service: 'cloudflare-notify-backend',
    };
  }
}
