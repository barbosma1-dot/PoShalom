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

    const { sectorName, selectedYear } = await request.json();
    if (!sectorName) {
      return new Response(JSON.stringify({ error: "O nome do setor é obrigatório." }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    const ai = new GoogleGenAI({ apiKey });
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
