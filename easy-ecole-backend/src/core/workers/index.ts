import { createPdfWorker } from './PdfWorker';
import { createExcelImportWorker } from './ExcelImportWorker';
import { recordWorkerJob, startMetricsServer } from '../services/PrometheusMetrics';

const workers = [
  createPdfWorker(),
  createExcelImportWorker(),
];

startMetricsServer();

for (const worker of workers) {
  worker.on('completed', (job) => {
    recordWorkerJob(worker.name, 'completed');
    console.log(`[WORKER] ${worker.name} job=${job.id} completed`);
  });
  worker.on('failed', (job, error) => {
    recordWorkerJob(worker.name, 'failed');
    console.error(`[WORKER] ${worker.name} job=${job?.id} failed`, error);
  });
}

const shutdown = async (signal: string): Promise<void> => {
  console.log(`[WORKER] arrêt demandé (${signal})`);
  await Promise.all(workers.map((worker) => worker.close()));
  process.exit(0);
};

process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('SIGTERM', () => void shutdown('SIGTERM'));

console.log(`[WORKER] ${workers.length} workers BullMQ démarrés`);