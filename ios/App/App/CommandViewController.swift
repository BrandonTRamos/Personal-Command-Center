import Capacitor

/// The app's web view, with the native code in this project that JavaScript can call (the native bridge,
/// `src/native/bridge.ts`). Plugins in the app itself aren't found by themselves: each is registered here.
class CommandViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(NotificationsPlugin())
        bridge?.registerPluginInstance(TokensPlugin())
        bridge?.registerPluginInstance(UpdatesPlugin())
    }
}
