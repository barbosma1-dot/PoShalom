import { GoogleGenAI, Type } from "@google/genai";

export const onRequestPost = async (context: any) => {
  try {
    const { request, env } = context;
    const apiKey = env.GEMINI_API_KEY;
    if (!apiKey) {
      return new Response(JSON.stringify({ error: "GEMINI_API_KEY is not set in environment." }), {
        status: 500,
        headers: { "Content-Type": "application/json" }
      });
    }

    const { eventName, localSectors } = await request.json();
    if (!eventName) {
      return new Response(JSON.stringify({ error: "O nome do evento é obrigatório." }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    const listSectors = Array.isArray(localSectors) && localSectors.length > 0 
      ? localSectors.join(', ')
      : "Geral";

    const ai = new GoogleGenAI({ apiKey });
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
    return new Response(JSON.stringify(parsedData), {
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*"
      }
    });
  } catch (error: any) {
    return new Response(JSON.stringify({ error: error.message || "Internal Server Error" }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
};

export const onRequestOptions = async () => {
  return new Response(null, {
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization"
    }
  });
};
