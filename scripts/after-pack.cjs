const path = require('path')
const { rcedit } = require('rcedit')

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return
  const exePath = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.exe`)
  const iconPath = path.join(context.packager.projectDir, 'resources', 'icon.ico')
  await rcedit(exePath, {
    icon: iconPath,
    'version-string': {
      ProductName: '米Hoyo启动器',
      FileDescription: '米哈游国服与国际服复合启动器',
      OriginalFilename: '米Hoyo启动器.exe'
    }
  })
  console.log(`  • embedded icon & metadata into ${exePath}`)
}
