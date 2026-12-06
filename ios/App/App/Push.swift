import Foundation
import UIKit
import UserNotifications

/// The app's side of Apple push: the phone's push address, notifications shown while the app is open, and taps.
/// Shared, because iOS reports these to the app delegate rather than to a plugin, and because it must outlast a window
/// (iOS can take a window's memory back and keep the app running, and the next window has a new plugin).
/// `NotificationsPlugin` is how JavaScript reaches it. Never log an address or what a notification says.
final class Push: NSObject, UNUserNotificationCenterDelegate {
    static let shared = Push()
    private static let savedAddressKey = "com.brandontramos.commandcenter.push.address"

    /// Hands a tap's address to the page now open, and says whether one was listening. Set by the current window's
    /// plugin. Used on the main queue only.
    var onTap: ((String) -> Bool)?
    /// The tap the app was opened from (or one that came while no page listened), until JavaScript takes it.
    private var pendingTap: String?
    /// Those waiting for the push address, answered together when iOS gives it or says why not.
    private var waitingForAddress: [(Result<String, Error>) -> Void] = []

    /// Called on the main queue. Taken once.
    func takePendingTap() -> String? {
        let tap = pendingTap
        pendingTap = nil
        return tap
    }

    private struct UnregisteredError: LocalizedError {
        var errorDescription: String? { "Unregistered for remote notifications" }
    }

    /// The last registered Apple push address, kept in UserDefaults so iOS evicting web storage doesn't lose it.
    func savedAddress() -> String? {
        UserDefaults.standard.string(forKey: Self.savedAddressKey)
    }

    /// Asks iOS for the phone's push address. Called on the main queue. iOS answers through the app delegate.
    func register(_ completion: @escaping (Result<String, Error>) -> Void) {
        waitingForAddress.append(completion)
        UIApplication.shared.registerForRemoteNotifications()
    }

    /// Stops receiving remote notifications from Apple and clears any pending tap, saved address, or address wait.
    /// Called on the main queue.
    func unregister() {
        UserDefaults.standard.removeObject(forKey: Self.savedAddressKey)
        pendingTap = nil
        finish(.failure(UnregisteredError()))
        UIApplication.shared.unregisterForRemoteNotifications()
    }

    func registered(_ deviceToken: Data) {
        let address = deviceToken.map { String(format: "%02x", $0) }.joined()
        UserDefaults.standard.set(address, forKey: Self.savedAddressKey)
        finish(.success(address))
    }

    func failedToRegister(_ error: Error) {
        finish(.failure(error))
    }

    private func finish(_ result: Result<String, Error>) {
        let waiting = waitingForAddress
        waitingForAddress = []
        waiting.forEach { $0(result) }
    }

    /// Shown while the app is open too, as the web app's are.
    func userNotificationCenter(
        _ center: UNUserNotificationCenter, willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        completionHandler([.banner, .list, .sound, .badge])
    }

    /// A tap, on a cold launch or with the app open. The address is the `url` beside `aps`
    /// (`amplify/functions/notify/apple.ts`). Only an address inside the app is taken; otherwise the app opens on Today.
    func userNotificationCenter(
        _ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
        withCompletionHandler completionHandler: @escaping () -> Void
    ) {
        let given = response.notification.request.content.userInfo["url"] as? String
        let url = given.flatMap { $0.hasPrefix("/") && !$0.hasPrefix("//") ? $0 : nil } ?? "/"
        DispatchQueue.main.async {
            if self.onTap?(url) != true { self.pendingTap = url }
        }
        completionHandler()
    }
}
