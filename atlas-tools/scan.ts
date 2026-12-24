import ts from "typescript-parser";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
export type Ref = { kind: string; key: string; source: string };
export type FileEvidence = {
  file: string;
  test: boolean;
  browser: boolean;
  imports: string[];
  valueImports: Map<string, string>;
  refs: Ref[];
  assertions: number;
  cases: number;
};
// Structural evidence only. Finding an assertion in a file does not imply the
// assertion passed or that every statement in a scenario was reached.
export function scan() {
  const files: FileEvidence[] = [];
  const riskThresholds: number[] = [];
  const locations = new Map<string, string>();
  const scaleCode = new Map<string, string>();
  const symbols = new Map<string, string>();
  for (const file of readdirSync(root)
    .filter(
      (f) =>
        f.endsWith(".ts") || f.endsWith("-preview.mjs") || f === "preview.mjs",
    )
    .sort()) {
    const test = file.endsWith(".test.ts"),
      browser = file.endsWith(".mjs");
    const tree = ts.createSourceFile(
      file,
      readFileSync(root + file, "utf8"),
      ts.ScriptTarget.Latest,
      true,
    );
    const entry: FileEvidence = {
      file,
      test,
      browser,
      imports: [],
      valueImports: new Map(),
      refs: [],
      assertions: 0,
      cases: 0,
    };
    const at = (n: ts.Node) =>
      file +
      ":" +
      (tree.getLineAndCharacterOfPosition(n.getStart(tree)).line + 1);
    function visit(n: ts.Node) {
      if (
        ts.isImportDeclaration(n) &&
        ts.isStringLiteral(n.moduleSpecifier) &&
        n.moduleSpecifier.text.startsWith("./")
      ) {
        const mod =
          n.moduleSpecifier.text.slice(2).replace(/\.ts$/, "") + ".ts";
        entry.imports.push(mod);
        const clause = n.importClause;
        if (
          clause &&
          !clause.isTypeOnly &&
          (!clause.namedBindings ||
            clause.name ||
            ts.isNamespaceImport(clause.namedBindings) ||
            clause.namedBindings.elements.some((el) => !el.isTypeOnly))
        )
          entry.valueImports.set(mod, at(n));
      }
      if (
        !test &&
        !browser &&
        (ts.isFunctionDeclaration(n) || ts.isVariableDeclaration(n)) &&
        n.name &&
        ts.isIdentifier(n.name)
      ) {
        const symbol = n.name.text;
        if (
          ts.isVariableDeclaration(n) &&
          ts.isVariableDeclarationList(n.parent) &&
          ts.isVariableStatement(n.parent.parent) &&
          !ts.isSourceFile(n.parent.parent.parent)
        ) {
          ts.forEachChild(n, visit);
          return;
        }
        symbols.set(file + "#" + symbol, at(n));
        if (
          ts.isFunctionDeclaration(n) ||
          (n.initializer && ts.isArrowFunction(n.initializer))
        )
          scaleCode.set(
            file + "#" + symbol,
            n.getText(tree).replace(/\s+/g, " "),
          );
      }
      if (
        !test &&
        !browser &&
        ts.isPropertyAssignment(n) &&
        (ts.isIdentifier(n.name) || ts.isStringLiteral(n.name))
      ) {
        if (
          file === "night-risk.ts" &&
          n.name.text === "threshold" &&
          ts.isNumericLiteral(n.initializer)
        )
          riskThresholds.push(Number(n.initializer.text));
        const obj = n.parent.parent;
        if (
          ts.isAsExpression(obj) &&
          ts.isVariableDeclaration(obj.parent) &&
          ts.isIdentifier(obj.parent.name)
        )
          locations.set(
            file + "#" + obj.parent.name.text + "." + n.name.text,
            at(n),
          );
        if (ts.isVariableDeclaration(obj) && ts.isIdentifier(obj.name))
          locations.set(file + "#" + obj.name.text + "." + n.name.text, at(n));
      }
      const ref = (kind: string, key: string) =>
        entry.refs.push({ kind, key, source: at(n) });
      if (ts.isCallExpression(n)) {
        const call = n.expression.getText(tree);
        if (call === "test" || call === "it") entry.cases++;
        if (call === "assert" || call.startsWith("assert.")) entry.assertions++;
        const [first, , third] = n.arguments;
        if (call === "completeQuest" && third && ts.isStringLiteral(third))
          ref("awards", third.text);
        if (call === "preset" && first && ts.isStringLiteral(first))
          ref("uses", first.text);
        if (
          call === "command" &&
          third &&
          ts.isObjectLiteralExpression(third)
        ) {
          for (const prop of third.properties)
            if (
              ts.isPropertyAssignment(prop) &&
              prop.name.getText(tree) === "op" &&
              ts.isStringLiteral(prop.initializer)
            )
              ref("sends", prop.initializer.text);
        }
      }
      if (
        ts.isPropertyAccessExpression(n) &&
        ts.isPropertyAccessExpression(n.expression)
      ) {
        const base = n.expression.name.text;
        if (base === "skills" || base === "questHistory")
          ref(base === "skills" ? "skill" : "history", n.name.text);
      }
      if (
        ts.isBinaryExpression(n) &&
        n.operatorToken.kind === ts.SyntaxKind.InKeyword &&
        ts.isStringLiteral(n.left) &&
        ts.isPropertyAccessExpression(n.right) &&
        n.right.name.text === "questHistory"
      )
        ref("history", n.left.text);
      if (
        ts.isBinaryExpression(n) &&
        n.operatorToken.kind === ts.SyntaxKind.EqualsEqualsEqualsToken &&
        ts.isStringLiteral(n.right) &&
        n.left.getText(tree) === "op"
      )
        ref("handles", n.right.text);
      if (
        ts.isCaseClause(n) &&
        ts.isStringLiteral(n.expression) &&
        ts.isSwitchStatement(n.parent.parent) &&
        n.parent.parent.expression.getText(tree) === "op"
      )
        ref("handles", n.expression.text);
      if (browser && ts.isStringLiteralLike(n)) {
        const m = n.text.match(/[?&]playtest=([\w-]+)/);
        if (m) ref("uses", m[1]);
        if (
          ts.isCallExpression(n.parent) &&
          ["click", "op", "press"].includes(n.parent.expression.getText(tree))
        )
          ref("sends", n.text.split(":")[0]);
      }
      ts.forEachChild(n, visit);
    }
    visit(tree);
    files.push(entry);
  }
  return { files, locations, scaleCode, symbols, riskThresholds };
}
