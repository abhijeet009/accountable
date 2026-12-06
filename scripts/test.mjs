// npm test: regenerates the API types, type-checks the frontend, then runs Vitest, pytest and Playwright.
// Fails if any step fails, so frontend and backend drift breaks the build.
// With --coverage, Vitest and pytest also fail below 80% unit test coverage.
import { run } from './run.mjs';

const args = process.argv.slice(2);
const coverage = args.includes('--coverage');
const only = args.filter((arg) => !arg.startsWith('--'));

const steps = [
  ['API types', 'npm', ['run', 'gen:api']],
  ['Type check', 'npm', ['run', 'typecheck', '-w', 'frontend']],
  ['Vitest', 'npm', ['run', coverage ? 'test:coverage' : 'test', '-w', 'frontend']],
  ['pytest', 'uv', ['run', 'pytest', ...(coverage ? ['--cov'] : [])]],
  ['Playwright', 'npx', ['playwright', 'test']],
].filter(([name]) => only.length === 0 || only.some((o) => name.toLowerCase().includes(o.toLowerCase())));

for (const [name, command, commandArgs] of steps) {
  console.log(`\n▶ ${name}`);
  const code = await run(command, commandArgs);
  if (code !== 0) {
    console.error(`\n✗ ${name} failed`);
    process.exit(code);
  }
}
console.log('\n✓ All tests passed');
