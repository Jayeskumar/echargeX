import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { UsersModule } from '../users/users.module';
import { VendorsModule } from '../vendors/vendors.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { RefreshTokensRepository } from './refresh-tokens.repository';
import { TokenService } from './token.service';

@Global()
@Module({
  // Secrets/options are passed per call from validated config (see TokenService / JwtAuthGuard).
  imports: [JwtModule.register({}), UsersModule, VendorsModule],
  controllers: [AuthController],
  providers: [AuthService, TokenService, RefreshTokensRepository],
  exports: [JwtModule, TokenService, RefreshTokensRepository],
})
export class AuthModule {}
