import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { request } from "node:http";
import { createServer } from "node:https";
import { networkInterfaces } from "node:os";
import { fileURLToPath } from "node:url";

const target = Number(process.argv[2] ?? 4321);
const port = 4330;
const dir = fileURLToPath(new URL("../.certs/", import.meta.url));
const cert = `${dir}cert.pem`;
const key = `${dir}key.pem`;
const addresses = Object.values(networkInterfaces())
  .flat()
  .filter((item) => item?.family === "IPv4" && !item.internal)
  .map((item) => item.address);

mkdirSync(dir, { recursive: true, mode: 0o700 });
execFileSync("mkcert", ["-cert-file", cert, "-key-file", key, "localhost", "127.0.0.1", ...addresses], {
  stdio: "ignore",
});

const forward = (req) =>
  request({ host: "localhost", port: target, method: req.method, path: req.url, headers: req.headers });

const server = createServer({ cert: readFileSync(cert), key: readFileSync(key) }, (req, res) => {
  const upstream = forward(req);
  upstream.on("response", (reply) => {
    res.writeHead(reply.statusCode, reply.headers);
    reply.pipe(res);
  });
  upstream.on("error", () => {
    if (!res.headersSent) res.writeHead(502, { "Content-Type": "text/plain" });
    res.end(`Nothing is running on port ${target}. Start it with: npm run dev\n`);
  });
  req.pipe(upstream);
});

server.on("upgrade", (req, socket, head) => {
  const upstream = forward(req);
  upstream.on("upgrade", (reply, remote, remoteHead) => {
    const headers = Object.entries(reply.headers).map(([name, value]) => `${name}: ${value}`);
    socket.write(`HTTP/1.1 101 Switching Protocols\r\n${headers.join("\r\n")}\r\n\r\n`);
    if (remoteHead.length > 0) socket.write(remoteHead);
    if (head.length > 0) remote.write(head);
    remote.on("error", () => socket.destroy());
    socket.on("error", () => remote.destroy());
    remote.pipe(socket).pipe(remote);
  });
  upstream.on("response", () => socket.destroy());
  upstream.on("error", () => socket.destroy());
  upstream.end();
});

server.on("error", (error) => {
  if (error.code !== "EADDRINUSE") throw error;
  console.error(`Port ${port} is already in use, most likely by another npm run dev:https.`);
  console.error(`If so, it's ready to use. To see what has the port: ss -ltnp 'sport = :${port}'`);
  process.exit(1);
});

server.listen(port, () => {
  console.log(`Passing https on port ${port} to the dev server on port ${target}:`);
  for (const address of addresses) console.log(`  https://${address}:${port}/`);
});
