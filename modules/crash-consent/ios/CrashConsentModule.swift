import ExpoModulesCore

// 按类名调用,不在这里链接 Firebase(它由 @react-native-firebase 用 Swift Package 引入)。
public class CrashConsentModule: Module {
  public func definition() -> ModuleDefinition {
    Name("CrashConsent")

    Function("setEnabled") { (enabled: Bool) in
      let factory = NSSelectorFromString("crashlytics")
      guard let type = NSClassFromString("FIRCrashlytics") as? NSObject.Type, type.responds(to: factory),
            let crashlytics = type.perform(factory)?.takeUnretainedValue() as? NSObject else { return }
      // KVC 对应 setCrashlyticsCollectionEnabled:
      crashlytics.setValue(enabled, forKey: "crashlyticsCollectionEnabled")
    }
  }
}
