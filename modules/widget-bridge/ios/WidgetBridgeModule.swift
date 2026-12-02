import ExpoModulesCore

/**
 * The keychain group shared with the home screen widget. Its full name starts with the signing team's id, which only
 * the signed app knows: Xcode writes it into Info.plist (app.json), so it never has to be in this repository.
 */
public final class WidgetBridgeModule: Module {
  public func definition() -> ModuleDefinition {
    Name("WidgetBridge")

    Function("keychainGroup") { () -> String? in
      Bundle.main.object(forInfoDictionaryKey: "MMPosKeychainGroup") as? String
    }
  }
}
