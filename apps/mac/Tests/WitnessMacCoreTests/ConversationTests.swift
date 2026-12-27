import CoreGraphics
import Foundation
import ImageIO
import Testing
import UniformTypeIdentifiers
import os
@testable import WitnessMacCore

/// Seeing a kept text in its conversation, and the picture that came with it. Fictional people only.
@Suite("In conversation")
struct ConversationTests {
    static let robin = "+15555550120"

    /// One direct chat with Robin, one group. `minute` 0 is an hour before `testNow`.
    final class Fixture {
        let folder: TemporaryDirectory
        let database: SyntheticChatDatabase
        let robin: Int64
        let sky: Int64
        let direct: Int64
        let group: Int64
        private var count = 0

        init() throws {
            folder = try TemporaryDirectory()
            database = try SyntheticChatDatabase(url: folder.file("chat.db"))
            robin = try database.addHandle(ConversationTests.robin)
            sky = try database.addHandle("+15555550199")
            direct = try database.addChat(style: 45, identifier: ConversationTests.robin)
            group = try database.addChat(style: 43, identifier: "chat123")
        }

        deinit { folder.remove() }

        static func time(_ minute: Double) -> Int64 { AppleTime.unixMilliseconds(testNow) - 3_600_000 + Int64(minute * 60_000) }

        @discardableResult
        func say(_ text: String?, minute: Double, me: Bool = false, from: Int64? = nil, in chat: Int64? = nil, picture: String? = nil,
                 type: String = "image/jpeg", sticker: Bool = false, tapback: Int64 = 0, retracted: Int64 = 0) throws -> Int64 {
            count += 1
            var message = SyntheticChatDatabase.Message(guid: "m-\(count)", text: text, handleID: me ? 0 : from ?? robin, isFromMe: me,
                                                        date: AppleTime.messagesNanoseconds(fromUnixMilliseconds: Self.time(minute)))
            message.chatID = chat ?? direct
            message.associatedMessageType = tapback
            message.dateRetracted = retracted
            message.hasAttachments = picture != nil
            let id = try database.addMessage(message)
            if let picture { try database.addAttachment(to: id, path: picture, type: type, sticker: sticker) }
            return id
        }

        /// A picture file in the Attachments folder beside the database.
        func file(_ name: String, width: Int = 2_400, height: Int = 1_800) throws -> String {
            let folder = folder.file("Attachments")
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            let url = folder.appendingPathComponent(name)
            try ConversationTests.writePhoto(to: url, width: width, height: height)
            return url.path
        }

        func open() throws -> MessagesDatabase { try MessagesDatabase(url: folder.file("chat.db")) }
    }

    /// A plain picture with a place, a camera and a sideways note in its metadata.
    static func writePhoto(to url: URL, width: Int, height: Int) throws {
        let context = try #require(CGContext(data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
                                             space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue))
        context.setFillColor(CGColor(red: 1, green: 0.5, blue: 0.45, alpha: 1))
        context.fill(CGRect(x: 0, y: 0, width: width, height: height))
        let image = try #require(context.makeImage())
        let destination = try #require(CGImageDestinationCreateWithURL(url as CFURL, UTType.jpeg.identifier as CFString, 1, nil))
        CGImageDestinationAddImage(destination, image, [
            kCGImagePropertyOrientation: 6,
            kCGImagePropertyGPSDictionary: [kCGImagePropertyGPSLatitude: 20.84, kCGImagePropertyGPSLatitudeRef: "N",
                                            kCGImagePropertyGPSLongitude: 156.33, kCGImagePropertyGPSLongitudeRef: "W"],
            kCGImagePropertyTIFFDictionary: [kCGImagePropertyTIFFMake: "FixtureCam"],
            kCGImagePropertyExifDictionary: [kCGImagePropertyExifDateTimeOriginal: "2026:09:24 11:00:00"],
        ] as CFDictionary)
        #expect(CGImageDestinationFinalize(destination))
    }

    // MARK: The link

    @Test("A link says a time and nothing else, and anything that is not one is ignored")
    func link() throws {
        #expect(ConversationLink.moment(in: try #require(URL(string: "witness://conversation?at=1790251200123"))) == 1_790_251_200_123)
        for other in ["witness://conversation", "witness://conversation?at=soon", "witness://conversation?at=-5", "witness://conversation?at=99999999999999",
                      "witness://settings?at=1790251200123", "https://conversation?at=1790251200123"] {
            #expect(ConversationLink.moment(in: try #require(URL(string: other))) == nil, "\(other)")
        }
    }

    @Test("The app answers witness: links")
    func scheme() throws {
        let types = try #require(try AppBundleTests.plist("Info.plist")["CFBundleURLTypes"] as? [[String: Any]])
        #expect(types.flatMap { $0["CFBundleURLSchemes"] as? [String] ?? [] } == [ConversationLink.scheme])
    }

    // MARK: The conversation

    @Test("The kept message sits among the ones around it, both sides, oldest first")
    func around() throws {
        let fixture = try Fixture()
        for minute in 0..<12 { try fixture.say("line \(minute)", minute: Double(minute), me: minute % 2 == 1) }
        try fixture.say("Other chat", minute: 6.5, from: fixture.sky, in: fixture.group)
        let conversation = try #require(try fixture.open().conversation(at: Fixture.time(6), count: 3))
        #expect(conversation.messages.map(\.text) == (3...9).map { "line \($0)" })
        #expect(conversation.messages.map(\.isFromMe) == [true, false, true, false, true, false, true])
        #expect(conversation.messages.first { $0.id == conversation.keptID }?.text == "line 6")
        #expect(conversation.handle == Self.robin)
        #expect(!conversation.isGroup)
    }

    @Test("Reactions and anything taken back are not shown")
    func leftOut() throws {
        let fixture = try Fixture()
        try fixture.say("Taken back", minute: 0, retracted: 5)
        try fixture.say("I am so proud of you", minute: 1)
        try fixture.say("Loved “I am so proud of you”", minute: 2, me: true, tapback: 2_000)
        try fixture.say("Thank you", minute: 3, me: true)
        let conversation = try #require(try fixture.open().conversation(at: Fixture.time(1)))
        #expect(conversation.messages.map(\.text) == ["I am so proud of you", "Thank you"])
    }

    @Test("Nothing is shown for a time no one sent something, or for the person's own message")
    func notHere() throws {
        let fixture = try Fixture()
        try fixture.say("Hello", minute: 1)
        try fixture.say("Mine", minute: 2, me: true)
        let database = try fixture.open()
        #expect(try database.conversation(at: Fixture.time(1) + 1) == nil)
        #expect(try database.conversation(at: Fixture.time(2)) == nil)
        #expect(try database.conversation(at: 1) == nil)
    }

    @Test("Works on an older database, with whole seconds and none of the newer columns")
    func legacy() throws {
        let folder = try TemporaryDirectory()
        defer { folder.remove() }
        let old = try SyntheticChatDatabase(url: folder.file("chat.db"), schema: .legacy)
        let handle = try old.addHandle(Self.robin)
        let chat = try old.addChat(style: 45, identifier: Self.robin)
        for (index, words) in ["Before", "Kind", "After"].enumerated() {
            var message = SyntheticChatDatabase.Message(guid: "old-\(index)", text: words, handleID: handle, date: 400_000_000 + Int64(index))
            message.chatID = chat
            try old.addMessage(message)
        }
        let conversation = try #require(try MessagesDatabase(url: folder.file("chat.db")).conversation(at: (978_307_200 + 400_000_001) * 1_000))
        #expect(conversation.messages.map(\.text) == ["Before", "Kind", "After"])
    }

    // MARK: The picture

    private func pictureName(_ fixture: Fixture, words rowID: Int64) throws -> String? {
        let database = try fixture.open()
        for case .incoming(let message) in try database.rows(after: 0, limit: 100) where message.rowID == rowID {
            return try database.picture(with: message)?.lastPathComponent
        }
        Issue.record("no such message")
        return nil
    }

    @Test("A picture in the same message is the one that came with the words")
    func sameMessage() throws {
        let fixture = try Fixture()
        let words = try fixture.say("\u{FFFC}Look what you made possible", minute: 0, picture: try fixture.file("garden.jpg"))
        #expect(try pictureName(fixture, words: words) == "garden.jpg")
    }

    @Test("So is one sent right before or after, by the same person, one to one")
    func rightBeside() throws {
        let fixture = try Fixture()
        try fixture.say(nil, minute: 0, picture: try fixture.file("before.jpg"))
        let first = try fixture.say("Thank you for this day", minute: 1)
        try fixture.say("Of course", minute: 2, me: true)
        let second = try fixture.say("I am so proud of you", minute: 10)
        try fixture.say(nil, minute: 11, picture: try fixture.file("after.jpg"))
        #expect(try pictureName(fixture, words: first) == "before.jpg")
        #expect(try pictureName(fixture, words: second) == "after.jpg")
    }

    @Test("Any other picture stays where it is")
    func notTheirs() throws {
        let fixture = try Fixture()
        let photo = try fixture.file("photo.jpg")
        // Too long before.
        try fixture.say(nil, minute: 0, picture: photo)
        let late = try fixture.say("Thank you for today", minute: 3)
        // The person's own picture.
        try fixture.say(nil, minute: 10, me: true, picture: photo)
        let mine = try fixture.say("You did so well", minute: 10.5)
        // Something else was said in between.
        try fixture.say(nil, minute: 20, picture: photo)
        try fixture.say("Lunch?", minute: 20.2)
        let between = try fixture.say("Also, I am proud of you", minute: 20.5)
        // Someone else's picture in a group.
        try fixture.say(nil, minute: 30, from: fixture.sky, in: fixture.group, picture: photo)
        let group = try fixture.say("So proud of you", minute: 30.5, in: fixture.group)
        // A sticker, a moving picture, and a file that is not a picture.
        let sticker = try fixture.say("\u{FFFC}Proud of you", minute: 40, picture: photo, sticker: true)
        let moving = try fixture.say("\u{FFFC}Proud of you", minute: 50, picture: photo, type: "image/gif")
        let document = try fixture.say("\u{FFFC}Proud of you", minute: 60, picture: photo, type: "application/pdf")
        // Gone from this Mac, or not in the Attachments folder at all.
        let missing = try fixture.say("\u{FFFC}Proud of you", minute: 70, picture: photo + ".gone")
        let outside = fixture.folder.file("private.jpg")
        try Self.writePhoto(to: outside, width: 400, height: 400)
        let elsewhere = try fixture.say("\u{FFFC}Proud of you", minute: 80, picture: outside.path)
        let climbing = try fixture.say("\u{FFFC}Proud of you", minute: 90, picture: fixture.folder.file("Attachments").path + "/../private.jpg")
        for words in [late, mine, between, group, sticker, moving, document, missing, elsewhere, climbing] {
            #expect(try pictureName(fixture, words: words) == nil, "message \(words)")
        }
    }

    @Test("The copy is smaller, the right way up, and says nothing about where, when or with what")
    func copy() throws {
        let fixture = try Fixture()
        let data = try #require(PictureCopy.jpeg(of: URL(fileURLWithPath: try fixture.file("big.jpg"))))
        let source = try #require(CGImageSourceCreateWithData(data as CFData, nil))
        let info = try #require(CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any])
        #expect(info[kCGImagePropertyPixelWidth] as? Int == 1_200)
        #expect(info[kCGImagePropertyPixelHeight] as? Int == 1_600, "turned the way it was held")
        #expect(info[kCGImagePropertyGPSDictionary] == nil)
        #expect((info[kCGImagePropertyTIFFDictionary] as? [CFString: Any])?[kCGImagePropertyTIFFMake] == nil)
        #expect((info[kCGImagePropertyExifDictionary] as? [CFString: Any])?[kCGImagePropertyExifDateTimeOriginal] == nil)
        #expect(data.range(of: Data("FixtureCam".utf8)) == nil)
    }

    @Test("An icon, or a file that is not a picture, gives no copy")
    func noCopy() throws {
        let fixture = try Fixture()
        #expect(PictureCopy.jpeg(of: URL(fileURLWithPath: try fixture.file("icon.jpg", width: 64, height: 64))) == nil)
        let text = fixture.folder.file("note.jpg")
        try Data("not a picture".utf8).write(to: text)
        #expect(PictureCopy.jpeg(of: text) == nil)
        #expect(PictureCopy.jpeg(of: fixture.folder.file("none.jpg")) == nil)
    }

    // MARK: Sending it

    private func scan(_ fixture: Fixture, transport: MockTransport, pictures: Bool) async throws {
        let client = WitnessClient(baseURL: URL(string: "https://witness.example.com")!, token: "wit_dev_fixture", transport: transport)
        let scanner = MessageScanner(databaseURL: fixture.folder.file("chat.db"), prefilter: try Fixtures.prefilter(),
                                     cursorStore: CursorStore(fileURL: fixture.folder.file("cursor.json")), sender: client,
                                     pictures: { pictures }, now: { testNow })
        _ = try await scanner.scanOnce(options: .thirtyDays)
    }

    @Test("The picture goes after the words are kept, to that item, and only when pictures are on")
    func sent() async throws {
        let fixture = try Fixture()
        try fixture.say("\u{FFFC}I am so proud of you", minute: 0, picture: try fixture.file("day.jpg"))
        let off = MockTransport()
        try await scan(fixture, transport: off, pictures: false)
        #expect(await off.requests.map(\.httpMethod) == ["POST"])

        try FileManager.default.removeItem(at: fixture.folder.file("cursor.json"))
        let on = MockTransport()
        try await scan(fixture, transport: on, pictures: true)
        let requests = await on.requests
        #expect(requests.map(\.httpMethod) == ["POST", "PUT"])
        #expect(requests.last?.url?.path == "/api/v1/capture/itm_fixture/picture")
        #expect(requests.last?.value(forHTTPHeaderField: "Authorization") == "Bearer wit_dev_fixture")
        let bodies = try await on.bodies()
        #expect(bodies.first?["picture"] == nil && bodies.first?["image"] == nil, "nothing about a picture goes with the words")
        #expect(bodies.last?["mediaType"] as? String == "image/jpeg")
        let encoded = try #require(bodies.last?["base64"] as? String)
        let bytes = try #require(Data(base64Encoded: encoded))
        #expect(bytes.starts(with: [0xFF, 0xD8, 0xFF]))
    }

    @Test("Words that were not kept take no picture with them", arguments: [#"{"status":"excluded"}"#, #"{"status":"blocked"}"#, #"{"status":"saved"}"#])
    func notKept(answer: String) async throws {
        let fixture = try Fixture()
        try fixture.say("\u{FFFC}I am so proud of you", minute: 0, picture: try fixture.file("day.jpg"))
        let transport = MockTransport(replies: [.status(200, body: answer)])
        try await scan(fixture, transport: transport, pictures: true)
        #expect(await transport.requests.map(\.httpMethod) == ["POST"])
    }

    @Test("A picture that does not arrive holds nothing up")
    func pictureFails() async throws {
        let fixture = try Fixture()
        try fixture.say("\u{FFFC}I am so proud of you", minute: 0, picture: try fixture.file("day.jpg"))
        try fixture.say("Thank you so much for everything you did for me", minute: 5)
        let transport = MockTransport(replies: [.saved, .status(404), .saved])
        try await scan(fixture, transport: transport, pictures: true)
        #expect(await transport.requests.map(\.httpMethod) == ["POST", "PUT", "POST"])
    }

    @Test("Pictures are off until the person turns them on, and the choice is kept")
    func choice() throws {
        #expect(!AppState().picturesEnabled)
        let old = try JSONDecoder().decode(AppState.self, from: Data(#"{"namesEnabled":true}"#.utf8))
        #expect(!old.picturesEnabled)
        let saved = try JSONDecoder().decode(AppState.self, from: JSONEncoder().encode(AppState(picturesEnabled: true)))
        #expect(saved.picturesEnabled)
    }
}
