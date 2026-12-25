const { spawn } = require('child_process');
const path = require('path');

const root = path.resolve(__dirname, '..');
const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';

function run(name, args, cwd) {
  const child = spawn(npmCmd, args, {
    cwd,
    stdio: 'pipe',
    shell: isWin
  });

  child.stdout.on('data', (data) => {
    process.stdout.write(`[${name}] ${data}`);
  });
  child.stderr.on('data', (data) => {
    process.stderr.write(`[${name}] ${data}`);
  });
  child.on('exit', (code) => {
    if (code !== 0 && code !== null) {
      console.error(`[${name}] exited with code ${code}`);
    }
  });
  return child;
}

const server = run('server', ['run', 'dev'], path.join(root, 'server'));
const client = run('client', ['run', 'dev'], path.join(root, 'client'));

function shutdown() {
  server.kill();
  client.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
