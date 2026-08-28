import { Global, Module } from '@nestjs/common';
import { AdminBasicAuthGuard } from './admin-basic-auth.guard';

@Global()
@Module({
  providers: [AdminBasicAuthGuard],
  exports: [AdminBasicAuthGuard],
})
export class AuthModule {}
