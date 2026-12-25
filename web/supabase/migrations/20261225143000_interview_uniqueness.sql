-- One active booking per owned application, normalized round and exact schedule.
-- Cancelled rounds remain in history and may be booked again.
create unique index interviews_booking_key
  on public.interviews (
    user_id, application_id,
    (case when lower(btrim(round_name)) = 'jobtrack · application interview' then 'application interview'
      else lower(btrim(round_name)) end),
    scheduled_on, scheduled_at
  )
  nulls not distinct where outcome <> 'cancelled';
