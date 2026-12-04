WITH sidebar_resources(resource) AS (
  VALUES
    ('dashboard'),
    ('room_categories'),
    ('room_pricing'),
    ('room_inventory'),
    ('room_availability'),
    ('room_assets_amenities'),
    ('service_manager_assignments'),
    ('all_reservations'),
    ('availability_calendar'),
    ('walk_in_booking'),
    ('guest_management'),
    ('check_ins'),
    ('checkouts'),
    ('stay_extensions'),
    ('channel_connections'),
    ('ota_reservations'),
    ('room_rate_mapping'),
    ('availability_sync'),
    ('sync_monitor'),
    ('room_inspections'),
    ('asset_checklists'),
    ('amenity_checklists'),
    ('room_readiness'),
    ('misc_charges'),
    ('payment_transactions'),
    ('edc_payments'),
    ('cash_collections'),
    ('invoices'),
    ('outstanding_payments'),
    ('reservation_reports'),
    ('occupancy_reports'),
    ('revenue_reports'),
    ('payment_reports'),
    ('gst_reports'),
    ('ota_reports'),
    ('inspection_reports'),
    ('hotel_settings'),
    ('payment_config'),
    ('gst_config'),
    ('invoice_settings')
)
INSERT INTO "permissions" ("key", "resource", "action", "description")
SELECT
  resource || '.' || action,
  resource,
  action::"permission_action",
  action || ' ' || replace(resource, '_', ' ')
FROM sidebar_resources
CROSS JOIN (VALUES
  ('view'),
  ('create'),
  ('update'),
  ('delete')
) AS actions(action)
ON CONFLICT ("key") DO NOTHING;--> statement-breakpoint

WITH sidebar_resources(resource) AS (
  VALUES
    ('dashboard'),
    ('room_categories'),
    ('room_pricing'),
    ('room_inventory'),
    ('room_availability'),
    ('room_assets_amenities'),
    ('service_manager_assignments'),
    ('all_reservations'),
    ('availability_calendar'),
    ('walk_in_booking'),
    ('guest_management'),
    ('check_ins'),
    ('checkouts'),
    ('stay_extensions'),
    ('channel_connections'),
    ('ota_reservations'),
    ('room_rate_mapping'),
    ('availability_sync'),
    ('sync_monitor'),
    ('room_inspections'),
    ('asset_checklists'),
    ('amenity_checklists'),
    ('room_readiness'),
    ('misc_charges'),
    ('payment_transactions'),
    ('edc_payments'),
    ('cash_collections'),
    ('invoices'),
    ('outstanding_payments'),
    ('reservation_reports'),
    ('occupancy_reports'),
    ('revenue_reports'),
    ('payment_reports'),
    ('gst_reports'),
    ('ota_reports'),
    ('inspection_reports'),
    ('hotel_settings'),
    ('payment_config'),
    ('gst_config'),
    ('invoice_settings')
)
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT roles.id, permissions.id
FROM "roles"
CROSS JOIN sidebar_resources
CROSS JOIN (VALUES
  ('view'),
  ('create'),
  ('update'),
  ('delete')
) AS actions(action)
INNER JOIN "permissions"
  ON permissions.resource = sidebar_resources.resource
  AND permissions.action = actions.action::"permission_action"
WHERE roles.key = 'super_admin'
ON CONFLICT DO NOTHING;
