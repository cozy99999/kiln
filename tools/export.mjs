// Wrap the single-file web build as a native app. No downloads: macOS uses swiftc, Android uses the installed SDK.
import { mkdir, mkdtemp, writeFile, copyFile, rm, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir, homedir } from 'node:os';
import path from 'node:path';
import { ROOT, config } from './common.mjs';
import { build } from './build.mjs';

const run = (bin, args, opts) => execFileSync(bin, args, { stdio: ['ignore', 'pipe', 'pipe'], ...opts }).toString();
const xml = (s) => s.replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const appId = (name) => 'dev.kiln.g' + name.replace(/[^a-z0-9]/gi, '').toLowerCase();

export async function exportGame(name, target, opts = []) {
  const make = { web: null, mac, android }[target];
  if (make === undefined) throw new Error('export target must be web, mac or android (Windows: ship the web file, it opens in Edge or Chrome)');
  const cfg = await config(name), { file } = await build(name);
  if (!make) return { ok: true, file };
  const tmp = await mkdtemp(path.join(tmpdir(), 'kiln-export-'));
  try { return await make({ name, title: cfg.title || name, html: file, tmp, opts }); }
  finally { await rm(tmp, { recursive: true, force: true }); }
}

// KILN_SNAPSHOT=/path.png makes the app save what it renders after 8 s and quit (used to verify a build).
const SWIFT = `import Cocoa
import WebKit
final class App: NSObject, NSApplicationDelegate, WKNavigationDelegate {
  var window: NSWindow!, web: WKWebView!
  func applicationDidFinishLaunching(_ n: Notification) {
    let cfg = WKWebViewConfiguration()
    cfg.mediaTypesRequiringUserActionForPlayback = []
    web = WKWebView(frame: NSRect(x: 0, y: 0, width: 1280, height: 720), configuration: cfg)
    web.navigationDelegate = self
    window = NSWindow(contentRect: web.frame, styleMask: [.titled, .closable, .resizable, .miniaturizable], backing: .buffered, defer: false)
    window.title = Bundle.main.object(forInfoDictionaryKey: "CFBundleName") as? String ?? "Game"
    window.collectionBehavior = [.fullScreenPrimary]
    window.contentView = web
    window.center()
    window.makeKeyAndOrderFront(nil)
    let page = Bundle.main.url(forResource: "game", withExtension: "html")!
    web.loadFileURL(page, allowingReadAccessTo: page)
    NSApp.activate(ignoringOtherApps: true)
  }
  func webView(_ w: WKWebView, didFinish nav: WKNavigation!) {
    guard let out = ProcessInfo.processInfo.environment["KILN_SNAPSHOT"] else { return }
    snapshot(w, out, 0)
  }
  // Wait until frames are really being drawn (first run compiles shaders), at most 60 s.
  func snapshot(_ w: WKWebView, _ out: String, _ seconds: Int) {
    DispatchQueue.main.asyncAfter(deadline: .now() + 1) {
      let probe = "JSON.stringify(window.__kiln ? {ready: __kiln.ready, frames: __kiln.frames, visibility: document.visibilityState, errors: __kiln.errors, stats: __kiln.ready && __kiln.stats()} : null)"
      w.evaluateJavaScript("window.__kiln ? __kiln.frames : 0") { n, _ in
        if seconds < 8 || ((n as? Int ?? 0) < 120 && seconds < 60) { self.snapshot(w, out, seconds + 1); return }
        w.evaluateJavaScript(probe) { state, _ in
          print(state ?? "no state")
          w.takeSnapshot(with: nil) { image, _ in
            if let tiff = image?.tiffRepresentation, let png = NSBitmapImageRep(data: tiff)?.representation(using: .png, properties: [:]) {
              try? png.write(to: URL(fileURLWithPath: out))
            }
            NSApp.terminate(nil)
          }
        }
      }
    }
  }
  func applicationShouldTerminateAfterLastWindowClosed(_ a: NSApplication) -> Bool { true }
}
let app = NSApplication.shared
app.setActivationPolicy(.regular)
let menu = NSMenu(), item = NSMenuItem(), sub = NSMenu()
sub.addItem(withTitle: "Toggle Full Screen", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f")
sub.addItem(withTitle: "Quit", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
item.submenu = sub
menu.addItem(item)
app.mainMenu = menu
let delegate = App()
app.delegate = delegate
app.run()
`;

async function mac({ name, title, html, tmp }) {
  const app = path.join(ROOT, 'dist', name + '.app'), c = path.join(app, 'Contents');
  await rm(app, { recursive: true, force: true });
  await mkdir(path.join(c, 'MacOS'), { recursive: true });
  await mkdir(path.join(c, 'Resources'), { recursive: true });
  await copyFile(html, path.join(c, 'Resources', 'game.html'));
  const src = path.join(tmp, 'main.swift');
  await writeFile(src, SWIFT);
  const slices = ['arm64', 'x86_64'].map((arch) => {
    const out = path.join(tmp, arch);
    run('swiftc', ['-O', '-target', arch + '-apple-macos12', '-o', out, src]);
    return out;
  });
  run('lipo', ['-create', ...slices, '-output', path.join(c, 'MacOS', 'game')]);
  await writeFile(path.join(c, 'Info.plist'), `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleExecutable</key><string>game</string>
<key>CFBundleIdentifier</key><string>${appId(name)}</string>
<key>CFBundleName</key><string>${xml(title)}</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>1.0</string>
<key>LSMinimumSystemVersion</key><string>12.0</string>
<key>NSHighResolutionCapable</key><true/>
</dict></plist>
`);
  run('codesign', ['--force', '--sign', '-', app]); // ad-hoc: runs here; other Macs warn until it is notarized
  return { ok: true, file: app };
}

const JAVA = (pkg) => `package ${pkg};
import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebView;
public class MainActivity extends Activity {
  private WebView web;
  @Override protected void onCreate(Bundle state) {
    super.onCreate(state);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    web = new WebView(this);
    web.getSettings().setJavaScriptEnabled(true);
    web.getSettings().setMediaPlaybackRequiresUserGesture(false);
    setContentView(web);
    web.loadUrl("file:///android_asset/game.html");
  }
  @Override public void onWindowFocusChanged(boolean focus) {
    super.onWindowFocusChanged(focus);
    if (focus) getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN
      | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
  }
  @Override protected void onPause() { super.onPause(); web.onPause(); }
  @Override protected void onResume() { super.onResume(); web.onResume(); }
}
`;

const newest = async (dir) => path.join(dir, (await readdir(dir)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).pop());

async function android({ name, title, html, tmp, opts }) {
  const sdk = process.env.ANDROID_HOME || path.join(homedir(), 'Library/Android/sdk');
  const jdk = process.env.JAVA_HOME || '/Applications/Android Studio.app/Contents/jbr/Contents/Home';
  if (!existsSync(sdk)) throw new Error('Android SDK not found; set ANDROID_HOME');
  const tools = await newest(path.join(sdk, 'build-tools'));
  const jar = path.join(await newest(path.join(sdk, 'platforms')), 'android.jar');
  const env = { ...process.env, JAVA_HOME: jdk, PATH: path.join(jdk, 'bin') + path.delimiter + process.env.PATH };
  const pkg = appId(name), at = (...p) => path.join(tmp, ...p);
  await mkdir(at('assets'), { recursive: true });
  await mkdir(at('classes'), { recursive: true });
  await mkdir(at('dex'), { recursive: true });
  await copyFile(html, at('assets', 'game.html'));
  await writeFile(at('MainActivity.java'), JAVA(pkg));
  await writeFile(at('AndroidManifest.xml'), `<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="${pkg}" android:versionCode="1" android:versionName="1.0">
<uses-sdk android:minSdkVersion="26" android:targetSdkVersion="35"/>
<application android:label="${xml(title)}" android:hardwareAccelerated="true">
<activity android:name=".MainActivity" android:exported="true" android:screenOrientation="sensorLandscape" android:configChanges="orientation|screenSize|keyboardHidden" android:theme="@android:style/Theme.NoTitleBar.Fullscreen">
<intent-filter><action android:name="android.intent.action.MAIN"/><category android:name="android.intent.category.LAUNCHER"/></intent-filter>
</activity></application></manifest>`);
  run(path.join(tools, 'aapt2'), ['link', '-I', jar, '--manifest', at('AndroidManifest.xml'), '-A', at('assets'), '-o', at('base.apk')]);
  run(path.join(jdk, 'bin/javac'), ['--release', '11', '-classpath', jar, '-d', at('classes'), at('MainActivity.java')]);
  const classDir = at('classes', ...pkg.split('.'));
  const classes = (await readdir(classDir)).map((f) => path.join(classDir, f));
  run(path.join(tools, 'd8'), ['--lib', jar, '--min-api', '26', '--output', at('dex'), ...classes], { env });
  run('zip', ['-j', at('base.apk'), at('dex', 'classes.dex')]);
  const sign = opts.includes('--debug-sign');
  const out = path.join(ROOT, 'dist', name + (sign ? '-debug.apk' : '-unsigned.apk'));
  run(path.join(tools, 'zipalign'), ['-f', '4', at('base.apk'), sign ? at('aligned.apk') : out]);
  if (!sign) return { ok: true, file: out, note: 'Android will not install an unsigned APK. Rerun with --debug-sign to sign it with a local test key.' };
  // Test key, created once and kept beside the engine. Not for the Play Store.
  const key = path.join(ROOT, '.debug-signing.p12');
  if (!existsSync(key)) run(path.join(jdk, 'bin/keytool'), ['-genkeypair', '-keystore', key, '-storetype', 'PKCS12', '-storepass', 'android',
    '-keypass', 'android', '-alias', 'kiln', '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000', '-dname', 'CN=Kiln Debug']);
  run(path.join(tools, 'apksigner'), ['sign', '--ks', key, '--ks-pass', 'pass:android', '--out', out, at('aligned.apk')], { env });
  return { ok: true, file: out, note: 'Signed with a local test key. Install: adb install -r ' + out };
}
