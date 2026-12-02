# AutoPulse

## Customer scheduling

Reservation slots use the active technicians' configured `shiftStart` and
`shiftEnd` values in the `Asia/Manila` time zone. Slot starts are offered in
30-minute increments, while each slot's end time uses the selected service's
catalog duration. `PENDING` and `CONFIRMED` appointments consume capacity;
cancelled appointments release it. Customer reservations reserve an available
technician inside the booking transaction and remain pending for manager review.

There is no separate workshop-hours, weekday, holiday, or buffer-time setting in
the current schema. The calendar therefore uses technician shifts as daily
working windows; it does not infer weekend or holiday closures. If no active
technician has a valid shift, the API returns no bookable slots. The seed data's
08:00–17:00 and 09:00–18:00 shifts are development examples, not a configured
workshop-wide schedule. Configure staff shifts in the manager account, and add a
workshop calendar setting before relying on weekday or holiday closures.

Booking requests lock available technician rows in technician ID order and
recheck overlapping appointments inside the transaction. This uses existing
technician and appointment records; no schema migration is required.

## Vehicle make and model options

The searchable local Philippines make/model list lives in
`frontend/src/data/philippineVehicles.ts`. It is a convenience list for common
and locally represented vehicles, not a restriction on vehicle ownership: select
`Other` to enter older, imported, or unlisted makes and models.

## Service catalog images

Service image uploads are stored under the backend `uploads/service-images`
directory by default and served from `/uploads`. Set `UPLOAD_DIR` to use another
storage root, and set `SERVICE_IMAGE_MAX_BYTES` to change the upload limit (the
default is 5 MiB). Before using the image and appointment snapshot fields, apply
the additive migration with `npm run migration:run` from `backend`.
