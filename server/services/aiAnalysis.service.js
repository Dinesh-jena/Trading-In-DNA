import crypto from "crypto";

const cache = new Map(); // key -> { expiresAt, data }

function getCache(key) {
  const item = cache.get(key);
  if (!item) return null;
  if (item.expiresAt < Date.now()) { cache.delete(key); return null; }
  return item.data;
}
function setCache(key, data, ttlMs = 10 * 60 * 1000) {
  cache.set(key, { expiresAt: Date.now() + ttlMs, data });
}

export const AI_SYSTEM_PROMPT = `You are a professional trading performance coach analyzing an Indian retail trader's journal.
Return ONLY valid JSON (no markdown, no code fences) with this exact shape:
{
  "summary": { "totalTrades": number, "winRate": number, "netPnl": number, "totalProfit": number, "totalLoss": number },
  "timingAnalysis": {
    "bestWindows": [{"label": string, "reason": string, "metric": string}],
    "worstWindows": [{"label": string, "reason": string, "metric": string}],
    "insight": string
  },
  "repeatedMistakes": [
    {"mistake": string, "evidence": string, "impact": string, "severity": "high"|"medium"|"low"}
  ],
  "biggestLossDrivers": [
    {"driver": string, "lossAmount": number, "evidence": string}
  ],
  "actionPlan": [
    {"title": string, "rule": string, "why": string}
  ],
  "confidenceNote": string
}
Rules:
- Use only the provided data. Do not invent trades.
- Be specific and numeric (percentages, counts, INR amounts, times/days).
- If data is limited, say so in confidenceNote and keep conclusions cautious.
- actionPlan must contain 3 to 5 practical rules.
- Focus on Indian F&O/index trading context (NIFTY/BANKNIFTY/SENSEX/FINNIFTY).`;

function buildUserPrompt(payload) {
  return `Analyze this trading journal data and return the JSON response.\n\nDATA:\n${JSON.stringify(payload)}`;
}

function extractJson(text) {
  if (!text) throw new Error("Empty AI response");
  const cleaned = text.replace(/```json/gi, "```").replace(/```/g, "").trim();
  try { return JSON.parse(cleaned); } catch {}
  const m = cleaned.match(/\{[\s\S]*\}/);
  if (m) return JSON.parse(m[0]);
  throw new Error("AI response was not valid JSON");
}

async function callGemini(prompt) {
  const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!key) return null;
  const model = process.env.GEMINI_MODEL || "gemini-1.5-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${key}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: AI_SYSTEM_PROMPT }] },
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.2, responseMimeType: "application/json" },
    }),
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) {
    const err = await res.text().catch(() => "");
    throw new Error(`Gemini API ${res.status}: ${err.slice(0, 200)}`);
  }
  const json = await res.json();
  const text = json?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
  return extractJson(text);
}

async function callOpenAI(prompt) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return null;
  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: AI_SYSTEM_PROMPT },
        { role: "user", content: prompt },
      ],
    }),
    signal: AbortSignal.timeout(45000),
  });
  if (!res.ok) {
    const err = await res.text().catch(() => "");
    throw new Error(`OpenAI API ${res.status}: ${err.slice(0, 200)}`);
  }
  const json = await res.json();
  const text = json?.choices?.[0]?.message?.content || "";
  return extractJson(text);
}

async function callNvidia(prompt) {
  const key = process.env.NVIDIA_API_KEY;
  if (!key) return null;
  const model = process.env.NVIDIA_MODEL || "meta/llama-3.1-70b-instruct";
  const res = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        { role: "system", content: AI_SYSTEM_PROMPT },
        { role: "user", content: prompt },
      ],
      stream: false,
    }),
    signal: AbortSignal.timeout(45000),
  });
  if (!res.ok) {
    const err = await res.text().catch(() => "");
    throw new Error(`NVIDIA API ${res.status}: ${err.slice(0, 200)}`);
  }
  const json = await res.json();
  const text = json?.choices?.[0]?.message?.content || "";
  return extractJson(text);
}

function buildFallbackAnalysis(payload) {
  const s = payload.summary || {};
  const byHour = {};
  for (const t of payload.trades || []) {
    const h = new Date(t.tradeDate).getHours();
    const key = `${h}:00-${h + 1}:00`;
    byHour[key] = byHour[key] || { label: key, pnl: 0, trades: 0, wins: 0 };
    byHour[key].pnl += Number(t.netPnl || 0);
    byHour[key].trades += 1;
    if (t.outcome === "WIN") byHour[key].wins += 1;
  }
  const hours = Object.values(byHour);
  const best = [...hours].sort((a, b) => b.pnl - a.pnl)[0];
  const worst = [...hours].sort((a, b) => a.pnl - b.pnl)[0];
  const tagCounts = {};
  for (const t of payload.trades || []) {
    const tags = Array.isArray(t.emotionTags) && t.emotionTags.length ? t.emotionTags : (t.emotionTag ? [t.emotionTag] : []);
    for (const tag of tags) { if (tag && tag !== "RULE_FOLLOWED") tagCounts[tag] = (tagCounts[tag] || 0) + 1; }
  }
  const mistakes = Object.entries(tagCounts).sort((a,b)=>b[1]-a[1]).map(([mistake,count])=>({
    mistake, evidence: `${count} trades tagged ${mistake}.`, impact: "Repeated behavior increases avoidable losses.", severity: count >= 3 ? "high" : "medium",
  }));
  const lossDrivers = Object.values((payload.trades || []).filter(t => Number(t.netPnl) < 0).reduce((acc,t)=>{
    const k = t.instrument || t.indexName || "Unknown";
    acc[k] = acc[k] || { driver:k, lossAmount:0, count:0 };
    acc[k].lossAmount += Math.abs(Number(t.netPnl||0));
    acc[k].count += 1;
    return acc;
  }, {})).sort((a,b)=>b.lossAmount-a.lossAmount).slice(0,3).map(d=>({ ...d, lossAmount: Number(d.lossAmount.toFixed(2)), evidence: `${d.count} losing trades in ${d.driver}.` }));

  return {
    summary: { totalTrades: s.totalTrades || 0, winRate: s.winRate || 0, netPnl: s.netPnl || 0, totalProfit: s.grossProfit || 0, totalLoss: s.grossLoss || 0 },
    timingAnalysis: {
      bestWindows: best ? [{ label: best.label, reason: "Highest net P&L in this window.", metric: `Net ₹${best.pnl.toFixed(2)} (${best.trades} trades)` }] : [],
      worstWindows: worst ? [{ label: worst.label, reason: "Lowest net P&L in this window.", metric: `Net ₹${worst.pnl.toFixed(2)} (${worst.trades} trades)` }] : [],
      insight: best && worst ? `You perform better around ${best.label} and struggle around ${worst.label}.` : "Not enough timing data yet.",
    },
    repeatedMistakes: mistakes.length ? mistakes : [{ mistake: "No major tagged mistake", evidence: "No repeated mistake tags found.", impact: "Keep journaling honestly for better diagnosis.", severity: "low" }],
    biggestLossDrivers: lossDrivers,
    actionPlan: [
      { title: "Trade only planned setups", rule: "Take trades only when setup + confirmation is present.", why: "Reduces random losses." },
      { title: "Daily max loss", rule: "Stop trading after daily max loss is hit.", why: "Prevents revenge trading and capital damage." },
      { title: "Limit trade count", rule: "Cap trades per day (2-3 quality trades).", why: "Controls overtrading." },
    ],
    confidenceNote: "Local rule-based analysis (no AI API key configured). Add GEMINI_API_KEY or OPENAI_API_KEY on server for deeper AI insights.",
  };
}

export async function analyzeTradesWithAI(payload) {
  const trades = payload.trades || [];
  const signature = JSON.stringify({
    user: payload.userId,
    count: trades.length,
    last: trades[0]?._id || trades[0]?.id || null,
    from: payload.from || null,
    to: payload.to || null,
  });
  const key = crypto.createHash("sha256").update(signature).digest("hex");
  const cached = getCache(key);
  if (cached) return { ...cached, cached: true };

  if (trades.length < 5) {
    return { error: "NOT_ENOUGH_DATA", message: "At least 5 trades are needed for reliable AI analysis." };
  }

  const prompt = buildUserPrompt(payload);
  let result = null;
  try {
    result = await callNvidia(prompt);
  } catch (e) {
    console.error("NVIDIA analysis failed:", e.message);
  }
  if (!result) {
    try { result = await callGemini(prompt); } catch (e) { console.error("Gemini analysis failed:", e.message); }
  }
  if (!result) {
    try { result = await callOpenAI(prompt); } catch (e) { console.error("OpenAI analysis failed:", e.message); }
  }
  if (!result) result = buildFallbackAnalysis(payload);

  setCache(key, result);
  return { ...result, cached: false };
}
