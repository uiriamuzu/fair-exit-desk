import type { NextApiRequest, NextApiResponse } from "next";
import { readFile } from "node:fs/promises";
import path from "node:path";
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  const file = req.query.file;
  if (
    typeof file !== "string" ||
    !["ansem.json", "bonk.json", "whitewhale.json"].includes(file)
  )
    return res.status(404).end();
  res.setHeader("Content-Type", "application/json");
  res.send(
    await readFile(path.resolve(process.cwd(), "../../cases", file), "utf8"),
  );
}
