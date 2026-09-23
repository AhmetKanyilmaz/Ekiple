alter type public.notification_type add value if not exists 'LEAVE_SUBMITTED';
alter type public.notification_type add value if not exists 'LEAVE_APPROVED';
alter type public.notification_type add value if not exists 'LEAVE_REJECTED';
alter type public.notification_type add value if not exists 'LEAVE_CANCELLED';
