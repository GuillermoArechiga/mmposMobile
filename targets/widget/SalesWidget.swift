import AppIntents
import SwiftUI
import WidgetKit

/// The refresh button. Doing nothing is enough: after a widget's button runs, iOS asks the widget for new data.
struct RefreshSalesIntent: AppIntent {
  static let title: LocalizedStringResource = "Refresh sales"
  static let isDiscoverable = false

  func perform() async throws -> some IntentResult { .result() }
}

struct SalesEntry: TimelineEntry {
  let date: Date
  let state: SalesState
  let lang: String?
}

struct SalesProvider: TimelineProvider {
  /// How often new numbers are asked for. iOS decides the real moment, and may wait longer.
  private static let interval: TimeInterval = 15 * 60

  private static var sample: SalesEntry {
    let sales = TodaySales(date: "", netSales: 4250, paidOrders: 18, openOrders: 2, changePct: 12,
                           currency: "MXN", businessName: "mmPOS", locationName: nil)
    return SalesEntry(date: Date(), state: .sales(sales, fetchedAt: Date(), stale: false), lang: nil)
  }

  func placeholder(in context: Context) -> SalesEntry { Self.sample }

  func getSnapshot(in context: Context, completion: @escaping @Sendable (SalesEntry) -> Void) {
    // The widget gallery shows an example, not the business's numbers.
    if context.isPreview { return completion(Self.sample) }
    Task { completion(await Self.current()) }
  }

  func getTimeline(in context: Context, completion: @escaping @Sendable (Timeline<SalesEntry>) -> Void) {
    Task {
      let entry = await Self.current()
      var entries = [entry]
      // If iOS has not refreshed by midnight, stop showing the old day's total.
      if case .sales = entry.state,
         let midnight = Calendar.current.nextDate(after: entry.date, matching: DateComponents(hour: 0), matchingPolicy: .nextTime) {
        entries.append(SalesEntry(date: midnight, state: .unavailable, lang: entry.lang))
      }
      completion(Timeline(entries: entries, policy: .after(entry.date.addingTimeInterval(Self.interval))))
    }
  }

  private static func current() async -> SalesEntry {
    let loaded = await SalesLoader.load()
    return SalesEntry(date: Date(), state: loaded.state, lang: loaded.lang)
  }
}

/// The design system's colours (design/design-system/tokens.json).
private enum Brand {
  static let page = Color(red: 10 / 255, green: 11 / 255, blue: 12 / 255)
  static let green = Color(red: 0, green: 196 / 255, blue: 134 / 255)
  static let amber = Color(red: 224 / 255, green: 199 / 255, blue: 77 / 255)
  static let red = Color(red: 244 / 255, green: 84 / 255, blue: 93 / 255)
}

struct SalesWidgetView: View {
  @Environment(\.widgetFamily) private var family
  let entry: SalesEntry

  private var strings: SalesStrings { SalesStrings(entry.lang) }

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      header
      Spacer(minLength: 0)
      content
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    .environment(\.colorScheme, .dark)
    .containerBackground(for: .widget) { Brand.page }
  }

  private var header: some View {
    HStack(alignment: .top, spacing: 4) {
      VStack(alignment: .leading, spacing: 1) {
        Text(strings.title)
          .font(.caption.weight(.bold))
          .foregroundStyle(Brand.green)
          .widgetAccentable()
        if let place {
          Text(place).font(.caption2).foregroundStyle(.secondary)
        }
      }
      .lineLimit(1)
      .minimumScaleFactor(0.8)
      Spacer(minLength: 0)
      Button(intent: RefreshSalesIntent()) {
        Image(systemName: "arrow.clockwise")
          .font(.footnote.weight(.bold))
          .foregroundStyle(Brand.green)
          .frame(width: 30, height: 30)
          .background(Circle().fill(Brand.green.opacity(0.18)))
      }
      .buttonStyle(.plain)
      .accessibilityLabel(strings.refresh)
    }
  }

  private var place: String? {
    guard case .sales(let sales, _, _) = entry.state else { return nil }
    return sales.locationName ?? sales.businessName
  }

  @ViewBuilder private var content: some View {
    switch entry.state {
    case .sales(let sales, let fetchedAt, let stale):
      Text(strings.money(sales.netSales, currency: sales.currency))
        .font(.system(size: family == .systemSmall ? 28 : 36, weight: .heavy, design: .rounded))
        .monospacedDigit()
        .foregroundStyle(.white)
        .lineLimit(1)
        .minimumScaleFactor(0.45)
        .privacySensitive()
      if let change = sales.changePct {
        // The arrow says up or down; the colour only repeats it.
        Text("\(change >= 0 ? "▲" : "▼") \(strings.percent(change)) \(strings.versusYesterday)")
          .font(.caption2.weight(.semibold))
          .foregroundStyle(change >= 0 ? Brand.green : Brand.red)
          .lineLimit(1)
          .minimumScaleFactor(0.8)
          .privacySensitive()
      }
      Text(counts(sales))
        .font(.caption)
        .foregroundStyle(.white.opacity(0.85))
        .lineLimit(1)
        .privacySensitive()
      Text(stale ? strings.offline(strings.time(fetchedAt)) : strings.updated(strings.time(fetchedAt)))
        .font(.caption2)
        .foregroundStyle(stale ? AnyShapeStyle(Brand.amber) : AnyShapeStyle(.secondary))
        .lineLimit(1)
        .minimumScaleFactor(0.8)
    case .signedOut:
      message(strings.signedOut)
    case .unavailable:
      message(strings.unavailable)
    }
  }

  private func counts(_ sales: TodaySales) -> String {
    let paid = strings.sales(sales.paidOrders)
    // Only the wide widget has room for the orders still open.
    guard family != .systemSmall, sales.openOrders > 0 else { return paid }
    return "\(paid) · \(strings.open(sales.openOrders))"
  }

  private func message(_ text: String) -> some View {
    Text(text)
      .font(.caption)
      .foregroundStyle(.white.opacity(0.85))
      .fixedSize(horizontal: false, vertical: true)
  }
}

struct SalesWidget: Widget {
  var body: some WidgetConfiguration {
    let strings = SalesStrings(nil)
    return StaticConfiguration(kind: "MMPosSales", provider: SalesProvider()) { entry in
      SalesWidgetView(entry: entry)
    }
    .configurationDisplayName(strings.title)
    .description(strings.galleryText)
    .supportedFamilies([.systemSmall, .systemMedium])
  }
}
