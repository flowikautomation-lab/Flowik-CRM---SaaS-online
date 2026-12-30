-- Migration: 202612300003_fix_ai_agents_horarios_array.sql
-- Repair any existing ai_agents rows where horarios was saved as a JSON object
-- (e.g., {"business_hours_confirmed": true}) instead of the standard 7-day Horario[] array.

UPDATE public.ai_agents
SET horarios = '[
  {"dia":"Seg","ativo":true,"inicio":"08:00","fim":"18:00"},
  {"dia":"Ter","ativo":true,"inicio":"08:00","fim":"18:00"},
  {"dia":"Qua","ativo":true,"inicio":"08:00","fim":"18:00"},
  {"dia":"Qui","ativo":true,"inicio":"08:00","fim":"18:00"},
  {"dia":"Sex","ativo":true,"inicio":"08:00","fim":"18:00"},
  {"dia":"Sáb","ativo":false,"inicio":"08:00","fim":"18:00"},
  {"dia":"Dom","ativo":false,"inicio":"08:00","fim":"18:00"}
]'::jsonb
WHERE horarios IS NULL
   OR jsonb_typeof(horarios) <> 'array';
