import Foundation

/// The link a kept text has in Witness on the web: `witness://conversation?at=<Unix milliseconds>`.
/// It says when the message was sent and nothing else: no words and no names.
public enum ConversationLink {
    public static let scheme = "witness"

    /// The time in a link, or `nil` when it is not one of ours. Any web page can open a link,
    /// so it is taken for what it is: a moment to look for on this Mac.
    public static func moment(in url: URL) -> Int64? {
        guard url.scheme?.lowercased() == scheme, url.host()?.lowercased() == "conversation",
              let value = URLComponents(url: url, resolvingAgainstBaseURL: false)?
                .queryItems?.first(where: { $0.name == "at" })?.value,
              let milliseconds = Int64(value), milliseconds > 0, milliseconds < 4_102_444_800_000
        else { return nil }
        return milliseconds
    }
}

/// One message in a conversation the person asked to see. Read from Messages, shown, and
/// forgotten: never sent anywhere, saved or logged.
public struct ConversationMessage: Equatable, Sendable, Identifiable {
    public var id: Int64
    public var text: String?
    public var isFromMe: Bool
    public var handle: String?
    /// Unix milliseconds.
    public var occurredAt: Int64?
    /// A picture in the message that is on this Mac.
    public var picture: URL?
    /// It carried a picture, file or sound.
    public var hasAttachment: Bool

    public init(id: Int64, text: String?, isFromMe: Bool, handle: String?, occurredAt: Int64?, picture: URL? = nil, hasAttachment: Bool = false) {
        self.id = id
        self.text = text
        self.isFromMe = isFromMe
        self.handle = handle
        self.occurredAt = occurredAt
        self.picture = picture
        self.hasAttachment = hasAttachment
    }
}

public struct Conversation: Equatable, Sendable {
    public var messages: [ConversationMessage]
    /// The kept message, among `messages`.
    public var keptID: Int64
    public var isGroup: Bool

    public init(messages: [ConversationMessage], keptID: Int64, isGroup: Bool) {
        self.messages = messages
        self.keptID = keptID
        self.isGroup = isGroup
    }

    /// Who the kept message is from, as Messages stores it.
    public var handle: String? { messages.first { $0.id == keptID }?.handle }
}

extension MessagesDatabase {
    /// The message someone sent at exactly this time, with up to `count` messages on either side
    /// in the same chat, oldest first. `nil` when this Mac has no such message.
    public func conversation(at unixMilliseconds: Int64, count: Int = 8) throws -> Conversation? {
        let nanoseconds = AppleTime.messagesNanoseconds(fromUnixMilliseconds: unixMilliseconds)
        // Older databases count whole seconds; -1 matches nothing.
        let seconds = unixMilliseconds % 1_000 == 0 ? AppleTime.messagesSeconds(fromUnixMilliseconds: unixMilliseconds) : -1
        var found: (rowID: Int64, date: Int64, chatID: Int64, style: Int64)?
        try sqlite.forEachRow("""
            SELECT m.ROWID, m.date, j.chat_id, c.style FROM message AS m
              JOIN chat_message_join AS j ON j.message_id = m.ROWID
              JOIN chat AS c ON c.ROWID = j.chat_id
             WHERE m.is_from_me = 0 AND ((m.date >= ?1 AND m.date < ?1 + 1000000) OR m.date = ?2)
               AND \(isAMessage)
             ORDER BY m.ROWID LIMIT 1
            """, bind: [nanoseconds, seconds]) { row in
            found = (row.int64(0), row.int64(1), row.int64(2), row.int64(3))
        }
        guard let found else { return nil }

        var messages: [ConversationMessage] = []
        let limit = Int64(max(count, 0))
        // The kept message is in the first page, so an equal date never hides it.
        for (condition, order, wanted) in [
            ("(m.date < ?2 OR (m.date = ?2 AND m.ROWID <= ?3))", "DESC", limit + 1),
            ("(m.date > ?2 OR (m.date = ?2 AND m.ROWID > ?3))", "ASC", limit),
        ] {
            var page: [ConversationMessage] = []
            try sqlite.forEachRow("""
                SELECT m.ROWID, m.text, \(column("attributedBody", or: "NULL")), m.is_from_me, m.date, h.id,
                       \(column("cache_has_attachments", or: "0"))
                  FROM message AS m
                  JOIN chat_message_join AS j ON j.message_id = m.ROWID
                  LEFT JOIN handle AS h ON h.ROWID = m.handle_id
                 WHERE j.chat_id = ?1 AND \(condition) AND \(isAMessage)
                 ORDER BY m.date \(order), m.ROWID \(order) LIMIT ?4
                """, bind: [found.chatID, found.date, found.rowID, wanted]) { row in
                page.append(ConversationMessage(
                    id: row.int64(0),
                    text: Self.resolveText(column: row.string(1), attributedBody: row.data(2)),
                    isFromMe: row.int64(3) != 0,
                    handle: row.string(5).flatMap { $0.isEmpty ? nil : $0 },
                    occurredAt: AppleTime.unixMilliseconds(fromMessagesDate: row.int64(4)),
                    picture: nil,
                    hasAttachment: row.int64(6) != 0
                ))
            }
            messages += order == "DESC" ? page.reversed() : page
        }
        for index in messages.indices where messages[index].hasAttachment {
            messages[index].picture = try picture(inMessage: messages[index].id)
        }
        return Conversation(
            messages: messages.filter { $0.text != nil || $0.hasAttachment },
            keptID: found.rowID,
            isGroup: found.style == 43
        )
    }

    /// How long after or before the words a picture still came with them.
    static let pictureWindow: Int64 = 2 * 60 * 1_000

    /// The picture that came with someone's words: in the same message, or, one to one, in the
    /// message right before or after it from the same person, with no words of its own and at
    /// most two minutes away. Never one the person sent themself.
    public func picture(with message: IncomingMessage) throws -> URL? {
        if let own = try picture(inMessage: message.rowID) { return own }
        guard message.threadKind == .direct, let handle = message.handle, let occurredAt = message.occurredAt,
              let near = try conversation(at: occurredAt, count: 1), near.keptID == message.rowID
        else { return nil }
        return near.messages.first { other in
            other.id != message.rowID && !other.isFromMe && other.text == nil && other.handle == handle
                && other.picture != nil && abs((other.occurredAt ?? 0) - occurredAt) <= Self.pictureWindow
        }?.picture
    }

    /// The first picture in a message, when its file is on this Mac. Stickers and moving
    /// pictures are not photos someone took of something, so they are left out.
    func picture(inMessage rowID: Int64) throws -> URL? {
        let attachment = try sqlite.columnNames(ofTable: "attachment")
        guard attachment.isSuperset(of: ["filename", "mime_type"]),
              try sqlite.columnNames(ofTable: "message_attachment_join").isSuperset(of: ["message_id", "attachment_id"])
        else { return nil }
        var result: URL?
        try sqlite.forEachRow("""
            SELECT a.filename, a.mime_type FROM attachment AS a
              JOIN message_attachment_join AS j ON j.attachment_id = a.ROWID
             WHERE j.message_id = ?1 \(attachment.contains("is_sticker") ? "AND IFNULL(a.is_sticker, 0) = 0" : "")
             ORDER BY a.ROWID
            """, bind: [rowID]) { row in
            guard result == nil, let name = row.string(0),
                  let type = row.string(1)?.lowercased(), type.hasPrefix("image/"), type != "image/gif"
            else { return }
            result = attachmentFile(name)
        }
        return result
    }

    /// A path from the database, only when it is a file in the Attachments folder beside it.
    private func attachmentFile(_ name: String) -> URL? {
        let folder = URL(fileURLWithPath: path).deletingLastPathComponent()
            .appendingPathComponent("Attachments", isDirectory: true).resolvingSymlinksInPath()
        let file = URL(fileURLWithPath: (name as NSString).expandingTildeInPath).resolvingSymlinksInPath()
        guard file.path.hasPrefix(folder.path + "/"), FileManager.default.isReadableFile(atPath: file.path) else { return nil }
        return file
    }

    /// Not a tapback, a group event, or something its sender took back.
    private var isAMessage: String {
        """
        \(column("associated_message_type", or: "0")) NOT BETWEEN \(Self.tapbackTypes.lowerBound) AND \(Self.tapbackTypes.upperBound)
        AND \(column("item_type", or: "0")) = 0 AND \(column("date_retracted", or: "0")) = 0
        """
    }

    /// A column of `message`, or a constant on a macOS version without it. Fixed names only.
    private func column(_ name: String, or fallback: String) -> String {
        messageColumns.contains(name) ? "IFNULL(m.\(name), \(fallback))" : fallback
    }
}
