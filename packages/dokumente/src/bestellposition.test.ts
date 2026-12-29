import { describe, expect, it } from "vitest";
import { eInvoiceLines } from "./paketpositionen.ts";
import { texts } from "./i18n.ts";
import { sampleDocument } from "./samples.ts";
import type { InvoiceDocumentLine } from "./types.ts";

/** Bestellposition (BT-132, #4440) in einer Pauschale aus Positionen ohne Preis (#2084): EN 16931 kennt je Position höchstens eine */
describe("Bestellposition in der Pauschale", () => {
  const pauschale = (...nummern: (string | undefined)[]) => {
    const vorlage = sampleDocument().lines[0]!;
    const lines = nummern.map(
      (buyerOrderLine, i): InvoiceDocumentLine => ({
        ...vorlage,
        position: i + 1,
        hidePrice: true,
        ...(buyerOrderLine === undefined ? {} : { buyerOrderLine }),
      }),
    );
    const zeilen = eInvoiceLines(lines, texts("de"));
    expect(zeilen).toHaveLength(1);
    return zeilen[0]!.buyerOrderLine;
  };

  it("steht da, wenn alle Positionen dieselbe haben", () => {
    expect(pauschale("20", " 20 ")).toBe("20");
  });

  it.each([[["20", "30"]], [["20", undefined]], [[undefined, "20"]], [["", ""]]])("fehlt bei %j", (nummern) => {
    expect(pauschale(...nummern)).toBeUndefined();
  });
});
