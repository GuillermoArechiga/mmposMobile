import Foundation

/// The widget's own words (it cannot read the app's i18n). Same two languages; Spanish first.
struct SalesStrings {
  let lang: String

  /// The app's language when signed in, otherwise the phone's.
  init(_ appLanguage: String?) {
    let language = appLanguage ?? Locale.preferredLanguages.first ?? "es"
    lang = language.hasPrefix("en") ? "en" : "es"
  }

  private func pick(_ es: String, _ en: String) -> String { lang == "es" ? es : en }

  var title: String { pick("Ventas de hoy", "Today's sales") }
  var galleryText: String { pick("Lo vendido hoy en tu negocio.", "What your business sold today.") }
  var refresh: String { pick("Actualizar", "Refresh") }
  var signedOut: String { pick("Abre mmPOS e inicia sesión en “Administrar mi negocio”.", "Open mmPOS and sign in to “Manage my business”.") }
  var unavailable: String { pick("Sin datos. Toca ↻ para intentar de nuevo.", "No data. Tap ↻ to try again.") }
  var versusYesterday: String { pick("vs ayer", "vs yesterday") }

  func sales(_ count: Int) -> String { count == 1 ? pick("1 venta", "1 sale") : pick("\(count) ventas", "\(count) sales") }
  func open(_ count: Int) -> String { count == 1 ? pick("1 abierta", "1 open") : pick("\(count) abiertas", "\(count) open") }
  func updated(_ time: String) -> String { pick("Actualizado \(time)", "Updated \(time)") }
  func offline(_ time: String) -> String { pick("Sin conexión · \(time)", "Offline · \(time)") }

  private var locale: Locale { Locale(identifier: lang == "es" ? "es_MX" : "en_US") }

  func money(_ value: Double, currency: String) -> String {
    let formatter = NumberFormatter()
    formatter.locale = locale
    formatter.numberStyle = .currency
    formatter.currencyCode = currency
    return formatter.string(from: NSNumber(value: value)) ?? "\(value)"
  }

  func percent(_ value: Double) -> String {
    let formatter = NumberFormatter()
    formatter.locale = locale
    formatter.numberStyle = .decimal
    formatter.maximumFractionDigits = 1
    return "\(formatter.string(from: NSNumber(value: abs(value))) ?? "0")%"
  }

  func time(_ date: Date) -> String {
    let formatter = DateFormatter()
    formatter.locale = locale
    // With seconds, so a tap on refresh visibly changes something even when the sales have not.
    formatter.timeStyle = .medium
    formatter.dateStyle = .none
    return formatter.string(from: date)
  }
}
