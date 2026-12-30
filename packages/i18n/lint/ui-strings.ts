// UI string lint (T-042b, architecture §11): every user-facing string is an i18n key.
//
// A string literal with a letter in it is a finding unless its position makes it technical:
// - a catalogue key, by shape (`area/name`); the test checks that each one exists. A `t(...)` key
//   argument must be a literal, so the key can be found;
// - a DOM or protocol token: arguments of getElementById, querySelector, new URL, new Worker and
//   similar; the value of an object property named kind, type, t, ...; an operand of === or !==;
// - the property name in `"name" in object`, and the values of a canvas context's drawing properties;
// - an import or export path, an attribute name in markup, or a type.
// JSX text and user-facing JSX attributes (aria-label, title, alt, placeholder) are always findings.
// Markup (index.html) is checked by a text and attribute scan: visible text must be empty, and the
// text comes from the catalogue through `data-i18n`.
//
// Pure functions: source text in, findings out. The test in this package reads the files.
import * as ts from "typescript";

export interface Finding {
  file: string;
  line: number;
  text: string;
}

const LETTER = /\p{L}/u;

const TECHNICAL_CALLS = new Set([
  "getElementById",
  "getContext",
  // The tag name of a new DOM element.
  "createElement",
  "querySelector",
  "querySelectorAll",
  "getAttribute",
  "setAttribute",
  "hasAttribute",
  "removeAttribute",
  "addEventListener",
  "removeEventListener",
  "require",
  "import",
  // Vite's glob of build-time asset URLs: a file pattern, like an import path.
  "glob",
  // Suffix and prefix tests on IDs.
  "endsWith",
  "startsWith",
  // Selector and query-string lookups.
  "closest",
  "matches",
  "get",
  // CSS cursor names on the map renderer.
  "setCursor",
]);
// Error messages are for developers, not players.
const TECHNICAL_CONSTRUCTORS = new Set(["URL", "Worker", "Error", "TypeError", "RangeError"]);
// A list of protocol tokens: `const RARITY_TOKENS = ["common", ...]` (name ends in `_TOKENS`).
const TECHNICAL_NAMES = new Set([
  // Vite build options (`import.meta.glob(pattern, { query, import })`).
  "query",
  "import",
  "kind",
  // The seat query tag of the online protocol (`{ q: "Decisions" }`).
  "q",
  "type",
  "t",
  "id",
  "className",
  "key",
  "role",
  "src",
  "href",
  "rel",
  "target",
  "htmlFor",
  "aria-hidden",
  "focusable",
  "name",
  // The table header axis (`<th scope="col">`): a DOM attribute token, not user-facing text.
  "scope",
  // The shared panel's layout tokens (`size="l"` in the screens' markup).
  "size",
  // SVG drawing attributes: path data, colours, and stroke caps/joins.
  "d",
  "fill",
  "stroke",
  "strokeLinecap",
  "strokeLinejoin",
  // Synthesized audio instrument voice token.
  "inst",
]);
// Technical constants by name: `*_TOKENS` lists and objects, `*_SELECTOR` CSS selectors, `*_IDS` DOM
// element ids, `*_SECTIONS`/`*_GROUPS`/`*_FIELDS` lists of internal section, group and field names,
// and `*_PREFIX`/`*_SUFFIX` string fragments used to build element ids (T-891).
const TECHNICAL_CONST_NAME = /_(TOKENS|SELECTOR|IDS|SECTIONS|GROUPS|FIELDS|PREFIX|SUFFIX)$/;
// Technical shapes: a hex colour, hsl()/rgb() colour, SVG path data, a lower-case dotted flag (`has.`).
const TECHNICAL_SHAPE = /^(#[0-9a-f]{3,8}|(hsl|rgb)a?\(.*|M(?=[^a-z]*[0-9])[MLCZAHVQST0-9 .,-]+|[a-z_]+\.[a-z_]*)$/i;
const EQUALITY = new Set<ts.SyntaxKind>([
  ts.SyntaxKind.EqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsToken,
  ts.SyntaxKind.EqualsEqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsEqualsToken,
]);
// Drawing properties of a 2D canvas context (`ctx.lineCap = "round"`): CSS and canvas tokens.
const CANVAS_PROPERTIES = new Set(["lineCap", "lineJoin", "filter"]);
// A catalogue key by shape: lower-case segments joined by slashes (packages/i18n/CLAUDE.md).
const KEY_SHAPE = /^[a-z][a-z0-9-]*(\/[a-z0-9-]+)+$/;
const MARKUP_ATTRS = /\s(title|alt|placeholder|aria-label|aria-description)="([^"]*)"/g;

function isTechnicalName(name: string): boolean {
  return TECHNICAL_NAMES.has(name) || name.startsWith("data-");
}

function calleeName(expr: ts.Expression): string | undefined {
  if (ts.isIdentifier(expr)) return expr.text;
  if (ts.isPropertyAccessExpression(expr)) return expr.name.text;
  if (expr.kind === ts.SyntaxKind.ImportKeyword) return "import";
  return undefined;
}

function propertyName(name: ts.PropertyName): string {
  return ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name)
    ? name.text
    : "";
}

// True when a key argument `t("...")`: the literal is the first argument of a call to `t`.
function isKeyPosition(node: ts.Node): node is ts.Expression {
  const parent = node.parent;
  return (
    !!parent &&
    ts.isCallExpression(parent) &&
    parent.arguments[0] === node &&
    calleeName(parent.expression) === "t"
  );
}

// True when the node is an array literal declared as `NAME_TOKENS` (optionally `as const`/typed).
function isTokenListElement(parent: ts.Node): boolean {
  if (!ts.isArrayLiteralExpression(parent)) return false;
  return isTechnicalConst(parent);
}

// True when the node is the initializer (through `as`/parentheses) of a `NAME_TOKENS` or `NAME_SELECTOR` constant.
function isTechnicalConst(node: ts.Node): boolean {
  let up: ts.Node | undefined = node.parent;
  while (up && (ts.isAsExpression(up) || ts.isParenthesizedExpression(up))) up = up.parent;
  return !!up && ts.isVariableDeclaration(up) && ts.isIdentifier(up.name) && TECHNICAL_CONST_NAME.test(up.name.text);
}

// True when the literal's position makes it technical rather than user-facing.
function isTechnicalPosition(node: ts.Node, sf: ts.SourceFile): boolean {
  const parent = node.parent;
  if (!parent) return false;
  if (ts.isLiteralTypeNode(parent)) return true;
  if (isTokenListElement(parent)) return true;
  if (
    ts.isImportDeclaration(parent) ||
    ts.isExportDeclaration(parent) ||
    ts.isExternalModuleReference(parent) ||
    ts.isImportAttribute(parent)
  ) {
    return true;
  }
  if (ts.isVariableDeclaration(parent) && parent.initializer === node) return isTechnicalConst(node);
  if (ts.isPropertyAssignment(parent)) {
    return (
      parent.name === node ||
      isTechnicalName(propertyName(parent.name)) ||
      (ts.isObjectLiteralExpression(parent.parent) && isTechnicalConst(parent.parent))
    );
  }
  if (ts.isElementAccessExpression(parent)) return parent.argumentExpression === node;
  if (ts.isBinaryExpression(parent)) {
    const operator = parent.operatorToken.kind;
    if (operator === ts.SyntaxKind.InKeyword) return parent.left === node;
    if (operator === ts.SyntaxKind.EqualsToken) return parent.right === node && ts.isPropertyAccessExpression(parent.left) && CANVAS_PROPERTIES.has(parent.left.name.text);
    return EQUALITY.has(operator);
  }
  if (ts.isCaseClause(parent)) return parent.expression === node;
  if (ts.isJsxAttribute(parent)) return isTechnicalName(parent.name.getText(sf));
  if (ts.isCallExpression(parent) || ts.isNewExpression(parent)) {
    if (parent.arguments?.[0] !== node) return false;
    const name = calleeName(parent.expression);
    if (!name) return false;
    if (ts.isNewExpression(parent)) return TECHNICAL_CONSTRUCTORS.has(name);
    return TECHNICAL_CALLS.has(name);
  }
  return false;
}

function lineOf(sf: ts.SourceFile, node: ts.Node): number {
  return sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
}

export function lintTypeScript(file: string, source: string): Finding[] {
  const kind = file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.ES2022, true, kind);
  const findings: Finding[] = [];
  const report = (node: ts.Node, text: string): void => {
    findings.push({ file, line: lineOf(sf, node), text });
  };

  const checkLiteral = (node: ts.Expression, text: string): void => {
    if (isKeyPosition(node)) {
      if (!ts.isStringLiteral(node) && !ts.isNoSubstitutionTemplateLiteral(node)) {
        report(node, "t() key must be a string literal");
      }
      return;
    }
    if (KEY_SHAPE.test(text)) return; // a key; the catalogue test checks that it exists
    if (LETTER.test(text) && !TECHNICAL_SHAPE.test(text) && !isTechnicalPosition(node, sf)) report(node, text);
  };

  const visit = (node: ts.Node): void => {
    if (ts.isJsxText(node)) {
      const text = node.text.trim();
      if (LETTER.test(text)) report(node, text);
      return;
    }
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      checkLiteral(node, node.text);
      return;
    }
    if (ts.isTemplateExpression(node)) {
      const text = [node.head.text, ...node.templateSpans.map((s) => s.literal.text)].join("");
      checkLiteral(node, text);
      // The expressions inside `${}` can hold literals of their own.
      node.templateSpans.forEach((span) => visit(span.expression));
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return findings;
}

// Every key-shaped string literal in a file: the keys the file uses, wherever they sit.
export function usedKeys(file: string, source: string): string[] {
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.ES2022, true);
  const keys: string[] = [];
  const visit = (node: ts.Node): void => {
    // A module path is technical, never a key, even when it looks like one (`react-dom/client`).
    const modulePath =
      !!node.parent &&
      (ts.isImportDeclaration(node.parent) || ts.isExportDeclaration(node.parent));
    if (
      (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) &&
      KEY_SHAPE.test(node.text) &&
      !modulePath
    ) {
      keys.push(node.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return keys;
}

// Markup: visible text and user-facing attributes. Text must come from the catalogue (data-i18n).
export function lintHtml(file: string, source: string): Finding[] {
  const findings: Finding[] = [];
  const lineAt = (index: number): number => source.slice(0, index).split("\n").length;
  for (const match of source.matchAll(/>([^<]*)</g)) {
    const text = (match[1] ?? "").trim();
    if (LETTER.test(text)) {
      findings.push({ file, line: lineAt(match.index ?? 0), text });
    }
  }
  for (const match of source.matchAll(MARKUP_ATTRS)) {
    const text = match[2] ?? "";
    if (LETTER.test(text)) {
      findings.push({ file, line: lineAt(match.index ?? 0), text });
    }
  }
  return findings;
}

// The catalogue keys named by data-i18n attributes in markup.
export function markupKeys(source: string): string[] {
  return [...source.matchAll(/\sdata-i18n="([^"]*)"/g)].map((m) => m[1] ?? "");
}
