import { createApp } from './app.js';
import { config } from './config.js';
import { startMonitor } from './services/monitor.js';
import { recoverInterrupted, stopAll } from './services/scans.js';

recoverInterrupted();
startMonitor();

const server = createApp().listen(config.port, config.host, (error) => {
  if (error) throw error;
  console.log(`ReconX API on http://${config.host}:${config.port} (${config.production ? 'production' : 'development'})`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, async () => {
    server.close();
    await stopAll();
    process.exit(0);
  });
}
