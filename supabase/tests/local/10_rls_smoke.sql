-- RLS / integrity smoke test. Lines after "\\set ON_ERROR_STOP 0" are EXPECTED to fail.
-- Phase 1 replaces this with pgTAP tests run by `supabase test db`.
\set ON_ERROR_STOP 1
insert into auth.users values ('00000000-0000-0000-0000-00000000000a', '{"display_name":"A"}'), ('00000000-0000-0000-0000-00000000000b', '{}');
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
insert into projects (id, user_id, name) values ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','Finances');
insert into tasks (id, user_id, project_id, title, scheduled_date, due_date) values ('20000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','10000000-0000-0000-0000-000000000001','Review subscriptions','2026-12-02','2026-12-04');
insert into tasks (id, user_id, title, status, recurrence_rule, due_date, recurrence_occurrence) values ('20000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-00000000000a','Weekly planning','not_started','FREQ=WEEKLY;BYDAY=SU','2026-12-06','2026-12-06');
update tasks set scheduled_date = '2026-12-03' where id = '20000000-0000-0000-0000-000000000001';
update tasks set scheduled_date = '2026-12-05' where id = '20000000-0000-0000-0000-000000000001';
select title, postpone_count from tasks where id = '20000000-0000-0000-0000-000000000001';
select * from complete_task('20000000-0000-0000-0000-000000000002', '2026-12-13', '2026-12-13');
select * from complete_task('20000000-0000-0000-0000-000000000002', '2026-12-13', '2026-12-13');  -- idempotent
select count(*) as series_rows from tasks where recurrence_series_id = '20000000-0000-0000-0000-000000000002';
insert into task_dependencies (user_id, task_id, depends_on_task_id) values ('00000000-0000-0000-0000-00000000000a','20000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002');
select event_type, actor, count(*) from task_events group by 1,2 order by 1;
select display_name, timezone from profiles; select assistant_name, morning_briefing_time from user_preferences;

-- user B: sees nothing, cannot write into A's rows or reference A's project
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
select count(*) as b_sees_tasks from tasks;
select count(*) as b_sees_prefs from user_preferences;
update tasks set title = 'hacked'; -- 0 rows
\set ON_ERROR_STOP 0
insert into tasks (user_id, title) values ('00000000-0000-0000-0000-00000000000a', 'spoof');
insert into tasks (user_id, project_id, title) values ('00000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-000000000001', 'cross-ref');
select * from complete_task('20000000-0000-0000-0000-000000000001');
insert into task_events (user_id, task_id, event_type) values ('00000000-0000-0000-0000-00000000000b', gen_random_uuid(), 'created');
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
insert into task_dependencies (user_id, task_id, depends_on_task_id) values ('00000000-0000-0000-0000-00000000000a','20000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000001');
reset role; set role anon;
select count(*) from tasks;
