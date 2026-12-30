import { createParser, isElementNode, type ElementNode } from "@openuidev/lang-core";
import { editableLibrary } from "./editable";

const parser = createParser(editableLibrary.toJSONSchema(), editableLibrary.root);

/** The components a program renders, by statement name. */
export function parseNodes(dsl: string): Map<string, ElementNode> {
  const nodes = new Map<string, ElementNode>();
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) return value.forEach(visit);
    if (!isElementNode(value)) return;
    if (value.statementId) nodes.set(value.statementId, value);
    Object.values(value.props).forEach(visit);
  };
  visit(parser.parse(dsl).root);
  return nodes;
}
