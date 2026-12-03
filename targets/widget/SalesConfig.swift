import Foundation
import Security

/// What the app hands the widget: where the API is and a read-only key that only answers "today's sales".
/// The app writes it with expo-secure-store (src/shared/widget); `widgetContract.test.ts` keeps the names equal.
struct SalesConfig: Decodable {
  static let keychainKey = "mmpos.widget.config"
  static let keychainService = "mmpos.widget"

  let apiUrl: String
  let token: String
  /// Who the numbers belong to, so a kept answer is never shown to another account.
  let owner: String
  let locationId: String?
  let lang: String

  var cacheKey: String { [apiUrl, owner, locationId ?? "all"].joined(separator: "|") }

  enum Stored {
    case found(SalesConfig)
    /// Nobody is signed in.
    case missing
    /// The keychain cannot be read right now (the phone has not been unlocked since it started).
    case unreadable
  }

  static func read() -> Stored {
    let query: [CFString: Any] = [
      kSecClass: kSecClassGenericPassword,
      // expo-secure-store adds this suffix to items that need no Face ID.
      kSecAttrService: "\(keychainService):no-auth",
      // No access group named: the only one the widget has is the one it shares with the app.
      kSecAttrAccount: Data(keychainKey.utf8),
      kSecReturnData: true,
      kSecMatchLimit: kSecMatchLimitOne
    ]
    var item: CFTypeRef?
    let status = SecItemCopyMatching(query as CFDictionary, &item)
    if status == errSecItemNotFound { return .missing }
    guard status == errSecSuccess, let data = item as? Data else { return .unreadable }
    guard let config = try? JSONDecoder().decode(SalesConfig.self, from: data) else { return .missing }
    return .found(config)
  }
}
