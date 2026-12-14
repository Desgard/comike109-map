const fs = require('fs');
const path = require('path');
const { withStringsXml } = require('expo/config-plugins');

// Firebase 配置文件含项目 key,不进仓库(见 README「崩溃报告与使用统计」)。
const firebaseFiles = {
  android: './credentials/google-services.json',
  ios: './credentials/GoogleService-Info.plist',
};

module.exports = ({ config }) => {
  const missing = Object.values(firebaseFiles).filter((file) => !fs.existsSync(path.join(__dirname, file)));
  if (missing.length) {
    throw new Error(
      `缺少 Firebase 配置文件:${missing.join('、')}。` +
        '请从 Firebase 控制台(项目设置 → 您的应用)下载后放进 credentials/(该目录已 gitignore,不要提交)。',
    );
  }
  config.android.googleServicesFile = firebaseFiles.android;
  config.ios.googleServicesFile = firebaseFiles.ios;

  // Expo 会把「コ咪ケ109」转成纯数字 Xcode target，保留原工程名。
  const name = config.name;
  config.name = 'C109MAP';
  config.ios.infoPlist.CFBundleDisplayName = name;
  return withStringsXml(config, (mod) => {
    const label = mod.modResults.resources.string.find((item) => item.$.name === "app_name");
    label._ = name;
    return mod;
  });
};
