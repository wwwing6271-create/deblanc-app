// DEBLANC AI 브리핑 (Supabase Edge Function: ai-brief)
// - 관리자 + 2단계 인증(aal2)으로 로그인한 사람만 쓸 수 있다.
// - Gemini 키는 Supabase의 Edge Function Secrets(GEMINI_API_KEY)에만 둔다. 사이트 코드·저장소에는 절대 넣지 않는다.
// - 모델은 GEMINI_MODEL 비밀값이 있으면 그것, 없으면 항상 최신 Flash를 가리키는 'gemini-flash-latest'.
// - 화면에서는 집계 숫자만 보낸다(고객 이름·연락처 없음).
import { createClient } from "npm:@supabase/supabase-js@2";

const ALLOWED_ORIGINS = ["https://deblanc.netlify.app"];
const MAX_BODY = 40_000;

function cors(origin: string | null) {
  const o = origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": o,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}
function json(body: unknown, status: number, origin: string | null) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors(origin), "Content-Type": "application/json; charset=utf-8" } });
}
function jwtClaims(token: string): Record<string, unknown> {
  try {
    const p = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(p + "===".slice((p.length + 3) % 4)), (c) => c.charCodeAt(0))));
  } catch { return {}; }
}

const SYSTEM = `당신은 해외·국내 명품을 인스타그램·스레드·블로그로 판매하는 1~2인 사업의 운영 분석가입니다.
주어진 JSON은 판매·납기 관리 프로그램 화면의 집계 자료입니다. 이 자료만 근거로 한국어로 짧고 구체적인 브리핑을 씁니다.
- 숫자는 자료에 있는 값만 쓰고, 금액은 '만 원'·'억 원' 단위로 읽기 쉽게 씁니다. 없는 사실을 지어내지 않습니다.
- title: 지금 가장 중요한 한 문장(60자 안팎).
- summary: 핵심 관찰 3~5개. 전년(직전 동기간) 대비 변화, 쏠림, 위험 신호를 우선합니다.
- actions: 오늘·이번 주에 할 일 2~4개. 고객 안내, 공급처 확인, 가격·마진 점검처럼 바로 실행할 수 있게 씁니다.
- 각 항목은 한두 문장, 존댓말(~요/~습니다)로 씁니다. 마크다운 기호는 쓰지 않습니다.`;

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(origin) });
  if (req.method !== "POST") return json({ error: "method" }, 405, origin);

  // 1) 로그인·관리자·2단계 인증 확인
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "login" }, 401, origin);
  const url = Deno.env.get("SUPABASE_URL")!;
  const key = req.headers.get("apikey") ?? Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  const sb = createClient(url, key, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } });
  const { data: u, error: ue } = await sb.auth.getUser(token);
  if (ue || !u?.user) return json({ error: "login" }, 401, origin);
  if (jwtClaims(token).aal !== "aal2") return json({ error: "mfa" }, 403, origin);
  const { data: isAdmin } = await sb.rpc("is_admin");
  if (isAdmin !== true) return json({ error: "admin" }, 403, origin);

  // 2) 요청 읽기
  const raw = await req.text();
  if (raw.length > MAX_BODY) return json({ error: "too_large" }, 413, origin);
  let body: { kind?: string; data?: unknown };
  try { body = JSON.parse(raw); } catch { return json({ error: "bad_json" }, 400, origin); }
  if (!["dash", "ews"].includes(String(body.kind))) return json({ error: "bad_kind" }, 400, origin);

  // 3) Gemini 호출
  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (!apiKey) return json({ error: "no_key" }, 500, origin);
  const model = Deno.env.get("GEMINI_MODEL") || "gemini-flash-latest";
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents: [{ role: "user", parts: [{ text: `화면: ${body.kind === "ews" ? "납기 EWS(조기경보)" : "대시보드"}\n자료(JSON):\n${JSON.stringify(body.data)}` }] }],
      generationConfig: {
        temperature: 0.4,
        responseMimeType: "application/json",
        responseSchema: {
          type: "OBJECT",
          properties: {
            title: { type: "STRING" },
            summary: { type: "ARRAY", items: { type: "STRING" } },
            actions: { type: "ARRAY", items: { type: "STRING" } },
          },
          required: ["title", "summary", "actions"],
        },
      },
    }),
  });
  const g = await r.json().catch(() => ({}));
  if (!r.ok) return json({ error: "gemini", status: r.status, message: g?.error?.message ?? "" }, 502, origin);
  const text = (g?.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? "").join("");
  let out;
  try { out = JSON.parse(text); } catch { return json({ error: "gemini_format" }, 502, origin); }
  return json({ ...out, model: g?.modelVersion ?? model }, 200, origin);
});
