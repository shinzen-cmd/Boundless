import WidgetKit
import SwiftUI

private extension Color {
  static let blushCanvas = Color(red: 0.992, green: 0.973, blue: 0.973)
  static let blushMuted = Color(red: 0.969, green: 0.933, blue: 0.941)
  static let blushBorder = Color(red: 0.941, green: 0.875, blue: 0.890)
  static let floralRose = Color(red: 0.741, green: 0.333, blue: 0.408)
  static let floralRoseDeep = Color(red: 0.647, green: 0.259, blue: 0.333)
  static let inkPrimary = Color(red: 0.165, green: 0.110, blue: 0.125)
  static let inkSecondary = Color(red: 0.459, green: 0.369, blue: 0.392)
}

struct BoundlessEntry: TimelineEntry {
  let date: Date
  let payload: BoundlessWidgetPayload
  let photo: UIImage?
}

struct BoundlessTimelineProvider: TimelineProvider {
  func placeholder(in context: Context) -> BoundlessEntry {
    var sample = BoundlessWidgetPayload()
    sample.myName = "Tayyab"
    sample.partnerName = "Aisha"
    sample.partnerMood = "Missing you"
    sample.partnerCity = "London"
    sample.isPaired = true
    return BoundlessEntry(date: Date(), payload: sample, photo: nil)
  }

  func getSnapshot(in context: Context, completion: @escaping (BoundlessEntry) -> Void) {
    completion(loadEntry())
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<BoundlessEntry>) -> Void) {
    let entry = loadEntry()
    let nextMidnight = Calendar.current.nextDate(
      after: Date(),
      matching: DateComponents(hour: 0, minute: 1),
      matchingPolicy: .nextTime
    ) ?? Date().addingTimeInterval(1800)
    let thirtyMins = Date().addingTimeInterval(1800)
    let refreshDate = min(nextMidnight, thirtyMins)
    completion(Timeline(entries: [entry], policy: .after(refreshDate)))
  }

  private func loadEntry() -> BoundlessEntry {
    let payload = BoundlessWidgetStore.load()
    var image: UIImage? = nil
    if let url = BoundlessWidgetStore.cachedPhotoURL(),
       let data = try? Data(contentsOf: url) {
      image = UIImage(data: data)
    }
    return BoundlessEntry(date: Date(), payload: payload, photo: image)
  }
}

struct DaysWidgetView: View {
  let entry: BoundlessEntry

  var body: some View {
    let days = BoundlessWidgetStore.daysTogether(entry.payload)
    let reunion = BoundlessWidgetStore.daysUntilReunion(entry.payload)
    let coupled = entry.payload.isPaired ?? false
    let title = coupled
      ? "\(entry.payload.myName ?? "You") & \(entry.payload.partnerName ?? "Partner")"
      : "Boundless"

    VStack(alignment: .leading, spacing: 10) {
      HStack {
        Image(systemName: "heart")
          .font(.system(size: 13, weight: .semibold))
          .foregroundColor(.floralRose)
        Text(title)
          .font(.system(size: 13.5, weight: .semibold, design: .serif))
          .foregroundColor(.inkPrimary)
          .lineLimit(1)
        Spacer()
        Text(entry.payload.partnerMood?.isEmpty == false ? entry.payload.partnerMood! : (coupled ? "Connected" : "Pair"))
          .font(.system(size: 10.5, weight: .semibold))
          .foregroundColor(.inkSecondary)
          .padding(.horizontal, 9)
          .padding(.vertical, 3)
          .background(Color.blushMuted)
          .overlay(Capsule().stroke(Color.blushBorder, lineWidth: 1))
          .clipShape(Capsule())
      }

      HStack(spacing: 12) {
        VStack(alignment: .leading, spacing: 2) {
          Text(days != nil ? "\(days!)" : "--")
            .font(.system(size: 28, weight: .semibold, design: .serif))
            .foregroundColor(.inkPrimary)
          Text(days == 1 ? "day together" : "days together")
            .font(.system(size: 12, weight: .semibold))
            .foregroundColor(.inkPrimary)
          Text(days != nil ? BoundlessWidgetStore.durationSummary(days!) : "Set in Settings")
            .font(.system(size: 10.5))
            .foregroundColor(.inkSecondary)
        }
        .frame(maxWidth: .infinity, alignment: .leading)

        Rectangle()
          .fill(Color.blushBorder)
          .frame(width: 1, height: 48)

        VStack(alignment: .leading, spacing: 2) {
          Text(reunion != nil ? "\(reunion!)" : "--")
            .font(.system(size: 28, weight: .semibold, design: .serif))
            .foregroundColor(.floralRose)
          Text(reunion == 1 ? "day to reunion" : "days to reunion")
            .font(.system(size: 12, weight: .semibold))
            .foregroundColor(.inkPrimary)
          Text(entry.payload.distanceText?.isEmpty == false
            ? entry.payload.distanceText!
            : (entry.payload.partnerCity?.isEmpty == false
              ? "\(entry.payload.partnerCity!) · \(BoundlessWidgetStore.partnerLocalTime(entry.payload.partnerTimezone))"
              : "Set reunion date"))
            .font(.system(size: 10.5))
            .foregroundColor(.inkSecondary)
            .lineLimit(1)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      }
    }
    .padding(14)
    .containerBackground(for: .widget) {
      Color.blushCanvas
    }
  }
}

struct MomentWidgetView: View {
  let entry: BoundlessEntry

  var body: some View {
    ZStack(alignment: .bottomLeading) {
      if let photo = entry.photo {
        Image(uiImage: photo)
          .resizable()
          .scaledToFill()
          .frame(maxWidth: .infinity, maxHeight: .infinity)
          .clipped()

        LinearGradient(
          colors: [.clear, Color.inkPrimary.opacity(0.75)],
          startPoint: .center,
          endPoint: .bottom
        )

        VStack(alignment: .leading, spacing: 2) {
          Text(entry.payload.latestPhotoCaption?.isEmpty == false ? entry.payload.latestPhotoCaption! : "Shared moment")
            .font(.system(size: 12, weight: .semibold))
            .foregroundColor(.white)
            .lineLimit(2)
          Text(entry.payload.partnerName ?? "Boundless")
            .font(.system(size: 10.5))
            .foregroundColor(.white.opacity(0.85))
        }
        .padding(12)
      } else {
        VStack(spacing: 6) {
          Image(systemName: "heart")
            .font(.system(size: 22, weight: .medium))
            .foregroundColor(.white)
          Text("No moments yet")
            .font(.system(size: 14, weight: .medium, design: .serif))
            .foregroundColor(.white)
          Text("Share a photo in Boundless")
            .font(.system(size: 10.5))
            .foregroundColor(.white.opacity(0.85))
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .padding(12)
      }
    }
    .containerBackground(for: .widget) {
      LinearGradient(
        colors: [.floralRose, .floralRoseDeep],
        startPoint: .topLeading,
        endPoint: .bottomTrailing
      )
    }
  }
}

struct CompactWidgetView: View {
  @Environment(\.widgetFamily) var family
  let entry: BoundlessEntry

  var body: some View {
    let days = BoundlessWidgetStore.daysTogether(entry.payload)
    let reunion = BoundlessWidgetStore.daysUntilReunion(entry.payload)
    if family == .accessoryInline {
      Text(days != nil ? "\(days!) days together" : "Boundless")
    } else if family == .accessoryRectangular {
      VStack(alignment: .leading, spacing: 2) {
        Text(days != nil ? "\(days!) days together" : "Boundless")
          .font(.system(size: 13, weight: .semibold, design: .serif))
        if let reunion = reunion {
          Text("\(reunion) days to reunion")
            .font(.caption2)
        } else if let name = entry.payload.partnerName {
          Text(name)
            .font(.caption2)
        }
      }
      .containerBackground(for: .widget) { Color.clear }
    } else {
      VStack(alignment: .leading, spacing: 6) {
        HStack(spacing: 5) {
          Image(systemName: "heart")
            .font(.system(size: 13, weight: .semibold))
            .foregroundColor(.white)
          Text(entry.payload.partnerName ?? "Boundless")
            .font(.system(size: 11.5, weight: .semibold))
            .foregroundColor(.white.opacity(0.9))
            .lineLimit(1)
        }
        Spacer()
        Text(days != nil ? "\(days!)" : "--")
          .font(.system(size: 32, weight: .semibold, design: .serif))
          .foregroundColor(.white)
        Text(days == 1 ? "day together" : "days together")
          .font(.system(size: 12, weight: .semibold))
          .foregroundColor(.white)
        let reunionDays = BoundlessWidgetStore.daysUntilReunion(entry.payload)
        let compactSub = (reunionDays != nil && entry.payload.distanceText?.isEmpty == false)
          ? "\(reunionDays!)d reunion · \(entry.payload.distanceText!.replacingOccurrences(of: " apart", with: ""))"
          : (entry.payload.distanceText?.isEmpty == false
            ? entry.payload.distanceText!
            : (reunionDays != nil
              ? "\(reunionDays!) days to reunion"
              : (entry.payload.partnerMood?.isEmpty == false ? entry.payload.partnerMood! : "Private space")))
        Text(compactSub)
          .font(.system(size: 10.5))
          .foregroundColor(.white.opacity(0.85))
          .lineLimit(1)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(14)
      .containerBackground(for: .widget) {
        LinearGradient(
          colors: [.floralRose, .floralRoseDeep],
          startPoint: .topLeading,
          endPoint: .bottomTrailing
        )
      }
    }
  }
}

struct BoundlessDaysWidget: Widget {
  let kind = "BoundlessDaysWidget"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: BoundlessTimelineProvider()) { entry in
      DaysWidgetView(entry: entry)
    }
    .configurationDisplayName("Days Together & Reunion")
    .description("Track days together, reunion countdown, and partner status.")
    .supportedFamilies([.systemMedium])
  }
}

struct BoundlessMomentWidget: Widget {
  let kind = "BoundlessMomentWidget"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: BoundlessTimelineProvider()) { entry in
      MomentWidgetView(entry: entry)
    }
    .configurationDisplayName("Partner Moments")
    .description("Your partner's latest shared photo.")
    .supportedFamilies([.systemSmall, .systemMedium])
  }
}

struct BoundlessCompactWidget: Widget {
  let kind = "BoundlessCompactWidget"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: BoundlessTimelineProvider()) { entry in
      CompactWidgetView(entry: entry)
    }
    .configurationDisplayName("Together Counter")
    .description("Slim days together counter that fits right under your clock.")
    .supportedFamilies([.systemSmall, .accessoryRectangular, .accessoryInline])
  }
}

@main
struct BoundlessWidgetBundle: WidgetBundle {
  var body: some Widget {
    BoundlessDaysWidget()
    BoundlessMomentWidget()
    BoundlessCompactWidget()
  }
}
