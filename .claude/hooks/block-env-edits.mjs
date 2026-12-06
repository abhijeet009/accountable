// PreToolUse hook: refuse any edit to the .env secrets file (.env.example may be edited).
import path from 'node:path';

const FILE_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);
// A shell command that writes to .env: a redirect, tee, sed -i, cp/mv onto it, or rm.
const SHELL_WRITE = /(>|tee\s+(-a\s+)?|sed\s+-i\S*\s+.*|cp\s+.*|mv\s+.*|rm\s+.*)\s*\S*\.env(\s|$|["'])/;

function isEnvFile(filePath) {
  const name = path.basename(String(filePath ?? ''));
  return name === '.env' || (name.startsWith('.env.') && name !== '.env.example');
}

const { tool_name: tool, tool_input: args = {} } = JSON.parse(await new Response(process.stdin).text());
const touchesEnv =
  (FILE_TOOLS.has(tool) && isEnvFile(args.file_path ?? args.notebook_path)) ||
  (tool === 'Bash' && SHELL_WRITE.test(String(args.command ?? '')));

if (touchesEnv) {
  console.error('Blocked: .env holds secrets and must be edited by hand, not by the agent.');
  process.exit(2);
}
