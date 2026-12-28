import test from "node:test";
import assert from "node:assert/strict";
import { mapNotionPage } from "../src/notion.js";

test("maps Notion rows using the Movies schema, including the spaced watched column", () => {
  const item = mapNotionPage({
    id: "page-1",
    created_time: "2024-12-25T15:24:20.000Z",
    properties: {
      title: { type: "title", title: [{ plain_text: "  <b>Pobres criaturas</b> " }] },
      Serie: { type: "checkbox", checkbox: false },
      " watched": { type: "checkbox", checkbox: true },
      "Recomended by": { type: "rich_text", rich_text: [{ plain_text: "Mama" }] },
      Review: { type: "select", select: { name: "⭐⭐⭐" } },
      Author: { type: "rich_text", rich_text: [{ plain_text: "Lanthimos" }] },
      "Created date": { type: "created_time", created_time: "2025-01-28T22:17:25.000Z" },
    },
  });

  assert.ok(item);
  assert.equal(item!.cleanTitle, "Pobres criaturas");
  assert.equal(item!.isSeries, false);
  assert.equal(item!.watched, true);
  assert.equal(item!.recommendedBy, "Mama");
  assert.equal(item!.review, "⭐⭐⭐");
  assert.equal(item!.author, "Lanthimos");
  assert.equal(item!.createdAt, "2025-01-28T22:17:25.000Z");
});

test("accepts a trimmed watched column and Serie=true for TV", () => {
  const item = mapNotionPage({
    id: "page-2",
    properties: {
      title: { type: "title", title: [{ plain_text: "Severance" }] },
      Serie: { type: "checkbox", checkbox: true },
      watched: { type: "checkbox", checkbox: false },
    },
  });
  assert.equal(item?.isSeries, true);
  assert.equal(item?.watched, false);
});
