import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, copyFileSync, unlinkSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const source = resolve(process.argv[2]);
const folders = ["app/defi/airdrop", "app/api/airdrop-records", "lib/airdrop", "contracts/BanmaoAirdrop", "public/airdrop"];
const assets = ["public/defi/banmao_airdrop.png", "public/defi/banmao_airdrop.webp",
    "public/social/airdrop-v1.png", "public/images/burn-3d/airdrop-gift.png"];
const paths = [...folders, ...assets];
function files(root) {
    return execFileSync("git", ["-C", root, "ls-files", "-z", "--", ...paths], { encoding: "utf8" })
        .split("\0").filter(Boolean);
}
const incoming = new Set(files(source));
const current = files(".");
for (const file of ["app/defi/airdrop/page.tsx", "app/api/airdrop-records/route.ts",
    "lib/airdrop/records.ts", "lib/airdrop/schema.ts", "contracts/BanmaoAirdrop/BanmaoMultiSender.sol"]) {
    if (!incoming.has(file)) throw Error("Missing entry point: " + file);
}
for (const file of new Set([...current, ...incoming])) {
    if (incoming.has(file) && file.startsWith("contracts/") && file !== "contracts/BanmaoAirdrop/BanmaoMultiSender.sol") {
        throw Error("Only BanmaoMultiSender.sol is managed under contracts");
    }
    if (!assets.includes(file) && !folders.some(folder => file.startsWith(folder + "/"))) throw Error(file);
    if (/[\\\r\n]/.test(file) || file.split("/").some(part => part.startsWith("."))) throw Error(file);
    for (const root of [source, "."]) {
        let path = root;
        for (const part of file.split("/")) {
            path = join(path, part);
            if (existsSync(path) && lstatSync(path).isSymbolicLink()) throw Error(path);
        }
    }
    if (incoming.has(file) && !lstatSync(join(source, file)).isFile()) throw Error(file);
}
for (const file of current) if (!incoming.has(file) && existsSync(file)) unlinkSync(file);
for (const file of incoming) {
    mkdirSync(dirname(file), { recursive: true });
    copyFileSync(join(source, file), file);
}
console.log("Applied", incoming.size, "Airdrop files");
