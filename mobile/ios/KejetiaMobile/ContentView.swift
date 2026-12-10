import SwiftUI
import UIKit
import WebKit

private enum KejetiaSite {
    static let home = URL(string: "https://kejetiaonlinemall.com/")!
    static let allowedHosts: Set<String> = [
        "kejetiaonlinemall.com",
        "www.kejetiaonlinemall.com"
    ]

    static func allowsInApp(_ url: URL) -> Bool {
        guard url.scheme?.lowercased() == "https",
              (url.port == nil || url.port == 443),
              let host = url.host?.lowercased() else { return false }
        return allowedHosts.contains(host)
    }

    static func allowsExternalOpen(_ url: URL) -> Bool {
        guard let scheme = url.scheme?.lowercased() else { return false }
        return ["https", "mailto", "tel"].contains(scheme)
    }
}

struct ContentView: View {
    @State private var hasLoadError = false
    @State private var reloadToken = UUID()

    var body: some View {
        ZStack {
            HostedKejetiaWebView(hasLoadError: $hasLoadError, reloadToken: reloadToken)
                .ignoresSafeArea(edges: [.bottom])

            if hasLoadError {
                VStack(spacing: 16) {
                    Text("Kejetia Online Mall is temporarily unavailable.")
                        .font(.title3.weight(.semibold))
                        .multilineTextAlignment(.center)
                    Text("Check your connection and try again.")
                        .foregroundStyle(.secondary)
                        .multilineTextAlignment(.center)
                    Button("Try again") {
                        hasLoadError = false
                        reloadToken = UUID()
                    }
                    .buttonStyle(.borderedProminent)
                    .tint(Color(red: 1, green: 0.353, blue: 0))
                }
                .padding(28)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(Color.white)
            }
        }
        .background(Color.white)
    }
}

private struct HostedKejetiaWebView: UIViewRepresentable {
    @Binding var hasLoadError: Bool
    let reloadToken: UUID

    func makeCoordinator() -> Coordinator {
        Coordinator(hasLoadError: $hasLoadError, initialReloadToken: reloadToken)
    }

    func makeUIView(context: Context) -> WKWebView {
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .default()
        configuration.preferences.javaScriptCanOpenWindowsAutomatically = false

        let webView = WKWebView(frame: .zero, configuration: configuration)
        webView.navigationDelegate = context.coordinator
        webView.uiDelegate = context.coordinator
        webView.allowsBackForwardNavigationGestures = true
        webView.load(URLRequest(url: KejetiaSite.home, cachePolicy: .useProtocolCachePolicy, timeoutInterval: 30))
        return webView
    }

    func updateUIView(_ webView: WKWebView, context: Context) {
        if context.coordinator.lastReloadToken != reloadToken {
            context.coordinator.lastReloadToken = reloadToken
            webView.load(URLRequest(url: KejetiaSite.home, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 30))
        }
    }

    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate {
        @Binding private var hasLoadError: Bool
        var lastReloadToken: UUID

        init(hasLoadError: Binding<Bool>, initialReloadToken: UUID) {
            _hasLoadError = hasLoadError
            lastReloadToken = initialReloadToken
        }

        func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                     for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
            guard let url = navigationAction.request.url else { return nil }
            if KejetiaSite.allowsInApp(url) {
                webView.load(navigationAction.request)
            } else if KejetiaSite.allowsExternalOpen(url) {
                UIApplication.shared.open(url, options: [:])
            }
            return nil
        }

        func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            guard let url = navigationAction.request.url else {
                decisionHandler(.cancel)
                return
            }

            if KejetiaSite.allowsInApp(url) {
                decisionHandler(.allow)
                return
            }

            decisionHandler(.cancel)
            guard KejetiaSite.allowsExternalOpen(url) else { return }
            UIApplication.shared.open(url, options: [:])
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            hasLoadError = false
        }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            if (error as NSError).code != NSURLErrorCancelled { hasLoadError = true }
        }

        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            if (error as NSError).code != NSURLErrorCancelled { hasLoadError = true }
        }
    }
}
