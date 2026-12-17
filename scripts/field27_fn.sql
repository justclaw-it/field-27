-- Prints every database function whose code shows "Crewtavo", re-created with "Field-27",
-- in the migrations' own style (lower-case header, $$ quoting) so scripts/i18n.mjs can read them.
select string_agg(d, chr(10) || chr(10) order by name)
from (
  select p.oid::regprocedure::text as name,
         regexp_replace(
           case when position('$$' in p.prosrc) = 0
                then replace(pg_get_functiondef(p.oid), '$function$', '$$')
                else pg_get_functiondef(p.oid) end,
           '\mCrewtavo\M', 'Field-27', 'g')
         || ';' as d0
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname not in ('pg_catalog', 'information_schema') and p.prosrc ~ '\mCrewtavo\M'
) f, lateral (select replace(d0, 'CREATE OR REPLACE FUNCTION', 'create or replace function') as d) l;
