// Stop hook: when the agent finishes a turn, run `npm run check:quick` and send a failure back.
// It blocks once. On the next stop attempt (stop_hook_active) it lets the agent stop, so it cannot loop.
import { spawnSync } from 'node:child_process';

const TAIL_LINES = 60;

const input = JSON.parse(await new Response(process.stdin).text());
if (input.stop_hook_active) process.exit(0);

const result = spawnSync('npm', ['run', 'check:quick'], {
  cwd: process.env.CLAUDE_PROJECT_DIR ?? process.cwd(),
  encoding: 'utf8',
  shell: process.platform === 'win32',
});
if (result.status === 0) process.exit(0);

const output = `${result.stdout}\n${result.stderr}`.replace(/\u001b\[[0-9;]*m/g, '');
const tail = output.trim().split('\n').slice(-TAIL_LINES).join('\n');
console.log(
  JSON.stringify({
    decision: 'block',
    reason: `npm run check:quick failed. Fix it, then stop.\n\n${tail}`,
  }),
);
