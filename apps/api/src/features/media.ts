import sharp from "sharp";
import { fields, one, invalid } from "./input";
export interface Evidence {
  mime: string;
  bytes: Buffer;
}
const max = 3 * 1024 * 1024;
function isMp4(bytes: Buffer) {
  const required = new Set(["ftyp", "moov", "mdat"]);
  let pos = 0;
  while (pos + 8 <= bytes.length) {
    const size = bytes.readUInt32BE(pos),
      tag = bytes.toString("ascii", pos + 4, pos + 8);
    if (size < 8 || size > bytes.length - pos) return false;
    if (
      pos === 0 &&
      (tag !== "ftyp" ||
        size < 16 ||
        !["isom", "iso2", "mp41", "mp42", "avc1", "M4V "].includes(
          bytes.toString("ascii", 8, 12),
        ))
    )
      return false;
    if ((tag === "moov" || tag === "mdat") && size <= 8) return false;
    required.delete(tag);
    pos += size;
  }
  return pos === bytes.length && !required.size;
}
export async function evidence(value: unknown): Promise<Evidence | null> {
  if (value === undefined || value === null) return null;
  const body = fields(value, ["mime", "content"]),
    mime = one(body.mime, ["image/jpeg", "image/png", "video/mp4"] as const),
    s = body.content;
  if (
    typeof s !== "string" ||
    !s.length ||
    s.length > (4 * max) / 3 ||
    s.length % 4 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(s)
  )
    invalid("Invalid media or file exceeds 3 MiB.");
  const bytes = Buffer.from(s, "base64");
  if (bytes.toString("base64") !== s || !bytes.length || bytes.length > max)
    invalid("Invalid file encoding.");
  if (mime === "video/mp4") {
    if (!isMp4(bytes)) invalid("Invalid MP4 container.");
    return { mime, bytes };
  }
  try {
    const image = sharp(bytes, {
      limitInputPixels: 16000000,
      failOn: "warning",
    });
    const info = await image.metadata();
    if (
      info.format !== (mime === "image/png" ? "png" : "jpeg") ||
      (info.pages ?? 1) > 1
    )
      invalid("Image type does not match its contents.");
    const clean = await image.rotate().toFormat(info.format!).toBuffer();
    if (clean.length > max) invalid("Decoded image exceeds the size limit.");
    return { mime, bytes: clean };
  } catch {
    invalid("The image could not be validated.");
  }
}
