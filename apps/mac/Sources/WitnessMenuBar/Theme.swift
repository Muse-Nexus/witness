import SwiftUI

/// Muse Nexus colours for the menu-bar app (SPEC §4): the dark theme, deep lagoon with soft coral.
enum Theme {
    /// Dark-mode `--bg` #0F2F34: deep lagoon, never black.
    static let ink = Color(red: 15 / 255, green: 47 / 255, blue: 52 / 255)
    /// Dark-mode `--surface` #183E44, for fields and cards.
    static let inkRaised = Color(red: 24 / 255, green: 62 / 255, blue: 68 / 255)
    /// Dark-mode `--fg` #EAF6F2.
    static let cream = Color(red: 234 / 255, green: 246 / 255, blue: 242 / 255)
    /// `--coral` #FF8379.
    static let coral = Color(red: 255 / 255, green: 131 / 255, blue: 121 / 255)
    /// `--coral-foreground`, lagoon #123B40.
    static let coralForeground = Color(red: 18 / 255, green: 59 / 255, blue: 64 / 255)
    /// `--seafoam` #A8DDBD: the check mark when something is allowed.
    static let granted = Color(red: 168 / 255, green: 221 / 255, blue: 189 / 255)
    static let dim = cream.opacity(0.74)
    static let faint = cream.opacity(0.6)
    /// Hairlines: cream at 14%.
    static let hairline = cream.opacity(0.14)

    static func display(_ size: CGFloat) -> Font {
        .system(size: size, weight: .regular, design: .serif)
    }
}

/// `▍MUSE NEXUS` over `Witness.` with a coral period.
struct Wordmark: View {
    var size: CGFloat = 22

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Eyebrow(text: "MUSE NEXUS")
            (Text("Witness").foregroundStyle(Theme.cream) + Text(".").foregroundStyle(Theme.coral))
                .font(Theme.display(size))
                .accessibilityLabel("Witness")
        }
    }
}

/// A tracked-caps eyebrow after the coral block cursor.
struct Eyebrow: View {
    var text: String

    var body: some View {
        HStack(spacing: 3) {
            Text("▍").foregroundStyle(Theme.coral)
            Text(text.uppercased())
                .tracking(1.6)
                .foregroundStyle(Theme.dim)
        }
        .font(.system(size: 9.5, weight: .semibold))
        .accessibilityElement(children: .combine)
    }
}

struct Hairline: View {
    var body: some View {
        Rectangle().fill(Theme.hairline).frame(height: 1)
    }
}

/// The main action: coral with dark text.
struct PrimaryButtonStyle: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 13, weight: .semibold))
            .foregroundStyle(Theme.coralForeground)
            .padding(.horizontal, 14)
            .padding(.vertical, 7)
            .background(
                RoundedRectangle(cornerRadius: 7, style: .continuous)
                    .fill(Theme.coral.opacity(configuration.isPressed ? 0.8 : 1))
            )
            .opacity(isEnabled ? 1 : 0.4)
            .contentShape(Rectangle())
    }
}

/// A quieter action: cream text inside a hairline.
struct SecondaryButtonStyle: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 13, weight: .medium))
            .foregroundStyle(Theme.cream)
            .padding(.horizontal, 12)
            .padding(.vertical, 6)
            .background(
                RoundedRectangle(cornerRadius: 7, style: .continuous)
                    .fill(configuration.isPressed ? Theme.hairline : Color.clear)
            )
            .overlay(
                RoundedRectangle(cornerRadius: 7, style: .continuous)
                    .stroke(Theme.cream.opacity(0.28), lineWidth: 1)
            )
            .opacity(isEnabled ? 1 : 0.4)
            .contentShape(Rectangle())
    }
}

/// A plain text action, like a menu row or a link.
struct QuietButtonStyle: ButtonStyle {
    var color: Color = Theme.cream
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 13))
            .foregroundStyle(color.opacity(configuration.isPressed ? 0.6 : 1))
            .opacity(isEnabled ? 1 : 0.4)
            .contentShape(Rectangle())
    }
}

/// A text field on ink: raised background and a hairline.
struct FieldBackground: ViewModifier {
    func body(content: Content) -> some View {
        content
            .textFieldStyle(.plain)
            .font(.system(size: 13))
            .foregroundStyle(Theme.cream)
            .padding(.horizontal, 10)
            .padding(.vertical, 7)
            .background(RoundedRectangle(cornerRadius: 7, style: .continuous).fill(Theme.inkRaised))
            .overlay(RoundedRectangle(cornerRadius: 7, style: .continuous).stroke(Theme.hairline, lineWidth: 1))
    }
}

extension View {
    func witnessField() -> some View { modifier(FieldBackground()) }
}

/// The crisis line, kept in the app (docs/SAFETY.md §4).
struct CrisisLine: View {
    var body: some View {
        Text("If you are in crisis, call or text 988 (US) or visit findahelpline.com. Witness is not treatment.")
            .font(.system(size: 10.5))
            .foregroundStyle(Theme.faint)
            .fixedSize(horizontal: false, vertical: true)
    }
}
