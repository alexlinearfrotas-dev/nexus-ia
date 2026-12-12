import { searchHandler } from './handler.mjs';
Deno.serve(searchHandler({
  base:Deno.env.get('SUPABASE_URL'),
  anon:Deno.env.get('SUPABASE_ANON_KEY'),
  service:Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),
  key:Deno.env.get('NEXUS_EXA_API_KEY'),
  reserveKey:Deno.env.get('NEXUS_TAVILY_API_KEY'),
  reserveEnabled:Deno.env.get('NEXUS_TAVILY_FALLBACK_ENABLED')==='true',
  enabled:Deno.env.get('NEXUS_WEB_SEARCH_ENABLED')!=='false',
}));
