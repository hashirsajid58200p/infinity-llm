const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

const RELEASE_PROGUARD_MARKER = '# Infinity LLM Stage 7 Release Hardening';
const RELEASE_PROGUARD_RULES = `
${RELEASE_PROGUARD_MARKER}
-keep class com.rnllama.** { *; }
-keep class expo.modules.** { *; }
-keep class com.facebook.react.bridge.** { *; }
-keep class com.reactnativecommunity.webview.** { *; }
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod
-dontwarn okhttp3.**
-dontwarn okio.**
`;

/**
 * Injects R8 / ProGuard keep rules for llama.rn JNI bindings, Expo Modules,
 * and React Native WebView bridge classes during Android prebuild so minified
 * Play Store release builds do not strip runtime reflection targets.
 */
module.exports = function withReleaseHardening(config) {
  return withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const proguardPath = path.join(
        modConfig.modRequest.platformProjectRoot,
        'app/proguard-rules.pro'
      );
      if (fs.existsSync(proguardPath)) {
        const current = fs.readFileSync(proguardPath, 'utf8');
        if (!current.includes(RELEASE_PROGUARD_MARKER)) {
          fs.writeFileSync(proguardPath, `${current.trimEnd()}\n${RELEASE_PROGUARD_RULES}`, 'utf8');
        }
      }
      return modConfig;
    },
  ]);
};
