import { Controller, Get } from '@nestjs/common';
import { Public } from './common/guards/auth.guard';

@Controller()
export class AppController {
  @Public()
  @Get('health')
  health() {
    return { status: 'ok', service: 'smart-attendance-api' };
  }
}
