const path = require('node:path');
const fs = require('node:fs');

/**
 * Patches our custom multi-size Cliforge icon.ico and Windows PE metadata directly
 * into Cliforge.exe using rcedit — without triggering winCodeSign macOS symlink issues.
 */
exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return;

  const exePath = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.exe`);
  const iconPath = path.resolve(__dirname, '..', 'resources', 'icon.ico');
  const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, '..', 'package.json'), 'utf8'));

  if (!fs.existsSync(exePath) || !fs.existsSync(iconPath)) {
    console.warn('[afterPack] Skipped icon patch — missing exe or icon.ico');
    return;
  }

  const rceditMod = require('rcedit');
  const rcedit = typeof rceditMod === 'function' ? rceditMod : rceditMod.rcedit || rceditMod.default;
  await rcedit(exePath, {
    icon: iconPath,
    'version-string': {
      CompanyName: 'Cliforge (LONERXONE)',
      FileDescription: 'Cliforge — Automated Clipping Studio',
      ProductName: 'Cliforge',
      InternalName: 'Cliforge',
      OriginalFilename: 'Cliforge.exe',
    },
    'file-version': pkg.version,
    'product-version': pkg.version,
  });

  console.log(`[afterPack] Embedded custom Cliforge icon.ico into ${exePath}`);
};
