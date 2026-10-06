import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

// Configura limite maior para recebimento de imagens base64 do Scanner
app.use(express.json({ limit: "15mb" }));
app.use(express.urlencoded({ limit: "15mb", extended: true }));

// Inicialização segura da IA no servidor
const apiKey = process.env.GEMINI_API_KEY || "";
const ai = apiKey
  ? new GoogleGenAI({
      apiKey: apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    })
  : null;

if (!apiKey) {
  console.warn("AVISO: GEMINI_API_KEY não encontrada no ambiente do servidor. Funcionalidades de IA estarão desativadas.");
}

// 1. Endpoint para gerar dados fictícios de exemplo do setor
app.post("/api/gemini/generate-sector-data", async (req, res) => {
  if (!ai) {
    return res.status(500).json({ error: "Cliente de IA não inicializado no servidor. Verifique a GEMINI_API_KEY." });
  }

  const { sectorName, selectedYear } = req.body;
  if (!sectorName) {
    return res.status(400).json({ error: "O nome do setor é obrigatório." });
  }

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: `Gere dados de exemplo para o setor "${sectorName}" da Comunidade Católica Shalom. 
      Retorne um objeto JSON com:
      1. 'events': array de 2 objetos Event (sem id e sectorId, com items que são BudgetItem sem id).
         - Crie nomes de eventos ou atividades pastorais realistas vinculadas ao setor "${sectorName}".
         - Ex de setores Shalom: Jovens, Famílias, Promoção Humana, Comunicação, Artes, Difusão, etc.
         - Crie BudgetItem associando receitas (type: 'revenue', category: 'receita' ou 'venda') e despesas (type: 'expense', category: 'custo' ou 'despesa').
      2. 'transactions': array de 3 objetos Transaction (sem id e sectorId) que representem transações recentes de caixa para este setor.
      Use o ano ${selectedYear || new Date().getFullYear()}.`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            events: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  date: { type: Type.STRING },
                  year: { type: Type.NUMBER },
                  type: { type: Type.STRING },
                  items: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        description: { type: Type.STRING },
                        sector: { type: Type.STRING },
                        type: { type: Type.STRING, enum: ["revenue", "expense"] },
                        category: { type: Type.STRING, enum: ["receita", "venda", "custo", "despesa"] },
                        plannedAmount: { type: Type.NUMBER },
                        actualAmount: { type: Type.NUMBER },
                        lastYearAmount: { type: Type.NUMBER }
                      },
                      required: ["description", "sector", "type", "category", "plannedAmount", "actualAmount"]
                    }
                  }
                },
                required: ["name", "date", "year", "type", "items"]
              }
            },
            transactions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  date: { type: Type.STRING },
                  description: { type: Type.STRING },
                  amount: { type: Type.NUMBER },
                  type: { type: Type.STRING, enum: ["entrada", "saída"] },
                  account: { type: Type.STRING, enum: ["Banco", "Dinheiro"] }
                },
                required: ["date", "description", "amount", "type", "account"]
              }
            }
          },
          required: ["events", "transactions"]
        }
      }
    });

    const parsedData = JSON.parse(response.text || "{}");
    res.json(parsedData);
  } catch (error: any) {
    console.error("Erro na rota generate-sector-data:", error);
    res.status(500).json({ error: error.message || "Erro interno do servidor ao gerar dados." });
  }
});

// 2. Endpoint para sugerir itens de orçamento para um evento
app.post("/api/gemini/suggest-budget-items", async (req, res) => {
  if (!ai) {
    return res.status(500).json({ error: "Cliente de IA não inicializado no servidor. Verifique a GEMINI_API_KEY." });
  }

  const { eventName, localSectors } = req.body;
  if (!eventName) {
    return res.status(400).json({ error: "O nome do evento é obrigatório." });
  }

  try {
    const listSectors = Array.isArray(localSectors) && localSectors.length > 0 
      ? localSectors.join(', ')
      : "Geral";

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: `Sugira 3 itens de receita realistas e 3 de despesa realistas para o evento/atividade pastoral "${eventName}" da Comunidade Shalom.
      Retorne no formato JSON um array de BudgetItem, mas sem o campo 'id'.
      O campo 'sector' em cada item sugerido DEVE ser estritamente um destes setores possíveis: [${listSectors}]. Use o de melhor correspondência.
      O campo 'type' deve ser 'revenue' para receitas ou 'expense' para despesas e custos.
      O campo 'category' deve ser 'receita' ou 'venda' para receitas/entradas, e 'custo' ou 'despesa' para despesas/saídas.
      Estipule valores planejados realistas e de anos anteriores coerentes (entre R$ 50 e R$ 5000).`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              description: { type: Type.STRING },
              sector: { type: Type.STRING },
              type: { type: Type.STRING, enum: ["revenue", "expense"] },
              category: { type: Type.STRING, enum: ["receita", "venda", "custo", "despesa"] },
              plannedAmount: { type: Type.NUMBER },
              actualAmount: { type: Type.NUMBER },
              lastYearAmount: { type: Type.NUMBER }
            },
            required: ["description", "sector", "type", "category", "plannedAmount", "actualAmount", "lastYearAmount"]
          }
        }
      }
    });

    const parsedData = JSON.parse(response.text || "[]");
    res.json(parsedData);
  } catch (error: any) {
    console.error("Erro na rota suggest-budget-items:", error);
    res.status(500).json({ error: error.message || "Erro interno ao sugerir itens." });
  }
});

// 3. Endpoint para sugerir transações de fluxo de caixa realistas
app.post("/api/gemini/generate-cash-flow", async (req, res) => {
  if (!ai) {
    return res.status(500).json({ error: "Cliente de IA não inicializado no servidor. Verifique a GEMINI_API_KEY." });
  }

  const { sectorName, selectedYear } = req.body;
  if (!sectorName) {
    return res.status(400).json({ error: "O nome do setor é obrigatório." });
  }

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: `Gere exatamente 5 transações de fluxo de caixa (entradas ou saídas) realistas e contextualizadas para o setor "${sectorName}" de uma missão Shalom.
      Retorne um array JSON com objetos correspondentes.
      Os campos de cada transação devem ser:
      - 'date': data no formato YYYY-MM-DD no ano ${selectedYear || new Date().getFullYear()}.
      - 'description': descrição humana e realista de compra ou recebimento pastoral (ex: 'Inscrições Seminário de Vida', 'Lanche da Reunião de Pastores', 'Cópia de livretos de oração').
      - 'amount': valor monetário (número positivo).
      - 'type': 'entrada' (recebimento/retorno) ou 'saída' (despesa/pagamento).
      - 'account': 'Banco' ou 'Dinheiro'.`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              date: { type: Type.STRING },
              description: { type: Type.STRING },
              amount: { type: Type.NUMBER },
              type: { type: Type.STRING, enum: ["entrada", "saída"] },
              account: { type: Type.STRING, enum: ["Banco", "Dinheiro"] }
            },
            required: ["date", "description", "amount", "type", "account"]
          }
        }
      }
    });

    const parsedData = JSON.parse(response.text || "[]");
    res.json(parsedData);
  } catch (error: any) {
    console.error("Erro na rota generate-cash-flow:", error);
    res.status(500).json({ error: error.message || "Erro interno ao gerar fluxo de caixa." });
  }
});

// 4. Endpoint para analisar documentos digitalizados (comprovantes de receitas/despesas)
app.post("/api/gemini/analyze-document", async (req, res) => {
  if (!ai) {
    return res.status(500).json({ error: "Cliente de IA não inicializado no servidor. Verifique a GEMINI_API_KEY." });
  }

  const { base64Image } = req.body;
  if (!base64Image) {
    return res.status(400).json({ error: "A imagem do documento em formato base64 é obrigatória." });
  }

  try {
    const prompt = `Você é um assistente financeiro de elite especializado em ler e conciliar comprovantes de pagamento, recibos eletrônicos, faturas e notas fiscais.
    Analise a imagem deste documento anexado e extraia estritamente os seguintes dados com máxima precisão:
    1. Descrição muito resumida do que se trata o gasto ou recebimento no contexto de eventos e paróquias (ex: 'Combustível para missão', 'Compra de hóstias e velas', 'Aluguel de som de evento', 'Doação espontânea recebida').
    2. Valor total líquido numérico cobrado/pago.
    3. Data do documento no formato YYYY-MM-DD (se não encontrar nenhuma data aceitável, retorne a data de hoje ${new Date().toISOString().split('T')[0]}).
    4. Tipo de transação: 'entrada' se for um recibo de doação/venda/recebimento, ou 'saída' se for um cupom fiscal, boleto pago, recibo de pagamento efetuado.
    
    Responda apenas com o JSON estruturado conforme o schema fornecido.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: {
        parts: [
          { text: prompt },
          {
            inlineData: {
              data: base64Image,
              mimeType: "image/jpeg"
            }
          }
        ]
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            description: { type: Type.STRING },
            amount: { type: Type.NUMBER },
            date: { type: Type.STRING },
            type: { type: Type.STRING, enum: ["entrada", "saída"] }
          },
          required: ["description", "amount", "date", "type"]
        }
      }
    });

    const parsedData = JSON.parse(response.text || "{}");
    res.json(parsedData);
  } catch (error: any) {
    console.error("Erro na rota analyze-document:", error);
    res.status(500).json({ error: error.message || "Erro interno ao analisar documento com IA." });
  }
});

// Endpoint do Relatório de Resumo de Eventos por Missão (Pilar 1 "Financeiro" IIEE)
app.get("/api/reports/summary", async (req, res) => {
  const authHeader = req.headers["authorization"];
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Missing or invalid Authorization header." });
  }

  const token = authHeader.substring(7);
  if (!serviceRoleKey || token !== serviceRoleKey) {
    return res.status(403).json({ error: "Unauthorized" });
  }

  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  if (!supabaseUrl) {
    return res.status(500).json({ error: "Supabase connection is not configured on the server." });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey);

  try {
    const { data: regionals, error: regionalsError } = await supabase.from("regionals").select("id, name");
    if (regionalsError) throw regionalsError;

    const { data: missions, error: missionsError } = await supabase.from("missions").select("id, regional_id, name");
    if (missionsError) throw missionsError;

    const { data: sectors, error: sectorsError } = await supabase.from("sectors").select("id, mission_id, name");
    if (sectorsError) throw sectorsError;

    const { data: events, error: eventsError } = await supabase.from("events").select("id, sector_id, name, items, type");
    if (eventsError) throw eventsError;

    const regionalsMap = new Map(regionals?.map(r => [r.id, r.name]) || []);
    const sectorsMap = new Map(sectors?.map(s => [s.id, s.mission_id]) || []);

    const missionStats: Record<string, {
      mission_id: string;
      mission_name: string;
      regional_id: string;
      regional_name: string;
      
      group_by_category: Record<string, {
        type: string;
        category: string;
        plannedAmount: number;
        actualAmount: number;
      }>;

      revenue_planned: number;
      revenue_actual: number;
      expense_planned: number;
      expense_actual: number;

      financial_result: number;
      financial_result_pct: number;

      total_planned: number;
      total_to_realize: number;
      total_actual: number;
    }> = {};

    for (const m of missions || []) {
      missionStats[m.id] = {
        mission_id: m.id,
        mission_name: m.name,
        regional_id: m.regional_id,
        regional_name: regionalsMap.get(m.regional_id) || "Desconhecido",
        group_by_category: {},
        revenue_planned: 0,
        revenue_actual: 0,
        expense_planned: 0,
        expense_actual: 0,
        financial_result: 0,
        financial_result_pct: 0,
        total_planned: 0,
        total_actual: 0,
        total_to_realize: 0
      };
    }

    for (const event of events || []) {
      const missionId = sectorsMap.get(event.sector_id);
      if (!missionId) continue;

      const stats = missionStats[missionId];
      if (!stats) continue;

      const items = Array.isArray(event.items) ? event.items : [];
      for (const item of items) {
        const type = item.type;
        const category = item.category || "outros";
        const planned = Number(item.plannedAmount) || 0;
        const actual = Number(item.actualAmount) || 0;

        const groupKey = `${type}:${category}`;
        if (!stats.group_by_category[groupKey]) {
          stats.group_by_category[groupKey] = {
            type,
            category,
            plannedAmount: 0,
            actualAmount: 0
          };
        }
        stats.group_by_category[groupKey].plannedAmount += planned;
        stats.group_by_category[groupKey].actualAmount += actual;

        if (type === "revenue") {
          stats.revenue_planned += planned;
          stats.revenue_actual += actual;
        } else if (type === "expense") {
          stats.expense_planned += planned;
          stats.expense_actual += actual;
        }

        stats.total_planned += planned;
        stats.total_actual += actual;
      }
    }

    const result = Object.values(missionStats).map(stats => {
      const financial_result = stats.revenue_actual - stats.expense_actual;
      const financial_result_pct = stats.revenue_actual > 0 
        ? (financial_result / stats.revenue_actual) * 100 
        : 0;

      const total_to_realize = stats.total_planned - stats.total_actual;
      const aggregates = Object.values(stats.group_by_category);

      return {
        mission_id: stats.mission_id,
        mission_name: stats.mission_name,
        regional_id: stats.regional_id,
        regional_name: stats.regional_name,
        aggregates,
        revenue_planned: stats.revenue_planned,
        revenue_actual: stats.revenue_actual,
        expense_planned: stats.expense_planned,
        expense_actual: stats.expense_actual,
        financial_result,
        financial_result_pct: parseFloat(financial_result_pct.toFixed(2)),
        total_planned: stats.total_planned,
        total_actual: stats.total_actual,
        total_to_realize
      };
    });

    res.json({ missions: result });

  } catch (error: any) {
    res.status(500).json({ error: error.message || "Erro ao processar resumo do relatório." });
  }
});

// Tarefa 07: resgate do código SSO de uso único (espelho de functions/api/sso/redeem.ts)
app.post("/api/sso/redeem", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return res.status(500).json({ error: "sso_not_configured" });

  const code = typeof req.body?.code === "string" ? req.body.code.trim() : "";
  if (!/^possso_[0-9a-f]{48}$/.test(code)) return res.status(401).json({ error: "invalid_or_expired" });

  const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data, error } = await admin.rpc("po_sso_redeem", { p_code: code });
  if (error || !data?.email) return res.status(401).json({ error: "invalid_or_expired" });

  const { data: link, error: linkError } = await admin.auth.admin.generateLink({ type: "magiclink", email: data.email });
  const tokenHash = link?.properties?.hashed_token;
  if (linkError || !tokenHash) return res.status(500).json({ error: "sso_failed" });
  res.json({ token_hash: tokenHash, email: data.email });
});

// Configuração do ambiente e inicialização do servidor
async function startServer() {
  // Rota de saúde simples
  app.get("/api/health", (req, res) => {
    res.json({ status: "healthy", timestamp: new Date() });
  });

  // Configuração do Vite middleware ou arquivos estáticos
  if (process.env.NODE_ENV !== "production") {
    console.log("Iniciando servidor em modo DESENVOLVIMENTO (Vite middleware ativado)");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    console.log("Iniciando servidor em modo PRODUÇÃO (Servindo arquivos estáticos de dist/)");
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`PO Shalom Remix Server está rodando na porta ${PORT}`);
  });
}

startServer();
