import { readFile } from "node:fs/promises";
import { assertPublicSnapshot } from "../src/lib/publicSnapshotContract.mjs";

const data = JSON.parse(await readFile(new URL("../src/generated/public-data.json", import.meta.url), "utf8"));
assertPublicSnapshot(data);
console.log("Public snapshot privacy contract passed.");
