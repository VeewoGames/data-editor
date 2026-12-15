import assert from "node:assert/strict";
import test from "node:test";
import { createNestedSchemaCapabilityResolver } from "../src/detail/nested-schema-capability.mjs";

const binding = {
  id: "project-nested",
  match: { dataSourceId: "content", path: "items.json", collection: "items", rootField: "rule", nestedPath: [] },
  definition: {
    schema: {
      nodeKind: "object",
      title: "rule",
      fields: [{ fieldName: "amount", displayType: "Number", defaultValue: 0 }],
      defaultValue: { amount: 0 },
      allowUnknownFields: false,
      presentation: null,
    },
  },
};

test("project nested schema resolver requires the full virtual document identity", () => {
  const resolver = createNestedSchemaCapabilityResolver([binding]);
  const supported = resolver.resolve({ dataSourceId: "content", path: "items.json", collectionPath: "items", rootField: "rule", nestedPath: [], value: { amount: 2 } });
  assert.equal(supported.kind, "supported");
  assert.equal(supported.schema.title, "rule");
  assert.equal(resolver.resolve({ dataSourceId: "data", path: "items.json", collectionPath: "items", rootField: "rule", nestedPath: [], value: {} }).kind, "unsupported");
  assert.equal(resolver.resolve({ dataSourceId: "content", path: "items.json", collectionPath: "items", rootField: "other", nestedPath: [], value: {} }).kind, "unsupported");
});

test("nested presentation uses the parent selection without dropping existing data or mutating bindings", () => {
  const b = structuredClone(binding);
  const schema = b.definition.schema;
  schema.fields = [
    { fieldName: "amount", presentation: { label: "数量", description: "填写件数。" } },
    { fieldName: "size" },
  ];
  schema.presentation = { fieldSets: { source: "parent", fieldName: "type", byValue: { count: ["amount"], none: [] } } };
  const resolver = createNestedSchemaCapabilityResolver([b]);
  const query = { dataSourceId: "content", path: "items.json", collectionPath: "items", rootField: "rule", nestedPath: [] };
  const resolve = (type, value) => resolver.resolve({ ...query, contextValue: { type }, value }).schema;
  const result = resolve("count", { amount: 5 });
  assert.deepEqual(result.fields.map(f => f.fieldName), ["amount"]);
  assert.equal(result.fields[0].presentation.description, "填写件数。");
  result.fields[0].presentation.label = "changed";
  assert.equal(resolve("count", {}).fields[0].presentation.label, "数量");
  assert.deepEqual(resolve("none", {}).fields, []);
  assert.equal(resolve("unknown", {}).fields.length, 2);
  assert.equal(resolve("count", { size: 0 }).fields.length, 2);
  assert.equal(schema.fields.length, 2);
  schema.presentation.fieldSets.source = "self";
  assert.equal(resolve("count", { type: "none" }).fields.length, 0);
});
