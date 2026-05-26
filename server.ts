import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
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
