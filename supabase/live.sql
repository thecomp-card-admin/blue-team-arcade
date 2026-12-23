-- Blue Team Arcade phone remote: who may use the live link (Supabase Realtime Broadcast).
-- Run once in the SQL Editor of the same project as slate.sql. Safe to re-run. No secrets in this file.
-- Touches no table of ours and no data: two rules on Supabase's own realtime.messages.
--
-- A signed-in user may join (select) and send (insert) on one topic only: 'arcade-remote:<their own user id>'.
-- Anyone else, signed in or not, is refused. Only broadcast messages; nothing else on Realtime is opened.

drop policy if exists arcade_remote_receive on realtime.messages;
create policy arcade_remote_receive on realtime.messages
  for select to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and (select realtime.topic()) = 'arcade-remote:' || (select auth.uid())::text
  );

drop policy if exists arcade_remote_send on realtime.messages;
create policy arcade_remote_send on realtime.messages
  for insert to authenticated
  with check (
    realtime.messages.extension = 'broadcast'
    and (select realtime.topic()) = 'arcade-remote:' || (select auth.uid())::text
  );

-- Undo:
-- drop policy if exists arcade_remote_receive on realtime.messages;
-- drop policy if exists arcade_remote_send on realtime.messages;
