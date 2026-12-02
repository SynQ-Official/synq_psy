/** Pure translation core, shared by the server helper and the client hook. */
export type Plural = { one: string; other: string; zero?: string };
type Leaf = string | Plural;
export type Messages = { readonly [key: string]: Leaf | Messages };

/** The shape every locale must match: same keys as English, any string values. Missing or extra keys fail tsc. */
export type Shape<T> = { -readonly [K in keyof T]: T[K] extends string ? string : T[K] extends Plural ? Plural : Shape<T[K]> };

/** Dotted key paths of a dictionary ("nav.groups.workspace"). */
export type KeyPath<T> = {
  [K in keyof T & string]: T[K] extends string ? K : T[K] extends Plural ? K : `${K}.${KeyPath<T[K]>}`;
}[keyof T & string];

export type Vars = Record<string, string | number>;

const isPlural = (node: unknown): node is Plural =>
  typeof node === "object" && node !== null && typeof (node as Plural).other === "string" && typeof (node as Plural).one === "string";

export function translate(messages: Messages, locale: string, key: string, vars?: Vars): string {
  const node = key.split(".").reduce<unknown>((at, part) => (at && typeof at === "object" ? (at as Record<string, unknown>)[part] : undefined), messages);
  let text: string;
  if (typeof node === "string") text = node;
  else if (isPlural(node)) {
    const count = Number(vars?.count ?? 0);
    text = count === 0 && node.zero !== undefined ? node.zero : node[new Intl.PluralRules(locale).select(count) === "one" ? "one" : "other"];
  } else return key; // unreachable with typed keys; shows the key rather than crashing on a stale one
  return vars ? text.replace(/\{(\w+)\}/g, (match, name: string) => (name in vars ? String(vars[name]) : match)) : text;
}
