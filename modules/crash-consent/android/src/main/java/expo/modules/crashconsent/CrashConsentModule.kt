package expo.modules.crashconsent

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// 按类名调用,不在这里依赖 Firebase(它由 @react-native-firebase 引入;本项目不开代码混淆)。
class CrashConsentModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("CrashConsent")

    Function("setEnabled") { enabled: Boolean ->
      val type = Class.forName("com.google.firebase.crashlytics.FirebaseCrashlytics")
      val crashlytics = type.getMethod("getInstance").invoke(null)
      type.getMethod("setCrashlyticsCollectionEnabled", Boolean::class.javaPrimitiveType).invoke(crashlytics, enabled)
    }
  }
}
