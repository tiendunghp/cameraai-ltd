import Foundation
import CoreLocation
import UIKit

/// Tracks live GPS coordinates, reverse-geocoded location name, real-time clock,
/// and renders clean photo stamps onto captured UIImages.
@MainActor
final class LocationWatermarkManager: NSObject, ObservableObject, CLLocationManagerDelegate {
    @Published var coordinate: CLLocationCoordinate2D?
    @Published var locationName: String = "Đang định vị GPS..."
    @Published var now: Date = Date()

    private let manager = CLLocationManager()
    private let geocoder = CLGeocoder()
    private var lastGeocodedCoord: CLLocationCoordinate2D?
    private var clockTimer: Timer?

    private static let dateTimeFormatter: DateFormatter = {
        let f = DateFormatter()
        f.dateFormat = "dd/MM/yyyy • HH:mm:ss"
        return f
    }()

    private var hasStartedServices = false

    init(startServices: Bool = true) {
        super.init()
        if startServices {
            startIfNeeded()
        }
    }

    func startIfNeeded() {
        guard !hasStartedServices else { return }
        hasStartedServices = true
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyBest
        manager.distanceFilter = 25

        switch manager.authorizationStatus {
        case .notDetermined:
            manager.requestWhenInUseAuthorization()
        case .authorizedWhenInUse, .authorizedAlways:
            manager.startUpdatingLocation()
        case .denied, .restricted:
            locationName = "Chưa bật quyền GPS"
        @unknown default:
            break
        }

        clockTimer = Timer.scheduledTimer(withTimeInterval: 1.0, repeats: true) { [weak self] _ in
            Task { @MainActor in
                self?.now = Date()
            }
        }
    }

    deinit {
        clockTimer?.invalidate()
        manager.stopUpdatingLocation()
    }

    func effectiveLocationName(config: WatermarkConfig) -> String {
        if config.useCustomStamp && !config.customLocationName.trimmingCharacters(in: .whitespaces).isEmpty {
            return config.customLocationName.trimmingCharacters(in: .whitespaces)
        }
        return locationName
    }

    func effectiveCoordinates(config: WatermarkConfig) -> String {
        if config.useCustomStamp,
           let lat = Double(config.customLatitude.trimmingCharacters(in: .whitespaces)),
           let lon = Double(config.customLongitude.trimmingCharacters(in: .whitespaces)),
           abs(lat) <= 90, abs(lon) <= 180 {
            let latDir = lat >= 0 ? "N" : "S"
            let lonDir = lon >= 0 ? "E" : "W"
            return String(format: "%.5f°%@, %.5f°%@", abs(lat), latDir, abs(lon), lonDir)
        }
        return formattedCoordinates
    }

    func effectiveDateTime(config: WatermarkConfig) -> String {
        if config.useCustomStamp {
            return Self.dateTimeFormatter.string(from: config.customDate)
        }
        return formattedDateTime
    }

    var formattedCoordinates: String {
        guard let c = coordinate else { return "GPS đang tìm tín hiệu..." }
        let latDir = c.latitude >= 0 ? "N" : "S"
        let lonDir = c.longitude >= 0 ? "E" : "W"
        return String(format: "%.5f°%@, %.5f°%@", abs(c.latitude), latDir, abs(c.longitude), lonDir)
    }

    var formattedDateTime: String {
        Self.dateTimeFormatter.string(from: now)
    }

    nonisolated func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        let status = manager.authorizationStatus
        Task { @MainActor in
            switch status {
            case .authorizedWhenInUse, .authorizedAlways:
                if self.locationName == "Chưa bật quyền GPS" {
                    self.locationName = "Đang định vị GPS..."
                }
                self.manager.startUpdatingLocation()
            case .denied, .restricted:
                self.locationName = "Chưa bật quyền GPS"
            default:
                break
            }
        }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard let loc = locations.last else { return }
        Task { @MainActor in
            self.coordinate = loc.coordinate
            self.reverseGeocodeIfNeeded(loc)
        }
    }

    private func reverseGeocodeIfNeeded(_ location: CLLocation) {
        if let last = lastGeocodedCoord {
            let prev = CLLocation(latitude: last.latitude, longitude: last.longitude)
            if location.distance(from: prev) < 150 { return }
        }
        lastGeocodedCoord = location.coordinate
        geocoder.reverseGeocodeLocation(location) { [weak self] placemarks, _ in
            guard let place = placemarks?.first else { return }
            let parts = [place.subLocality ?? place.thoroughfare, place.locality ?? place.administrativeArea].compactMap { $0 }
            if !parts.isEmpty {
                Task { @MainActor in
                    self?.locationName = parts.joined(separator: ", ")
                }
            }
        }
    }

    /// Stamps GPS coordinates, location name, date/time, and camera brand simulation onto an upright photo.
    func stamp(
        image: UIImage,
        profile: FilmProfile,
        lensLabel: String,
        iso: Int,
        shutter: String,
        config: WatermarkConfig
    ) -> UIImage {
        let upright = image.normalizedUp()
        guard config.enabled else { return upright }

        let size = CGSize(width: upright.size.width * upright.scale, height: upright.size.height * upright.scale)
        guard size.width > 0, size.height > 0 else { return upright }

        let isLeicaBar = config.style == .leicaBar
        let barHeight: CGFloat = isLeicaBar ? max(90, size.height * 0.1) : 0
        let finalSize = CGSize(width: size.width, height: size.height + barHeight)

        let format = UIGraphicsImageRendererFormat()
        format.scale = 1.0
        format.opaque = true
        let renderer = UIGraphicsImageRenderer(size: finalSize, format: format)

        return renderer.image { ctx in
            upright.draw(in: CGRect(origin: .zero, size: size))
            let cg = ctx.cgContext
            let pad = size.width * 0.036
            let fontSize = max(14, size.width * 0.024)

            let activeDateTime = effectiveDateTime(config: config)
            let activeLocation = effectiveLocationName(config: config)
            let activeCoords = effectiveCoordinates(config: config)
            let deviceTitle = config.customDeviceName.trimmingCharacters(in: .whitespaces).isEmpty
                ? "iPhone 20 Pro Max"
                : config.customDeviceName.trimmingCharacters(in: .whitespaces)
            let projectTrimmed = config.projectName.trimmingCharacters(in: .whitespaces)
            let noteTrimmed = config.customNote.trimmingCharacters(in: .whitespaces)

            if isLeicaBar {
                cg.setFillColor(UIColor(red: 0.04, green: 0.04, blue: 0.05, alpha: 1).cgColor)
                cg.fill(CGRect(x: 0, y: size.height, width: size.width, height: barHeight))

                let titleAttrs: [NSAttributedString.Key: Any] = [
                    .font: UIFont.systemFont(ofSize: fontSize * 1.12, weight: .bold),
                    .foregroundColor: UIColor.white
                ]
                let subAttrs: [NSAttributedString.Key: Any] = [
                    .font: UIFont.monospacedSystemFont(ofSize: fontSize * 0.76, weight: .semibold),
                    .foregroundColor: UIColor(red: 0.96, green: 0.72, blue: 0.18, alpha: 1)
                ]
                let headerTitle = (config.showProjectName && !projectTrimmed.isEmpty)
                    ? "\(projectTrimmed) • \(deviceTitle)"
                    : (config.showDeviceName ? "\(deviceTitle) • CameraAi.LTD" : "CameraAi.LTD")
                headerTitle.draw(
                    at: CGPoint(x: pad, y: size.height + barHeight * 0.18),
                    withAttributes: titleAttrs
                )
                var subLeft = config.showProfileBadge ? "\(profile.brand.rawValue.uppercased()) • \(profile.name)" : ""
                if config.showNote && !noteTrimmed.isEmpty {
                    subLeft = subLeft.isEmpty ? "📝 \(noteTrimmed)" : "\(subLeft)  •  \(noteTrimmed)"
                }
                if !subLeft.isEmpty {
                    subLeft.draw(
                        at: CGPoint(x: pad, y: size.height + barHeight * 0.54),
                        withAttributes: subAttrs
                    )
                }

                let rightAttrs: [NSAttributedString.Key: Any] = [
                    .font: UIFont.monospacedSystemFont(ofSize: fontSize * 0.70, weight: .medium),
                    .foregroundColor: UIColor(white: 0.85, alpha: 1)
                ]
                var topRightParts = ["\(lensLabel) • \(shutter) • ISO \(iso)"]
                if config.showDateTime { topRightParts.append(activeDateTime) }
                let metaRight = topRightParts.joined(separator: "  |  ")
                let metaSize = metaRight.size(withAttributes: rightAttrs)
                metaRight.draw(
                    at: CGPoint(x: max(pad, size.width - pad - metaSize.width), y: size.height + barHeight * 0.24),
                    withAttributes: rightAttrs
                )

                var bottomRightParts: [String] = []
                if config.showLocationName { bottomRightParts.append(activeLocation) }
                if config.showCoordinates { bottomRightParts.append(activeCoords) }
                if !bottomRightParts.isEmpty {
                    let locRight = bottomRightParts.joined(separator: " • ")
                    let locSize = locRight.size(withAttributes: rightAttrs)
                    locRight.draw(
                        at: CGPoint(x: max(pad, size.width - pad - locSize.width), y: size.height + barHeight * 0.56),
                        withAttributes: rightAttrs
                    )
                }
            } else {
                var lines: [String] = []
                if config.showProjectName && !projectTrimmed.isEmpty { lines.append("✦ \(projectTrimmed)") }
                if config.showDeviceName { lines.append("📷 \(deviceTitle)") }
                if config.showNote && !noteTrimmed.isEmpty { lines.append("📝 \(noteTrimmed)") }
                if config.showDateTime { lines.append(activeDateTime) }
                if config.showLocationName { lines.append(activeLocation) }
                if config.showCoordinates { lines.append("GPS \(activeCoords)") }
                if config.showProfileBadge {
                    lines.append("\(profile.brand.rawValue) \(profile.name) • \(lensLabel) • \(shutter) • ISO \(iso)")
                }
                guard !lines.isEmpty else { return }

                let color: UIColor = config.style == .filmQuartz
                    ? UIColor(red: 1.0, green: 0.60, blue: 0.22, alpha: 0.96)
                    : UIColor.white
                let attrs: [NSAttributedString.Key: Any] = [
                    .font: UIFont.monospacedSystemFont(ofSize: fontSize * 0.82, weight: .semibold),
                    .foregroundColor: color
                ]

                let lineH = fontSize * 1.18
                let maxTextW = lines.map { $0.size(withAttributes: attrs).width }.max() ?? 0
                let boxH = CGFloat(lines.count) * lineH + pad * 0.7
                let boxW = min(size.width - pad * 2, maxTextW + pad * 0.95)
                let boxRect = CGRect(x: pad, y: size.height - pad - boxH, width: boxW, height: boxH)

                if config.style == .minimalHUD {
                    let bgPath = UIBezierPath(roundedRect: boxRect, cornerRadius: max(12, size.width * 0.015))
                    UIColor.black.withAlphaComponent(0.58).setFill()
                    bgPath.fill()
                }

                for (idx, line) in lines.enumerated() {
                    let pt = CGPoint(x: boxRect.minX + pad * 0.45, y: boxRect.minY + pad * 0.35 + CGFloat(idx) * lineH)
                    line.draw(at: pt, withAttributes: attrs)
                }
            }
        }
    }
}
