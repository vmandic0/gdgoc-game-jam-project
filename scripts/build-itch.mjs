// Builds the itch.io upload: node scripts/build-itch.mjs wss://<name>.onrender.com
import { execSync } from 'node:child_process';
const server = process.argv[2] || process.env.VITE_SERVER_URL;
if (!/^wss:\/\//.test(server ?? '')) { console.error('Usage: npm run build:itch -- wss://<name>.onrender.com'); process.exit(1); }
const run = c => execSync(c, { stdio: 'inherit', env: { ...process.env, VITE_SERVER_URL: server } });
run('npm run build-nolog');
run('rm -f ultra-mario-itch.zip && cd dist && zip -qr ../ultra-mario-itch.zip .');
console.log(`\nultra-mario-itch.zip ready (server: ${server}). Upload it to itch.io as an HTML5 game.`);
