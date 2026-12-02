import Foundation

/// The answer of GET /widget/today (mmPosBackend src/app/widget).
struct TodaySales: Codable {
  /// The business day, "yyyy-MM-dd" in the phone's time zone.
  let date: String
  let netSales: Double
  let paidOrders: Int
  let openOrders: Int
  /// Against yesterday up to this same hour; nil when yesterday had nothing yet.
  let changePct: Double?
  let currency: String
  let businessName: String?
  let locationName: String?
}

enum SalesState {
  /// `stale`: the server could not be reached, these are the last numbers it gave today.
  case sales(TodaySales, fetchedAt: Date, stale: Bool)
  case signedOut
  case unavailable
}

/// The last good answer, kept in the widget's own storage for when there is no connection.
private enum SalesCache {
  struct Kept: Codable {
    let key: String
    let sales: TodaySales
    let fetchedAt: Date
  }

  private static let name = "sales.last"

  static func read(key: String) -> Kept? {
    guard let data = UserDefaults.standard.data(forKey: name),
          let kept = try? JSONDecoder().decode(Kept.self, from: data),
          kept.key == key
    else { return nil }
    return kept
  }

  static func write(_ kept: Kept) {
    if let data = try? JSONEncoder().encode(kept) { UserDefaults.standard.set(data, forKey: name) }
  }

  static func clear() { UserDefaults.standard.removeObject(forKey: name) }
}

enum SalesLoader {
  private enum Answer {
    case ok(TodaySales)
    /// The server no longer accepts the key.
    case refused
    case failed
  }

  private struct Envelope: Decodable {
    let success: Bool
    let data: TodaySales?
  }

  static func load() async -> (state: SalesState, lang: String?) {
    switch SalesConfig.read() {
    case .missing:
      SalesCache.clear()
      return (.signedOut, nil)
    case .unreadable:
      return (.unavailable, nil)
    case .found(let config):
      switch await fetch(config) {
      case .ok(let sales):
        let now = Date()
        SalesCache.write(.init(key: config.cacheKey, sales: sales, fetchedAt: now))
        return (.sales(sales, fetchedAt: now, stale: false), config.lang)
      case .refused:
        SalesCache.clear()
        return (.signedOut, config.lang)
      case .failed:
        // Yesterday's total must never pass as today's.
        guard let kept = SalesCache.read(key: config.cacheKey), kept.sales.date == day(of: Date()) else {
          return (.unavailable, config.lang)
        }
        return (.sales(kept.sales, fetchedAt: kept.fetchedAt, stale: true), config.lang)
      }
    }
  }

  private static func fetch(_ config: SalesConfig) async -> Answer {
    guard var url = URLComponents(string: "\(config.apiUrl)/widget/today") else { return .failed }
    var items = [URLQueryItem(name: "timezone", value: TimeZone.current.identifier)]
    if let locationId = config.locationId { items.append(URLQueryItem(name: "locationId", value: locationId)) }
    url.queryItems = items
    // A "+" (as in "Etc/GMT+6") would reach the server as a space.
    url.percentEncodedQuery = url.percentEncodedQuery?.replacingOccurrences(of: "+", with: "%2B")
    guard let address = url.url else { return .failed }

    var request = URLRequest(url: address, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 10)
    request.setValue("Bearer \(config.token)", forHTTPHeaderField: "Authorization")
    do {
      let (data, response) = try await URLSession(configuration: .ephemeral).data(for: request)
      let status = (response as? HTTPURLResponse)?.statusCode ?? 0
      if status == 401 { return .refused }
      guard status == 200, let sales = try JSONDecoder().decode(Envelope.self, from: data).data else { return .failed }
      return .ok(sales)
    } catch {
      return .failed
    }
  }

  private static func day(of date: Date) -> String {
    let formatter = DateFormatter()
    formatter.locale = Locale(identifier: "en_US_POSIX")
    formatter.calendar = Calendar(identifier: .gregorian)
    formatter.timeZone = .current
    formatter.dateFormat = "yyyy-MM-dd"
    return formatter.string(from: date)
  }
}
