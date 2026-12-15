import { createApp } from './app.js';
import { SHUTDOWN_SIGNALS } from './config/constants.js';
import { getEnv } from './config/env.js';

const env = getEnv();
const app = createApp({
  corsOrigins: env.CORS_ORIGINS,
  nodeEnv: env.NODE_ENV,
});

const server = app.listen(env.PORT, () => {
  console.log(`Ledgr API listening on http://localhost:${env.PORT}`);
});

function shutdown(signal: NodeJS.Signals): void {
  console.log(`Received ${signal}, shutting down Ledgr API gracefully...`);
  server.close((err) => {
    if (err) {
      console.error('Error closing HTTP server:', err);
      process.exit(1);
    }
    process.exit(0);
  });
}

for (const signal of SHUTDOWN_SIGNALS) {
  process.on(signal, () => shutdown(signal));
}
