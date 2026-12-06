// Success criterion 2: changes are kept after a reload and a backend restart; npm run seed resets (FR-72, FR-73).
import { spawn, spawnSync } from 'node:child_process';
import { test, expect, apiGet, ROOT } from './fixtures';

async function waitFor(url: string) {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(url)).ok) return;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`${url} did not start`);
}

test('FR-73 a change is still there after a reload and after restarting the backend', async ({ page }) => {
  await page.goto('/organizations');
  await page.getByRole('button', { name: 'New organization' }).click();
  await page.getByRole('dialog').getByRole('textbox', { name: 'Name', exact: true }).fill('Persisted Partners');
  await page.getByRole('button', { name: 'Save organization' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.reload();
  await expect(page.getByRole('link', { name: 'Persisted Partners' })).toBeVisible();

  // A fresh backend process on another port, using the same database file, sees the change.
  const port = 8799;
  const server = spawn('uv', ['run', 'uvicorn', 'backend.main:app', '--port', String(port)], {
    cwd: ROOT, env: process.env, stdio: 'ignore', shell: process.platform === 'win32',
  });
  try {
    await waitFor(`http://127.0.0.1:${port}/api/health`);
    const res = await fetch(`http://127.0.0.1:${port}/api/organizations?q=persisted`);
    const data = (await res.json()) as { items: { name: string }[] };
    expect(data.items.map((o) => o.name)).toEqual(['Persisted Partners']);
  } finally {
    server.kill();
  }
});

test('FR-72 npm run seed asks first: "no" keeps the data, --yes reloads the sample data', async () => {
  const before = await apiGet<{ total: number }>('/organizations');
  expect(before.total).toBe(13);
  const no = spawnSync('npm', ['run', 'seed', '--silent'], {
    cwd: ROOT, env: process.env, input: 'n\n', encoding: 'utf8', shell: process.platform === 'win32',
  });
  expect(no.stdout).toContain('Nothing changed.');
  expect((await apiGet<{ total: number }>('/organizations')).total).toBe(13);

  const yes = spawnSync('npm', ['run', 'seed', '--silent', '--', '--yes'], {
    cwd: ROOT, env: process.env, encoding: 'utf8', shell: process.platform === 'win32',
  });
  expect(yes.status).toBe(0);
  expect(yes.stdout).toContain('Loaded the sample data');
  const after = await apiGet<{ total: number; items: { name: string }[] }>('/organizations?q=persisted');
  expect(after.total).toBe(0);
  expect((await apiGet<{ total: number }>('/organizations')).total).toBe(12);
});
