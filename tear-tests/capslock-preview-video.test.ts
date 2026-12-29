import { expect, test } from "bun:test";
import { sliceForRange } from "../website/byteRange";

const FILE = Uint8Array.from({ length: 100 }, (_, i) => i).buffer;
const ask = async (range: string | null) => {
  const res = sliceForRange(FILE, range, new Headers({ "content-type": "video/mp4" }));
  return [res.status, res.headers.get("content-range"), [...new Uint8Array(await res.arrayBuffer())]] as const;
};

test("sends the part of the video a player asks for", async () => {
  expect(await ask("bytes=0-1")).toEqual([206, "bytes 0-1/100", [0, 1]]);
  expect(await ask("bytes=97-")).toEqual([206, "bytes 97-99/100", [97, 98, 99]]);
  expect(await ask("bytes=-2")).toEqual([206, "bytes 98-99/100", [98, 99]]);
  expect(await ask("bytes=98-500")).toEqual([206, "bytes 98-99/100", [98, 99]]);
});

test("sends the whole video when no usable part is asked for, and refuses a part past the end", async () => {
  for (const range of [null, "bytes=-", "bytes=0-1,5-6", "items=0-1"]) {
    const [status, , body] = await ask(range);
    expect([status, body.length]).toEqual([200, 100]);
  }
  expect((await ask("bytes=100-"))[0]).toBe(416);
  expect((await ask("bytes=-0"))[0]).toBe(416);
});
