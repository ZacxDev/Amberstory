// Finds every exported data table in the game's modules, so a new one cannot
// appear without somebody deciding whether it needs claims.
import { readdirSync, readFileSync } from "node:fs";
import ts from "typescript-parser";

// Tests, browser journeys and tools that only check the game.
const tooling = /(\.test|-preview|\.d)\.ts$|^(test|claims.*|sequence-.*|progression-(rules|quantities)|vite\.config)\.ts$/;

// Everything counts as a table unless it is plainly a number, a text, a function
// or a list with a single entry, so an unusual way of writing one is not missed.
// Empty ones count, because some tables are filled in afterwards.
function plain(value: ts.Expression): boolean {
  if (ts.isAsExpression(value) || ts.isSatisfiesExpression(value) || ts.isParenthesizedExpression(value))
    return plain(value.expression);
  if (ts.isObjectLiteralExpression(value))
    return value.properties.length === 1 && !value.properties.some(ts.isSpreadAssignment);
  if (ts.isArrayLiteralExpression(value))
    return value.elements.length === 1 && !value.elements.some(ts.isSpreadElement);
  if (ts.isPrefixUnaryExpression(value)) return true;
  if (ts.isBinaryExpression(value)) return plain(value.left) || plain(value.right);
  return ts.isLiteralExpression(value) || ts.isTemplateExpression(value) || ts.isArrowFunction(value)
    || ts.isFunctionExpression(value) || ts.isClassExpression(value)
    || [ts.SyntaxKind.TrueKeyword, ts.SyntaxKind.FalseKeyword, ts.SyntaxKind.NullKeyword].includes(value.kind);
}

export function tablesIn(file: string, text: string) {
  const out: string[] = [];
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  for (const statement of source.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    if (!statement.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) continue;
    for (const { name, initializer } of statement.declarationList.declarations) {
      if (initializer && !plain(initializer)) out.push(`${file}:${name.getText(source)}`);
    }
  }
  return out;
}

let cache: string[] | undefined;
export function gameTables() {
  const dir = new URL("./", import.meta.url);
  return [...(cache ??= readdirSync(dir)
    .filter((f) => f.endsWith(".ts") && !tooling.test(f))
    .sort()
    .flatMap((f) => tablesIn(f, readFileSync(new URL(f, dir), "utf8"))))];
}
