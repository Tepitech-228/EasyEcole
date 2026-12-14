import { timingSafeEqual } from 'crypto';
import { createServer, Server } from 'http';
import { Counter, Gauge, Histogram, Registry, collectDefaultMetrics } from '@prometheus-io/client';
import { NextFunction, Request, Response } from 'express';

const registry = new Registry();
const metricsEnabled = process.env.PROMETHEUS_METRICS_ENABLED === 'true';
let defaultMetricsCollected = false;

const httpRequests = new Counter({
  name: 'easyecole_http_requests_total',
  help: 'Total number of API requests completed.',
  labelNames: ['method', 'route', 'status_code'] as const,
  registers: [registry],
});

const httpRequestDuration = new Histogram({
  name: 'easyecole_http_request_duration_seconds',
  help: 'API request duration in seconds.',
  labelNames: ['method', 'route', 'status_code'] as const,
  buckets: [0.05, 0.1, 0.25, 0.5, 0.8, 1, 2.5, 5, 10],
  registers: [registry],
});

const httpRequestsInFlight = new Gauge({
  name: 'easyecole_http_requests_in_flight',
  help: 'Number of API requests currently being processed.',
  registers: [registry],
});

const databaseQueryDuration = new Histogram({
  name: 'easyecole_db_query_duration_seconds',
  help: 'Sequelize query duration in seconds.',
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
  registers: [registry],
});

let databasePoolStatsProvider: (() => {
  total: number;
  active: number;
  idle: number;
  waiting: number;
} | null) | null = null;

const databasePoolConnections = new Gauge({
  name: 'easyecole_db_pool_connections',
  help: 'Sequelize connection pool size by state.',
  labelNames: ['state'] as const,
  registers: [registry],
  collect() {
    const stats = databasePoolStatsProvider?.();
    if (!stats) return;
    this.set({ state: 'total' }, stats.total);
    this.set({ state: 'active' }, stats.active);
    this.set({ state: 'idle' }, stats.idle);
    this.set({ state: 'waiting' }, stats.waiting);
  },
});

const workerJobs = new Counter({
  name: 'easyecole_worker_jobs_total',
  help: 'Total number of BullMQ jobs completed or failed by workers.',
  labelNames: ['queue', 'outcome'] as const,
  registers: [registry],
});

export function isMetricsEnabled(): boolean {
  return metricsEnabled;
}

export function createHttpMetricsMiddleware() {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.path.startsWith('/api/v1/')) {
      next();
      return;
    }

    const startedAt = process.hrtime.bigint();
    let recorded = false;
    httpRequestsInFlight.inc();

    const record = (): void => {
      if (recorded) return;
      recorded = true;
      httpRequestsInFlight.dec();

      const method = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD'].includes(req.method)
        ? req.method
        : 'OTHER';
      const route = typeof req.route?.path === 'string' ? req.route.path.slice(0, 100) : 'unmatched';
      const statusCode = String(res.writableFinished ? res.statusCode : 499);
      const labels = { method, route, status_code: statusCode };
      const durationSeconds = Number(process.hrtime.bigint() - startedAt) / 1e9;

      httpRequests.inc(labels);
      httpRequestDuration.observe(labels, durationSeconds);
    };

    res.once('finish', record);
    res.once('close', record);
    next();
  };
}

export function recordDatabaseQueryDuration(durationMs?: number): void {
  if (!metricsEnabled || typeof durationMs !== 'number' || !Number.isFinite(durationMs) || durationMs < 0) {
    return;
  }
  databaseQueryDuration.observe(durationMs / 1000);
}

export function setDatabasePoolStatsProvider(
  provider: () => { total: number; active: number; idle: number; waiting: number } | null,
): void {
  databasePoolStatsProvider = provider;
}

export function recordWorkerJob(queue: string, outcome: 'completed' | 'failed'): void {
  if (metricsEnabled) {
    workerJobs.inc({ queue: queue.slice(0, 80), outcome });
  }
}

export function startMetricsServer(): Server | null {
  if (!metricsEnabled) return null;

  const token = process.env.PROMETHEUS_METRICS_TOKEN || '';
  if (token.length < 32) {
    throw new Error('PROMETHEUS_METRICS_TOKEN must contain at least 32 characters when metrics are enabled.');
  }

  const host = process.env.PROMETHEUS_METRICS_HOST || '127.0.0.1';
  const port = Number(process.env.PROMETHEUS_METRICS_PORT || 9464);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PROMETHEUS_METRICS_PORT must be an integer from 1 to 65535.');
  }

  if (!defaultMetricsCollected) {
    const labels = {
      app: 'easyecole',
      service: process.env.PROMETHEUS_METRICS_SERVICE || 'api',
    };
    registry.setDefaultLabels(labels);
    collectDefaultMetrics({
      register: registry,
      labels,
    });
    defaultMetricsCollected = true;
  }

  const expectedToken = Buffer.from(token);
  const metricsServer = createServer((req, res) => {
    if (req.method !== 'GET' || req.url?.split('?')[0] !== '/metrics') {
      res.writeHead(404);
      res.end();
      return;
    }

    const authorization = req.headers.authorization || '';
    const suppliedToken = authorization.startsWith('Bearer ')
      ? Buffer.from(authorization.slice('Bearer '.length))
      : Buffer.alloc(0);
    if (
      suppliedToken.length !== expectedToken.length
      || !timingSafeEqual(suppliedToken, expectedToken)
    ) {
      res.writeHead(401, {
        'Cache-Control': 'no-store',
        'WWW-Authenticate': 'Bearer',
      });
      res.end();
      return;
    }

    void registry.metrics().then((metrics) => {
      res.writeHead(200, {
        'Cache-Control': 'no-store',
        'Content-Type': registry.contentType,
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(metrics);
    }).catch((error: unknown) => {
      console.error('[METRICS] Failed to render Prometheus metrics:', error);
      res.writeHead(500);
      res.end('Metrics unavailable\n');
    });
  });

  metricsServer.on('error', (error) => {
    console.error('[METRICS] Metrics listener error:', error);
  });
  metricsServer.listen(port, host, () => {
    console.info(`[METRICS] Internal Prometheus endpoint listening on ${host}:${port}`);
  });

  return metricsServer;
}
