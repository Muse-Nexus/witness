import AppKit
import SwiftUI
import WitnessMacCore

// Product voice: calm, plain, warm, second person, no exclamation marks, and never
// telling the person how to feel (docs/SAFETY.md §9).

// MARK: - 1. Your Witness

struct ServerStep: View {
    @Bindable var model: AppModel
    @FocusState private var keyFocused: Bool

    var body: some View {
        StepHeader(
            eyebrow: model.flow?.stepCaption,
            title: "Connect to your Witness.",
            lede: "Paste the address and the Mac key from Witness. The key starts with wit_dev_ and can only add things to your Witness, never read them. It is kept in your Keychain on this Mac."
        )

        VStack(alignment: .leading, spacing: 6) {
            Text("1. Open Witness and sign in. In Texts and photos, choose Create a Mac key.")
                .font(.system(size: 13)).foregroundStyle(Theme.cream)
                .fixedSize(horizontal: false, vertical: true)
            Button("Open Witness to make a key") { model.openMakeKey() }
                .buttonStyle(PrimaryButtonStyle())
            Text("2. Copy that key, return here, then paste it below and choose Check and save.")
                .font(.system(size: 13)).foregroundStyle(Theme.dim)
                .fixedSize(horizontal: false, vertical: true)
        }

        VStack(alignment: .leading, spacing: 6) {
            Text("Candidates go to the Witness at this address. Its operator can read them; storage is encrypted, but not end-to-end. If its AI check is on, eligible uncertain messages also go to Anthropic. Check its privacy page before connecting.")
                .font(.system(size: 12)).foregroundStyle(Theme.dim)
                .fixedSize(horizontal: false, vertical: true)
            Button("Privacy and AI check for this Witness") { model.openPrivacy() }
                .buttonStyle(QuietButtonStyle(color: Theme.coral))
        }

        VStack(alignment: .leading, spacing: 12) {
            field("Witness address") {
                TextField("", text: $model.serverAddress, prompt: Text(ServerConnector.defaultAddress))
                    .witnessField()
                    .disableAutocorrection(true)
            }
            field(model.hasSavedKey ? "New key (a key is already saved)" : "Key") {
                SecureField("", text: $model.serverKey, prompt: Text("wit_dev_…"))
                    .witnessField()
                    .focused($keyFocused)
                    .onSubmit { if canCheck { model.connect() } }
                    .onAppear { keyFocused = !model.hasSavedKey }
            }
            HStack(spacing: 12) {
                Button("Check and save") { model.connect() }
                    .buttonStyle(PrimaryButtonStyle())
                    .disabled(!canCheck)
                if model.hasSavedKey {
                    Button("Remove the key from this Mac") { model.removeKey() }
                        .buttonStyle(QuietButtonStyle(color: Theme.dim))
                }
            }
            if let message = model.serverState.message {
                StateLine(kind: stateKind, text: message)
            } else if model.hasSavedKey, !model.keyMatchesAddress, model.connector.savedAddress() != nil {
                StateLine(kind: .problem, text: "The saved key belongs to a different address, so nothing is sent. Paste a key for this address and choose Check and save.")
            } else if model.hasSavedKey {
                StateLine(kind: .good, text: "A key is saved on this Mac.")
            }
        }

    }

    private var canCheck: Bool {
        model.serverState != .checking
            && !model.serverKey.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
            && !model.serverAddress.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    }

    private var stateKind: StateLine.Kind {
        switch model.serverState {
        case .checking: .waiting
        case .connected: .good
        case .unreachable: .plain
        case .problem: .problem
        case .idle: .plain
        }
    }

    private func field<Content: View>(_ label: String, @ViewBuilder _ content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(label)
                .font(.system(size: 11.5, weight: .medium))
                .foregroundStyle(Theme.dim)
            content()
        }
    }
}

// MARK: - 2. Messages access

struct FullDiskAccessStep: View {
    let model: AppModel

    var body: some View {
        StepHeader(
            eyebrow: model.flow?.stepCaption,
            title: "Let Witness read Messages.",
            lede: SetupCopy.messagesAccess
        )

        VStack(alignment: .leading, spacing: 14) {
            numbered(1, "Open Full Disk Access in System Settings.") {
                Button("Open Full Disk Access") { model.openFullDiskAccessSettings() }
                    .buttonStyle(PrimaryButtonStyle())
            }
            numbered(2, "Turn on Witness. If it is missing, drag this icon into the list. Or choose + in that list and select Witness from Applications.") {
                AppIconDragSource()
                Button("Show Witness in Finder") { model.showWitnessInFinder() }
                    .buttonStyle(SecondaryButtonStyle())
            }
        }

        Group {
            switch model.fullDiskAccessPhase {
            case .granted:
                StateLine(kind: .good, text: "Access is on. Witness can read Messages.")
            case .waiting:
                StateLine(kind: .waiting, text: "Waiting for access. This updates by itself.")
            case .mayNeedRelaunch:
                VStack(alignment: .leading, spacing: 8) {
                    StateLine(kind: .plain, text: "If you have turned it on, Witness needs to reopen to use it.")
                    Button("Relaunch Witness") { model.relaunch() }
                        .buttonStyle(SecondaryButtonStyle())
                }
            case .noMessages:
                StateLine(kind: .plain, text: "There is no Messages database on this Mac yet. Open Messages and sign in, then come back.")
            }
        }
        .padding(.top, 2)
    }

    private func numbered<Content: View>(_ number: Int, _ text: String, @ViewBuilder _ content: () -> Content) -> some View {
        HStack(alignment: .top, spacing: 12) {
            Text("\(number)")
                .font(Theme.display(18))
                .foregroundStyle(Theme.coral)
                .frame(width: 16, alignment: .leading)
            VStack(alignment: .leading, spacing: 8) {
                Text(text)
                    .font(.system(size: 13))
                    .foregroundStyle(Theme.cream)
                    .fixedSize(horizontal: false, vertical: true)
                content()
            }
        }
    }
}

/// The app's icon, which can be dragged into the Full Disk Access list.
struct AppIconDragSource: View {
    var body: some View {
        HStack(spacing: 10) {
            Image(nsImage: NSApp.applicationIconImage)
                .resizable()
                .frame(width: 44, height: 44)
                .onDrag { NSItemProvider(object: Bundle.main.bundleURL as NSURL) }
                .help("Drag Witness into the Full Disk Access list")
            Text("Witness")
                .font(.system(size: 12))
                .foregroundStyle(Theme.dim)
        }
    }
}

// MARK: - 3. Names

struct NamesStep: View {
    let model: AppModel

    var body: some View {
        StepHeader(
            eyebrow: model.flow?.stepCaption,
            title: "Show who said it.",
            lede: SetupCopy.names
        )

        VStack(alignment: .leading, spacing: 12) {
            switch model.contactsAccess {
            case .authorized:
                Toggle("Show names from Contacts", isOn: Binding(
                    get: { model.appState.namesEnabled },
                    set: { model.setNames($0) }
                ))
                .toggleStyle(.switch)
                .foregroundStyle(Theme.cream)
                StateLine(kind: model.appState.namesEnabled ? .good : .plain,
                          text: model.appState.namesEnabled ? "Names are on." : "Names are off. Kept messages show who sent them only by number or address.")
            case .notDetermined:
                if model.canAskForContacts {
                    Button("Allow Contacts") { model.allowContacts() }
                        .buttonStyle(PrimaryButtonStyle())
                } else {
                    StateLine(kind: .plain, text: "Names need the Witness app. Build it with scripts/build-app.sh.")
                }
            case .denied, .restricted:
                StateLine(kind: .plain, text: "Contacts access is off for Witness. You can turn it on in System Settings, under Privacy & Security, then Contacts.")
                Button("Open Contacts settings") { model.openContactsSettings() }
                    .buttonStyle(SecondaryButtonStyle())
            }
        }

        Text("macOS gives an app all of your contacts or none. Witness reads only names, phone numbers and email addresses, and keeps nothing from Contacts on disk. If a number matches more than one card, no name is sent.")
            .font(.system(size: 12))
            .foregroundStyle(Theme.faint)
            .fixedSize(horizontal: false, vertical: true)
    }
}

// MARK: - 4. Start at login

struct StartAtLoginStep: View {
    let model: AppModel

    var body: some View {
        StepHeader(
            eyebrow: model.flow?.stepCaption,
            title: "Start with your Mac.",
            lede: "Witness can open quietly when you log in, so it keeps watching without you having to remember it. It stays off unless you turn it on."
        )

        VStack(alignment: .leading, spacing: 12) {
            Toggle("Open Witness at login", isOn: Binding(
                get: { model.loginItem == .on || model.loginItem == .needsApproval },
                set: { model.setStartAtLogin($0) }
            ))
            .toggleStyle(.switch)
            .foregroundStyle(Theme.cream)
            .disabled(model.loginItem == .unavailable)

            switch model.loginItem {
            case .needsApproval:
                StateLine(kind: .plain, text: "macOS needs you to allow it before it takes effect.")
                Button("Allow it in System Settings") { model.openLoginItemsSettings() }
                    .buttonStyle(SecondaryButtonStyle())
            case .unavailable:
                StateLine(kind: .plain, text: "Move Witness to your Applications folder to use this.")
            case .on:
                StateLine(kind: .good, text: "Witness opens when you log in.")
            case .off:
                EmptyView()
            }
        }
    }
}

// MARK: - 5. How far back

struct LookbackStep: View {
    let model: AppModel

    var body: some View {
        StepHeader(
            eyebrow: model.flow?.stepCaption,
            title: "How far back to look.",
            lede: SetupCopy.lookback
        )

        Picker("How far back to look", selection: Binding(
            get: { model.appState.lookback },
            set: { model.setLookback($0) }
        )) {
            ForEach(model.lookbackChoices, id: \.self) { choice in
                Text(choice.label).tag(choice)
            }
        }
        .pickerStyle(.radioGroup)
        .labelsHidden()
        .foregroundStyle(Theme.cream)

        if let lookedBack = model.lookedBack {
            StateLine(kind: .plain, text: lookedBack)
        }

        VStack(alignment: .leading, spacing: 8) {
            Toggle("Keep the picture that came with kind words", isOn: Binding(
                get: { model.appState.picturesEnabled },
                set: { model.setPictures($0) }
            ))
            .toggleStyle(.switch)
            .foregroundStyle(Theme.cream)
            Text(SetupCopy.pictures)
                .font(.system(size: 12))
                .foregroundStyle(Theme.dim)
                .fixedSize(horizontal: false, vertical: true)
        }
        .padding(.top, 6)
    }
}

// MARK: - Done

struct DoneStep: View {
    let model: AppModel

    var body: some View {
        StepHeader(
            eyebrow: nil,
            title: model.messagesReady ? "Messages setup is saved." : "Messages setup needs a step.",
            lede: model.messagesReady
                ? "Witness can check from the menu bar. A saved key is not a live connection check. You can pause it or change these choices in Settings."
                : "Your choices are saved. Use the steps below to finish the key or Messages access. Witness needs both to check messages."
        )

        VStack(alignment: .leading, spacing: 8) {
            ForEach(SetupStep.allCases, id: \.self) { step in
                let (isOn, detail) = summary(step)
                Button { model.go(to: step) } label: {
                HStack(spacing: 8) {
                    Image(systemName: isOn ? "checkmark.circle.fill" : "circle.dashed")
                        .foregroundStyle(isOn ? Theme.granted : Theme.faint)
                        .font(.system(size: 12))
                    Text(step.label)
                        .font(.system(size: 13))
                        .foregroundStyle(Theme.cream)
                    Text(detail)
                        .font(.system(size: 12))
                        .foregroundStyle(Theme.faint)
                    Spacer()
                    Image(systemName: "chevron.right").foregroundStyle(Theme.faint)
                }
                .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .padding(.vertical, 4)
            }
        }
    }

    /// Whether the step is in place, and a few words on how it stands.
    private func summary(_ step: SetupStep) -> (Bool, String) {
        switch step {
        case .server:
            model.isSatisfied(.server) ? (true, "key saved") : (false, "needs a key")
        case .fullDiskAccess:
            model.isSatisfied(.fullDiskAccess) ? (true, "allowed") : (false, "needs access")
        case .names:
            model.isSatisfied(.names) ? (true, "on") : (false, "off")
        case .startAtLogin:
            model.loginItem == .on ? (true, "on") : (false, "off")
        case .lookback:
            (true, model.appState.lookback.phrase)
        }
    }
}
