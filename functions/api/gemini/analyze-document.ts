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

    const { base64Image } = await request.json();
    if (!base64Image) {
      return new Response(JSON.stringify({ error: "A imagem do documento em formato base64 é obrigatória." }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    const ai = new GoogleGenAI({ apiKey });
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
