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
  func syncWidgetsFromServer() {
    var payload = BoundlessWidgetStore.load()
    guard
      let baseUrl = payload.supabaseUrl, !baseUrl.isEmpty,
      let anonKey = payload.supabaseAnonKey, !anonKey.isEmpty,
      let partnerId = payload.partnerId, !partnerId.isEmpty,
      let encodedPartner = partnerId.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed),
      let userEndpoint = URL(string: "\(baseUrl)/rest/v1/users?id=eq.\(encodedPartner)&select=mood"),
      let postEndpoint = URL(string: "\(baseUrl)/rest/v1/status_posts?user_id=eq.\(encodedPartner)&order=created_at.desc&limit=1&select=text,image_url,created_at")
    else {
      refreshWidgets()
      return
    }

    let group = DispatchGroup()

    var userReq = URLRequest(url: userEndpoint)
    userReq.setValue(anonKey, forHTTPHeaderField: "apikey")
    userReq.setValue("Bearer \(anonKey)", forHTTPHeaderField: "Authorization")

    group.enter()
    URLSession.shared.dataTask(with: userReq) { data, _, _ in
      defer { group.leave() }
      if let data = data,
         let rows = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]],
         let mood = rows.first?["mood"] as? String {
        payload.partnerMood = mood
      }
    }.resume()

    var postReq = URLRequest(url: postEndpoint)
    postReq.setValue(anonKey, forHTTPHeaderField: "apikey")
    postReq.setValue("Bearer \(anonKey)", forHTTPHeaderField: "Authorization")

    group.enter()
    URLSession.shared.dataTask(with: postReq) { data, _, _ in
      defer { group.leave() }
      if let data = data,
         let rows = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]],
         let first = rows.first {
        if let caption = first["text"] as? String, !caption.hasPrefix("doodle:v1:") {
          payload.latestPhotoCaption = caption
        }
        if let imageUrl = first["image_url"] as? String, !imageUrl.isEmpty {
          payload.latestPhotoUrl = imageUrl
        }
        if let createdAt = first["created_at"] as? String {
          payload.latestPhotoTime = createdAt
        }
      }
    }.resume()

    group.notify(queue: .global(qos: .utility)) {
      if let encoded = try? JSONEncoder().encode(payload),
         let json = String(data: encoded, encoding: .utf8) {
        self.updateWidgetData(json)
      } else {
        self.refreshWidgets()
      }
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
