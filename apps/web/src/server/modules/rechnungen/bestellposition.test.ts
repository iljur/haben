import type postgres from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { leeren, setupTestDb, testDatabaseUrl } from "../../test-db.ts";
import { kleinunternehmerStand } from "../auswertungen/test-umsatz-stand.ts";

/** Bestellposition des Kunden an der Rechnungsposition (BT-132, #4440) */
describe.skipIf(!testDatabaseUrl)("Bestellposition in Rechnungspositionen (Postgres)", () => {
  let invoices: typeof import("./index.ts");
  let kopieren: typeof import("./rechnung-kopieren.ts");
  let contacts: typeof import("../stammdaten/contacts.ts");
  let sql: postgres.Sql;
  const actor = "test-user";
  let contactId: string;

  const position = { quantity: 1000, unit: "Psch." as const, unitPrice: 120_000, taxRate: 1900 as const };
  const lines = [
    { ...position, description: "Tragwerksplanung", buyerOrderLine: " 20 " },
    { ...position, description: "Bauphysik" },
  ];
  const invoiceDraft = (overrides = {}) => ({
    contactId,
    issueDate: "2026-10-02",
    serviceFrom: "2026-09-01",
    serviceTo: "2026-09-30",
    paymentTermDays: 14,
    format: "xrechnung-ubl" as const,
    note: "",
    buyerOrderReference: "4500012345",
    lines,
    ...overrides,
  });

  const stored = async (invoiceId: string) =>
    (await sql`select buyer_order_line from invoice_lines where invoice_id = ${invoiceId} order by position`).map((r) => r.buyer_order_line);
  const final = async (overrides = {}) =>
    invoices.finalizeInvoice(actor, (await invoices.createDraft(actor, invoiceDraft(overrides))).id, kleinunternehmerStand);
  const flat = (xml: string | null) => xml!.replace(/>\s+</g, "><");
  const UBL = "<cac:OrderLineReference><cbc:LineID>20</cbc:LineID></cac:OrderLineReference>";
  const CII = "<ram:BuyerOrderReferencedDocument><ram:LineID>20</ram:LineID></ram:BuyerOrderReferencedDocument>";

  beforeAll(async () => {
    sql = await setupTestDb();
    invoices = await import("./index.ts");
    kopieren = await import("./rechnung-kopieren.ts");
    contacts = await import("../stammdaten/contacts.ts");
  }, 30_000);

  afterAll(async () => {
    await sql?.end();
  });

  beforeEach(async () => {
    await leeren(sql)`truncate mail_log, journal_lines, journal_entries, invoice_lines, invoices, invoice_number_counters, contact_versions,
      contacts, company cascade`;
    await sql`insert into company (id, name, strasse, plz, ort, email, telefon, steuernummer, ust_id, bundesland, iban, bic, bank, payment_term_days)
      values (1, 'Testfirma', 'Musterstraße 1', '93047', 'Regensburg', 'rechnung@example.com', '+49 941 123456', '198/113/10010',
              'DE123456789', 'BY', 'DE89370400440532013000', 'COBADEFFXXX', 'Commerzbank', 14)`;
    const contact = await contacts.createContact(actor, {
      kundennummer: "10001",
      name: "Nordwerk Logistik GmbH",
      strasse: "Hafenstraße 5",
      plz: "20457",
      ort: "Hamburg",
      land: "DE",
      email: "einkauf@nordwerk.example",
      ustId: "",
      iban: "",
      leitwegId: "",
      defaultFormat: null,
    });
    contactId = contact.id;
  });

  it.each([
    ["xrechnung-ubl", UBL],
    ["xrechnung-cii", CII],
    ["zugferd", CII],
  ])("speichert sie ohne Leerraum und schreibt sie in %s, nur an ihrer Position", async (format, element) => {
    const invoice = await final({ format });
    expect(await stored(invoice.id)).toEqual(["20", null]);
    expect(flat(invoice.xml).split(element)).toHaveLength(2);
    // Mit der Rechnung festgeschrieben
    await expect(sql`update invoice_lines set buyer_order_line = '30' where invoice_id = ${invoice.id}`).rejects.toThrow();
  });

  it("ändert ohne Angabe und mit leerer Angabe nichts an der E-Rechnung", async () => {
    for (const buyerOrderLine of [undefined, "", "  "]) {
      const invoice = await final({ lines: [{ ...lines[1]!, buyerOrderLine }] });
      expect(await stored(invoice.id)).toEqual([null]);
      expect(invoice.xml).not.toContain("OrderLineReference");
    }
  });

  it("übernimmt sie in Storno, Rechnungskorrektur und Kopie", async () => {
    const invoice = await final();
    expect(await stored((await kopieren.copyInvoice(actor, invoice.id, "2026-10-05")).id)).toEqual(["20", null]);
    const correction = await invoices.createCorrection(actor, invoice.id, "2026-10-05");
    expect(await stored(correction.id)).toEqual(["20", null]);
    await invoices.deleteDraft(actor, correction.id);
    const storno = await invoices.cancelInvoice(actor, invoice.id, "2026-10-05");
    expect(await stored(storno.id)).toEqual(["20", null]);
    expect(flat(storno.xml)).toContain(UBL);
  });

  it("weist mehr als 100 Zeichen zurück", () => {
    const mit = (buyerOrderLine: string) => invoices.draftSchema.safeParse(invoiceDraft({ lines: [{ ...lines[1]!, buyerOrderLine }] }));
    expect(mit("x".repeat(100)).success).toBe(true);
    expect(mit("x".repeat(101)).error?.issues[0]?.message).toBe("Bestellposition höchstens 100 Zeichen");
  });
});
