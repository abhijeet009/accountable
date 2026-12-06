// npm run check: formatting, lint, complexity, types, secrets, then the tests with coverage.
// `npm run check:quick` runs the same checks without the end-to-end tests.
import { run } from './run.mjs';

const quick = process.argv.includes('--quick');
const testParts = quick ? ['api', 'type', 'vitest', 'pytest'] : [];

const steps = [
  ['Prettier', 'npm', ['run', 'format:check', '-w', 'frontend']],
  ['ESLint', 'npm', ['run', 'lint', '-w', 'frontend']],
  ['ruff format', 'uv', ['run', 'ruff', 'format', '--check', 'backend']],
  ['ruff check', 'uv', ['run', 'ruff', 'check', 'backend']],
  ['ty', 'uv', ['run', 'ty', 'check']],
  ['gitleaks', 'gitleaks', ['dir', '.', '--config', '.gitleaks.toml', '--redact', '--no-banner']],
  ['Tests with coverage', 'node', ['scripts/test.mjs', '--coverage', ...testParts]],
];

for (const [name, command, args] of steps) {
  console.log(`\n▶ ${name}`);
  const code = await run(command, args);
  if (code !== 0) {
    console.error(`\n✗ ${name} failed`);
    process.exit(code);
  }
}
console.log(`\n✓ All checks passed${quick ? ' (end-to-end tests skipped)' : ''}`);
