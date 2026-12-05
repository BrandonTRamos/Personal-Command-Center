import Capacitor
import Foundation
import UIKit

/// Gives JavaScript's sign-in rule (`src/native/iphoneSession.ts`), and nothing else, the item its tokens are kept in,
/// as `src/native/tokens.ts` describes it. Never log a call, its options or its answer.
@objc(TokensPlugin)
public class TokensPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "TokensPlugin"
    public let jsName = "Tokens"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "read", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "write", returnType: CAPPluginReturnPromise)
    ]

    /// Does them one at a time, in the order given, even for a page that has since ended. It may have been in another
    /// window, so this is shared. The keychain can be slow to answer, so it isn't asked on the main queue, nor on
    /// Capacitor's bridge queue.
    private static let queue = DispatchQueue(label: "com.brandontramos.commandcenter.tokens")
    private let item = TokenItem(keychain: .phone)

    @objc func read(_ call: CAPPluginCall) {
        perform(call) { item, isUnlocked in
            guard let text = try item.read(isUnlocked: isUnlocked) else { return ["found": false] }
            return ["found": true, "item": text]
        }
    }

    @objc func write(_ call: CAPPluginCall) {
        guard let text = call.getString("item") else {
            call.reject("No item", "INVALID")
            return
        }
        perform(call) { item, _ in
            try item.write(text)
            return [:]
        }
    }

    private func perform(
        _ call: CAPPluginCall,
        _ action: @escaping (TokenItem, _ isUnlocked: Bool) throws -> [String: Any]
    ) {
        // UIKit can be asked only on the main queue. Every call goes by it, so they stay in order.
        DispatchQueue.main.async {
            let isUnlocked = UIApplication.shared.isProtectedDataAvailable
            Self.queue.async {
                do {
                    call.resolve(try action(self.item, isUnlocked))
                } catch {
                    call.reject("Not done", "KEYCHAIN")
                }
            }
        }
    }
}
