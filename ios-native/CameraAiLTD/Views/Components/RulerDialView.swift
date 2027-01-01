import SwiftUI

struct RulerDialView: View {
    let label: String
    @Binding var value: Double
    let range: ClosedRange<Double>
    let step: Double
    var hapticsEnabled: Bool = true
    var onDragStateChange: ((Bool) -> Void)?

    @State private var dragStartValue: Double?

    var body: some View {
        VStack(spacing: 4) {
            HStack {
                Text(label.uppercased())
                    .font(.system(size: 10, weight: .bold))
                    .foregroundColor(.white.opacity(0.62))
                Spacer()
                Text(step >= 1 ? String(format: "%.0f", value) : String(format: "%.1f", value))
                    .font(.system(size: 11, weight: .bold, design: .monospaced))
                    .foregroundColor(Color(red: 0.96, green: 0.72, blue: 0.18))
            }

            GeometryReader { geo in
                ZStack {
                    RoundedRectangle(cornerRadius: 10)
                        .fill(Color.white.opacity(0.06))
                        .overlay(
                            RoundedRectangle(cornerRadius: 10)
                                .stroke(Color.white.opacity(0.1), lineWidth: 1)
                        )

                    HStack(spacing: 7) {
                        ForEach(0..<37, id: \.self) { i in
                            Capsule()
                                .fill(i % 5 == 0 ? Color.white.opacity(0.6) : Color.white.opacity(0.24))
                                .frame(width: i % 5 == 0 ? 1.6 : 1, height: i % 5 == 0 ? 14 : 7)
                        }
                    }

                    Capsule()
                        .fill(Color(red: 0.96, green: 0.72, blue: 0.18))
                        .frame(width: 2, height: 22)
                }
                .contentShape(Rectangle())
                .gesture(
                    DragGesture(minimumDistance: 2)
                        .onChanged { g in
                            if dragStartValue == nil {
                                dragStartValue = value
                                onDragStateChange?(true)
                            }
                            let span = range.upperBound - range.lowerBound
                            let delta = (-Double(g.translation.width) / max(180, Double(geo.size.width))) * span
                            let raw = min(range.upperBound, max(range.lowerBound, (dragStartValue ?? value) + delta))
                            let snapped = (raw / step).rounded() * step
                            if snapped != value {
                                value = snapped
                                HapticsManager.shared.dialTick(enabled: hapticsEnabled)
                            }
                        }
                        .onEnded { _ in
                            dragStartValue = nil
                            onDragStateChange?(false)
                        }
                )
            }
            .frame(height: 34)
        }
        .padding(.horizontal, 8)
    }
}
