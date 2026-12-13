import "dotenv/config";
import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

const baseUri = process.env.MONGODB_URI;
if (baseUri) {
  const databaseUrl = new URL(baseUri);
  databaseUrl.pathname = `/notesmesh_test_${Date.now()}`;
  process.env.MONGODB_URI = databaseUrl.toString();
}

test("authentication and private notes API integration", { skip: !baseUri }, async () => {
  const { default: app } = await import("../src/app.js");
  await mongoose.connect(process.env.MONGODB_URI!);
  const server = app.listen(0);
  await new Promise<void>(resolve => server.once("listening", () => resolve()));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const origin = `http://127.0.0.1:${address.port}`;
  const request = async (path: string, options: RequestInit = {}) => fetch(origin + path, options);
  const json = (body: unknown, token?: string): RequestInit => ({
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body)
  });

  try {
    const unauthenticated = await request("/api/v1/notes");
    assert.equal(unauthenticated.status, 401);

    const email = `test-${Date.now()}@notesmesh.test`;
    const registered = await request("/api/v1/auth/register", json({ name: "Integration User", email, password: "SecurePass123" }));
    assert.equal(registered.status, 201);
    const registrationBody = await registered.json() as { data: { accessToken: string } };
    const accessToken = registrationBody.data.accessToken;
    const cookie = registered.headers.get("set-cookie");
    assert.ok(cookie?.includes("notesmesh_refresh="));

    const created = await request("/api/v1/notes", json({ title: "My first note", content: "Private test content", tags: ["work", "study"] }, accessToken));
    assert.equal(created.status, 201);
    const createdBody = await created.json() as { data: { note: { _id: string } } };
    const noteId = createdBody.data.note._id;

    const search = await request("/api/v1/notes?q=first&tag=work&page=1&limit=5", { headers: { authorization: `Bearer ${accessToken}` } });
    assert.equal(search.status, 200);
    const searchBody = await search.json() as { data: { items: Array<{ _id: string }>; pagination: { total: number } } };
    assert.equal(searchBody.data.items.length, 1);
    assert.equal(searchBody.data.pagination.total, 1);

    const markup = await request("/api/v1/notes", json({ title: "Unsafe", content: "<script>alert(1)</script>" }, accessToken));
    assert.equal(markup.status, 400);

    const secondUser = await request("/api/v1/auth/register", json({
      name: "Another User", email: `other-${Date.now()}@notesmesh.test`, password: "SecurePass123"
    }));
    assert.equal(secondUser.status, 201);
    const secondBody = await secondUser.json() as { data: { accessToken: string } };
    const privateRead = await request(`/api/v1/notes/${noteId}`, { headers: { authorization: `Bearer ${secondBody.data.accessToken}` } });
    assert.equal(privateRead.status, 404);

    const cookieValue = cookie!.split(";")[0]!;
    const refreshed = await request("/api/v1/auth/refresh", { method: "POST", headers: { cookie: cookieValue } });
    assert.equal(refreshed.status, 200);

    const removed = await request(`/api/v1/notes/${noteId}`, { method: "DELETE", headers: { authorization: `Bearer ${accessToken}` } });
    assert.equal(removed.status, 200);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
