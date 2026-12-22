// DEBLANC AI 브리핑 (Supabase Edge Function: ai-brief)
// - 관리자 + 2단계 인증(aal2)으로 로그인한 사람만 쓸 수 있다.
// - Gemini 키는 Supabase의 Edge Function Secrets(GEMINI_API_KEY)에만 둔다. 사이트 코드·저장소에는 절대 넣지 않는다.
// - 모델은 GEMINI_MODEL 비밀값이 있으면 그것, 없으면 항상 최신 Flash를 가리키는 'gemini-flash-latest'.
// - 화면에서는 집계 숫자만 보낸다(고객 이름·연락처 없음).
// - kind: 'dash'·'ews' = AI 브리핑, 'ask' = JARVIS(자료를 보고 질문에 답하고, 지시는 제안(actions)으로만 돌려준다.
//   실제 변경은 사이트에서 사용자가 [적용]을 눌러야 일어난다).
// - kind: 'customs' = 관세청 유니패스 화물통관진행정보 조회. 인증키는 Secrets(UNIPASS_KEY)에만 둔다. 송장번호(HBL)만 보낸다.
import { createClient } from "npm:@supabase/supabase-js@2";

const ALLOWED_ORIGINS = ["https://deblanc.netlify.app"];
const MAX_BODY = 40_000;        // 브리핑
const MAX_BODY_ASK = 400_000;   // JARVIS(수주 목록 포함)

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

const ASK = `당신은 해외·국내 명품을 인스타그램·스레드·블로그로 판매하는 1~2인 사업의 업무 비서 JARVIS입니다.
JSON 자료(수주·고객·품목·고정비·월별손익)는 판매·납기 관리 프로그램의 실제 데이터입니다. 열 이름은 '_열' 키에 있습니다.
- 사용자의 질문에 자료만 근거로 한국어 존댓말로 짧고 정확하게 답합니다(answer). 계산이 필요하면 자료의 숫자로 계산하고, 월 합계는 월별손익을 우선 씁니다.
- 자료에 없는 것은 모른다고 말합니다. 숫자를 지어내지 않습니다. 금액은 '만 원'·'억 원'으로 읽기 쉽게 씁니다.
- 고객은 C001 같은 번호로만 알고 있습니다. 답에서도 번호를 그대로 쓰면 화면이 이름으로 바꿔 보여줍니다.
- 목록을 보여줄 때는 줄바꿈으로 한 줄에 하나씩, 최대 10개까지. 마크다운 기호(*, #, |)는 쓰지 않습니다.
- 사용자가 자료를 바꾸라고 지시하면 직접 바꿨다고 말하지 말고, actions에 제안을 넣고 answer에서 "아래 카드에서 [적용]을 눌러주세요"라고 안내합니다.
  - update_order: orderNo와 바꿀 값만(status, expectedDate, promisedDate는 YYYY-MM-DD, pay, courier, invoice, memo). status·pay·courier는 허용값 중에서만.
  - add_cost: costName, costCategory(허용값 고정비분류 중), amount(원, 숫자), costType(monthly 또는 once), month(YYYY-MM, 매월이면 시작 월, 말 없으면 이번달).
  - delete_order: orderNo. 삭제는 사용자가 분명히 삭제를 말했을 때만.
  - open_order: 특정 주문을 열어 보라고 할 때. draft_message: 고객에게 안내 문자를 쓰자고 할 때(orderNo).
  - navigate: 화면을 열어 달라고 할 때 tab(허용값 화면의 영어 키).
  - 주문을 가리키는 말이 모호하면 actions를 비우고 어떤 주문인지 되묻습니다. 단순 질문에는 actions를 비웁니다.
- reason에는 제안 이유를 한 문장으로 씁니다.`;

/* ---------- 관세청 유니패스: 화물통관진행정보 ---------- */
const UNIPASS_URL = "https://unipass.customs.go.kr:38010/ext/rest/cargCsclPrgsInfoQry/retrieveCargCsclPrgsInfo";
const unxml = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&").trim();
const tag = (xml: string, name: string) => unxml(xml.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`))?.[1] ?? "");
const blocks = (xml: string, name: string) => [...xml.matchAll(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`, "g"))].map((m) => m[1]);

class CustomsError extends Error {}
async function unipass(key: string, params: Record<string, string>) {
  let xml = "";
  try {
    const r = await fetch(`${UNIPASS_URL}?${new URLSearchParams({ crkyCn: key, ...params })}`, { signal: AbortSignal.timeout(15_000) });
    if (!r.ok) throw new CustomsError(`관세청 서버 응답 ${r.status}`);
    xml = await r.text();
  } catch (e) {
    // 원래 오류 문구에는 인증키가 든 주소가 섞일 수 있어 그대로 내보내지 않는다
    throw e instanceof CustomsError ? e : new CustomsError("관세청 서버에 연결하지 못했어요");
  }
  const notice = tag(xml, "ntceInfo");
  const count = Number(tag(xml, "tCnt") || NaN);
  // 여러 건이면 notice가 [N00]으로 시작하고 목록만 온다. 오류면 tCnt가 -1이거나 없다.
  if (!(count >= 0)) throw new CustomsError((notice || "관세청 응답을 읽지 못했어요").replaceAll(key, "***"));
  return { count, xml };
}
// 송장번호(HBL)로 올해 → 작년 순서로 찾는다(관세청 조회에는 연도가 꼭 필요하다)
async function customsLookup(key: string, no: string) {
  const year = Number(new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 4));
  for (const y of [year, year - 1]) {
    let { count, xml } = await unipass(key, { hblNo: no, blYy: String(y) });
    if (!count) continue;
    let matches = 1;
    const list = blocks(xml, "cargCsclPrgsInfoQryVo");
    if (count > 1 && list.length > 1) {
      // 같은 번호로 여러 건이면 가장 최근에 입항한 것을 보여주고, 화면에 건수를 알린다
      matches = list.length;
      const latest = list.sort((a, b) => tag(b, "etprDt").localeCompare(tag(a, "etprDt")))[0];
      ({ count, xml } = await unipass(key, { cargMtNo: tag(latest, "cargMtNo") }));
      if (!count) continue;
    }
    const info = blocks(xml, "cargCsclPrgsInfoQryVo")[0] ?? "";
    const events = blocks(xml, "cargCsclPrgsInfoDtlQryVo")
      .map((e) => ({ at: tag(e, "prcsDttm"), step: tag(e, "cargTrcnRelaBsopTpcd"), place: tag(e, "shedNm") }))
      .sort((a, b) => b.at.localeCompare(a.at)).slice(0, 20);
    return { found: true, matches, status: tag(info, "csclPrgsStts"), progress: tag(info, "prgsStts"), at: tag(info, "prcsDttm"), arrival: tag(info, "etprDt"), events };
  }
  return { found: false };
}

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
  if (raw.length > MAX_BODY_ASK) return json({ error: "too_large" }, 413, origin);
  let body: { kind?: string; data?: unknown; question?: string; history?: { role?: string; text?: string }[]; no?: string };
  try { body = JSON.parse(raw); } catch { return json({ error: "bad_json" }, 400, origin); }
  if (body.kind === "customs") {
    const no = String(body.no ?? "").replace(/[^0-9A-Za-z]/g, "").toUpperCase();
    if (no.length < 6 || no.length > 30) return json({ error: "bad_no" }, 400, origin);
    const uk = (Deno.env.get("UNIPASS_KEY") ?? "").trim();
    if (!uk) return json({ error: "no_customs_key" }, 500, origin);
    try { return json(await customsLookup(uk, no), 200, origin); }
    catch (e) { return json({ error: "customs", message: (e as Error).message }, 502, origin); }
  }
  if (!["dash", "ews", "ask"].includes(String(body.kind))) return json({ error: "bad_kind" }, 400, origin);
  const isAsk = body.kind === "ask";
  if (!isAsk && raw.length > MAX_BODY) return json({ error: "too_large" }, 413, origin);
  const question = String(body.question ?? "").trim().slice(0, 2000);
  if (isAsk && !question) return json({ error: "no_question" }, 400, origin);

  // 3) Gemini 호출
  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (!apiKey) return json({ error: "no_key" }, 500, origin);
  const model = Deno.env.get("GEMINI_MODEL") || "gemini-flash-latest";
  const S = { type: "STRING" }, N = { type: "NUMBER" };
  const schema = isAsk
    ? {
      type: "OBJECT",
      properties: {
        answer: S,
        actions: {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: {
              type: { type: "STRING", enum: ["update_order", "add_cost", "delete_order", "open_order", "draft_message", "navigate"] },
              orderNo: S, status: S, expectedDate: S, promisedDate: S, pay: S, courier: S, invoice: S, memo: S,
              costName: S, costCategory: S, amount: N, costType: S, month: S, tab: S, reason: S,
            },
            required: ["type"],
          },
        },
      },
      required: ["answer", "actions"],
    }
    : {
      type: "OBJECT",
      properties: { title: S, summary: { type: "ARRAY", items: S }, actions: { type: "ARRAY", items: S } },
      required: ["title", "summary", "actions"],
    };
  const contents = isAsk
    ? [
      { role: "user", parts: [{ text: `자료(JSON):\n${JSON.stringify(body.data)}` }] },
      { role: "model", parts: [{ text: '{"answer":"자료를 확인했어요. 질문해 주세요.","actions":[]}' }] },
      ...(Array.isArray(body.history) ? body.history.slice(-6) : []).map((h) => ({
        role: h.role === "user" ? "user" : "model",
        parts: [{ text: h.role === "user" ? String(h.text ?? "").slice(0, 1500) : JSON.stringify({ answer: String(h.text ?? "").slice(0, 1500), actions: [] }) }],
      })),
      { role: "user", parts: [{ text: question }] },
    ]
    : [{ role: "user", parts: [{ text: `화면: ${body.kind === "ews" ? "납기 EWS(조기경보)" : "대시보드"}\n자료(JSON):\n${JSON.stringify(body.data)}` }] }];
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: isAsk ? ASK : SYSTEM }] },
      contents,
      generationConfig: { temperature: isAsk ? 0.2 : 0.4, responseMimeType: "application/json", responseSchema: schema },
    }),
  });
  const g = await r.json().catch(() => ({}));
  if (!r.ok) return json({ error: "gemini", status: r.status, message: g?.error?.message ?? "" }, 502, origin);
  const text = (g?.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? "").join("");
  let out;
  try { out = JSON.parse(text); } catch { return json({ error: "gemini_format" }, 502, origin); }
  return json({ ...out, model: g?.modelVersion ?? model }, 200, origin);
});
