import "server-only";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb } from "pdf-lib";

export type Certificate = {
  id: string; person: string; employeeNo: string | null; training: string;
  score: number; total: number; takenAt: string; expiresOn: string | null; site: string | null;
};

let assets: { regular: Uint8Array; bold: Uint8Array; logo: Uint8Array } | null = null;
async function load() {
  if (assets) return assets;
  const { readFile } = await import("node:fs/promises");
  const { join } = await import("node:path");
  const pub = join(process.cwd(), "public");
  assets = {
    regular: new Uint8Array(await readFile(join(pub, "fonts", "LiberationSans-Regular.ttf"))),
    bold: new Uint8Array(await readFile(join(pub, "fonts", "LiberationSans-Bold.ttf"))),
    logo: new Uint8Array(await readFile(join(pub, "poursafe", "poursafe-wordmark.png"))),
  };
  return assets;
}

const day = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

/**
 * A TRAINING CERTIFICATE — the PourSafe mark only (her call, 30 Nov: no RCS
 * logo for now; company logos are to be revisited). Letter, landscape: who,
 * what, the score, when, on which job, and until when it holds.
 */
export async function certificatePdf(c: Certificate): Promise<Uint8Array> {
  const a = await load();
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(a.regular, { subset: true });
  const bold = await pdf.embedFont(a.bold, { subset: true });
  const logo = await pdf.embedPng(a.logo);
  pdf.setTitle(`${c.training} — ${c.person}`);
  pdf.setProducer("PourSafe");

  const W = 792, H = 612;
  const page = pdf.addPage([W, H]);
  const charcoal = rgb(0x1f / 255, 0x21 / 255, 0x24 / 255);
  const orange = rgb(0xf2 / 255, 0x6b / 255, 0x1d / 255);
  const slate = rgb(0x4a / 255, 0x4d / 255, 0x52 / 255);

  page.drawRectangle({ x: 24, y: 24, width: W - 48, height: H - 48, borderColor: charcoal, borderWidth: 2 });
  page.drawRectangle({ x: 32, y: 32, width: W - 64, height: H - 64, borderColor: orange, borderWidth: 1 });

  const centre = (text: string, y: number, size: number, f = font, color = charcoal) => {
    const w = f.widthOfTextAtSize(text, size);
    page.drawText(text, { x: (W - w) / 2, y, size, font: f, color });
  };
  // Shrink a long line until it fits between the borders.
  const fit = (text: string, size: number, f = bold, max = W - 140) => {
    let s = size;
    while (s > 12 && f.widthOfTextAtSize(text, s) > max) s -= 1;
    return s;
  };

  const lw = 230, lh = lw * (logo.height / logo.width);
  page.drawImage(logo, { x: (W - lw) / 2, y: H - 70 - lh, width: lw, height: lh });

  centre("CERTIFICATE OF TRAINING", H - 175, 26, bold);
  centre("This certifies that", H - 215, 13, font, slate);
  centre(c.person, H - 262, fit(c.person, 34), bold);
  if (c.employeeNo) centre(`Employee ID ${c.employeeNo}`, H - 284, 11, font, slate);
  centre("passed the knowledge test for", H - 318, 13, font, slate);
  centre(c.training, H - 356, fit(c.training, 24), bold, orange);

  const lines = [
    `Score: ${c.score} of ${c.total}`,
    `Date: ${day(c.takenAt)}`,
    c.site ? `Site: ${c.site}` : null,
    c.expiresOn ? `Valid until: ${day(c.expiresOn)}` : "No expiry",
  ].filter(Boolean) as string[];
  lines.forEach((l, i) => centre(l, H - 404 - i * 20, 12));

  page.drawText(`Certificate ${c.id.slice(0, 8).toUpperCase()}`, { x: 48, y: 46, size: 8, font, color: slate });
  const tag = "Issued by PourSafe · www.poursafe.site";
  page.drawText(tag, { x: W - 48 - font.widthOfTextAtSize(tag, 8), y: 46, size: 8, font, color: slate });
  return pdf.save();
}

export function pdfResponse(bytes: Uint8Array, name: string) {
  const safe = name.replace(/[^\w .-]+/g, "").trim().slice(0, 80) || "certificate";
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${safe}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
