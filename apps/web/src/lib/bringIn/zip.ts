/** Reads the text of a chat out of a .zip (an iPhone's WhatsApp export), in the browser. */

const MAX_TEXT_BYTES = 40 * 1024 * 1024;

export class UnreadableFile extends Error {}

/** The first .txt in the zip, preferring WhatsApp's `_chat.txt`. Nothing else in it is opened. */
export async function textFromZip(bytes: Uint8Array): Promise<string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end -= 1;
  if (end < 0) throw new UnreadableFile('That zip could not be opened.');
  const names: { name: string; method: number; packed: number; size: number; at: number }[] = [];
  let at = view.getUint32(end + 16, true);
  for (let i = view.getUint16(end + 10, true); i > 0 && at + 46 <= bytes.length && view.getUint32(at, true) === 0x02014b50; i -= 1) {
    const nameLength = view.getUint16(at + 28, true);
    names.push({
      name: new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength)),
      method: view.getUint16(at + 10, true),
      packed: view.getUint32(at + 20, true),
      size: view.getUint32(at + 24, true),
      at: view.getUint32(at + 42, true),
    });
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  const texts = names.filter((n) => /\.txt$/i.test(n.name) && !n.name.startsWith('__MACOSX/'));
  const chat = texts.find((n) => /(^|\/)_chat\.txt$/i.test(n.name)) ?? texts[0];
  if (!chat) throw new UnreadableFile('There is no chat in that zip. Look for one that has a .txt file in it.');
  if (chat.size > MAX_TEXT_BYTES) throw new UnreadableFile('That chat is too big to read here.');
  if (chat.at + 30 > bytes.length || view.getUint32(chat.at, true) !== 0x04034b50) throw new UnreadableFile('That zip could not be opened.');
  const start = chat.at + 30 + view.getUint16(chat.at + 26, true) + view.getUint16(chat.at + 28, true);
  const packed = bytes.slice(start, start + chat.packed);
  if (chat.method === 0) return new TextDecoder().decode(packed);
  if (chat.method !== 8) throw new UnreadableFile('That zip could not be opened.');
  try {
    // Stops at the limit whatever size the zip claims.
    const unpack = new DecompressionStream('deflate-raw');
    const writer = unpack.writable.getWriter();
    // A broken zip fails the read below; the same failure here needs no second handler.
    void writer.write(packed).then(() => writer.close()).catch(() => undefined);
    const reader = unpack.readable.getReader();
    const decoder = new TextDecoder();
    let text = '';
    for (let total = 0; ; ) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      total += value.length;
      if (total > MAX_TEXT_BYTES) throw new UnreadableFile('That chat is too big to read here.');
      text += decoder.decode(value, { stream: true });
    }
  } catch (error) {
    throw error instanceof UnreadableFile ? error : new UnreadableFile('That zip could not be opened.');
  }
}

/** A chosen file as text. */
export async function textOfFile(file: File): Promise<string> {
  if (file.size > 200 * 1024 * 1024) throw new UnreadableFile('That file is too big to read here. For WhatsApp, export the chat without media.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    if (/\.docx$/i.test(file.name)) throw new UnreadableFile('Witness cannot read Word files. Copy the words and paste them here.');
    return textFromZip(bytes);
  }
  if (/\.(?:m4a|mp3|wav|mp4|mov|aac|opus|ogg|pdf)$/i.test(file.name)) {
    throw new UnreadableFile('Witness reads words, not sound or PDFs. Open the transcript, copy it, and paste it here.');
  }
  if (bytes.length > MAX_TEXT_BYTES) throw new UnreadableFile('That file is too big to read here.');
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  return new TextDecoder().decode(bytes);
}
