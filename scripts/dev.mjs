// npm run dev: starts the backend and the frontend together and prints the URL to open (FR-70, NFR-6).
import { start } from './run.mjs';

const apiPort = process.env.ACCOUNTABLE_API_PORT ?? '8000';
const webPort = process.env.ACCOUNTABLE_WEB_PORT ?? '5173';

const backend = start('uv', ['run', 'uvicorn', 'backend.main:app', '--host', '127.0.0.1', '--port', apiPort, '--reload', '--reload-dir', 'backend']);
const frontend = start('npm', ['run', 'dev', '-w', 'frontend', '--', '--port', webPort, '--strictPort', '--bypass-lock', '--clearScreen', 'false'], {
  env: { ACCOUNTABLE_API_PORT: apiPort },
});

setTimeout(() => {
  console.log(`\n  Accountable is running. Open http://localhost:${webPort}\n`);
}, 2500);

function stop(code = 0) {
  backend.kill();
  frontend.kill();
  process.exit(code);
}
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
backend.on('exit', (code) => { if (code) stop(code); });
frontend.on('exit', (code) => { if (code) stop(code); });
