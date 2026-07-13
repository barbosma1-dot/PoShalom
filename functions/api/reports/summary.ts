import { createClient } from "@supabase/supabase-js";

export const onRequestGet = async (context: any) => {
  const { request, env } = context;

  // 1. Authorization: Bearer <SUPABASE_SERVICE_ROLE_KEY> check
  const authHeader = request.headers.get("Authorization");
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return new Response(JSON.stringify({ error: "Missing or invalid Authorization header." }), {
      status: 401,
      headers: { "Content-Type": "application/json" }
    });
  }

  const token = authHeader.substring(7);
  if (!serviceRoleKey || token !== serviceRoleKey) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 403,
      headers: { "Content-Type": "application/json" }
    });
  }

  // 2. Initialize Supabase
  const supabaseUrl = env.VITE_SUPABASE_URL || env.SUPABASE_URL;
  if (!supabaseUrl) {
    return new Response(JSON.stringify({ error: "Supabase connection is not configured on the server." }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey);

  try {
    // 3. Fetch data
    const { data: regionals, error: regionalsError } = await supabase.from("regionals").select("id, name");
    if (regionalsError) throw regionalsError;

    const { data: missions, error: missionsError } = await supabase.from("missions").select("id, regional_id, name");
    if (missionsError) throw missionsError;

    const { data: sectors, error: sectorsError } = await supabase.from("sectors").select("id, mission_id, name");
    if (sectorsError) throw sectorsError;

    const { data: events, error: eventsError } = await supabase.from("events").select("id, sector_id, name, items, type");
    if (eventsError) throw eventsError;

    // Create maps for quick lookup
    const regionalsMap = new Map(regionals?.map(r => [r.id, r.name]) || []);
    
    // missionId -> { name, regional_id, regional_name }
    const missionsMap = new Map(
      missions?.map(m => [
        m.id, 
        { 
          name: m.name, 
          regional_id: m.regional_id,
          regional_name: regionalsMap.get(m.regional_id) || "Desconhecido"
        }
      ]) || []
    );

    // sectorId -> missionId
    const sectorsMap = new Map(sectors?.map(s => [s.id, s.mission_id]) || []);

    // 4. Group calculations per mission
    const missionStats: Record<string, {
      mission_id: string;
      mission_name: string;
      regional_id: string;
      regional_name: string;
      
      // aggregations by type and category
      group_by_category: Record<string, {
        type: string;
        category: string;
        plannedAmount: number;
        actualAmount: number;
      }>;

      // totals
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

    // Initialize all missions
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

    // Process events and their budget items
    for (const event of events || []) {
      const missionId = sectorsMap.get(event.sector_id);
      if (!missionId) continue;

      const stats = missionStats[missionId];
      if (!stats) continue;

      const items = Array.isArray(event.items) ? event.items : [];
      for (const item of items) {
        const type = item.type; // 'revenue' or 'expense'
        const category = item.category || "outros";
        const planned = Number(item.plannedAmount) || 0;
        const actual = Number(item.actualAmount) || 0;

        // Key for grouping by category & type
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

        // Add to planned / actual totals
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

    // Post-process metrics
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

    return new Response(JSON.stringify({ missions: result }), {
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*"
      }
    });

  } catch (error: any) {
    return new Response(JSON.stringify({ error: error.message || "Erro ao processar resumo do relatório." }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
};

export const onRequestOptions = async () => {
  return new Response(null, {
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization"
    }
  });
};
