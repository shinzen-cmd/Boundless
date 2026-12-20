import Foundation

public struct BoundlessWidgetPayload: Codable {
  public var myName: String?
  public var myCity: String?
  public var partnerName: String?
  public var partnerMood: String?
  public var partnerCity: String?
  public var partnerTimezone: String?
  public var distanceText: String?
  public var anniversaryDate: String?
  public var reunionDate: String?
  public var latestPhotoUrl: String?
  public var latestPhotoCaption: String?
  public var latestPhotoTime: String?
  public var lastPulseTime: String?
  public var isPaired: Bool?
  public var userId: String?
  public var partnerId: String?
  public var supabaseUrl: String?
  public var supabaseAnonKey: String?

  public init() {}
}

public enum BoundlessWidgetStore {
  public static let appGroupId = "group.com.boundless.app"
  public static let payloadKey = "boundless_widget_payload"
  public static let cachedPhotoFile = "widget_latest_moment.jpg"

  public static func load() -> BoundlessWidgetPayload {
    guard
      let defaults = UserDefaults(suiteName: appGroupId),
      let raw = defaults.string(forKey: payloadKey),
      let data = raw.data(using: .utf8),
      let decoded = try? JSONDecoder().decode(BoundlessWidgetPayload.self, from: data)
    else {
      return BoundlessWidgetPayload()
    }
    return decoded
  }

  public static func cachedPhotoURL() -> URL? {
    FileManager.default
      .containerURL(forSecurityApplicationGroupIdentifier: appGroupId)?
      .appendingPathComponent(cachedPhotoFile)
  }

  public static func parseISODate(_ value: String?) -> Date? {
    guard let value = value, !value.isEmpty else { return nil }
    let f1 = ISO8601DateFormatter()
    f1.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    if let d = f1.date(from: value) { return d }
    let f2 = ISO8601DateFormatter()
    f2.formatOptions = [.withInternetDateTime]
    if let d = f2.date(from: value) { return d }
    let f3 = DateFormatter()
    f3.locale = Locale(identifier: "en_US_POSIX")
    f3.dateFormat = "yyyy-MM-dd"
    return f3.date(from: value)
  }

  public static func daysBetween(_ start: Date, _ end: Date) -> Int {
    let cal = Calendar.current
    let s = cal.startOfDay(for: start)
    let e = cal.startOfDay(for: end)
    let comps = cal.dateComponents([.day], from: s, to: e)
    return max(0, comps.day ?? 0)
  }

  public static func daysTogether(_ payload: BoundlessWidgetPayload) -> Int? {
    guard let start = parseISODate(payload.anniversaryDate) else { return nil }
    return daysBetween(start, Date())
  }

  public static func daysUntilReunion(_ payload: BoundlessWidgetPayload) -> Int? {
    guard let target = parseISODate(payload.reunionDate) else { return nil }
    return daysBetween(Date(), target)
  }

  public static func durationSummary(_ days: Int) -> String {
    let years = days / 365
    let months = (days % 365) / 30
    if years > 0 && months > 0 { return "\(years) yr, \(months) mo" }
    if years > 0 { return years == 1 ? "1 year" : "\(years) years" }
    if months > 0 { return months == 1 ? "1 month" : "\(months) months" }
    return "Together"
  }

  public static func partnerLocalTime(_ tzIdentifier: String?) -> String {
    let fmt = DateFormatter()
    fmt.dateFormat = "h:mm a"
    fmt.timeZone = TimeZone(identifier: tzIdentifier ?? "UTC") ?? .current
    return fmt.string(from: Date())
  }
}
