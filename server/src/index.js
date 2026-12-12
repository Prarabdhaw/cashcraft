import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createPool } from './db.js';
import { googleVerifier } from './google.js';

const config = loadConfig();
const app = createApp({ config, pool: createPool(config.db), verifyGoogleToken: googleVerifier(config.googleClientId) });
app.listen(config.port, () => console.log(`API listening on port ${config.port}`));
