-- Safe removal of legacy SQL move functions (apply only after soak).
drop function if exists public.commit_pallanguzhi_move(text, uuid, uuid, int);
drop function if exists public.apply_pallanguzhi_move(jsonb, int, int);
