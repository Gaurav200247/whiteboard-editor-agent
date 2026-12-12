import { Injectable, type NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

function formatTimestamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  );
}

@Injectable()
export class LoggerMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction): void {
    const { method, originalUrl } = req;
    const startedAt = Date.now();

    res.on('finish', () => {
      const level =
        res.statusCode >= 500
          ? 'ERROR'
          : res.statusCode >= 400
            ? 'WARN'
            : 'INFO';
      console.log(
        `[${formatTimestamp(new Date())}] ${level} ${method} ${originalUrl} → ${res.statusCode} (${Date.now() - startedAt}ms)`,
      );
    });

    next();
  }
}
