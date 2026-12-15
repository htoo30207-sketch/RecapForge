import { spawnSync } from 'node:child_process';

const isRenderBuild = Boolean(
  process.env.RENDER_SERVICE_ID ||
  process.env.RENDER_INSTANCE_ID
);

if (!isRenderBuild) {
  process.exit(0);
}

const update = spawnSync('apt-get', ['update'], { stdio: 'inherit' });
if (update.status !== 0) {
  console.error('Unable to update apt package lists for Myanmar font installation.');
  process.exit(update.status ?? 1);
}

const install = spawnSync(
  'apt-get',
  ['install', '-y', 'fonts-noto-core', 'fonts-noto-extra', 'fontconfig'],
  { stdio: 'inherit' }
);

if (install.status !== 0) {
  console.error('Unable to install Noto Sans Myanmar fonts.');
  process.exit(install.status ?? 1);
}

console.log('Render Myanmar font dependencies installed.');
