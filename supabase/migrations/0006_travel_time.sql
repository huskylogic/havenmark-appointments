-- Extra time kept free before and after a service, for driving to and from it.
alter table public.services add column travel_min int not null default 0 check (travel_min between 0 and 240);
-- Kept on the booking too, so changing or deleting a service doesn't change what is already booked.
alter table public.bookings add column travel_min int not null default 0 check (travel_min between 0 and 240);
