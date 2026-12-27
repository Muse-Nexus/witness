import AppKit
import SwiftUI
import WitnessMacCore

/// What the conversation window has to show.
enum ConversationResult: Equatable {
    case found(Conversation)
    case notHere
    case noAccess
    case couldNotRead
}

/// Shows the messages around one kept text, read from Messages when the person asks. Nothing in
/// it is sent, saved or logged, and closing the window lets it go.
@MainActor
final class ConversationWindowController: NSObject, NSWindowDelegate {
    private var window: NSWindow?

    func show(_ view: ConversationView) {
        window?.close()
        let window = NSWindow(contentViewController: NSHostingController(rootView: view))
        window.title = "In conversation"
        window.styleMask = [.titled, .closable, .resizable, .fullSizeContentView]
        window.titlebarAppearsTransparent = true
        window.titleVisibility = .hidden
        window.isReleasedWhenClosed = false
        // Their words, on this screen only: macOS keeps no picture of it to reopen with.
        window.isRestorable = false
        window.appearance = NSAppearance(named: .darkAqua)
        window.delegate = self
        window.setContentSize(NSSize(width: 460, height: 620))
        window.contentMinSize = NSSize(width: 360, height: 320)
        window.center()
        self.window = window
        NSApp.activate()
        window.makeKeyAndOrderFront(nil)
    }

    var contentView: NSView? { window?.contentView }

    func close() { window?.close() }

    func windowWillClose(_ notification: Notification) {
        window = nil
    }
}

struct ConversationView: View {
    var result: ConversationResult
    /// A name from Contacts for a phone number or email, when names are on.
    var name: (String) -> String?
    var openMessages: (String) -> Void
    var openAccess: () -> Void

    var body: some View {
        VStack(spacing: 0) {
            header
            Hairline()
            switch result {
            case .found(let conversation): messages(conversation)
            case .notHere:
                notice("This one is not in Messages on this Mac. It may have been deleted, or it came to another device.")
            case .noAccess:
                notice("Witness cannot read Messages yet.") {
                    Button("Turn on Messages access", action: openAccess).buttonStyle(PrimaryButtonStyle())
                }
            case .couldNotRead:
                notice("Messages could not be read just now. Close this and try again in a moment.")
            }
            Hairline()
            VStack(alignment: .leading, spacing: 6) {
                if case .found = result {
                    Text("Read from Messages on this Mac just now. Nothing here is sent or saved.")
                        .font(.system(size: 11))
                        .foregroundStyle(Theme.dim)
                }
                CrisisLine()
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 20)
            .padding(.vertical, 12)
        }
        .frame(minWidth: 360, maxWidth: .infinity, minHeight: 320, maxHeight: .infinity)
        .background(Theme.ink)
        .environment(\.colorScheme, .dark)
    }

    private var header: some View {
        HStack(alignment: .firstTextBaseline) {
            Text(title)
                .font(Theme.display(20))
                .foregroundStyle(Theme.cream)
                .lineLimit(1)
            Spacer()
            if case .found(let conversation) = result, !conversation.isGroup, let handle = conversation.handle {
                Button("Open in Messages") { openMessages(handle) }.buttonStyle(SecondaryButtonStyle())
            }
        }
        .padding(.horizontal, 20)
        .padding(.top, 36)
        .padding(.bottom, 14)
    }

    private var title: String {
        guard case .found(let conversation) = result else { return "In conversation" }
        if conversation.isGroup { return "Group conversation" }
        return conversation.handle.map(who) ?? "In conversation"
    }

    private func who(_ handle: String) -> String { name(handle) ?? handle }

    private func messages(_ conversation: Conversation) -> some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(spacing: 10) {
                    ForEach(conversation.messages) { message in
                        bubble(message, in: conversation)
                    }
                }
                .padding(20)
            }
            .onAppear { proxy.scrollTo(conversation.keptID, anchor: .center) }
        }
    }

    private func bubble(_ message: ConversationMessage, in conversation: Conversation) -> some View {
        let kept = message.id == conversation.keptID
        return VStack(alignment: message.isFromMe ? .trailing : .leading, spacing: 3) {
            if kept || (conversation.isGroup && !message.isFromMe) {
                Text(caption(message, kept: kept, group: conversation.isGroup))
                    .font(.system(size: 10.5))
                    .foregroundStyle(Theme.dim)
            }
            VStack(alignment: .leading, spacing: 8) {
                if let picture = message.picture, let image = NSImage(contentsOf: picture) {
                    Image(nsImage: image).resizable().scaledToFit().frame(maxWidth: 260, maxHeight: 260)
                        .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
                        .accessibilityLabel("Picture")
                } else if message.hasAttachment {
                    Text("Attachment").font(.system(size: 12)).foregroundStyle(kept ? Theme.coralForeground : Theme.dim)
                }
                if let text = message.text {
                    Text(text).font(.system(size: 13.5)).textSelection(.enabled)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            .foregroundStyle(kept ? Theme.coralForeground : Theme.cream)
            .padding(.horizontal, 12)
            .padding(.vertical, 8)
            .background(
                RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .fill(kept ? Theme.coral : message.isFromMe ? Theme.cream.opacity(0.1) : Theme.inkRaised)
            )
            .frame(maxWidth: 320, alignment: message.isFromMe ? .trailing : .leading)
        }
        .frame(maxWidth: .infinity, alignment: message.isFromMe ? .trailing : .leading)
        .id(message.id)
        .accessibilityElement(children: .combine)
        .accessibilityLabel(spoken(message, kept: kept))
    }

    private func caption(_ message: ConversationMessage, kept: Bool, group: Bool) -> String {
        var parts: [String] = []
        if group, let handle = message.handle { parts.append(who(handle)) }
        if kept, let at = message.occurredAt {
            parts.append(Date(timeIntervalSince1970: TimeInterval(at) / 1_000).formatted(date: .long, time: .shortened))
        }
        return parts.joined(separator: ", ")
    }

    private func spoken(_ message: ConversationMessage, kept: Bool) -> String {
        let speaker = message.isFromMe ? "You" : message.handle.map(who) ?? "Them"
        return "\(kept ? "Kept in Witness. " : "")\(speaker): \(message.text ?? "attachment")"
    }

    private func notice(_ text: String, @ViewBuilder action: () -> some View = { EmptyView() }) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            Text(text).font(.system(size: 13.5)).foregroundStyle(Theme.cream).fixedSize(horizontal: false, vertical: true)
            action()
        }
        .padding(20)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}
