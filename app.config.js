const { withStringsXml } = require('expo/config-plugins');

module.exports = ({ config }) => {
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
