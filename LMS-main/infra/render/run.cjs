// Demo tạm thời. Cả dữ liệu và khóa nội bộ được tạo mới khi khởi động.
const { spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const secret = process.env.DEMO_ACCESS_CODE;
if (!/^[a-f0-9]{48}$/.test(secret || '')) throw new Error('Thiếu mã truy cập demo');
delete process.env.DEMO_ACCESS_CODE;
const children = [];
let stopping = false;
function stop(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) child.kill('SIGTERM');
}
function start(bin, args, env) {
  const child = spawn(bin, args, { stdio: 'inherit', env });
  children.push(child);
  child.once('error', error => { console.error(error.message); stop(1); });
  child.once('exit', () => stop(1));
}
process.on('SIGTERM', () => stop(0));
process.on('SIGINT', () => stop(0));
const keys = ['JWT_ACCESS_SECRET', 'MFA_ENCRYPTION_KEY', 'OFFLINE_CONTENT_MASTER_KEY', 'FEEDBACK_SURVEY_ANON_SECRET'];
start(process.execPath, ['apps/api/dist/main.js'], {
  ...process.env, ...Object.fromEntries(keys.map(k => [k, randomBytes(32).toString('hex')])),
});
start(process.execPath, ['node_modules/next/dist/bin/next', 'start', 'apps/web', '-H', '127.0.0.1', '-p', '3000'], process.env);
start('gate-demo', [], { PORT: process.env.PORT || '10000', DEMO_ACCESS_CODE: secret });
