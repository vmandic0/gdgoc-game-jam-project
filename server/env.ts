// Imported first: reads .env (if there is one) before anything looks at the environment.
try { process.loadEnvFile('.env'); } catch { /* no file: use the real environment */ }
