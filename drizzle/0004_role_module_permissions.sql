INSERT INTO "permissions" ("key", "resource", "action", "description")
SELECT
  resource || '.' || action,
  resource,
  action::"permission_action",
  action || ' ' || replace(resource, '_', ' ')
FROM (VALUES
  ('reservations_check_in'),
  ('room_operations_audits'),
  ('payments_gst_invoices')
) AS modules(resource)
CROSS JOIN (VALUES
  ('view'),
  ('create'),
  ('update'),
  ('delete')
) AS actions(action)
ON CONFLICT ("key") DO NOTHING;--> statement-breakpoint

WITH module_grants ("role_key", "resource", "action") AS (
  VALUES
    ('super_admin', 'reservations_check_in', 'view'),
    ('super_admin', 'reservations_check_in', 'create'),
    ('super_admin', 'reservations_check_in', 'update'),
    ('super_admin', 'reservations_check_in', 'delete'),
    ('super_admin', 'room_operations_audits', 'view'),
    ('super_admin', 'room_operations_audits', 'create'),
    ('super_admin', 'room_operations_audits', 'update'),
    ('super_admin', 'room_operations_audits', 'delete'),
    ('super_admin', 'payments_gst_invoices', 'view'),
    ('super_admin', 'payments_gst_invoices', 'create'),
    ('super_admin', 'payments_gst_invoices', 'update'),
    ('super_admin', 'payments_gst_invoices', 'delete'),
    ('booking_manager', 'reservations_check_in', 'view'),
    ('booking_manager', 'reservations_check_in', 'create'),
    ('booking_manager', 'reservations_check_in', 'update'),
    ('booking_manager', 'room_operations_audits', 'view'),
    ('booking_manager', 'payments_gst_invoices', 'view'),
    ('booking_manager', 'payments_gst_invoices', 'create'),
    ('service_manager', 'reservations_check_in', 'view'),
    ('service_manager', 'room_operations_audits', 'view'),
    ('service_manager', 'room_operations_audits', 'create'),
    ('service_manager', 'room_operations_audits', 'update'),
    ('service_manager', 'room_operations_audits', 'delete'),
    ('accounts_user', 'reservations_check_in', 'view'),
    ('accounts_user', 'payments_gst_invoices', 'view'),
    ('accounts_user', 'payments_gst_invoices', 'create'),
    ('accounts_user', 'payments_gst_invoices', 'update'),
    ('accounts_user', 'payments_gst_invoices', 'delete')
)
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT roles.id, permissions.id
FROM module_grants
INNER JOIN "roles" ON roles.key = module_grants.role_key
INNER JOIN "permissions"
  ON permissions.resource = module_grants.resource
  AND permissions.action = module_grants.action::"permission_action"
ON CONFLICT DO NOTHING;
