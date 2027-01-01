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

    override init() {
        super.init()
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyBest
        manager.requestWhenInUseAuthorization()
        manager.startUpdatingLocation()

        clockTimer = Timer.scheduledTimer(withTimeInterval: 1.0, repeats: true) { [weak self] _ in
            Task { @MainActor in
                self?.now = Date()
            }
        }
    }

    var formattedCoordinates: String {
        guard let c = coordinate else { return "GPS đang tìm tín hiệu..." }
        let latDir = c.latitude >= 0 ? "N" : "S"
        let lonDir = c.longitude >= 0 ? "E" : "W"
        return String(format: "%.5f°%@, %.5f°%@", abs(c.latitude), latDir, abs(c.longitude), lonDir)
    }

    var formattedDateTime: String {
        let f = DateFormatter()
        f.dateFormat = "dd/MM/yyyy • HH:mm:ss"
        return f.string(from: now)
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

    /// Stamps GPS coordinates, location name, date/time, and camera brand simulation onto the photo
    func stamp(
        image: UIImage,
        profile: FilmProfile,
        lensLabel: String,
        iso: Int,
        shutter: String,
        config: WatermarkConfig
    ) -> UIImage {
        guard config.enabled else { return image }

        let size = image.size
        let isLeicaBar = config.style == .leicaBar
        let barHeight: CGFloat = isLeicaBar ? max(90, size.height * 0.1) : 0
        let finalSize = CGSize(width: size.width, height: size.height + barHeight)

        let renderer = UIGraphicsImageRenderer(size: finalSize)
        return renderer.image { ctx in
            image.draw(in: CGRect(origin: .zero, size: size))
            let cg = ctx.cgContext
            let pad = size.width * 0.036
            let fontSize = max(14, size.width * 0.024)

            if isLeicaBar {
                cg.setFillColor(UIColor(red: 0.04, green: 0.04, blue: 0.05, alpha: 1).cgColor)
                cg.fill(CGRect(x: 0, y: size.height, width: size.width, height: barHeight))

                let titleAttrs: [NSAttributedString.Key: Any] = [
                    .font: UIFont.systemFont(ofSize: fontSize * 1.15, weight: .bold),
                    .foregroundColor: UIColor.white
                ]
                let subAttrs: [NSAttributedString.Key: Any] = [
                    .font: UIFont.monospacedSystemFont(ofSize: fontSize * 0.78, weight: .semibold),
                    .foregroundColor: UIColor(red: 0.96, green: 0.72, blue: 0.18, alpha: 1)
                ]
                "CameraAi.LTD".draw(at: CGPoint(x: pad, y: size.height + barHeight * 0.2), withAttributes: titleAttrs)
                if config.showProfileBadge {
                    "\(profile.brand.rawValue.uppercased()) • \(profile.name)".draw(
                        at: CGPoint(x: pad, y: size.height + barHeight * 0.54),
                        withAttributes: subAttrs
                    )
                }

                let metaRight = "\(lensLabel) • \(shutter) • ISO \(iso)  |  \(formattedDateTime)"
                let locRight = "\(locationName) • \(formattedCoordinates)"
                let rightAttrs: [NSAttributedString.Key: Any] = [
                    .font: UIFont.monospacedSystemFont(ofSize: fontSize * 0.74, weight: .medium),
                    .foregroundColor: UIColor(white: 0.85, alpha: 1)
                ]
                let metaSize = metaRight.size(withAttributes: rightAttrs)
                metaRight.draw(at: CGPoint(x: size.width - pad - metaSize.width, y: size.height + barHeight * 0.24), withAttributes: rightAttrs)
                let locSize = locRight.size(withAttributes: rightAttrs)
                locRight.draw(at: CGPoint(x: size.width - pad - locSize.width, y: size.height + barHeight * 0.56), withAttributes: rightAttrs)
            } else {
                var lines: [String] = []
                if config.showDateTime { lines.append(formattedDateTime) }
                if config.showLocationName { lines.append(locationName) }
                if config.showCoordinates { lines.append("GPS \(formattedCoordinates)") }
                if config.showProfileBadge {
                    lines.append("\(profile.brand.rawValue) \(profile.name) • \(lensLabel) • \(shutter) • ISO \(iso)")
                }

                let color: UIColor = config.style == .filmQuartz
                    ? UIColor(red: 1.0, green: 0.60, blue: 0.22, alpha: 0.96)
                    : UIColor.white
                let attrs: [NSAttributedString.Key: Any] = [
                    .font: UIFont.monospacedSystemFont(ofSize: fontSize * 0.82, weight: .semibold),
                    .foregroundColor: color
                ]

                let lineH = fontSize * 1.15
                let boxH = CGFloat(lines.count) * lineH + pad * 0.7
                let boxW = min(size.width - pad * 2, size.width * 0.82)
                let boxRect = CGRect(x: pad, y: size.height - pad - boxH, width: boxW, height: boxH)

                if config.style == .minimalHUD {
                    let bgPath = UIBezierPath(roundedRect: boxRect, cornerRadius: 12)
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
