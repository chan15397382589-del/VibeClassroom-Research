import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("请配置 Supabase URL 和服务端密钥。");
const storage = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }).storage;
const name = "vibe-guest-access";
const initial = await storage.getBucket(name);
if (initial.error && !/not found/i.test(initial.error.message)) throw new Error("无法读取访客存储配置。");
if (!initial.data) {
  const result = await storage.createBucket(name, { public: false, fileSizeLimit: 4096, allowedMimeTypes: ["application/json"] });
  if (result.error && !/already exists|duplicate/i.test(result.error.message)) throw new Error("无法建立私有访客存储。");
}
const { data, error } = await storage.getBucket(name);
if (error || !data || data.public !== false) throw new Error("访客存储必须为私有。");
console.log("访客专用存储已就绪（private）。");
