-- Position in der Bestellung des Kunden (BT-132) an einer Rechnungsposition (#4440). Ohne Standardwert: Festgeschriebene Positionen
-- behalten NULL, und ihre Siegel bleiben in ihrem Format (docs/entwicklung-migrationen.md, Versiegelte Tabellen ändern).
SELECT set_config('haben.actor', 'system:migration', true);
--> statement-breakpoint
SELECT haben_migration_begin();
--> statement-breakpoint
ALTER TABLE "invoice_lines" ADD COLUMN "buyer_order_line" text;
--> statement-breakpoint
-- Format 16 der Rechnungen liest die neue Spalte, mit denselben Teilen wie Format 15 (0704)
DO $$
DECLARE
  rechnungen jsonb := '{
    "tabelle": "invoices",
    "teile": [
      {"tabelle": "invoice_lines", "fk": "invoice_id", "reihenfolge": ["id"]},
      {"tabelle": "invoice_taxes", "fk": "invoice_id", "reihenfolge": ["rate"]},
      {"tabelle": "invoice_attachments", "fk": "invoice_id", "reihenfolge": ["id"]}
    ]
  }';
BEGIN
  EXECUTE haben_seal_builder_sql('haben_doc_invoices_16', rechnungen);
  PERFORM haben_seal_format('invoices', 'haben_doc_invoices_16', haben_seal_paths('invoices', rechnungen));
END;
$$;
--> statement-breakpoint
SELECT haben_migration_check();
--> statement-breakpoint
SELECT set_config('haben.actor', '', true);
