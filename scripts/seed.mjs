// npm run seed: deletes the data and loads the sample data again (FR-72).
// Asks first unless --yes is passed. --large loads the performance data instead.
import readline from 'node:readline/promises';
import { run } from './run.mjs';

const args = process.argv.slice(2);
const large = args.includes('--large');

if (!args.includes('--yes')) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question('This deletes all your data and loads the sample data. Continue? (y/N) ');
  rl.close();
  if (!/^y(es)?$/i.test(answer.trim())) {
    console.log('Nothing changed.');
    process.exit(0);
  }
}

const code = await run('uv', ['run', 'python', '-m', 'backend.seed', ...(large ? ['--large'] : [])]);
process.exit(code);
