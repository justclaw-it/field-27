#!/bin/sh
# Re-apply the Field-27 rebrand to a clean Crewtavo checkout. Run from the repo root.
set -e
python3 scripts/field27_rebrand.py . brand/field27
python3 scripts/field27_contacts.py .
python3 scripts/field27_links.py .
python3 scripts/field27_help.py .
# Database wording: on a running instance, regenerate supabase/migrations/29991231000000_field27_names.sql
# with scripts/field27_fn.sql (see the file header).
