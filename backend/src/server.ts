import { createBackendApp } from './app.ts';
import { env } from './config/env.ts';

const app = createBackendApp();

app.listen(env.port, '0.0.0.0', () => {
  console.log(`FoundCredit Backend API listening on http://0.0.0.0:${env.port}`);
});
