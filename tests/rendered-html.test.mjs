import assert from "node:assert/strict";
import test from "node:test";

async function render(path = "/") {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}-${path}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request(`http://localhost${path}`, {
      headers: { accept: "text/html" },
    }),
    {
      ASSETS: {
        fetch: async () => new Response("Not found", { status: 404 }),
      },
    },
    {
      waitUntil() {},
      passThroughOnException() {},
    },
  );
}

test("renders the MTR airline home page", async () => {
  const response = await render();
  assert.equal(response.status, 200);

  const html = await response.text();
  assert.match(html, /<title>MTR \| Airline Travel Agency<\/title>/i);
  assert.match(html, />MTR</);
  assert.match(html, /Separate pages for every airline/);
  assert.match(html, /Delta Air Lines/);
  assert.match(html, /American Airlines/);
  assert.match(html, /888-652-8424/);
  assert.match(html, /tel:\+18886528424/);
  assert.match(html, /https:\/\/logo\.clearbit\.com\/delta\.com/);
  assert.doesNotMatch(html, /codex-preview|SkeletonPreview|react-loading-skeleton/);
});

test("renders a dedicated airline page", async () => {
  const response = await render("/airlines/emirates");
  assert.equal(response.status, 200);

  const html = await response.text();
  assert.match(html, /<title>Emirates \| MTR<\/title>/i);
  assert.match(html, /Dubai stopover design/);
  assert.match(html, /888-652-8424/);
  assert.match(html, /https:\/\/logo\.clearbit\.com\/emirates\.com/);
  assert.match(html, /Visit airline/);
});
