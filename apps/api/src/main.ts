import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.setGlobalPrefix('api/v1');
  app.enableCors({
    origin: true,
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  const config = app.get(ConfigService);
  const nodeEnv = config.get<string>('nodeEnv') ?? 'development';
  const adminPass = config.get<string>('admin.basicPassword') ?? '';
  if (
    (nodeEnv === 'production' || config.get<boolean>('admin.requireAuth')) &&
    !adminPass
  ) {
    throw new Error(
      'Refusing to start: ADMIN_BASIC_PASSWORD is required in production / when ADMIN_REQUIRE_AUTH=true',
    );
  }
  if (
    config.get<string>('instagram.publisher') === 'graph' &&
    config.get<boolean>('instagram.allowRealPublish') === true &&
    !config.get<string>('instagram.accessToken')
  ) {
    throw new Error(
      'Refusing to start: INSTAGRAM_ALLOW_REAL_PUBLISH=true requires INSTAGRAM_ACCESS_TOKEN',
    );
  }

  const port = config.get<number>('apiPort', 3001);
  await app.listen(port);
  // eslint-disable-next-line no-console
  console.log(`API listening on http://localhost:${port}/api/v1`);
}

void bootstrap();
