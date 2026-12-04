WITH extended_action_resources(resource) AS (
  VALUES
    ('audit_logs'),
    ('branding'),
    ('hotels'),
    ('roles'),
    ('users'),
    ('room_categories'),
    ('room_availability'),
    ('rooms'),
    ('room_blocks'),
    ('ota_sync')
),
role_action_resources(resource) AS (
  VALUES
    ('reservations_check_in'),
    ('room_operations_audits'),
    ('payments_gst_invoices'),
    ('dashboard'),
    ('room_pricing'),
    ('room_inventory'),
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
),
all_actions(action) AS (
  VALUES
    ('view'),
    ('create'),
    ('update'),
    ('delete'),
    ('approve'),
    ('export')
),
role_actions(action) AS (
  VALUES
    ('view'),
    ('create'),
    ('update'),
    ('delete')
),
permission_rows(resource, action) AS (
  SELECT extended_action_resources.resource, all_actions.action
  FROM extended_action_resources
  CROSS JOIN all_actions
  UNION ALL
  SELECT role_action_resources.resource, role_actions.action
  FROM role_action_resources
  CROSS JOIN role_actions
)
INSERT INTO "permissions" ("key", "resource", "action", "description")
SELECT
  resource || '.' || action,
  resource,
  action::"permission_action",
  action || ' ' || replace(resource, '_', ' ')
FROM permission_rows
ON CONFLICT ("key") DO NOTHING;--> statement-breakpoint

WITH extended_action_resources(resource) AS (
  VALUES
    ('audit_logs'),
    ('branding'),
    ('hotels'),
    ('roles'),
    ('users'),
    ('room_categories'),
    ('room_availability'),
    ('rooms'),
    ('room_blocks'),
    ('ota_sync')
),
role_action_resources(resource) AS (
  VALUES
    ('reservations_check_in'),
    ('room_operations_audits'),
    ('payments_gst_invoices'),
    ('dashboard'),
    ('room_pricing'),
    ('room_inventory'),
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
),
all_actions(action) AS (
  VALUES
    ('view'),
    ('create'),
    ('update'),
    ('delete'),
    ('approve'),
    ('export')
),
role_actions(action) AS (
  VALUES
    ('view'),
    ('create'),
    ('update'),
    ('delete')
),
permission_rows(resource, action) AS (
  SELECT extended_action_resources.resource, all_actions.action
  FROM extended_action_resources
  CROSS JOIN all_actions
  UNION ALL
  SELECT role_action_resources.resource, role_actions.action
  FROM role_action_resources
  CROSS JOIN role_actions
)
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT roles.id, permissions.id
FROM "roles"
CROSS JOIN permission_rows
INNER JOIN "permissions"
  ON permissions.resource = permission_rows.resource
  AND permissions.action = permission_rows.action::"permission_action"
WHERE roles.key = 'super_admin'
ON CONFLICT DO NOTHING;
