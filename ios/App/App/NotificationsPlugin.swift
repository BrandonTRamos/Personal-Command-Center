import Capacitor
import Foundation
import UIKit
import UserNotifications

/// Notifications, as `src/native/notifications.ts` describes them: the native bridge's first part. Never log a call's
/// answer: it can hold the phone's push address.
@objc(NotificationsPlugin)
public class NotificationsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "NotificationsPlugin"
    public let jsName = "Notifications"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "permission", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestPermission", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "register", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "savedAddress", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "unregister", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openedFrom", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setBadge", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "removeDelivered", returnType: CAPPluginReturnPromise)
    ]

    /// Takes taps over from the previous window's plugin, if there was one.
    override public func load() {
        DispatchQueue.main.async {
            Push.shared.onTap = { [weak self] url in
                guard let self, self.hasListeners("tap") else { return false }
                self.notifyListeners("tap", data: ["url": url])
                return true
            }
        }
    }

    @objc func permission(_ call: CAPPluginCall) {
        UNUserNotificationCenter.current().getNotificationSettings { settings in
            call.resolve(["permission": NotificationsPlugin.word(settings.authorizationStatus)])
        }
    }

    /// iOS shows its question only the first time; after that this says what was chosen.
    @objc func requestPermission(_ call: CAPPluginCall) {
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .badge, .sound]) { _, error in
            if error != nil {
                call.reject("Not asked", "NOT_ASKED")
                return
            }
            UNUserNotificationCenter.current().getNotificationSettings { settings in
                call.resolve(["permission": NotificationsPlugin.word(settings.authorizationStatus)])
            }
        }
    }

    @objc func register(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            Push.shared.register { result in
                switch result {
                case .success(let address):
                    call.resolve(["address": address])
                case .failure(let error):
                    call.reject("Apple gave no push address: \(error.localizedDescription)", "NOT_REGISTERED")
                }
            }
        }
    }

    @objc func savedAddress(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            call.resolve(["address": Push.shared.savedAddress() ?? NSNull()])
        }
    }

    @objc func unregister(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            Push.shared.unregister()
            call.resolve()
        }
    }

    /// The tap the app was opened from, once. No `url` when there is none.
    @objc func openedFrom(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let url = Push.shared.takePendingTap() {
                call.resolve(["url": url])
            } else {
                call.resolve()
            }
        }
    }

    /// 0 clears it.
    @objc func setBadge(_ call: CAPPluginCall) {
        guard let count = call.getInt("count"), count >= 0 else {
            call.reject("No count", "INVALID")
            return
        }
        UNUserNotificationCenter.current().setBadgeCount(count) { error in
            if error != nil {
                call.reject("Badge not set", "BADGE")
            } else {
                call.resolve()
            }
        }
    }

    /// Removes notifications already delivered to the lock screen and Notification Centre.
    @objc func removeDelivered(_ call: CAPPluginCall) {
        UNUserNotificationCenter.current().removeAllDeliveredNotifications()
        call.resolve()
    }

    private static func word(_ status: UNAuthorizationStatus) -> String {
        switch status {
        case .authorized: return "granted"
        case .denied: return "denied"
        case .notDetermined: return "not-asked"
        case .provisional: return "provisional"
        case .ephemeral: return "ephemeral"
        @unknown default: return "unknown"
        }
    }
}
