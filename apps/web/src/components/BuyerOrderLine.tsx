import type { LineState } from "../lib/editor-lines.ts";
import { REFERENZ_MAX } from "../lib/referenzen.ts";
import { Field } from "./Field.tsx";
import type { ActionMenuItem } from "./MoreActionsMenu.tsx";

// Position in der Bestellung des Kunden (BT-132, #4440), nur in der Rechnung: selten gebraucht, deshalb erst über das Menü der Position

const bestellpositionFeld = (key: number) => document.querySelector<HTMLInputElement>(`[data-order-line-key="${key}"]`);

/** Punkt im Menü `⋯`; fehlt, solange das Feld schon da steht. Entfernt wird die Angabe durch Leeren */
export function buyerOrderLineActions(
  line: Pick<LineState, "key" | "buyerOrderLine">,
  change: (patch: Pick<LineState, "buyerOrderLine">) => void,
): ActionMenuItem[] {
  if (typeof line.buyerOrderLine === "string") return [];
  return [
    {
      key: "bestellposition",
      label: "Bestellposition angeben",
      hinweis: "Zeile in der Bestellung des Kunden, nur in der E-Rechnung, nicht im PDF",
      onSelect: () => {
        change({ buyerOrderLine: "" });
        // Das Menü gibt den Fokus an ⋯ zurück; das neue Feld steht erst nach dem Zeichnen da
        requestAnimationFrame(() => bestellpositionFeld(line.key)?.focus());
      },
    },
  ];
}

/** Schmal, der Name darüber wie bei den übrigen Feldern; dass die Angabe nicht im PDF steht, sagt der Menüpunkt */
export function BuyerOrderLineField(props: { nummer: string; lineKey: number; value: string; onChange: (value: string) => void }) {
  return (
    <Field label="Bestellposition (BT-132)" className="line-bestellposition">
      {(control) => (
        <input
          {...control}
          data-order-line-key={props.lineKey}
          aria-label={`Bestellposition (BT-132) zu Position ${props.nummer} (optional)`}
          value={props.value}
          maxLength={REFERENZ_MAX}
          autoComplete="off"
          onChange={(e) => props.onChange(e.target.value)}
        />
      )}
    </Field>
  );
}
