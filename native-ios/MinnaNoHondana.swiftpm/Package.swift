// swift-tools-version: 5.7
// Swift Playground app project. Open the .swiftpm folder on iPad.
import PackageDescription
import AppleProductTypes

let package = Package(
    name: "MinnaNoHondana",
    platforms: [.iOS("16.0")],
    products: [
        .iOSApplication(
            name: "みんなの本棚",
            targets: ["AppModule"],
            displayVersion: "0.1",
            bundleVersion: "1",
            appIcon: .placeholder(icon: .book),
            accentColor: .presetColor(.brown),
            supportedDeviceFamilies: [.phone, .pad],
            supportedInterfaceOrientations: [
                .portrait, .landscapeLeft, .landscapeRight,
                .portraitUpsideDown(.when(deviceFamilies: [.pad]))
            ]
        )
    ],
    targets: [.executableTarget(name: "AppModule", path: ".")]
)
