import Capacitor
import Foundation
import UIKit

/// Build updates, as `src/native/updates.ts` describes them. Reads the latest successful main release directly
/// from native code (so the Web app needs no cross-origin headers or CSP changes) and opens TestFlight.
@objc(UpdatesPlugin)
public class UpdatesPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "UpdatesPlugin"
    public let jsName = "Updates"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "testFlightRelease", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openTestFlight", returnType: CAPPluginReturnPromise)
    ]

    /// Fixed live URL — never taken from JavaScript, so the bridge cannot be used to fetch arbitrary hosts.
    private static let markerURL = URL(string: "https://api.github.com/repos/BrandonTRamos/Personal-Command-Center/actions/workflows/iphone-release.yml/runs?branch=main&status=success&per_page=1")!
    private static let testFlightURL = URL(string: "itms-beta://")!
    private static let testFlightWebURL = URL(string: "https://testflight.apple.com/")!
    /// One public workflow run, including its repository metadata.
    private static let maxBytes = 64 * 1024

    private static let session: URLSession = {
        let config = URLSessionConfiguration.ephemeral
        config.requestCachePolicy = .reloadIgnoringLocalCacheData
        config.urlCache = nil
        config.httpCookieStorage = nil
        config.timeoutIntervalForRequest = 10
        config.timeoutIntervalForResource = 10
        return URLSession(configuration: config)
    }()

    @objc func testFlightRelease(_ call: CAPPluginCall) {
        var request = URLRequest(
            url: UpdatesPlugin.markerURL,
            cachePolicy: .reloadIgnoringLocalCacheData,
            timeoutInterval: 10
        )
        request.httpMethod = "GET"
        UpdatesPlugin.session.dataTask(with: request) { data, response, error in
            guard error == nil,
                  let http = response as? HTTPURLResponse,
                  http.statusCode == 200,
                  let data,
                  data.count <= UpdatesPlugin.maxBytes,
                  let installed = (Bundle.main.object(forInfoDictionaryKey: "CommandRelease") as? String)
                    ?? (Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String),
                  let text = String(data: data, encoding: .utf8)
            else {
                call.reject("Could not check TestFlight release", "UNAVAILABLE")
                return
            }
            call.resolve(["text": text, "installed": installed])
        }.resume()
    }

    /// Opens TestFlight without calling `canOpenURL`, which would require `LSApplicationQueriesSchemes` in Info.plist.
    @objc func openTestFlight(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let application = UIApplication.shared
            application.open(UpdatesPlugin.testFlightURL, options: [:]) { opened in
                if opened {
                    call.resolve()
                    return
                }
                application.open(UpdatesPlugin.testFlightWebURL, options: [:]) { fallbackOpened in
                    if fallbackOpened {
                        call.resolve()
                    } else {
                        call.reject("Could not open TestFlight", "OPEN_FAILED")
                    }
                }
            }
        }
    }
}
