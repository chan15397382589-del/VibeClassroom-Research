import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

const git = (...args) => execFileSync("git", args, { maxBuffer: 16 * 1024 * 1024 });
const files = git("ls-files", "-z").toString().split("\0").filter(Boolean);
const rootFiles = new Set([
  "README.md", "LICENSE", ".gitattributes", "CITATION.cff", ".gitignore", ".env.local.example",
  "package.json", "package-lock.json", "next-env.d.ts", "next.config.js",
  "postcss.config.js", "tailwind.config.js", "tsconfig.json", "tsconfig.cat.json",
  ".githooks/pre-commit", ".github/workflows/publication.yml",
  "public/fonts/OFL-NotoSerifSC.txt",
]);
const allowedSources = /^(?:src\/[\w./\[\]-]+\.(?:tsx?|css)|public\/favicon\.svg|public\/game-templates\/[\w./-]+\.html|docs\/[^\\]+\.(?:md)|scripts\/[\w-]+\.mjs|supabase\/migrations\/[a-z0-9_-]+\.sql)$/u;
const secrets = [
  /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----/,
  /\b(?:sk-(?:proj-|ant-)?[A-Za-z0-9_-]{22,}|sb_secret_[\w-]{16,}|gh[pousr]_[A-Za-z0-9_]{28,}|github_pat_[A-Za-z0-9_]{50,})/,
  /\beyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{8,}/,
  /postgres(?:ql)?:\/\/[^:\s/]+:[^@\s/]+@/,
];
// Binary assets need an explicit content review when replaced.
const reviewedAssets = new Map([
  ["public/fonts/noto-serif-sc-headings.woff2", "3fb82b23035b7898c9ca1c7c3df875e7955f7aa21a21b8e4801cfb715a37db5f"],
  ["public/classroom-paper-q90.webp", "8e694136d24929d727ca16b38539fe1234efcb300140e1b0ae69640fb8ec6509"],
  ["docs/images/guest-workshop.png", "e07d036963f8d3ec30d1fda615e6ae0e49918b8bfc3d48d134714b49c8469cfe"],
]);
let ok = true;
function report(path, reason) {
  ok = false;
  console.error(path, reason);
}
for (const path of files) {
  if (!rootFiles.has(path) && !allowedSources.test(path) && !reviewedAssets.has(path)) {
    report(path, "不在公开文件清单内");
    continue;
  }
  const blob = git("show", ":" + path);
  if (reviewedAssets.has(path)) {
    if (createHash("sha256").update(blob).digest("hex") !== reviewedAssets.get(path)) {
      report(path, "资源已变化，请重新检查其来源和内容");
    }
    continue;
  }
  const text = blob.toString("utf8");
  if (blob.includes(0) || secrets.some((pattern) => pattern.test(text))) report(path, "疑似二进制数据或凭据");
  if (path === ".env.local.example" && text.split(/\r?\n/).some((line) => line.trim() && !line.startsWith("#") && !/^[A-Z][A-Z0-9_]*=$/.test(line))) {
    report(path, "公开配置模板必须留空");
  }
}
if (!ok) process.exit(1);
console.log("公开文件清单与凭据格式检查通过。", files.length, "个文件");
