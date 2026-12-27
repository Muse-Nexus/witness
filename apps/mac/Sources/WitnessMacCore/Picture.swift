import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

/// The copy of a picture that goes to Witness: a JPEG no larger than it needs to be, with
/// nothing in it but the picture. Where and when it was taken, and with what, stay on this Mac.
public enum PictureCopy {
    public static let longestSide = 1_600
    /// Smaller than this is an icon or a line, not a picture someone meant to send.
    public static let shortestSide = 160
    /// Bigger files are not opened at all.
    static let maximumFileSize = 60 * 1024 * 1024

    public static func jpeg(of file: URL) -> Data? {
        guard let size = try? file.resourceValues(forKeys: [.fileSizeKey]).fileSize, size > 0, size <= maximumFileSize,
              let source = CGImageSourceCreateWithURL(file as CFURL, nil),
              let image = CGImageSourceCreateThumbnailAtIndex(source, 0, [
                  kCGImageSourceCreateThumbnailFromImageAlways: true,
                  // Turned the way it was held, since the note that says so is left behind.
                  kCGImageSourceCreateThumbnailWithTransform: true,
                  kCGImageSourceThumbnailMaxPixelSize: longestSide,
              ] as CFDictionary),
              min(image.width, image.height) >= shortestSide
        else { return nil }
        let data = NSMutableData()
        guard let destination = CGImageDestinationCreateWithData(data, UTType.jpeg.identifier as CFString, 1, nil) else { return nil }
        // Only the pixels are added, so none of the original's metadata comes along.
        CGImageDestinationAddImage(destination, image, [kCGImageDestinationLossyCompressionQuality: 0.85] as CFDictionary)
        return CGImageDestinationFinalize(destination) ? data as Data : nil
    }
}
