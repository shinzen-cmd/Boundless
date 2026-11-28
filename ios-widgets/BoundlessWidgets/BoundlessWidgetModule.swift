import Foundation
import WidgetKit

@objc(BoundlessWidget)
class BoundlessWidgetModule: NSObject {

  @objc
  static func requiresMainQueueSetup() -> Bool {
    return false
  }

  @objc
  func updateWidgetData(_ jsonPayload: String) {
    guard let defaults = UserDefaults(suiteName: BoundlessWidgetStore.appGroupId) else { return }
    defaults.set(jsonPayload, forKey: BoundlessWidgetStore.payloadKey)
    defaults.synchronize()

    if let data = jsonPayload.data(using: .utf8),
       let decoded = try? JSONDecoder().decode(BoundlessWidgetPayload.self, from: data),
       let urlStr = decoded.latestPhotoUrl,
       let photoUrl = URL(string: urlStr),
       let targetUrl = BoundlessWidgetStore.cachedPhotoURL() {
      URLSession.shared.dataTask(with: photoUrl) { imgData, _, _ in
        if let imgData = imgData {
          try? imgData.write(to: targetUrl)
        }
        if #available(iOS 14.0, *) {
          WidgetCenter.shared.reloadAllTimelines()
        }
      }.resume()
    } else if #available(iOS 14.0, *) {
      WidgetCenter.shared.reloadAllTimelines()
    }
  }

  @objc
  func refreshWidgets() {
    if #available(iOS 14.0, *) {
      WidgetCenter.shared.reloadAllTimelines()
    }
  }

  @objc
  func clearWidgetData() {
    if let defaults = UserDefaults(suiteName: BoundlessWidgetStore.appGroupId) {
      defaults.removeObject(forKey: BoundlessWidgetStore.payloadKey)
      defaults.synchronize()
    }
    if let targetUrl = BoundlessWidgetStore.cachedPhotoURL() {
      try? FileManager.default.removeItem(at: targetUrl)
    }
    if #available(iOS 14.0, *) {
      WidgetCenter.shared.reloadAllTimelines()
    }
  }
}
