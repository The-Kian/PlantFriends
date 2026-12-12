// @react-native-firebase/app-check's Expo plugin adds `import RNFBAppCheck`
// to the Swift AppDelegate, but that pod has no Swift module, so the iOS
// build fails with "no such module 'RNFBAppCheck'". This removes the import
// and calls RNFBAppCheckModule.sharedInstance() through the Objective-C
// runtime instead, which needs no import or bridging header.
//
// List this plugin before "@react-native-firebase/app-check" in app.config.js:
// dangerous mods registered earlier run later, so it sees that plugin's edit.

/* eslint-disable @typescript-eslint/no-require-imports -- Expo loads config plugins with require() */
const fs = require("fs");

const { IOSConfig, withDangerousMod } = require("expo/config-plugins");

const RUNTIME_CALL = `(NSClassFromString("RNFBAppCheckModule") as? NSObject.Type)?.perform(NSSelectorFromString("sharedInstance"))`;

function fixAppDelegate(contents) {
  return contents
    .replace(/^import RNFBAppCheck\s*\n/m, "")
    .replace(/RNFBAppCheckModule\.sharedInstance\(\)/g, `_ = ${RUNTIME_CALL}`);
}

const withAppCheckSwiftFix = (config) =>
  withDangerousMod(config, [
    "ios",
    async (config) => {
      const { path, language, contents } = IOSConfig.Paths.getAppDelegate(
        config.modRequest.projectRoot
      );
      if (language === "swift") {
        await fs.promises.writeFile(path, fixAppDelegate(contents));
      }
      return config;
    },
  ]);

module.exports = withAppCheckSwiftFix;
module.exports.fixAppDelegate = fixAppDelegate;
