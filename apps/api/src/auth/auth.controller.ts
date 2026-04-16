import { All, Controller, Req, Res } from '@nestjs/common';
import { FastifyReply, FastifyRequest } from 'fastify';
import { AuthService } from './auth.service';
import { Public } from '../common/guards/auth.guard';

@Controller('api/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @All('*')
  async handleAuth(
    @Req() request: FastifyRequest,
    @Res() reply: FastifyReply,
  ) {
    const response = await this.authService.handleAuthRequest(request);

    reply.status(response.status);
    response.headers.forEach((value, key) => {
      void reply.header(key, value);
    });

    const body = await response.text();
    return reply.send(body || null);
  }
}
