import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller';

describe('AppController', () => {
  let controller: AppController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
    }).compile();

    controller = module.get<AppController>(AppController);
  });

  describe('health', () => {
    it('should return correct health response', () => {
      const result = controller.health();
      expect(result).toEqual({ status: 'ok', service: 'smart-attendance-api' });
    });

    it('should return status ok', () => {
      const result = controller.health();
      expect(result.status).toBe('ok');
    });

    it('should return correct service name', () => {
      const result = controller.health();
      expect(result.service).toBe('smart-attendance-api');
    });
  });
});
