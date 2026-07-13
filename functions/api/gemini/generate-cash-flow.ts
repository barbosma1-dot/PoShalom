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
